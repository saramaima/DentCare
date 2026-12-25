
require('dotenv').config();

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const express = require('express');
const request = require('supertest');

const getPrisma =
    require('../src/config/prisma.config');

const UserRepository =
    require('../src/repositories/user.repository');

const PatientRepository =
    require('../src/repositories/patient.repository');

const AuthService =
    require('../src/services/auth.service');

const PatientService =
    require('../src/services/patient.service');

const PatientController =
    require('../src/controllers/patient.controller');

const createPatientRouter =
    require('../src/routes/patient.routes');

const createActiveAccountMiddleware =
    require('../src/middleware/activeAccount.middleware');

const errorHandler =
    require('../src/middleware/error.middleware');

const { generateToken } =
    require('../src/utils/jwt.utils');

const { comparePassword } =
    require('../src/utils/password.utils');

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

    const email =
        `patient-test-${uniqueId}@dentcare.example`;

    const password = 'PatientTest2026!';

    const pass = message => {
        passed++;
        console.log(`PASS: ${message}`);
    };

    try {

        prisma = await getPrisma();
        await prisma.$connect();

        await prisma.$queryRaw`SELECT 1`;

        console.log('PASS: SQL connection');

        const userRepository =
            new UserRepository(prisma);

        const patientRepository =
            new PatientRepository(prisma);

        // Test-only MongoDB replacement
        const preferenceCalls = [];

        const userPreferenceRepository = {

            async ensureForUser(userId) {
                preferenceCalls.push(userId);
            }
        };

        // Only registration is used in this test
        const authService = new AuthService(
            userRepository,
            userPreferenceRepository,
            null,
            null,
            null
        );

        const patientService = new PatientService(
            patientRepository,
            authService
        );

        const patientController =
            new PatientController(patientService);

        const activeAccount =
            createActiveAccountMiddleware(
                userRepository
            );

        const app = express();

        app.use(express.json());

        app.use(
            '/api/patients',
            createPatientRouter(
                patientController,
                activeAccount
            )
        );

        app.use(errorHandler);

        const admin = await prisma.user.findFirst({
            where: {
                role: 'ADMIN',
                is_active: true
            }
        });

        const existingPatient =
            await prisma.patient.findFirst({
                where: {
                    user: {
                        is_active: true
                    }
                }
            });

        const doctor = await prisma.doctor.findFirst({
            where: {
                user: {
                    is_active: true
                }
            }
        });

        assert.ok(admin);
        assert.ok(existingPatient);
        assert.ok(doctor);

        const authHeader = (userId, role) =>
            `Bearer ${generateToken({ tokenVersion: 0,
                userId,
                role
            })}`;

        const adminAuth =
            authHeader(admin.user_id, 'ADMIN');

        const otherPatientAuth =
            authHeader(
                existingPatient.user_id,
                'PATIENT'
            );

        const doctorAuth =
            authHeader(doctor.user_id, 'DOCTOR');

        const patientData = {
            fullName: 'Test Patient',
            email,
            password,
            phone: '0591234567',
            dateOfBirth: '2000-05-15',
            gender: 'FEMALE',
            address: 'Test Address'
        };

        // Test 1
        await request(app)
            .get('/api/patients')
            .expect(401);

        pass('Authentication required');

        // Test 2
        await request(app)
            .get('/api/patients')
            .set('Authorization', otherPatientAuth)
            .expect(403);

        pass('Patient cannot list patients');

        // Test 3
        await request(app)
            .post('/api/patients')
            .set('Authorization', doctorAuth)
            .send(patientData)
            .expect(403);

        pass('Doctor cannot create patient');

        // Test 4
        await request(app)
            .post('/api/patients')
            .set('Authorization', adminAuth)
            .send({})
            .expect(400);

        pass('Patient input validation');

        // Test 5
        const created = await request(app)
            .post('/api/patients')
            .set('Authorization', adminAuth)
            .send(patientData)
            .expect(201);

        const user = created.body.data.user;
        const userId = user.user_id;

        assert.equal(user.role, 'PATIENT');

        const patient =
            await prisma.patient.findUnique({
                where: { user_id: userId }
            });

        assert.ok(patient);

        const patientId = patient.patient_id;

        assert.deepEqual(
            preferenceCalls,
            [userId]
        );

        pass('Patient created successfully');

        // Test 6
        const savedUser =
            await prisma.user.findUnique({
                where: { user_id: userId }
            });

        assert.notEqual(
            savedUser.password_hash,
            password
        );

        assert.equal(
            await comparePassword(
                password,
                savedUser.password_hash
            ),
            true
        );

        assert.equal(
            user.password_hash,
            undefined
        );

        pass('Patient password protected');

        // Test 7
        await request(app)
            .post('/api/patients')
            .set('Authorization', adminAuth)
            .send(patientData)
            .expect(409);

        pass('Duplicate email rejected');

        // Test 8
        const list = await request(app)
            .get('/api/patients')
            .query({
                search: email,
                page: 1,
                limit: 5
            })
            .set('Authorization', adminAuth)
            .expect(200);

        assert.equal(list.body.data.length, 1);
        assert.equal(list.body.pagination.total, 1);

        pass('Search and pagination');

        // Test 9
        const details = await request(app)
            .get(`/api/patients/${patientId}`)
            .set('Authorization', adminAuth)
            .expect(200);

        assert.equal(
            details.body.data.patient_id,
            patientId
        );

        pass('Admin can view patient details');

        // Test 10
        await request(app)
            .get(`/api/patients/${patientId}`)
            .set('Authorization', doctorAuth)
            .expect(404);

        pass('Doctor cannot view unrelated patient');

        // Test 11
        const updated = await request(app)
            .patch(`/api/patients/${patientId}`)
            .set('Authorization', adminAuth)
            .send({
                fullName: 'Updated Test Patient',
                gender: 'MALE'
            })
            .expect(200);

        assert.equal(
            updated.body.data.user.full_name,
            'Updated Test Patient'
        );

        assert.equal(
            updated.body.data.gender,
            'MALE'
        );

        pass('Admin can update patient');

        // Test 12
        const patientAuth =
            authHeader(userId, 'PATIENT');

        const profile = await request(app)
            .get('/api/patients/me')
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            profile.body.data.patient_id,
            patientId
        );

        pass('Patient can view own profile');

        // Test 13
        const updatedProfile = await request(app)
            .patch('/api/patients/me')
            .set('Authorization', patientAuth)
            .send({
                address: 'Updated Address'
            })
            .expect(200);

        assert.equal(
            updatedProfile.body.data.address,
            'Updated Address'
        );

        pass('Patient can update own profile');

        // Test 14
        await request(app)
            .patch('/api/patients/me')
            .set('Authorization', patientAuth)
            .send({
                role: 'ADMIN'
            })
            .expect(400);

        pass('Role modification rejected');

        // Test 15
        await request(app)
            .patch('/api/patients/me')
            .set('Authorization', patientAuth)
            .send({
                dateOfBirth: '1990-01-01'
            })
            .expect(400);

        pass('Restricted profile fields rejected');

        // Test 16
        await request(app)
            .get(`/api/patients/${existingPatient.patient_id}`)
            .set('Authorization', patientAuth)
            .expect(403);

        pass('Patient cannot access another patient');

        // Test 17
        await request(app)
            .patch(`/api/patients/${patientId}`)
            .set('Authorization', adminAuth)
            .send({
                dateOfBirth: '2000-02-30'
            })
            .expect(400);

        pass('Invalid birth date rejected');

        // Test 18
        const deactivated = await request(app)
            .patch(`/api/patients/${patientId}/status`)
            .set('Authorization', adminAuth)
            .send({ isActive: false })
            .expect(200);

        assert.equal(
            deactivated.body.data.user.is_active,
            false
        );

        pass('Patient deactivated');

        // Test 19
        await request(app)
            .get('/api/patients/me')
            .set('Authorization', patientAuth)
            .expect(401);

        pass('Inactive patient token rejected');

        // Test 20
        const activated = await request(app)
            .patch(`/api/patients/${patientId}/status`)
            .set('Authorization', adminAuth)
            .send({ isActive: true })
            .expect(200);

        assert.equal(
            activated.body.data.user.is_active,
            true
        );

        pass('Patient activated');

        // Verify token version after reactivation

        const reactivatedPatient =
            await prisma.user.findUnique({
                where: { user_id: userId }
            });

        assert.equal(
            reactivatedPatient.token_version,
            savedUser.token_version + 2
        );

        pass('Patient token version incremented');

        // Old token must remain invalid

        await request(app)
            .get('/api/patients/me')
            .set('Authorization', patientAuth)
            .expect(401);

        pass('Old patient JWT rejected after reactivation');

        // Fresh token must work

        const freshPatientToken = generateToken({
            userId,
            role: 'PATIENT',
            tokenVersion: reactivatedPatient.token_version
        });

        await request(app)
            .get('/api/patients/me')
            .set(
                'Authorization',
                'Bearer ' + freshPatientToken
            )
            .expect(200);

        pass('Fresh patient JWT accepted');


        // Test 21
        const filtered = await request(app)
            .get('/api/patients')
            .query({
                gender: 'MALE',
                search: email
            })
            .set('Authorization', adminAuth)
            .expect(200);

        assert.equal(filtered.body.data.length, 1);
        assert.equal(filtered.body.data[0].gender, 'MALE');

        pass('Gender filter');

        // Test 22
        const sorted = await request(app)
            .get('/api/patients')
            .query({
                sortBy: 'dateOfBirth',
                sortOrder: 'asc',
                limit: 100
            })
            .set('Authorization', adminAuth)
            .expect(200);

        const dates = sorted.body.data.map(
            item => new Date(item.date_of_birth).getTime()
        );

        for (let i = 1; i < dates.length; i++) {
            assert.ok(dates[i - 1] <= dates[i]);
        }

        pass('Birth date sorting');

        const dentalService =
            await prisma.service.findFirst({
                where: {
                    is_active: true
                }
            });

        assert.ok(dentalService);

        const startAt =
            new Date(Date.now() + 86400000);

        const endAt = new Date(
            startAt.getTime() +
            dentalService.duration_minutes * 60000
        );

        const appointment =
            await prisma.appointment.create({
                data: {
                    patient_id: patientId,
                    doctor_id: doctor.doctor_id,
                    service_id: dentalService.service_id,
                    start_at: startAt,
                    end_at: endAt,
                    status: 'CONFIRMED',
                    booked_price: dentalService.price
                }
            });

        try {

            // Test 23
            const doctorPatient =
                await request(app)
                    .get(`/api/patients/${patientId}`)
                    .set('Authorization', doctorAuth)
                    .expect(200);

            assert.equal(
                doctorPatient.body.data.patient_id,
                patientId
            );

            assert.equal(
                doctorPatient.body.data.user.email,
                undefined
            );

            assert.equal(
                doctorPatient.body.data.address,
                undefined
            );

            pass('Doctor can view assigned patient safely');

            // Test 24
            const doctorList =
                await request(app)
                    .get('/api/patients')
                    .query({
                        search: 'Updated Test Patient'
                    })
                    .set('Authorization', doctorAuth)
                    .expect(200);

            assert.ok(
                doctorList.body.data.some(
                    item => item.patient_id === patientId
                )
            );

            pass('Doctor can list assigned patients');

            // Test 25
            await request(app)
                .patch(`/api/patients/${patientId}/status`)
                .set('Authorization', adminAuth)
                .send({ isActive: false })
                .expect(409);

            const currentUser =
                await prisma.user.findUnique({
                    where: { user_id: userId }
                });

            assert.equal(currentUser.is_active, true);

            pass('Patient with active appointment cannot be deactivated');

        } finally {

            await prisma.appointment.delete({
                where: {
                    appointment_id:
                        appointment.appointment_id
                }
            });
        }

        // Test 26
        await request(app)
            .get('/api/patients/abc')
            .set('Authorization', adminAuth)
            .expect(400);

        pass('Invalid patient ID rejected');

    } catch (error) {

        testError = error;

    } finally {

        if (prisma) {

            try {

                const testUser =
                    await prisma.user.findUnique({
                        where: { email }
                    });

                if (testUser) {

                    await prisma.$transaction([

                        prisma.patient.deleteMany({
                            where: {
                                user_id: testUser.user_id
                            }
                        }),

                        prisma.user.deleteMany({
                            where: {
                                user_id: testUser.user_id,
                                email
                            }
                        })
                    ]);

                    console.log(
                        'Test patient cleaned up'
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

    assert.equal(passed, 29);

    console.log(
        '\nAll 29 patient API tests passed'
    );
};

main().catch(error => {

    console.error('Test failed:', error.message);

    process.exitCode = 1;
});
