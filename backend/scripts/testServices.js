
require('dotenv').config();

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');

const getPrisma =
    require('../src/config/prisma.config');

const createApp = require('../app');

const { generateToken } =
    require('../src/utils/jwt.utils');

const main = async () => {

    if (process.env.NODE_ENV !== 'development') {
        throw new Error(
            'Tests allowed only in development'
        );
    }

    let prisma;
    let testError;
    let passed = 0;

    const uniqueId = crypto.randomUUID();

    const serviceName =
        `Test Service ${uniqueId}`;

    const updatedName =
        `Updated Service ${uniqueId}`;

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
                user: {
                    is_active: true
                }
            }
        });

        const doctors = await prisma.doctor.findMany({
            where: {
                user: {
                    is_active: true
                }
            },
            take: 2,
            orderBy: {
                doctor_id: 'asc'
            }
        });

        assert.ok(admin);
        assert.ok(patient);
        assert.ok(doctors.length >= 2);

        const authHeader = (userId, role) =>
            `Bearer ${generateToken({ tokenVersion: 0,
                userId,
                role
            })}`;

        const adminAuth =
            authHeader(admin.user_id, 'ADMIN');

        const patientAuth =
            authHeader(patient.user_id, 'PATIENT');

        const doctorAuth =
            authHeader(doctors[0].user_id, 'DOCTOR');

        const serviceData = {
            name: serviceName,
            description: 'Temporary test service',
            price: 125.50,
            durationMinutes: 30
        };

        // Test 1
        await request(app)
            .get('/api/health')
            .expect(200);

        pass('Main application health route');

        // Test 2
        await request(app)
            .get('/api/services')
            .expect(401);

        pass('Authentication required');

        // Test 3
        await request(app)
            .post('/api/services')
            .set('Authorization', patientAuth)
            .send(serviceData)
            .expect(403);

        pass('Patient cannot create service');

        // Test 4
        await request(app)
            .post('/api/services')
            .set('Authorization', doctorAuth)
            .send(serviceData)
            .expect(403);

        pass('Doctor cannot create service');

        // Test 5
        await request(app)
            .post('/api/services')
            .set('Authorization', adminAuth)
            .send({
                ...serviceData,
                price: -50
            })
            .expect(400);

        pass('Negative price rejected');

        // Test 6
        await request(app)
            .post('/api/services')
            .set('Authorization', adminAuth)
            .send({
                ...serviceData,
                durationMinutes: 0
            })
            .expect(400);

        pass('Invalid duration rejected');

        // Test 7
        const created = await request(app)
            .post('/api/services')
            .set('Authorization', adminAuth)
            .send(serviceData)
            .expect(201);

        const serviceId =
            created.body.data.service_id;

        assert.ok(serviceId);

        assert.equal(
            Number(created.body.data.price),
            125.50
        );

        assert.equal(
            created.body.data.is_active,
            true
        );

        pass('Service created');

        // Test 8
        await request(app)
            .post('/api/services')
            .set('Authorization', adminAuth)
            .send(serviceData)
            .expect(409);

        pass('Duplicate service name rejected');

        // Test 9
        const details = await request(app)
            .get(`/api/services/${serviceId}`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            details.body.data.service_id,
            serviceId
        );

        pass('Patient can view active service');

        // Test 10
        const list = await request(app)
            .get('/api/services')
            .query({
                search: serviceName,
                page: 1,
                limit: 5
            })
            .set('Authorization', adminAuth)
            .expect(200);

        assert.equal(list.body.data.length, 1);
        assert.equal(list.body.pagination.total, 1);

        pass('Search and pagination');

        // Test 11
        const updated = await request(app)
            .patch(`/api/services/${serviceId}`)
            .set('Authorization', adminAuth)
            .send({
                name: updatedName,
                price: 150,
                durationMinutes: 45
            })
            .expect(200);

        assert.equal(
            updated.body.data.name,
            updatedName
        );

        assert.equal(
            Number(updated.body.data.price),
            150
        );

        assert.equal(
            updated.body.data.duration_minutes,
            45
        );

        pass('Service updated');

        // Test 12
        await request(app)
            .patch(`/api/services/${serviceId}`)
            .set('Authorization', doctorAuth)
            .send({ price: 1 })
            .expect(403);

        pass('Doctor cannot change service price');

        // Test 13
        await request(app)
            .patch(`/api/services/${serviceId}`)
            .set('Authorization', adminAuth)
            .send({ price: 15.123 })
            .expect(400);

        pass('Invalid decimal price rejected');

        // Test 14
        const filtered = await request(app)
            .get('/api/services')
            .query({
                search: updatedName,
                minPrice: 100,
                maxPrice: 200
            })
            .set('Authorization', adminAuth)
            .expect(200);

        assert.equal(filtered.body.data.length, 1);

        pass('Price range filter');

        // Test 15
        await request(app)
            .get('/api/services')
            .query({
                minPrice: 200,
                maxPrice: 100
            })
            .set('Authorization', adminAuth)
            .expect(400);

        pass('Invalid price range rejected');

        // Test 16
        const sorted = await request(app)
            .get('/api/services')
            .query({
                sortBy: 'price',
                sortOrder: 'desc',
                limit: 100
            })
            .set('Authorization', adminAuth)
            .expect(200);

        const prices = sorted.body.data.map(
            item => Number(item.price)
        );

        for (let i = 1; i < prices.length; i++) {
            assert.ok(prices[i - 1] >= prices[i]);
        }

        pass('Price sorting');

        // Test 17
        const doctorIds = doctors.map(
            doctor => doctor.doctor_id
        );

        const assigned = await request(app)
            .put(`/api/services/${serviceId}/doctors`)
            .set('Authorization', adminAuth)
            .send({ doctorIds })
            .expect(200);

        assert.equal(
            assigned.body.data.addedCount,
            2
        );

        pass('Doctors assigned to service');

        // Test 18
        const assignedDoctors = await request(app)
            .get(`/api/services/${serviceId}/doctors`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            assignedDoctors.body.data.length,
            2
        );

        pass('Patient can view service doctors');

        // Test 19
        await request(app)
            .put(`/api/services/${serviceId}/doctors`)
            .set('Authorization', adminAuth)
            .send({
                doctorIds: [
                    doctorIds[0],
                    doctorIds[0]
                ]
            })
            .expect(400);

        pass('Duplicate doctor IDs rejected');

        // Test 20
        const missingDoctorId = 2147483647;

        assert.equal(
            await prisma.doctor.findUnique({
                where: {
                    doctor_id: missingDoctorId
                }
            }),
            null
        );

        await request(app)
            .put(`/api/services/${serviceId}/doctors`)
            .set('Authorization', adminAuth)
            .send({
                doctorIds: [missingDoctorId]
            })
            .expect(400);

        const unchangedRelations =
            await prisma.doctorService.count({
                where: {
                    service_id: serviceId
                }
            });

        assert.equal(unchangedRelations, 2);

        pass('Invalid doctor assignment rejected atomically');

        // Test 21
        await request(app)
            .put(`/api/services/${serviceId}/doctors`)
            .set('Authorization', doctorAuth)
            .send({ doctorIds: [] })
            .expect(403);

        pass('Doctor cannot modify service assignments');

        // Test 22
        const deactivated = await request(app)
            .patch(`/api/services/${serviceId}/status`)
            .set('Authorization', adminAuth)
            .send({ isActive: false })
            .expect(200);

        assert.equal(
            deactivated.body.data.is_active,
            false
        );

        pass('Service deactivated');

        // Test 23
        await request(app)
            .get(`/api/services/${serviceId}`)
            .set('Authorization', patientAuth)
            .expect(404);

        pass('Inactive service hidden from patient');

        // Test 24
        const inactiveList = await request(app)
            .get('/api/services')
            .query({
                search: updatedName,
                isActive: 'false'
            })
            .set('Authorization', adminAuth)
            .expect(200);

        assert.equal(
            inactiveList.body.data.length,
            1
        );

        pass('Admin can filter inactive services');

        // Test 25
        await request(app)
            .patch(`/api/services/${serviceId}/status`)
            .set('Authorization', adminAuth)
            .send({ isActive: true })
            .expect(200);

        pass('Service activated');

        // Temporary appointment
        const startAt =
            new Date(Date.now() + 86400000);

        const endAt = new Date(
            startAt.getTime() + 45 * 60000
        );

        const appointment =
            await prisma.appointment.create({
                data: {
                    patient_id: patient.patient_id,
                    doctor_id: doctorIds[0],
                    service_id: serviceId,
                    start_at: startAt,
                    end_at: endAt,
                    status: 'CONFIRMED',
                    booked_price: 150
                }
            });

        try {

            // Test 26
            await request(app)
                .patch(`/api/services/${serviceId}/status`)
                .set('Authorization', adminAuth)
                .send({ isActive: false })
                .expect(409);

            const activeService =
                await prisma.service.findUnique({
                    where: {
                        service_id: serviceId
                    }
                });

            assert.equal(
                activeService.is_active,
                true
            );

            pass('Service with active appointment cannot be deactivated');

            // Test 27
            await request(app)
                .put(`/api/services/${serviceId}/doctors`)
                .set('Authorization', adminAuth)
                .send({
                    doctorIds: [doctorIds[1]]
                })
                .expect(409);

            const relation =
                await prisma.doctorService.findUnique({
                    where: {
                        doctor_id_service_id: {
                            doctor_id: doctorIds[0],
                            service_id: serviceId
                        }
                    }
                });

            assert.ok(relation);

            pass('Doctor with active appointment cannot be removed');

            // Test 28
            await request(app)
                .patch(`/api/services/${serviceId}`)
                .set('Authorization', adminAuth)
                .send({
                    price: 200,
                    durationMinutes: 60
                })
                .expect(200);

            const savedAppointment =
                await prisma.appointment.findUnique({
                    where: {
                        appointment_id:
                            appointment.appointment_id
                    }
                });

            assert.equal(
                Number(savedAppointment.booked_price),
                150
            );

            assert.equal(
                savedAppointment.end_at.getTime() -
                savedAppointment.start_at.getTime(),
                45 * 60000
            );

            pass('Existing appointment price and duration preserved');

        } finally {

            await prisma.appointment.delete({
                where: {
                    appointment_id:
                        appointment.appointment_id
                }
            });
        }

        // Test 29
        const removed = await request(app)
            .put(`/api/services/${serviceId}/doctors`)
            .set('Authorization', adminAuth)
            .send({
                doctorIds: [doctorIds[1]]
            })
            .expect(200);

        assert.equal(
            removed.body.data.removedCount,
            1
        );

        pass('Doctor removed when no active appointment exists');

        // Test 30
        await request(app)
            .get('/api/services/abc')
            .set('Authorization', adminAuth)
            .expect(400);

        pass('Invalid service ID rejected');

        // Test 31
        await request(app)
            .get('/api/doctors')
            .set('Authorization', adminAuth)
            .expect(200);

        pass('Doctors route mounted in main application');

        // Test 32
        await request(app)
            .get('/api/patients')
            .set('Authorization', adminAuth)
            .expect(200);

        pass('Patients route mounted in main application');

    } catch (error) {

        testError = error;

    } finally {

        if (prisma) {

            try {

                const testServices =
                    await prisma.service.findMany({
                        where: {
                            name: {
                                in: [
                                    serviceName,
                                    updatedName
                                ]
                            }
                        }
                    });

                const ids = testServices.map(
                    service => service.service_id
                );

                if (ids.length > 0) {

                    await prisma.$transaction([

                        prisma.appointment.deleteMany({
                            where: {
                                service_id: { in: ids }
                            }
                        }),

                        prisma.doctorService.deleteMany({
                            where: {
                                service_id: { in: ids }
                            }
                        }),

                        prisma.service.deleteMany({
                            where: {
                                service_id: { in: ids }
                            }
                        })
                    ]);

                    console.log(
                        'Test service cleaned up'
                    );
                }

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

    assert.equal(passed, 32);

    console.log(
        '\nAll 32 service and application tests passed'
    );
};

main().catch(error => {

    console.error('Test failed:', error.message);

    process.exitCode = 1;
});
