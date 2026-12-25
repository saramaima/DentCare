
require('dotenv').config();

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');
const mongoose = require('mongoose');

const createApp = require('../app');

const getPrisma =
    require('../src/config/prisma.config');

const connectMongoDB =
    require('../src/config/mongodb.config');

const Notification =
    require('../src/models/notification.model');

const {
    generateToken
} = require('../src/utils/jwt.utils');

const {
    hashPassword
} = require('../src/utils/password.utils');

let prisma;
let passed = 0;

const testUsers = [];

function pass(name) {
    passed++;
    console.log(`PASS: ${name}`);
}

async function createTestUser(role) {

    const user = await prisma.user.create({

        data: {
            full_name: `Notification Test ${role}`,

            email:
                `notification-${crypto.randomUUID()}@example.com`,

            password_hash:
                await hashPassword('DentCareTest123!'),

            phone: '0591234567',

            role,

            is_active: true
        }
    });

    testUsers.push(user.user_id);

    return {
        ...user,

        token: generateToken({ tokenVersion: 0,
            userId: user.user_id,
            role: user.role
        })
    };
}

async function runTests() {

    try {

        prisma = await getPrisma();

        await connectMongoDB();

        await Notification.createIndexes();

        const app = createApp({ prisma });

        const api = request(app);

        const admin =
            await createTestUser('ADMIN');

        const doctor =
            await createTestUser('DOCTOR');

        const patient =
            await createTestUser('PATIENT');

        const base = '/api/notifications';

        const patientAuth =
            `Bearer ${patient.token}`;

        const adminAuth =
            `Bearer ${admin.token}`;

        const doctorAuth =
            `Bearer ${doctor.token}`;

        const notifications =
            await Notification.create([

                {
                    userId: patient.user_id,
                    title: 'Appointment confirmed',
                    message: 'Your appointment is confirmed.',
                    type: 'APPOINTMENT',
                    isRead: false
                },

                {
                    userId: patient.user_id,
                    title: 'New invoice',
                    message: 'Your invoice is available.',
                    type: 'INVOICE',
                    isRead: false
                },

                {
                    userId: patient.user_id,
                    title: 'Reminder',
                    message: 'Upcoming appointment.',
                    type: 'REMINDER',
                    isRead: true,
                    readAt: new Date()
                },

                {
                    userId: admin.user_id,
                    title: 'Admin notification',
                    message: 'System notification.',
                    type: 'SYSTEM',
                    isRead: false
                },

                {
                    userId: doctor.user_id,
                    title: 'Doctor notification',
                    message: 'New appointment.',
                    type: 'APPOINTMENT',
                    isRead: false
                }
            ]);

        const firstId =
            String(notifications[0]._id);

        const adminId =
            String(notifications[3]._id);

        // 1. Authentication

        await api
            .get(base)
            .expect(401);

        pass('Unauthenticated access rejected');

        // 2. Patient notifications

        const patientList = await api
            .get(base)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            patientList.body.data.notifications.length,
            3
        );

        pass('Patient can list own notifications');

        // 3. Admin notifications

        const adminList = await api
            .get(base)
            .set('Authorization', adminAuth)
            .expect(200);

        assert.equal(
            adminList.body.data.notifications.length,
            1
        );

        assert.equal(
            adminList.body.data.notifications[0].id,
            adminId
        );

        pass('Admin can list own notifications');

        // 4. Doctor notifications

        const doctorList = await api
            .get(base)
            .set('Authorization', doctorAuth)
            .expect(200);

        assert.equal(
            doctorList.body.data.notifications.length,
            1
        );

        pass('Doctor can list own notifications');

        // 5. Unread count

        const count = await api
            .get(`${base}/unread-count`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            count.body.data.unreadCount,
            2
        );

        pass('Unread count is correct');

        // 6. Filter unread

        const unread = await api
            .get(`${base}?isRead=false`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            unread.body.data.notifications.length,
            2
        );

        assert.ok(
            unread.body.data.notifications.every(
                item => item.isRead === false
            )
        );

        pass('Unread filter works');

        // 7. Filter read

        const read = await api
            .get(`${base}?isRead=true`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            read.body.data.notifications.length,
            1
        );

        assert.equal(
            read.body.data.notifications[0].isRead,
            true
        );

        pass('Read filter works');

        // 8. Filter by type

        const invoices = await api
            .get(`${base}?type=INVOICE`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            invoices.body.data.notifications.length,
            1
        );

        assert.equal(
            invoices.body.data.notifications[0].type,
            'INVOICE'
        );

        pass('Notification type filter works');

        // 9. Pagination

        const page = await api
            .get(`${base}?page=1&limit=2`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            page.body.data.notifications.length,
            2
        );

        assert.equal(
            page.body.data.pagination.total,
            3
        );

        assert.equal(
            page.body.data.pagination.totalPages,
            2
        );

        pass('Pagination works');

        // 10. Second page

        const secondPage = await api
            .get(`${base}?page=2&limit=2`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            secondPage.body.data.notifications.length,
            1
        );

        const firstPageIds =
            page.body.data.notifications.map(
                item => item.id
            );

        assert.ok(
            !firstPageIds.includes(
                secondPage.body.data.notifications[0].id
            )
        );

        pass('Second page works without duplicates');

        // 11. Invalid page

        await api
            .get(`${base}?page=0`)
            .set('Authorization', patientAuth)
            .expect(400);

        pass('Invalid page rejected');

        // 12. Invalid limit

        await api
            .get(`${base}?limit=500`)
            .set('Authorization', patientAuth)
            .expect(400);

        pass('Invalid limit rejected');

        // 13. Invalid read filter

        await api
            .get(`${base}?isRead=invalid`)
            .set('Authorization', patientAuth)
            .expect(400);

        pass('Invalid read filter rejected');

        // 14. Invalid type

        await api
            .get(`${base}?type=INVALID`)
            .set('Authorization', patientAuth)
            .expect(400);

        pass('Invalid notification type rejected');

        // 15. Invalid notification ID

        await api
            .patch(`${base}/invalid/read`)
            .set('Authorization', patientAuth)
            .expect(400);

        pass('Invalid notification ID rejected');

        // 16. Nonexistent notification

        const missingId =
            new mongoose.Types.ObjectId();

        await api
            .patch(`${base}/${missingId}/read`)
            .set('Authorization', patientAuth)
            .expect(404);

        pass('Nonexistent notification rejected');

        // 17. Cross-user protection

        await api
            .patch(`${base}/${adminId}/read`)
            .set('Authorization', patientAuth)
            .expect(404);

        pass('Cross-user notification access rejected');

        // 18. Mark one notification as read

        const marked = await api
            .patch(`${base}/${firstId}/read`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            marked.body.data.isRead,
            true
        );

        assert.ok(
            marked.body.data.readAt
        );

        pass('Notification marked as read');

        // 19. Persistence

        const stored =
            await Notification.findById(firstId);

        assert.equal(stored.isRead, true);

        assert.ok(stored.readAt);

        pass('Read status persisted in MongoDB');

        // 20. Idempotent update

        const repeated = await api
            .patch(`${base}/${firstId}/read`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            repeated.body.data.readAt,
            marked.body.data.readAt
        );

        pass('Repeated read preserves original read time');

        // 21. Updated unread count

        const updatedCount = await api
            .get(`${base}/unread-count`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            updatedCount.body.data.unreadCount,
            1
        );

        pass('Unread count updates correctly');

        // 22. Mark all as read

        const allRead = await api
            .patch(`${base}/read-all`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            allRead.body.data.updatedCount,
            1
        );

        pass('Mark all notifications as read works');

        // 23. Zero unread notifications

        const zeroCount = await api
            .get(`${base}/unread-count`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            zeroCount.body.data.unreadCount,
            0
        );

        pass('Unread count becomes zero');

        // 24. Other users unaffected

        const otherUnread =
            await Notification.countDocuments({

                userId: {
                    $in: [
                        admin.user_id,
                        doctor.user_id
                    ]
                },

                isRead: false
            });

        assert.equal(otherUnread, 2);

        pass('Mark all does not affect other users');

        // 25. Repeated mark all

        const repeatAll = await api
            .patch(`${base}/read-all`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            repeatAll.body.data.updatedCount,
            0
        );

        pass('Repeated mark all is safe');

        // 26. Empty results

        const empty = await api
            .get(`${base}?isRead=false`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.deepEqual(
            empty.body.data.notifications,
            []
        );

        pass('Empty notification results handled');

        // 27. No public creation endpoint

        await api
            .post(base)
            .set('Authorization', patientAuth)
            .send({
                userId: admin.user_id,
                title: 'Unauthorized',
                message: 'Unauthorized message',
                type: 'SYSTEM'
            })
            .expect(404);

        pass('Public notification creation rejected');

        // 28. Inactive account

        await prisma.user.update({

            where: {
                user_id: doctor.user_id
            },

            data: {
                is_active: false
            }
        });

        await api
            .get(base)
            .set('Authorization', doctorAuth)
            .expect(401);

        pass('Inactive account rejected');

        console.log(
            `\nAll ${passed} notification API tests passed`
        );

    } catch (error) {

        console.error(
            'Test failed:',
            error.message
        );

        process.exitCode = 1;

    } finally {

        try {

            if (
                testUsers.length &&
                mongoose.connection.readyState === 1
            ) {

                await Notification.deleteMany({

                    userId: {
                        $in: testUsers
                    }
                });
            }

            if (prisma && testUsers.length) {

                await prisma.user.deleteMany({

                    where: {
                        user_id: {
                            in: testUsers
                        }
                    }
                });
            }

            console.log('Test data cleaned up');

        } catch (error) {

            console.error(
                'Cleanup failed:',
                error.message
            );

            process.exitCode = 1;

        } finally {

            if (prisma) {
                await prisma.$disconnect();
            }

            await mongoose.disconnect();
        }
    }
}

runTests();
