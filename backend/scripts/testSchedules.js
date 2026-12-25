
require('dotenv').config();

const assert = require('node:assert/strict');
const request = require('supertest');
const { DateTime } = require('luxon');

const getPrisma =
    require('../src/config/prisma.config');

const createApp = require('../app');

const { generateToken } =
    require('../src/utils/jwt.utils');

const {
    clinicDateTimeToUTC
} = require('../src/utils/dateTime.utils');

const main = async () => {

    if (process.env.NODE_ENV !== 'development') {
        throw new Error(
            'Tests allowed only in development'
        );
    }

    let prisma;
    let testError;
    let passed = 0;
    let appointmentId;

    const createdIds = [];

    const pass = message => {
        passed++;
        console.log(`PASS: ${message}`);
    };

    try {

        prisma = await getPrisma();
        await prisma.$connect();
        await prisma.$queryRaw`SELECT 1`;

        console.log('PASS: SQL connection');

        const app = createApp({ prisma });

        const admin = await prisma.user.findFirst({
            where: {
                role: 'ADMIN',
                is_active: true
            }
        });

        const patient = await prisma.patient.findFirst({
            where: {
                user: { is_active: true }
            }
        });

        const doctors = await prisma.doctor.findMany({
            where: {
                user: { is_active: true }
            },
            take: 2,
            orderBy: { doctor_id: 'asc' }
        });

        const service = await prisma.service.findFirst({
            where: { is_active: true }
        });

        assert.ok(admin);
        assert.ok(patient);
        assert.ok(service);
        assert.ok(doctors.length >= 2);

        const doctorId = doctors[0].doctor_id;

        const authHeader = (userId, role) =>
            `Bearer ${generateToken({ tokenVersion: 0,
                userId,
                role
            })}`;

        const adminAuth = authHeader(
            admin.user_id,
            'ADMIN'
        );

        const doctorAuth = authHeader(
            doctors[0].user_id,
            'DOCTOR'
        );

        const otherDoctorAuth = authHeader(
            doctors[1].user_id,
            'DOCTOR'
        );

        const patientAuth = authHeader(
            patient.user_id,
            'PATIENT'
        );

        // Find unused future dates

        const dates = [];

        let candidate = DateTime.now()
            .setZone('Asia/Gaza')
            .plus({ days: 60 });

        for (
            let i = 0;
            i < 365 && dates.length < 5;
            i++
        ) {

            const date = candidate.toISODate();

            const existing =
                await prisma.doctorSchedule.count({
                    where: {
                        doctor_id: doctorId,
                        work_date: new Date(
                            `${date}T00:00:00.000Z`
                        )
                    }
                });

            if (existing === 0) {
                dates.push(date);
            }

            candidate = candidate.plus({
                days: 1
            });
        }

        assert.equal(dates.length, 5);

        const [
            date1,
            date2,
            date3,
            date4,
            date5
        ] = dates;

        const scheduleData = {
            doctorId,
            workDate: date1,
            startTime: '08:00',
            endTime: '14:00'
        };

        // Test 1
        await request(app)
            .get('/api/schedules')
            .expect(401);

        pass('Authentication required');

        // Test 2
        await request(app)
            .get('/api/schedules')
            .set('Authorization', patientAuth)
            .expect(403);

        pass('Patient cannot access schedules');

        // Test 3
        await request(app)
            .post('/api/schedules')
            .set('Authorization', doctorAuth)
            .send(scheduleData)
            .expect(403);

        pass('Doctor cannot create schedules');

        // Test 4
        await request(app)
            .post('/api/schedules')
            .set('Authorization', adminAuth)
            .send({
                ...scheduleData,
                startTime: '15:00',
                endTime: '10:00'
            })
            .expect(400);

        pass('Invalid time range rejected');

        // Test 5
        await request(app)
            .post('/api/schedules')
            .set('Authorization', adminAuth)
            .send({
                ...scheduleData,
                workDate: '2020-01-01'
            })
            .expect(400);

        pass('Past date rejected');

        // Test 6
        await request(app)
            .post('/api/schedules')
            .set('Authorization', adminAuth)
            .send({
                ...scheduleData,
                workDate: '2027-02-30'
            })
            .expect(400);

        pass('Invalid calendar date rejected');

        // Test 7
        const created = await request(app)
            .post('/api/schedules')
            .set('Authorization', adminAuth)
            .send(scheduleData)
            .expect(201);

        const scheduleId =
            created.body.data.schedule_id;

        assert.ok(scheduleId);
        createdIds.push(scheduleId);

        assert.equal(
            created.body.data.doctor_id,
            doctorId
        );

        pass('Schedule created successfully');

        // Test 8
        await request(app)
            .post('/api/schedules')
            .set('Authorization', adminAuth)
            .send(scheduleData)
            .expect(409);

        pass('Duplicate schedule rejected');

        // Test 9
        await request(app)
            .post('/api/schedules')
            .set('Authorization', adminAuth)
            .send({
                ...scheduleData,
                startTime: '12:00',
                endTime: '15:00'
            })
            .expect(409);

        pass('Overlapping schedule rejected');

        // Test 10
        const adjacent = await request(app)
            .post('/api/schedules')
            .set('Authorization', adminAuth)
            .send({
                ...scheduleData,
                startTime: '14:00',
                endTime: '16:00'
            })
            .expect(201);

        createdIds.push(
            adjacent.body.data.schedule_id
        );

        pass('Adjacent schedule accepted');

        // Test 11
        const ownSchedule = await request(app)
            .get(`/api/schedules/${scheduleId}`)
            .set('Authorization', doctorAuth)
            .expect(200);

        assert.equal(
            ownSchedule.body.data.schedule_id,
            scheduleId
        );

        pass('Doctor can view own schedule');

        // Test 12
        await request(app)
            .get(`/api/schedules/${scheduleId}`)
            .set('Authorization', otherDoctorAuth)
            .expect(404);

        pass('Doctor cannot view another doctor schedule');

        // Test 13
        const list = await request(app)
            .get('/api/schedules')
            .query({
                doctorId,
                fromDate: date1,
                toDate: date1,
                page: 1,
                limit: 10
            })
            .set('Authorization', adminAuth)
            .expect(200);

        assert.equal(list.body.data.length, 2);
        assert.equal(list.body.pagination.total, 2);

        pass('Date filtering and pagination');

        // Test 14
        await request(app)
            .patch(`/api/schedules/${scheduleId}`)
            .set('Authorization', doctorAuth)
            .send({ startTime: '09:00' })
            .expect(403);

        pass('Doctor cannot modify schedule');

        // Test 15
        const updated = await request(app)
            .patch(`/api/schedules/${scheduleId}`)
            .set('Authorization', adminAuth)
            .send({ startTime: '09:00' })
            .expect(200);

        assert.equal(
            updated.body.data.start_time.slice(11, 16),
            '09:00'
        );

        pass('Schedule updated');

        // Test 16
        await request(app)
            .patch(`/api/schedules/${scheduleId}`)
            .set('Authorization', adminAuth)
            .send({ endTime: '15:00' })
            .expect(409);

        pass('Overlapping update rejected');

        // Test 17
        const disabled = await request(app)
            .patch(`/api/schedules/${scheduleId}/status`)
            .set('Authorization', adminAuth)
            .send({ isAvailable: false })
            .expect(200);

        assert.equal(
            disabled.body.data.is_available,
            false
        );

        pass('Schedule deactivated');

        // Test 18
        const inactiveList = await request(app)
            .get('/api/schedules')
            .query({
                doctorId,
                fromDate: date1,
                toDate: date1,
                isAvailable: 'false'
            })
            .set('Authorization', adminAuth)
            .expect(200);

        assert.equal(
            inactiveList.body.data.length,
            1
        );

        pass('Availability filter');

        // Test 19
        const enabled = await request(app)
            .patch(`/api/schedules/${scheduleId}/status`)
            .set('Authorization', adminAuth)
            .send({ isAvailable: true })
            .expect(200);

        assert.equal(
            enabled.body.data.is_available,
            true
        );

        pass('Schedule activated');

        // Test 20
        const bulkData = {
            doctorId,
            workDates: [date2, date3, date4],
            startTime: '08:00',
            endTime: '14:00'
        };

        const preview = await request(app)
            .post('/api/schedules/bulk/preview')
            .set('Authorization', adminAuth)
            .send(bulkData)
            .expect(200);

        assert.equal(
            preview.body.data.canConfirm,
            true
        );

        assert.equal(
            preview.body.data.validCount,
            3
        );

        const beforeConfirm =
            await prisma.doctorSchedule.count({
                where: {
                    doctor_id: doctorId,
                    work_date: {
                        in: bulkData.workDates.map(
                            date => new Date(
                                `${date}T00:00:00.000Z`
                            )
                        )
                    }
                }
            });

        assert.equal(beforeConfirm, 0);

        pass('Bulk preview without saving');

        // Test 21
        await request(app)
            .post('/api/schedules/bulk/confirm')
            .set('Authorization', adminAuth)
            .send({
                ...bulkData,
                confirmed: false
            })
            .expect(400);

        pass('Bulk confirmation required');

        // Test 22
        await request(app)
            .post('/api/schedules/bulk/preview')
            .set('Authorization', adminAuth)
            .send({
                ...bulkData,
                workDates: [date2, date2]
            })
            .expect(400);

        pass('Duplicate bulk dates rejected');

        // Test 23
        const bulkCreated = await request(app)
            .post('/api/schedules/bulk/confirm')
            .set('Authorization', adminAuth)
            .send({
                ...bulkData,
                confirmed: true
            })
            .expect(201);

        const bulkRows =
            await prisma.doctorSchedule.findMany({
                where: {
                    doctor_id: doctorId,
                    work_date: {
                        in: bulkData.workDates.map(
                            date => new Date(
                                `${date}T00:00:00.000Z`
                            )
                        )
                    }
                }
            });

        createdIds.push(
            ...bulkRows.map(
                row => row.schedule_id
            )
        );

        assert.equal(
            bulkCreated.body.data.createdCount,
            3
        );

        assert.equal(bulkRows.length, 3);

        pass('Bulk schedules created successfully');

        // Test 24
        const conflictingBulk = {
            ...bulkData,
            workDates: [date2, date5]
        };

        const conflictPreview = await request(app)
            .post('/api/schedules/bulk/preview')
            .set('Authorization', adminAuth)
            .send(conflictingBulk)
            .expect(200);

        assert.equal(
            conflictPreview.body.data.canConfirm,
            false
        );

        assert.equal(
            conflictPreview.body.data.conflictCount,
            1
        );

        pass('Bulk preview detects conflicts');

        // Test 25
        await request(app)
            .post('/api/schedules/bulk/confirm')
            .set('Authorization', adminAuth)
            .send({
                ...conflictingBulk,
                confirmed: true
            })
            .expect(409);

        const partialRows =
            await prisma.doctorSchedule.count({
                where: {
                    doctor_id: doctorId,
                    work_date: new Date(
                        `${date5}T00:00:00.000Z`
                    )
                }
            });

        assert.equal(partialRows, 0);

        pass('Conflicting bulk operation is atomic');

        // Temporary appointment for protection tests

        const appointment =
            await prisma.appointment.create({
                data: {
                    patient_id: patient.patient_id,
                    doctor_id: doctorId,
                    service_id: service.service_id,

                    start_at: clinicDateTimeToUTC(
                        date1,
                        '10:00'
                    ),

                    end_at: clinicDateTimeToUTC(
                        date1,
                        '10:30'
                    ),

                    status: 'CONFIRMED',
                    booked_price: service.price
                }
            });

        appointmentId =
            appointment.appointment_id;

        // Test 26
        await request(app)
            .patch(`/api/schedules/${scheduleId}/status`)
            .set('Authorization', adminAuth)
            .send({ isAvailable: false })
            .expect(409);

        pass('Schedule with active appointment cannot be disabled');

        // Test 27
        await request(app)
            .patch(`/api/schedules/${scheduleId}`)
            .set('Authorization', adminAuth)
            .send({ startTime: '11:00' })
            .expect(409);

        pass('Schedule update protects active appointments');

        // Test 28
        const safeUpdate = await request(app)
            .patch(`/api/schedules/${scheduleId}`)
            .set('Authorization', adminAuth)
            .send({ startTime: '08:30' })
            .expect(200);

        assert.equal(
            safeUpdate.body.data.start_time.slice(11, 16),
            '08:30'
        );

        pass('Safe schedule update accepted');

        // Test 29
        await request(app)
            .get('/api/schedules/abc')
            .set('Authorization', adminAuth)
            .expect(400);

        pass('Invalid schedule ID rejected');

        // Test 30
        await request(app)
            .get('/api/schedules')
            .query({
                fromDate: date4,
                toDate: date1
            })
            .set('Authorization', adminAuth)
            .expect(400);

        pass('Invalid date range rejected');

    } catch (error) {

        testError = error;

    } finally {

        if (prisma) {

            try {

                if (appointmentId) {

                    await prisma.appointment.delete({
                        where: {
                            appointment_id: appointmentId
                        }
                    });
                }

                if (createdIds.length > 0) {

                    await prisma.doctorSchedule.deleteMany({
                        where: {
                            schedule_id: {
                                in: createdIds
                            }
                        }
                    });
                }

                console.log(
                    'Test schedules cleaned up'
                );

            } catch (cleanupError) {

                console.error(
                    'Cleanup failed:',
                    cleanupError.message
                );

                if (!testError) {
                    testError = cleanupError;
                }

            } finally {

                try {
                    await prisma.$disconnect();
                } catch (disconnectError) {
                    if (!testError) {
                        testError = disconnectError;
                    }
                }
            }
        }
    }

    if (testError) {
        throw testError;
    }

    assert.equal(passed, 30);

    console.log(
        '\nAll 30 schedule API tests passed'
    );
};

main().catch(error => {

    console.error('Test failed:', error.message);

    process.exitCode = 1;
});
