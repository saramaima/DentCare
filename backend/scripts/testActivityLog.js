'use strict';
const { test } = require('node:test');
const { EventEmitter } = require('node:events');
const { setImmediate: tick } = require('node:timers/promises');
const assert = require('node:assert/strict');
const http = require('node:http');
const create = require('../src/middleware/activityLog.middleware');

const admin = { userId: 25, role: 'ADMIN', extra: 'private' };
const active = (req, res, next) => next();
const verifyToken = token => {
    if (token !== 'private-token') throw new Error('private-error');
    return { userId: 91, role: 'PATIENT' };
};

function call(path, { status = 200, method = 'POST', data = {}, user = admin,
    guard = active, write, repeat = false, finish = true } = {}) {
    const rows = [];
    const log = create({ write: write || (entry => rows.push(entry)), verifyToken });
    const req = { originalUrl: '/api/' + path, user, method,
        headers: { authorization: 'private' }, body: { password: 'private', notes: 'private' } };
    const res = new EventEmitter();
    res.statusCode = status;
    const body = { success: status < 400, data, message: 'private' };
    res.json = function (value) { assert.equal(this, res); assert.equal(value, body); return this; };
    const middleware = path.startsWith('auth/') ? log.auth : log.afterActiveAccount(guard);
    let calls = 0;
    function send() {
        calls++;
        assert.equal(res.json(body), res);
        assert.equal(rows.length, 0);
        if (finish) { res.emit('finish'); res.emit('finish'); }
    }
    middleware(req, res, err => {
        if (err) return;
        if (repeat) middleware(req, res, send);
        else send();
    });
    assert.ok(!JSON.stringify(rows).includes('private'));
    return { rows, calls };
}

