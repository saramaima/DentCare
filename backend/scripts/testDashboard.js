
require('dotenv').config();

const assert = require('node:assert/strict');
const request = require('supertest');
const { DateTime } = require('luxon');

const getPrisma =
    require('../src/config/prisma.config');

const createApp = require('../app');

const { generateToken } =
    require('../src/utils/jwt.utils');

const { CLINIC_TIME_ZONE } =
    require('../src/utils/dateTime.utils');

async function main() {

    if (process.env.NODE_ENV !== 'development') {
        throw new Error(
            'Tests allowed only in development'
        );
    }

    let prisma;
    let passed = 0;

    const pass = message => {
        passed++;
        console.log(`PASS ${passed}: ${message}`);
    };

    try {

        prisma = await getPrisma();
        await prisma.$connect();

        const app = createApp({ prisma });

        const admin = await prisma.user.findFirst({
            where: {
                role: 'ADMIN',
                is_active: true
            }
        });

        const doctor = await prisma.doctor.findFirst({
            where: {
                user: { is_active: true }
            }
        });

        const patient = await prisma.patient.findFirst({
            where: {
                user: { is_active: true }
            }
        });

        assert.ok(admin);
        assert.ok(doctor);
        assert.ok(patient);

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
            patient.user_id,
            'PATIENT'
        );

        const api = '/api/dashboard';

        const get = (path, token) =>
            request(app)
                .get(path)
                .set('Authorization', token);

        // Test 1

        await request(app)
            .get(api)
            .expect(401);

        pass('Authentication required');

        // Test 2

        const adminResponse =
            await get(api, adminAuth)
                .expect(200);

        const adminData =
            adminResponse.body.data;

        assert.equal(adminData.role, 'ADMIN');

        pass('Admin dashboard accessible');

        // Test 3

        const totalPatients =
            await prisma.patient.count({
                where: {
                    user: { is_active: true }
                }
            });

        assert.equal(
            adminData.summary.totalPatients,
            totalPatients
        );

        pass('Real patient count');

        // Test 4

        const totalDoctors =
            await prisma.doctor.count({
                where: {
                    user: { is_active: true }
                }
            });

        assert.equal(
            adminData.summary.totalDoctors,
            totalDoctors
        );

        pass('Real doctor count');

        // Test 5

        const activeServices =
            await prisma.service.count({
                where: {
                    is_active: true
                }
            });

        assert.equal(
            adminData.summary.activeServices,
            activeServices
        );

        pass('Real active service count');

        // Test 6

        const totalAppointments =
            await prisma.appointment.count();

        assert.equal(
            adminData.summary.totalAppointments,
            totalAppointments
        );

        pass('Real appointment count');

        // Test 7

        const statuses = [
            'CONFIRMED',
            'IN_PROGRESS',
            'COMPLETED',
            'CANCELLED',
            'NO_SHOW'
        ];

        for (const status of statuses) {

            const count =
                await prisma.appointment.count({
                    where: { status }
                });

            assert.equal(
                adminData.appointmentsByStatus[status],
                count
            );
        }

        pass('Appointment status statistics');

        // Test 8

        const paid =
            await prisma.invoice.aggregate({
                where: {
                    payment_status: 'PAID'
                },
                _sum: {
                    final_amount: true
                },
                _count: {
                    _all: true
                }
            });

        assert.equal(
            adminData.financial.paidAmount,
            paid._sum.final_amount?.toFixed(2)
                || '0.00'
        );

        assert.equal(
            adminData.financial.paidInvoices,
            paid._count._all
        );

        pass('Collected revenue calculated correctly');

        // Test 9

        const unpaid =
            await prisma.invoice.aggregate({
                where: {
                    payment_status: 'UNPAID'
                },
                _sum: {
                    final_amount: true
                },
                _count: {
                    _all: true
                }
            });

        assert.equal(
            adminData.financial.unpaidAmount,
            unpaid._sum.final_amount?.toFixed(2)
                || '0.00'
        );

        assert.equal(
            adminData.financial.unpaidInvoices,
            unpaid._count._all
        );

        pass('Outstanding balance calculated correctly');

        // Test 10

        const today = DateTime.now()
            .setZone(CLINIC_TIME_ZONE)
            .startOf('day');

        const todayRange = {
            gte: today.toUTC().toJSDate(),

            lt: today.plus({ days: 1 })
                .toUTC()
                .toJSDate()
        };

        const todayAppointments =
            await prisma.appointment.count({
                where: {
                    start_at: todayRange,
                    status: {
                        not: 'CANCELLED'
                    }
                }
            });

        assert.equal(
            adminData.summary.todayAppointments,
            todayAppointments
        );

        pass('Today statistics use clinic timezone');

        // Test 11

        assert.ok(
            adminData.upcomingAppointments.length <= 5
        );

        for (
            const item of adminData.upcomingAppointments
        ) {
            assert.equal(item.status, 'CONFIRMED');
        }

        const upcomingTimes =
            adminData.upcomingAppointments.map(
                item => new Date(item.start_at).getTime()
            );

        assert.deepEqual(
            upcomingTimes,
            [...upcomingTimes].sort((a, b) => a - b)
        );

        pass('Upcoming appointments ordered correctly');

        // Test 12

        const doctorResponse =
            await get(api, doctorAuth)
                .expect(200);

        const doctorData =
            doctorResponse.body.data;

        assert.equal(doctorData.role, 'DOCTOR');

        pass('Doctor dashboard accessible');

        // Test 13

        const doctorAppointments =
            await prisma.appointment.count({
                where: {
                    doctor_id: doctor.doctor_id
                }
            });

        assert.equal(
            doctorData.summary.totalAppointments,
            doctorAppointments
        );

        assert.ok(
            doctorData.upcomingAppointments.every(
                item =>
                    item.doctor.doctor_id
                    === doctor.doctor_id
            )
        );

        pass('Doctor appointment ownership protected');

        // Test 14

        const doctorPatients =
            await prisma.patient.count({
                where: {
                    appointments: {
                        some: {
                            doctor_id: doctor.doctor_id
                        }
                    }
                }
            });

        assert.equal(
            doctorData.summary.totalPatients,
            doctorPatients
        );

        pass('Doctor patient count is accurate');

        // Test 15

        const schedules =
            await prisma.doctorSchedule.findMany({
                where: {
                    doctor_id: doctor.doctor_id,

                    work_date: new Date(
                        `${today.toISODate()}T00:00:00.000Z`
                    ),

                    is_available: true
                }
            });

        assert.deepEqual(
            doctorData.todaySchedules
                .map(item => item.schedule_id)
                .sort((a, b) => a - b),

            schedules
                .map(item => item.schedule_id)
                .sort((a, b) => a - b)
        );

        pass('Doctor sees only own daily schedules');

        // Test 16

        assert.equal(
            Object.hasOwn(doctorData, 'financial'),
            false
        );

        pass('Doctor cannot see financial statistics');

        // Test 17

        const patientResponse =
            await get(api, patientAuth)
                .expect(200);

        const patientData =
            patientResponse.body.data;

        assert.equal(patientData.role, 'PATIENT');

        pass('Patient dashboard accessible');

        // Test 18

        const patientAppointments =
            await prisma.appointment.count({
                where: {
                    patient_id: patient.patient_id
                }
            });

        assert.equal(
            patientData.summary.totalAppointments,
            patientAppointments
        );

        assert.ok(
            patientData.upcomingAppointments.every(
                item =>
                    item.patient.patient_id
                    === patient.patient_id
            )
        );

        pass('Patient appointment ownership protected');

        // Test 19

        for (const status of statuses) {

            const count =
                await prisma.appointment.count({
                    where: {
                        patient_id: patient.patient_id,
                        status
                    }
                });

            assert.equal(
                patientData.appointmentsByStatus[status],
                count
            );
        }

        pass('Patient status statistics are scoped');

        // Test 20

        const patientPaid =
            await prisma.invoice.aggregate({
                where: {
                    payment_status: 'PAID',

                    appointment: {
                        patient_id: patient.patient_id
                    }
                },

                _sum: {
                    final_amount: true
                }
            });

        const patientUnpaid =
            await prisma.invoice.aggregate({
                where: {
                    payment_status: 'UNPAID',

                    appointment: {
                        patient_id: patient.patient_id
                    }
                },

                _sum: {
                    final_amount: true
                }
            });

        assert.equal(
            patientData.financial.paidAmount,

            patientPaid._sum.final_amount
                ?.toFixed(2) || '0.00'
        );

        assert.equal(
            patientData.financial.unpaidAmount,

            patientUnpaid._sum.final_amount
                ?.toFixed(2) || '0.00'
        );

        pass('Patient financial ownership protected');

        // Test 21

        assert.deepEqual(
            patientData.nextAppointment,

            patientData.upcomingAppointments[0]
                || null
        );

        pass('Next appointment returned correctly');

        // Test 22

        await get(`${api}/reports`, doctorAuth)
            .expect(403);

        pass('Doctor cannot access admin reports');

        // Test 23

        await get(`${api}/reports`, patientAuth)
            .expect(403);

        pass('Patient cannot access admin reports');

        // Test 24

        const report =
            await get(`${api}/reports`, adminAuth)
                .expect(200);

        assert.ok(report.body.data.fromDate);
        assert.ok(report.body.data.toDate);

        pass('Default admin report works');

        // Test 25

        const fromDate =
            today.startOf('month').toISODate();

        const toDate =
            today.toISODate();

        const customReport =
            await get(`${api}/reports`, adminAuth)
                .query({
                    fromDate,
                    toDate
                })
                .expect(200);

        const reportData =
            customReport.body.data;

        assert.equal(reportData.fromDate, fromDate);
        assert.equal(reportData.toDate, toDate);

        pass('Custom report date range works');

        // Test 26

        const reportRange = {

            gte: today.startOf('month')
                .toUTC()
                .toJSDate(),

            lt: today.plus({ days: 1 })
                .toUTC()
                .toJSDate()
        };

        const reportAppointments =
            await prisma.appointment.count({
                where: {
                    start_at: reportRange
                }
            });

        assert.equal(
            reportData.totalAppointments,
            reportAppointments
        );

        pass('Report appointment date filtering');

        // Test 27

        const reportRevenue =
            await prisma.invoice.aggregate({
                where: {
                    payment_status: 'PAID',
                    paid_at: reportRange
                },

                _sum: {
                    final_amount: true
                },

                _count: {
                    _all: true
                }
            });

        assert.equal(
            reportData.collectedRevenue,

            reportRevenue._sum.final_amount
                ?.toFixed(2) || '0.00'
        );

        assert.equal(
            reportData.paidInvoices,
            reportRevenue._count._all
        );

        pass('Report revenue uses actual payment dates');

        // Test 28

        assert.ok(
            reportData.popularServices.length <= 5
        );

        for (const service of reportData.popularServices) {

            const count =
                await prisma.appointment.count({
                    where: {
                        service_id: service.serviceId,
                        status: 'COMPLETED',
                        start_at: reportRange
                    }
                });

            assert.equal(
                service.completedAppointments,
                count
            );
        }

        pass('Popular services statistics');

        // Test 29

        await get(`${api}/reports`, adminAuth)
            .query({
                fromDate: 'invalid'
            })
            .expect(400);

        pass('Invalid date format rejected');

        // Test 30

        await get(`${api}/reports`, adminAuth)
            .query({
                fromDate: '2026-02-30'
            })
            .expect(400);

        pass('Invalid calendar date rejected');

        // Test 31

        await get(`${api}/reports`, adminAuth)
            .query({
                fromDate: '2026-12-31',
                toDate: '2026-12-01'
            })
            .expect(400);

        pass('Reversed date range rejected');

        // Test 32

        await get(`${api}/reports`, adminAuth)
            .query({
                fromDate: '2020-01-01',
                toDate: '2026-12-31'
            })
            .expect(400);

        pass('Excessive report range rejected');

    } finally {

        if (prisma) {
            await prisma.$disconnect();
        }
    }

    assert.equal(passed, 32);

    console.log(
        '\nAll 32 dashboard API tests passed'
    );
}

main().catch(error => {

    console.error('Test failed:', error);

    process.exitCode = 1;
});
