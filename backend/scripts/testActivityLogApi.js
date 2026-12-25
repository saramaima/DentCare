'use strict';

// Run from backend on the local development DB only. Uses a new temporary
// administrator and service. Only log documents allocated by this test are removed.
require('dotenv').config();
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const request = require('supertest');
const mongoose = require('mongoose');
const getPrisma = require('../src/config/prisma.config');
const connect = require('../src/config/mongodb.config');
const ActivityLog = require('../src/models/activityLog.model');
const { hashPassword } = require('../src/utils/password.utils');
const { generateToken } = require('../src/utils/jwt.utils');
const createApp = require('../app');

let step = 'development configuration';
const tag = randomUUID();
const email = 'activity-' + tag + '@dentcare.example';
const name = 'Test Service ' + tag;

async function main() {
    assert.equal(process.env.NODE_ENV, 'development', 'Development only');
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.DATABASE_URL).hostname),
        'This test expects local SQL');
    const db = await getPrisma();
    let user, serviceId;
    const writes = [], ids = [];
    const write = item => {
        const doc = new ActivityLog(item);
        ids.push(doc._id);
        const pending = doc.save();
        writes.push(pending);
        return pending;
    };
    const logs = async () => {
        await Promise.all(writes);
        return ActivityLog.find({ _id: { $in: ids } }).lean();
    };
    try {
        step = 'database connections';
        await db.$connect();
        await connect();
        step = 'temporary administrator';
        user = await db.user.create({ data: {
            email, full_name: 'Activity Test Admin', phone: '0590000000',
            role: 'ADMIN', is_active: true, password_hash: await hashPassword(randomUUID())
        } });
        const auth = 'Bearer ' + generateToken({
            userId: user.user_id, role: user.role, tokenVersion: user.token_version
        });
        const api = request(createApp({ prisma: db, activityLogWriter: write }));
        const data = { name, description: 'Temporary test service', durationMinutes: 30, price: 125.50 };
        const submit = () => api.post('/api/services').set('Authorization', auth).send(data);

        step = 'anonymous and read-only requests';
        await api.post('/api/services').send(data).expect(401);
        await api.get('/api/services').set('Authorization', auth).expect(200);
        assert.equal(writes.length, 0);
        console.log('PASS 1 Anonymous and read-only requests produced no activity');

        step = 'successful service creation';
        const response = await submit().expect(201);
        serviceId = response.body.data.service_id;
        assert.ok(Number.isInteger(serviceId) && serviceId > 0);
        const created = await logs();
        assert.equal(created.length, 1);
        assert.equal(created[0].userId, user.user_id);
        assert.equal(created[0].role, 'ADMIN');
        assert.equal(created[0].entityType, 'SERVICE');
        assert.equal(created[0].entityId, serviceId);
        assert.equal(created[0].action, 'SERVICE_CREATED');
        assert.deepEqual(created[0].metadata, { outcome: 'SUCCESS', httpStatus: 201 });
        assert.ok(created[0].createdAt instanceof Date);
        console.log('PASS 2 MongoDB stored one successful action with the correct SQL IDs');

        step = 'duplicate-name conflict';
        await submit().expect(409);
        const all = await logs();
        assert.equal(all.length, 2);
        const rejected = all.find(r => r.action === 'SERVICE_CREATED_REJECTED');
        assert.ok(rejected);
        assert.equal(rejected.entityId, null);
        assert.equal(rejected.userId, user.user_id);
        assert.deepEqual(rejected.metadata, { outcome: 'REJECTED', httpStatus: 409 });
        assert.equal(await db.service.count({ where: { name } }), 1);
        console.log('PASS 3 Conflict recorded separately and no duplicate service');

        step = 'sensitive data exclusion';
        const serialized = JSON.stringify(all);
        for (const forbidden of [tag, email, user.password_hash, auth.slice(7), data.description]) {
            assert.ok(!serialized.includes(forbidden), 'Unexpected private value in test log');
        }
        console.log('PASS 4 No request details, email, password hash or token in activity records');
    } finally {
        try {
            await Promise.allSettled(writes);
            if (ids.length) {
                const testFilter = { _id: { $in: ids } };
                await ActivityLog.deleteMany(testFilter);
                assert.equal(await ActivityLog.countDocuments(testFilter), 0);
            }
            if (user) {
                await db.$transaction(async tx => {
                    const where = { name };
                    if (serviceId) where.service_id = serviceId;
                    await tx.service.deleteMany({ where });
                    const deleted = await tx.user.deleteMany({ where: {
                        user_id: user.user_id, email, role: 'ADMIN'
                    } });
                    assert.equal(deleted.count, 1);
                });
                console.log('Temporary test logs, service and user cleaned up');
            }
        } catch (e) {
            console.error('Cleanup failed for test run', tag);
            throw e;
        } finally {
            await Promise.allSettled([db.$disconnect(), mongoose.disconnect()]);
        }
    }
    console.log('All 4 activity API checks passed');
}
main().catch(error => {
    console.error('Activity API test failed during ' + step);
    console.error(error.code === 'ERR_ASSERTION' || /^expected \d{3}/i.test(error.message)
        ? error.message.slice(0, 200) : error.code || error.name);
    process.exitCode = 1;
});