for (const [path, field, action, type] of [
    ['services', 'service_id', 'SERVICE_CREATED', 'SERVICE'],
    ['patients', 'patient_id', 'PATIENT_CREATED', 'PATIENT'],
    ['doctors', 'doctor_id', 'DOCTOR_CREATED', 'DOCTOR'],
    ['schedules', 'schedule_id', 'SCHEDULE_CREATED', 'SCHEDULE'],
    ['appointments', 'appointment_id', 'APPOINTMENT_CREATED', 'APPOINTMENT']
]) {
    test('Creation uses server ID for ' + type, () => {
        const { rows } = call(path, { status: 201, data: { [field]: 33, patient: 'private' } });
        assert.equal(rows.length, 1);
        const [r] = rows;
        assert.equal(r.userId, 25);
        assert.equal(r.role, 'ADMIN');
        assert.equal(r.entityId, 33);
        assert.equal(r.action, action);
        assert.equal(r.entityType, type);
        assert.deepEqual(r.metadata, { outcome: 'SUCCESS', httpStatus: 201 });
    });
}
test('Only one closure entry, no reason or patient fields', () => {
    const { rows } = call('schedules/8/closure?x=private', {
        repeat: true, data: { closureId: 62, rescheduledCount: 3, reason: 'private', patientIds: [1, 2, 3] }
    });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].entityId, 8);
    assert.equal(rows[0].action, 'SCHEDULE_CLOSED');
    assert.deepEqual(rows[0].metadata, { outcome: 'SUCCESS', httpStatus: 200, closureId: 62, rescheduledCount: 3 });
});
test('Bulk is one operation, numeric count only', () => {
    const [r] = call('schedules/bulk/confirm', { data: { createdCount: 4, workDates: 'private' } }).rows;
    assert.equal(r.entityId, null);
    assert.equal(r.metadata.createdCount, 4);
});
test('Skipped previews, reads and unknown paths', () => {
    for (const p of ['schedules/8/closure/preview', 'schedules/bulk/preview', 'appointments/222', 'auth/resend-otp']) {
        assert.equal(call(p).rows.length, 0);
    }
    assert.equal(call('appointments', { method: 'GET' }).rows.length, 0);
});
test('Invalid actors and failed account guards are excluded', () => {
    for (const user of [null, { userId: 0, role: 'DOCTOR' }, { userId: 2, role: 'OTHER' }]) {
        assert.equal(call('appointments', { user }).rows.length, 0);
    }
    const blocked = call('appointments', { guard: (req,res,next) => next(new Error('blocked')) });
    assert.equal(blocked.calls, 0);
    assert.equal(blocked.rows.length, 0);
});
test('Unfinished response creates no entry', () => {
    assert.equal(call('appointments', { finish: false }).rows.length, 0);
});
test('Challenge issued or rejected OTP has no authenticated actor', () => {
    assert.equal(call('auth/login', { data: { challengeId: 'private' } }).rows.length, 0);
    assert.equal(call('auth/verify-otp', { status: 401, data: { token: 'private-token' } }).rows.length, 0);
});
test('OTP verification uses verified claims only', () => {
    const [r] = call('auth/verify-otp', { data: { token: 'private-token', user: admin } }).rows;
    assert.equal(r.action, 'LOGIN_SUCCEEDED');
    assert.equal(r.userId, 91);
    assert.equal(r.role, 'PATIENT');
    assert.equal(r.entityType, 'AUTH');
});
test('Successful registration uses only the returned patient identity', () => {
    const [r] = call('auth/register', { data: { user: { role: 'PATIENT', user_id: 3, full_name: 'private' } } }).rows;
    assert.equal(r.action, 'PATIENT_REGISTERED');
    assert.equal(r.userId, 3);
    assert.equal(call('auth/register', { data: { user: admin } }).rows.length, 0);
});
test('Role rejection, conflict and outage do not appear as successes', () => {
    for (const status of [403, 409, 503]) {
        const outcome = status === 503 ? 'FAILED' : 'REJECTED';
        const [r] = call('appointments/13/reschedule', { method: 'PATCH', status, data: { error: 'private' } }).rows;
        assert.equal(r.action, 'APPOINTMENT_RESCHEDULED_' + outcome);
        assert.equal(r.entityId, 13);
        assert.deepEqual(r.metadata, { httpStatus: status, outcome });
    }
});
test('Payment and discount omit monetary and patient details', () => {
    for (const key of ['pay', 'discount']) {
        const [r] = call('invoices/53/' + key, { method: 'PATCH', data: { amount: 200, patient: 'private' } }).rows;
        assert.equal(r.entityType, 'INVOICE');
        assert.equal(r.entityId, 53);
        assert.deepEqual(r.metadata, { outcome: 'SUCCESS', httpStatus: 200 });
    }
});
test('Settings excluded from payload, actor retained', () => {
    for (const path of ['password', 'preferences', 'profile']) {
        const [r] = call('settings/' + path, { method: 'PATCH', data: { email: 'private', token: 'private' } }).rows;
        assert.equal(r.entityId, admin.userId);
        assert.equal(r.entityType, 'SETTINGS');
    }
});
test('Status and assignment routes handle allowed fields', () => {
    const [r] = call('appointments/2/status', { method: 'PATCH', data: { status: 'COMPLETED' } }).rows;
    assert.equal(r.metadata.status, 'COMPLETED');
    assert.equal(call('services/8/doctors', { method: 'PUT' }).rows[0].action, 'SERVICE_DOCTORS_UPDATED');
    assert.equal(call('doctors/3/status', { method: 'PATCH', data: { is_active: false } }).rows[0].metadata.active, false);
    assert.equal(call('schedules/12/status', { method: 'PATCH', data: { is_available: true } }).rows[0].metadata.available, true);
});
test('Non-numeric IDs, excessive numbers and unexpected metadata are ignored', () => {
    for (const id of ['a', '0', '3000000000', ':id']) {
        assert.equal(call('appointments/' + id + '/status', { method: 'PATCH' }).rows.length, 0);
    }
    const [r] = call('schedules/9/closure', { data: { closureId: 'private', rescheduledCount: -1 } }).rows;
    assert.equal(r.metadata.closureId, undefined);
    assert.equal(r.metadata.rescheduledCount, undefined);
});
test('Failures never expose secrets or change the response', async t => {
    const warnings = [];
    t.mock.method(console, 'warn', (...args) => warnings.push(args));
    const fail = () => { throw new Error('private-error'); };
    for (const write of [fail, async () => fail()]) {
        assert.equal(call('appointments', { write }).calls, 1);
    }
    assert.equal(call('auth/verify-otp', { data: { token: 'invalid' } }).rows.length, 0);
    await tick();
    assert.equal(warnings.length, 3);
    assert.ok(!JSON.stringify(warnings).includes('private'));
});
test('Real HTTP response finish writes once with the original status', async () => {
    const records = [];
    const logger = create({ write: row => records.push(row), verifyToken });
    const server = http.createServer((req, res) => {
        req.originalUrl = req.url;
        req.user = admin;
        res.json = function (payload) { this.end(JSON.stringify(payload)); return this; };
        logger.afterActiveAccount(active)(req, res, () => {
            res.statusCode = 201;
            res.json({ success: true, data: { appointment_id: 41 } });
        });
    });
    await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
    try {
        const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/appointments', { method: 'POST' });
        assert.equal(response.status, 201);
        assert.equal((await response.json()).data.appointment_id, 41);
        assert.equal(records.length, 1);
        assert.equal(records[0].entityId, 41);
    } finally {
        server.close();
    }
});
