
require('dotenv').config();

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const express = require('express');
const request = require('supertest');

const getPrisma =
    require('../src/config/prisma.config');

const DoctorRepository =
    require('../src/repositories/doctor.repository');

const UserRepository =
    require('../src/repositories/user.repository');

const DoctorService =
    require('../src/services/doctor.service');

const DoctorController =
    require('../src/controllers/doctor.controller');

const createDoctorRouter =
    require('../src/routes/doctor.routes');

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

    const uniqueId = crypto.randomUUID();

    const email =
        `doctor-test-${uniqueId}@dentcare.example`;

    const password = 'DoctorTest2026!';

    try {

        prisma = await getPrisma();
        await prisma.$connect();

        console.log('PASS: SQL connection');

        const doctorRepository =
            new DoctorRepository(prisma);

        const userRepository =
            new UserRepository(prisma);

        // Test-only replacement for MongoDB
        const preferenceCalls = [];

        const userPreferenceRepository = {
            async ensureForUser(userId) {
                preferenceCalls.push(userId);
            }
        };

        const doctorService = new DoctorService(
            doctorRepository,
            userRepository,
            userPreferenceRepository
        );

        const doctorController =
            new DoctorController(doctorService);

        const activeAccount =
            createActiveAccountMiddleware(
                userRepository
            );

        const app = express();

        app.use(express.json());

        app.use(
            '/api/doctors',
            createDoctorRouter(
                doctorController,
                activeAccount
            )
        );

        app.use(errorHandler);

        // Existing development accounts
        const admin = await prisma.user.findFirst({
            where: {
                role: 'ADMIN',
                is_active: true
            }
        });

        const patient = await prisma.user.findFirst({
            where: {
                role: 'PATIENT',
                is_active: true
            }
        });

        assert.ok(admin);
        assert.ok(patient);

        const adminToken = generateToken({ tokenVersion: admin.token_version,
            userId: admin.user_id,
            role: 'ADMIN'
        });

        const patientToken = generateToken({ tokenVersion: patient.token_version,
            userId: patient.user_id,
            role: 'PATIENT'
        });

        const adminAuth = `Bearer ${adminToken}`;
        const patientAuth = `Bearer ${patientToken}`;

        const doctorData = {
            fullName: 'Dr. Test Dentist',
            email,
            password,
            phone: '0591234567',
            specialization: 'Test Dentistry',
            licenseNumber: `TEST-${uniqueId}`,
            experienceYears: 5,
            bio: 'Temporary test doctor'
        };

        // Test 1: Authentication required
        await request(app)
            .get('/api/doctors')
            .expect(401);

        console.log('PASS: Authentication required');

        // Test 2: Patient cannot create doctor
        await request(app)
            .post('/api/doctors')
            .set('Authorization', patientAuth)
            .send(doctorData)
            .expect(403);

        console.log('PASS: Patient creation forbidden');

        // Test 3: Invalid data
        await request(app)
            .post('/api/doctors')
            .set('Authorization', adminAuth)
            .send({})
            .expect(400);

        console.log('PASS: Doctor input validation');

        // Test 4: Create doctor
        const created = await request(app)
            .post('/api/doctors')
            .set('Authorization', adminAuth)
            .send(doctorData)
            .expect(201);

        const doctor = created.body.data;
        const doctorId = doctor.doctor_id;
        const userId = doctor.user_id;

        assert.ok(doctorId);
        assert.equal(doctor.user.role, 'DOCTOR');

        assert.deepEqual(
            preferenceCalls,
            [userId]
        );

        console.log('PASS: Doctor created');

        // Test 5: Password hashing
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
            doctor.user.password_hash,
            undefined
        );

        console.log('PASS: Doctor password protected');

        // Test 6: Duplicate email
        await request(app)
            .post('/api/doctors')
            .set('Authorization', adminAuth)
            .send(doctorData)
            .expect(409);

        console.log('PASS: Duplicate email rejected');

        // Test 7: Search and pagination
        const list = await request(app)
            .get('/api/doctors')
            .query({
                search: email,
                page: 1,
                limit: 5
            })
            .set('Authorization', adminAuth)
            .expect(200);

        assert.equal(list.body.data.length, 1);
        assert.equal(list.body.pagination.total, 1);

        console.log('PASS: Search and pagination');

        // Test 8: Public doctor information
        const publicDoctor = await request(app)
            .get(`/api/doctors/${doctorId}`)
            .set('Authorization', patientAuth)
            .expect(200);

        assert.equal(
            publicDoctor.body.data.user.email,
            undefined
        );

        assert.equal(
            publicDoctor.body.data.license_number,
            undefined
        );

        console.log('PASS: Private fields protected');

        // Test 9: Update doctor
        const updated = await request(app)
            .patch(`/api/doctors/${doctorId}`)
            .set('Authorization', adminAuth)
            .send({
                fullName: 'Dr. Updated Dentist',
                experienceYears: 7
            })
            .expect(200);

        assert.equal(
            updated.body.data.experience_years,
            7
        );

        assert.equal(
            updated.body.data.user.full_name,
            'Dr. Updated Dentist'
        );

        console.log('PASS: Doctor updated');

        // Test 10: Invalid update
        await request(app)
            .patch(`/api/doctors/${doctorId}`)
            .set('Authorization', adminAuth)
            .send({
                experienceYears: -5
            })
            .expect(400);

        console.log('PASS: Invalid update rejected');

        // Test 11: Unauthorized update
        await request(app)
            .patch(`/api/doctors/${doctorId}`)
            .set('Authorization', patientAuth)
            .send({
                experienceYears: 10
            })
            .expect(403);

        console.log('PASS: Patient update forbidden');

        // Test 12: Doctor token
        const doctorToken = generateToken({ tokenVersion: savedUser.token_version,
            userId,
            role: 'DOCTOR'
        });

        const doctorAuth = `Bearer ${doctorToken}`;

        await request(app)
            .get('/api/doctors')
            .set('Authorization', doctorAuth)
            .expect(200);

        console.log('PASS: Active doctor authorized');

        // Test 13: Deactivate doctor
        const deactivated = await request(app)
            .patch(`/api/doctors/${doctorId}/status`)
            .set('Authorization', adminAuth)
            .send({ isActive: false })
            .expect(200);

        assert.equal(
            deactivated.body.data.user.is_active,
            false
        );

        console.log('PASS: Doctor deactivated');

        // Test 14: Old token rejected
        await request(app)
            .get('/api/doctors')
            .set('Authorization', doctorAuth)
            .expect(401);

        console.log('PASS: Inactive doctor token rejected');

        // Test 15: Hidden from patient
        await request(app)
            .get(`/api/doctors/${doctorId}`)
            .set('Authorization', patientAuth)
            .expect(404);

        console.log('PASS: Inactive doctor hidden');

        // Test 16: Activate doctor
        const activated = await request(app)
            .patch(`/api/doctors/${doctorId}/status`)
            .set('Authorization', adminAuth)
            .send({ isActive: true })
            .expect(200);

        assert.equal(
            activated.body.data.user.is_active,
            true
        );

        console.log('PASS: Doctor activated');

        const reactivatedUser =
            await prisma.user.findUnique({
                where: { user_id: userId }
            });

        assert.equal(
            reactivatedUser.token_version,
            savedUser.token_version + 2
        );

        console.log(
            'PASS: Doctor token version incremented'
        );

        await request(app)
            .get('/api/doctors')
            .set('Authorization', doctorAuth)
            .expect(401);

        console.log(
            'PASS: Old doctor JWT rejected after reactivation'
        );

        const freshDoctorToken = generateToken({
            userId,
            role: 'DOCTOR',
            tokenVersion: reactivatedUser.token_version
        });

        await request(app)
            .get('/api/doctors')
            .set(
                'Authorization',
                'Bearer ' + freshDoctorToken
            )
            .expect(200);

        console.log(
            'PASS: Fresh doctor JWT accepted'
        );

        // Test 17: Invalid doctor ID
        await request(app)
            .get('/api/doctors/abc')
            .set('Authorization', adminAuth)
            .expect(400);

        console.log('PASS: Invalid doctor ID rejected');

        
        
