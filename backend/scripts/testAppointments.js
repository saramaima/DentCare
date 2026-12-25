
require('dotenv').config();

const assert = require('node:assert/strict');
const request = require('supertest');


const mongoose = require('mongoose');
const connectMongoDB =
    require('../src/config/mongodb.config');

const Notification =
    require('../src/models/notification.model');

async function expectNotifications(
    type, referenceId, title, userIds
) {
    const rows = await Notification.find({
        type,
        referenceId,
        title
    }).lean();

    assert.deepEqual(
        rows.map(row => row.userId)
            .sort((a, b) => a - b),
        [...userIds].sort((a, b) => a - b)
    );

    assert.ok(
        rows.every(row => row.isRead === false)
    );
}

const { DateTime } = require('luxon');

const getPrisma =
    require('../src/config/prisma.config');

const createApp = require('../app');

const { generateToken } =
    require('../src/utils/jwt.utils');

const {
    clinicDateTimeToUTC
} = require('../src/utils/dateTime.utils');

async function main() {

    if (process.env.NODE_ENV !== 'development') {
        throw new Error(
            'Tests allowed only in development'
        );
    }

    let prisma;
    let passed = 0;

    const appointmentIds = [];
    const scheduleIds = [];

    const pass = message => {
        passed++;
        console.log(`PASS ${passed}: ${message}`);
    };

    try {

        prisma = await getPrisma();

        await prisma.$connect();
        await prisma.$queryRaw`SELECT 1`;

        await connectMongoDB();
        let mockedBusyPeriods = [];

const app = createApp({
    prisma,
    calendarProvider: {
        getBusyPeriods: async () => mockedBusyPeriods
    }
});

        const admin = await prisma.user.findFirst({
            where: {
                role: 'ADMIN',
                is_active: true
            }
        });

        const patients =
            await prisma.patient.findMany({
                where: {
                    user: { is_active: true }
                },
                take: 2
            });

        const assignment =
            await prisma.doctorService.findFirst({
                where: {
                    doctor: {
                        user: { is_active: true }
                    },
                    service: {
                        is_active: true,
                        duration_minutes: {
                            lte: 60
                        }
                    }
                },
                include: {
                    doctor: true,
                    service: true
                }
            });

        assert.ok(admin);
        assert.ok(patients.length >= 2);
        assert.ok(assignment);

        const doctor = assignment.doctor;
        const service = assignment.service;

        const auth = (userId, role) =>
            `Bearer ${generateToken({ tokenVersion: 0,
                userId,
                role
            })}`;

        const adminAuth = auth(
            admin.user_id,
            'ADMIN'
        );

        const doctorAuth = auth(
            doctor.user_id,
            'DOCTOR'
        );

        const patientAuth = auth(
            patients[0].user_id,
            'PATIENT'
        );

        const otherPatientAuth = auth(
            patients[1].user_id,
            'PATIENT'
        );

        const api = '/api/appointments';

        // Find an unused future date

        let date;

        let candidate = DateTime.now()
            .setZone('Asia/Gaza')
            .plus({ days: 90 });

        for (let i = 0; i < 365; i++) {

            const value = candidate.toISODate();

            const count =
                await prisma.doctorSchedule.count({
                    where: {
                        doctor_id: doctor.doctor_id,
                        work_date: new Date(
                            `${value}T00:00:00.000Z`
                        )
                    }
                });

            const bookings =
                await prisma.appointment.count({
                    where: {
                        OR: [
                            {
                                doctor_id:
                                    doctor.doctor_id
                            },
                            {
                                patient_id: {
                                    in: patients.map(
                                        p => p.patient_id
                                    )
                                }
                            }
                        ],
                        start_at: {
                            lt: clinicDateTimeToUTC(
                                candidate.plus({
                                    days: 1
                                }).toISODate(),
                                '00:00'
                            )
                        },
                        end_at: {
                            gt: clinicDateTimeToUTC(
                                value,
                                '00:00'
                            )
                        }
                    }
                });

            if (count === 0 && bookings === 0) {
                date = value;
                break;
            }

            candidate = candidate.plus({ days: 1 });
        }

        assert.ok(date);

        const schedule =
            await prisma.doctorSchedule.create({
                data: {
                    doctor_id: doctor.doctor_id,

                    work_date: new Date(
                        `${date}T00:00:00.000Z`
                    ),

                    start_time: new Date(
                        '1970-01-01T08:00:00.000Z'
                    ),

                    end_time: new Date(
                        '1970-01-01T16:00:00.000Z'
                    ),

                    is_available: true
                }
            });

        scheduleIds.push(schedule.schedule_id);

        const at = time =>
            clinicDateTimeToUTC(
                date,
                time
            ).toISOString();

        const booking = {
            doctorId: doctor.doctor_id,
            serviceId: service.service_id,
            startAt: at('09:00')
        };

        const track = response => {

            const id =
                response.body?.data?.appointment_id;

            if (response.status === 201 && id) {
                appointmentIds.push(id);
            }

            return id;
        };

        const book = async (token, data) => {

            const response = await request(app)
                .post(api)
                .set('Authorization', token)
                .send(data);

            track(response);

            return response;
        };

        // Test 1

        await request(app)
            .get(api)
            .expect(401);

        pass('Authentication required');

        // Test 2

        await request(app)
            .post(api)
            .set('Authorization', doctorAuth)
            .send(booking)
            .expect(403);

        pass('Doctor cannot create appointments');

        // Test 3

        await request(app)
            .post(api)
            .set('Authorization', patientAuth)
            .send({})
            .expect(400);

        pass('Required fields validated');

        // Test 4

        await request(app)
            .post(api)
            .set('Authorization', patientAuth)
            .send({
                ...booking,
                patientId: patients[1].patient_id
            })
            .expect(403);

        pass('Patient cannot book for another patient');

        // Test 5

        await request(app)
            .post(api)
            .set('Authorization', adminAuth)
            .send(booking)
            .expect(400);

        pass('Admin must provide patient ID');

        // Test 6

        await request(app)
            .post(api)
            .set('Authorization', patientAuth)
            .send({
                ...booking,
                bookedPrice: 1
            })
            .expect(400);

        pass('Client cannot manipulate price');

        // Test 7

        await request(app)
            .post(api)
            .set('Authorization', patientAuth)
            .send({
                ...booking,
                startAt: at('07:00')
            })
            .expect(409);

        pass('Booking outside schedule rejected');

        // Test 8

        await request(app)
            .post(api)
            .set('Authorization', patientAuth)
            .send({
                ...booking,
                startAt: at('09:03')
            })
            .expect(400);

        pass('Invalid booking interval rejected');

        // Test 9

        const slotsBefore = await request(app)
            .get(`${api}/available-slots`)
            .query({
                doctorId: doctor.doctor_id,
                serviceId: service.service_id,
                date
            })
            .set('Authorization', patientAuth)
            .expect(200);

        assert.ok(
            slotsBefore.body.data.slots.some(
                slot =>
                    slot.startAt === booking.startAt
            )
        );

        pass('Available slots calculated');
        // Google Calendar Availability Test

mockedBusyPeriods = [{
    start: new Date(
        new Date(booking.startAt).getTime() + 5 * 60000
    ),
    end: new Date(
        new Date(booking.startAt).getTime() + 20 * 60000
    )
}];

const calendarSlots = await request(app)
    .get(`${api}/available-slots`)
    .query({
        doctorId: doctor.doctor_id,
        serviceId: service.service_id,
        date
    })
    .set('Authorization', patientAuth)
    .expect(200);

assert.ok(
    !calendarSlots.body.data.slots.some(
        slot => slot.startAt === booking.startAt
    )
);

pass('Google Calendar busy slots are excluded');

mockedBusyPeriods = [];

        // Google Calendar Conflict Test

mockedBusyPeriods = [{
    start: new Date(
        new Date(booking.startAt).getTime() + 5 * 60000
    ),
    end: new Date(
        new Date(booking.startAt).getTime() + 20 * 60000
    )
}];

const calendarConflict = await book(
    patientAuth,
    booking
);

assert.equal(calendarConflict.status, 409);

pass('Google Calendar conflict prevents booking');

mockedBusyPeriods = [];
        // Test 10

        const created = await book(
            patientAuth,
            booking
        );

        assert.equal(created.status, 201);

        const appointmentId =
            created.body.data.appointment_id;

        assert.ok(appointmentId);

        assert.equal(
            created.body.data.status,
            'CONFIRMED'
        );

        assert.equal(
            created.body.data.patient_id,
            patients[0].patient_id
        );

        pass('Patient booking confirmed');


        await expectNotifications(
            'APPOINTMENT',
            appointmentId,
            'Appointment confirmed',
            [patients[0].user_id]
        );

        await expectNotifications(
            'APPOINTMENT',
            appointmentId,
            'New appointment',
            [doctor.user_id]
        );

        pass('Booking notifications reach patient and doctor');
    

        // Test 11

        assert.equal(
            Number(created.body.data.booked_price),
            Number(service.price)
        );

        assert.equal(
            (
                new Date(created.body.data.end_at) -
                new Date(created.body.data.start_at)
            ) / 60000,
            service.duration_minutes
        );

        pass('Price and duration calculated by server');

        // Test 12

        const duplicate = await book(
            otherPatientAuth,
            booking
        );

        assert.equal(duplicate.status, 409);

        pass('Doctor double booking prevented');


        assert.equal(
            await Notification.countDocuments({
                type: 'APPOINTMENT',
                referenceId: appointmentId
            }),
            2
        );

        pass('Rejected booking does not duplicate notifications');
    

        // Test 13

        const slotsAfter = await request(app)
            .get(`${api}/available-slots`)
            .query({
                doctorId: doctor.doctor_id,
                serviceId: service.service_id,
                date
            })
            .set('Authorization', otherPatientAuth)
            .expect(200);

        assert.ok(
            !slotsAfter.body.data.slots.some(
                slot =>
                    slot.startAt === booking.startAt
            )
        );

        pass('Booked slot removed from availability');

        // Test 14

        await request(app)
            .get(`${api}/${appointmentId}`)
            .set('Authorization', patientAuth)
            .expect(200);

        pass('Patient can view own appointment');

        // Test 15

        await request(app)
            .get(`${api}/${appointmentId}`)
            .set('Authorization', otherPatientAuth)
            .expect(404);

        pass('Other patient cannot view appointment');

        // Test 16

        await request(app)
            .get(`${api}/${appointmentId}`)
            .set('Authorization', doctorAuth)
            .expect(200);

        pass('Assigned doctor can view appointment');

        // Test 17

        const list = await request(app)
            .get(api)
            .query({
                status: 'CONFIRMED',
                fromDate: date,
                toDate: date,
                page: 1,
                limit: 10
            })
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            list.body.pagination.total,
            1
        );

        assert.equal(
            list.body.data[0].appointment_id,
            appointmentId
        );

        pass('Appointment filtering and pagination');

        // Test 18

        await request(app)
            .patch(`${api}/${appointmentId}/reschedule`)
            .set('Authorization', otherPatientAuth)
            .send({ startAt: at('11:00') })
            .expect(404);

        pass('Other patient cannot reschedule');

// Google Calendar Reschedule Conflict Test

mockedBusyPeriods = [{
    start: new Date(
        new Date(at('11:00')).getTime() + 5 * 60000
    ),
    end: new Date(
        new Date(at('11:00')).getTime() + 20 * 60000
    )
}];

const calendarRescheduleConflict = await request(app)
    .patch(`${api}/${appointmentId}/reschedule`)
    .set('Authorization', patientAuth)
    .send({ startAt: at('11:00') })
    .expect(409);

const unchangedAppointment =
    await prisma.appointment.findUnique({
        where: {
            appointment_id: appointmentId
        }
    });

assert.equal(
    unchangedAppointment.start_at.toISOString(),
    booking.startAt
);

pass('Google Calendar conflict prevents rescheduling');

mockedBusyPeriods = [];

// Test 19

        const rescheduled = await request(app)
            .patch(`${api}/${appointmentId}/reschedule`)
            .set('Authorization', patientAuth)
            .send({ startAt: at('11:00') })
            .expect(200);

        assert.equal(
            rescheduled.body.data.start_at,
            at('11:00')
        );

        assert.equal(
            Number(rescheduled.body.data.booked_price),
            Number(service.price)
        );

        assert.equal(
            (
                new Date(rescheduled.body.data.end_at) -
                new Date(rescheduled.body.data.start_at)
            ) / 60000,
            service.duration_minutes
        );

        pass('Reschedule preserves price and duration');


        await expectNotifications(
            'APPOINTMENT',
            appointmentId,
            'Appointment rescheduled',
            [
                patients[0].user_id,
                doctor.user_id
            ]
        );

        pass('Reschedule notifications reach patient and doctor');
    

        // Test 20

        await request(app)
            .patch(`${api}/${appointmentId}/status`)
            .set('Authorization', patientAuth)
            .send({ status: 'COMPLETED' })
            .expect(403);

        pass('Patient cannot complete appointment');

        // Test 21

        await request(app)
            .patch(`${api}/${appointmentId}/status`)
            .set('Authorization', doctorAuth)
            .send({ status: 'IN_PROGRESS' })
            .expect(409);

        pass('Doctor cannot start future appointment');

        // Test 22

        await request(app)
            .patch(`${api}/${appointmentId}/status`)
            .set('Authorization', doctorAuth)
            .send({ status: 'NO_SHOW' })
            .expect(409);

        pass('Premature no-show rejected');

        // Test 23

        const cancelled = await request(app)
            .patch(`${api}/${appointmentId}/status`)
            .set('Authorization', patientAuth)
            .send({ status: 'CANCELLED' })
            .expect(200);

        assert.equal(
            cancelled.body.data.status,
            'CANCELLED'
        );

        pass('Patient can cancel own future booking');


        await expectNotifications(
            'APPOINTMENT',
            appointmentId,
            'Appointment cancelled',
            [
                patients[0].user_id,
                doctor.user_id
            ]
        );

        pass('Cancellation notifications reach patient and doctor');
    

        // Test 24

        const cancelledInvoice =
            await prisma.invoice.findUnique({
                where: {
                    appointment_id: appointmentId
                }
            });

        assert.equal(cancelledInvoice, null);

        pass('Cancelled appointment has no invoice');

        // Test 25

        const rebooked = await book(
            adminAuth,
            {
                ...booking,
                patientId: patients[1].patient_id,
                startAt: at('11:00')
            }
        );

        assert.equal(rebooked.status, 201);

        pass('Cancelled slot can be booked again');

        // Test 26: Concurrent requests

        const concurrentBooking = {
            ...booking,
            startAt: at('13:00')
        };

        const results = await Promise.all([
            book(patientAuth, concurrentBooking),
            book(otherPatientAuth, concurrentBooking)
        ]);

        const statuses = results
            .map(result => result.status)
            .sort((a, b) => a - b);

        assert.deepEqual(statuses, [201, 409]);

        pass('Concurrent doctor double booking prevented');

        // Test 27

        const concurrentCount =
            await prisma.appointment.count({
                where: {
                    doctor_id: doctor.doctor_id,
                    start_at: new Date(at('13:00')),
                    status: 'CONFIRMED'
                }
            });

        assert.equal(concurrentCount, 1);

        pass('Only one concurrent booking persisted');

        // Create temporary appointment in progress window

        const now = new Date();

        const currentAppointment =
            await prisma.appointment.create({
                data: {
                    doctor_id: doctor.doctor_id,
                    patient_id: patients[0].patient_id,
                    service_id: service.service_id,

                    start_at: new Date(
                        now.getTime() - 60000
                    ),

                    end_at: new Date(
                        now.getTime() + 3600000
                    ),

                    status: 'CONFIRMED',
                    booked_price: service.price
                }
            });

        const currentId =
            currentAppointment.appointment_id;

        appointmentIds.push(currentId);

        // Test 28

        const started = await request(app)
            .patch(`${api}/${currentId}/status`)
            .set('Authorization', doctorAuth)
            .send({ status: 'IN_PROGRESS' })
            .expect(200);

        assert.equal(
            started.body.data.status,
            'IN_PROGRESS'
        );

        pass('Doctor starts appointment');


        await expectNotifications(
            'APPOINTMENT',
            currentId,
            'Appointment started',
            [patients[0].user_id]
        );

        pass('Start notification reaches patient');
    

        // Test 29

        const completed = await request(app)
            .patch(`${api}/${currentId}/status`)
            .set('Authorization', doctorAuth)
            .send({ status: 'COMPLETED' })
            .expect(200);

        assert.equal(
            completed.body.data.status,
            'COMPLETED'
        );

        pass('Doctor completes appointment');


        await expectNotifications(
            'APPOINTMENT',
            currentId,
            'Appointment completed',
            [patients[0].user_id]
        );

        pass('Completion notification reaches patient');
    

        // Test 30

        const invoice =
            await prisma.invoice.findUnique({
                where: {
                    appointment_id: currentId
                }
            });

        assert.ok(invoice);

        assert.equal(
            Number(invoice.total_amount),
            Number(service.price)
        );

        assert.equal(
            Number(invoice.final_amount),
            Number(service.price)
        );

        assert.equal(
            Number(invoice.discount),
            0
        );

        assert.equal(
            invoice.payment_status,
            'UNPAID'
        );

        pass('Invoice automatically created');


        await expectNotifications(
            'INVOICE',
            invoice.invoice_id,
            'New invoice',
            [patients[0].user_id]
        );

        pass('Invoice creation notification reaches patient');
    

        // Test 31

        await request(app)
            .patch(`${api}/${currentId}/status`)
            .set('Authorization', doctorAuth)
            .send({ status: 'COMPLETED' })
            .expect(409);

        const invoiceCount =
            await prisma.invoice.count({
                where: {
                    appointment_id: currentId
                }
            });

        assert.equal(invoiceCount, 1);

        pass('Duplicate invoice prevented');


        await expectNotifications(
            'INVOICE',
            invoice.invoice_id,
            'New invoice',
            [patients[0].user_id]
        );

        await expectNotifications(
            'APPOINTMENT',
            currentId,
            'Appointment completed',
            [patients[0].user_id]
        );

        pass('Rejected completion does not duplicate notifications');
    

        // Test 32

        await request(app)
            .get(`${api}/abc`)
            .set('Authorization', adminAuth)
            .expect(400);

        pass('Invalid appointment ID rejected');

    } finally {

        if (prisma) {

            try {

                const testInvoices =
                    await prisma.invoice.findMany({
                        where: {
                            appointment_id: {
                                in: appointmentIds
                            }
                        },
                        select: {
                            invoice_id: true
                        }
                    });

                if (mongoose.connection.readyState === 1) {
                    await Notification.deleteMany({
                        $or: [
                            {
                                type: 'APPOINTMENT',
                                referenceId: {
                                    $in: appointmentIds
                                }
                            },
                            {
                                type: 'INVOICE',
                                referenceId: {
                                    $in: testInvoices.map(
                                        item => item.invoice_id
                                    )
                                }
                            }
                        ]
                    });
                }

                await prisma.$transaction([
                    prisma.invoice.deleteMany({
                        where: {
                            appointment_id: {
                                in: appointmentIds
                            }
                        }
                    }),

                    prisma.appointment.deleteMany({
                        where: {
                            appointment_id: {
                                in: appointmentIds
                            }
                        }
                    }),

                    prisma.doctorSchedule.deleteMany({
                        where: {
                            schedule_id: {
                                in: scheduleIds
                            }
                        }
                    })
                ]);

                console.log(
                    'Test appointments, invoices and schedules cleaned up'
                );

            } finally {

                try {
                    await prisma.$disconnect();
                } finally {
                    await mongoose.disconnect();
                }
            }
        }
    }

    assert.equal(passed, 43);

    console.log(
        '\nAll 43 appointment API tests passed'
    );
}

main().catch(error => {

    console.error('Test failed:', error);

    process.exitCode = 1;
});