// Test 18: Duplicate license number
await request(app)
    .post('/api/doctors')
    .set('Authorization', adminAuth)
    .send({
        ...doctorData,
        email: `duplicate-${uniqueId}@dentcare.example`
    })
    .expect(409);

console.log('PASS: Duplicate license rejected');

// Test 19: Filter by specialization
const filtered = await request(app)
    .get('/api/doctors')
    .query({
        specialization: 'Test Dentistry'
    })
    .set('Authorization', adminAuth)
    .expect(200);

assert.ok(
    filtered.body.data.some(
        item => item.doctor_id === doctorId
    )
);

assert.ok(
    filtered.body.data.every(
        item => item.specialization === 'Test Dentistry'
    )
);

console.log('PASS: Specialization filter');

// Test 20: Sorting
const sorted = await request(app)
    .get('/api/doctors')
    .query({
        sortBy: 'experience',
        sortOrder: 'desc',
        limit: 100
    })
    .set('Authorization', adminAuth)
    .expect(200);

const years = sorted.body.data.map(
    item => item.experience_years
);

for (let i = 1; i < years.length; i++) {
    assert.ok(years[i - 1] >= years[i]);
}

console.log('PASS: Experience sorting');

// Test 21: Prevent deactivation with active appointment
const patientProfile =
    await prisma.patient.findFirst();

const dentalService =
    await prisma.service.findFirst({
        where: { is_active: true }
    });

assert.ok(patientProfile);
assert.ok(dentalService);

const startAt = new Date(
    Date.now() + 24 * 60 * 60 * 1000
);

const endAt = new Date(
    startAt.getTime() +
    dentalService.duration_minutes * 60000
);

const testAppointment =
    await prisma.appointment.create({
        data: {
            doctor_id: doctorId,
            patient_id: patientProfile.patient_id,
            service_id: dentalService.service_id,
            start_at: startAt,
            end_at: endAt,
            status: 'CONFIRMED',
            booked_price: dentalService.price
        }
    });

try {

    await request(app)
        .patch(`/api/doctors/${doctorId}/status`)
        .set('Authorization', adminAuth)
        .send({ isActive: false })
        .expect(409);

    const currentUser =
        await prisma.user.findUnique({
            where: { user_id: userId }
        });

    assert.equal(currentUser.is_active, true);

    console.log(
        'PASS: Doctor with active appointment cannot be deactivated'
    );

} finally {

    await prisma.appointment.delete({
        where: {
            appointment_id:
                testAppointment.appointment_id
        }
    });
}

console.log(
    '\nAll 24 doctor API tests passed'
);



    } finally {

        if (prisma) {

            try {

                const testUser =
                    await prisma.user.findUnique({
                        where: { email }
                    });

                if (testUser) {

                    await prisma.$transaction([
                        prisma.doctor.deleteMany({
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
                        'Test doctor cleaned up'
                    );
                }

            } finally {

                await prisma.$disconnect();
            }
        }
    }
};

main().catch(error => {
    console.error('Test failed:', error.message);
    process.exitCode = 1;
});
