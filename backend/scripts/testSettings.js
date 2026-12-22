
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

const {
    hashPassword,
    comparePassword
} = require('../src/utils/password.utils');

const {
    generateToken
} = require('../src/utils/jwt.utils');

const UserPreference = require(
    '../src/models/userPreference.model'
);

let prisma;
let app;
let passed = 0;

const testUsers = [];

const oldPassword = 'DentCareTest123!';
const newPassword = 'DentCareNew456!';

function pass(name) {

    passed++;

    console.log(`PASS: ${name}`);
}

async function createTestUser(role) {

    const user = await prisma.user.create({

        data: {

            full_name: `Settings Test ${role}`,

            email:
                `settings-${crypto.randomUUID()}@example.com`,

            password_hash:
                await hashPassword(oldPassword),

            phone: '0591234567',

            role,

            is_active: true
        }
    });

    testUsers.push(user.user_id);

    return {

        ...user,

        token: generateToken({ tokenVersion: user.token_version,

            userId: user.user_id,

            role: user.role
        })
    };
}

async function runTests() {

    try {

        prisma = await getPrisma();

        await connectMongoDB();

        await UserPreference.createIndexes();

        app = createApp({ prisma });

        const admin = await createTestUser('ADMIN');

        const doctor = await createTestUser('DOCTOR');

        const patient = await createTestUser('PATIENT');

        const base = '/api/settings';

        const api = request(app);

        // 1. Authentication required

        await api
            .get(`${base}/profile`)
            .expect(401);

        pass('Unauthenticated access rejected');

        // 2. Profile access for all roles

        for (const user of [
            admin,
            doctor,
            patient
        ]) {

            const response = await api

                .get(`${base}/profile`)

                .set(
                    'Authorization',
                    `Bearer ${user.token}`
                )

                .expect(200);

            assert.equal(
                response.body.data.user_id,
                user.user_id
            );

            assert.equal(
                response.body.data.role,
                user.role
            );

            assert.equal(
                response.body.data.password_hash,
                undefined
            );

            pass(`${user.role} can access own profile`);
        }

        // 5. Update profile

        await api

            .patch(`${base}/profile`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({

                fullName: 'Updated Test Patient',

                phone: '0599876543'
            })

            .expect(200);

        const updatedUser =
            await prisma.user.findUnique({

                where: {
                    user_id: patient.user_id
                }
            });

        assert.equal(
            updatedUser.full_name,
            'Updated Test Patient'
        );

        assert.equal(
            updatedUser.phone,
            '0599876543'
        );

        pass('Profile changes saved in MySQL');

        // 6. Invalid profile

        await api

            .patch(`${base}/profile`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({ fullName: 'A' })

            .expect(400);

        pass('Invalid profile rejected');

        // 7. Role modification protection

        await api

            .patch(`${base}/profile`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({ role: 'ADMIN' })

            .expect(400);

        pass('Role modification rejected');

        // 8. Email modification protection

        await api

            .patch(`${base}/profile`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({
                email: 'changed@example.com'
            })

            .expect(400);

        pass('Email modification rejected');

        // 9. Cross-user modification protection

        await api

            .patch(`${base}/profile`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({

                userId: admin.user_id,

                fullName: 'Unauthorized Update'
            })

            .expect(400);

        pass('Cross-user profile update rejected');

        // 10. Default preferences

        const defaults = await api

            .get(`${base}/preferences`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .expect(200);

        assert.deepEqual(

            defaults.body.data,

            {
                language: 'en',
                theme: 'light',
                emailReminders: true
            }
        );

        pass('Default preferences created');

        // 11. Update all preferences

        const preferences = await api

            .patch(`${base}/preferences`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({

                language: 'ar',

                theme: 'dark',

                emailReminders: false
            })

            .expect(200);

        assert.deepEqual(

            preferences.body.data,

            {
                language: 'ar',
                theme: 'dark',
                emailReminders: false
            }
        );

        pass('All three preferences updated');

        // 12. MongoDB persistence

        const stored =
            await UserPreference.findOne({

                userId: patient.user_id

            }).lean();

        assert.equal(stored.language, 'ar');

        assert.equal(stored.theme, 'dark');

        assert.equal(stored.emailReminders, false);

        pass('Preferences persisted in MongoDB');

        // 13. Partial preference update

        const partial = await api

            .patch(`${base}/preferences`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({ theme: 'system' })

            .expect(200);

        assert.deepEqual(

            partial.body.data,

            {
                language: 'ar',
                theme: 'system',
                emailReminders: false
            }
        );

        pass('Partial update preserves other preferences');

        // 14. Preferences isolation

        const adminPreferences = await api

            .get(`${base}/preferences`)

            .set(
                'Authorization',
                `Bearer ${admin.token}`
            )

            .expect(200);

        assert.deepEqual(

            adminPreferences.body.data,

            {
                language: 'en',
                theme: 'light',
                emailReminders: true
            }
        );

        pass('User preferences are isolated');

        // 15. Invalid language

        await api

            .patch(`${base}/preferences`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({ language: 'invalid' })

            .expect(400);

        pass('Invalid language rejected');

        // 16. Invalid theme

        await api

            .patch(`${base}/preferences`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({ theme: 'invalid' })

            .expect(400);

        pass('Invalid theme rejected');

        // 17. Invalid boolean

        await api

            .patch(`${base}/preferences`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({ emailReminders: 'false' })

            .expect(400);

        pass('Invalid reminder value rejected');

        // 18. Empty update

        await api

            .patch(`${base}/preferences`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({})

            .expect(400);

        pass('Empty preferences update rejected');

        // 19. Incorrect current password

        await api

            .patch(`${base}/password`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({

                currentPassword: 'Incorrect123!',

                newPassword,

                confirmPassword: newPassword
            })

            .expect(400);

        pass('Incorrect current password rejected');

        // 20. Weak password

        await api

            .patch(`${base}/password`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({

                currentPassword: oldPassword,

                newPassword: 'weak',

                confirmPassword: 'weak'
            })

            .expect(400);

        pass('Weak password rejected');

        // 21. Confirmation mismatch

        await api

            .patch(`${base}/password`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({

                currentPassword: oldPassword,

                newPassword,

                confirmPassword: 'Different123!'
            })

            .expect(400);

        pass('Password confirmation mismatch rejected');

        // 22. Same password

        await api

            .patch(`${base}/password`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({

                currentPassword: oldPassword,

                newPassword: oldPassword,

                confirmPassword: oldPassword
            })

            .expect(400);

        pass('Reusing current password rejected');

        // 23. Successful password change

        await api

            .patch(`${base}/password`)

            .set(
                'Authorization',
                `Bearer ${patient.token}`
            )

            .send({

                currentPassword: oldPassword,

                newPassword,

                confirmPassword: newPassword
            })

            .expect(200);

        pass('Password changed successfully');

        // 24. Verify stored password hash

        const passwordUser =
            await prisma.user.findUnique({

                where: {
                    user_id: patient.user_id
                }
            });

        assert.equal(

            await comparePassword(
                newPassword,
                passwordUser.password_hash
            ),

            true
        );

        assert.equal(

            await comparePassword(
                oldPassword,
                passwordUser.password_hash
            ),

            false
        );

        assert.notEqual(
            passwordUser.password_hash,
            newPassword
        );

        pass('New password securely hashed in MySQL');

        // 25. Token version incremented

        assert.equal(
            passwordUser.token_version,
            patient.token_version + 1
        );

        pass('Token version incremented after password change');

        // 26. Old JWT rejected

        await api
            .get(base + '/profile')
            .set(
                'Authorization',
                'Bearer ' + patient.token
            )
            .expect(401);

        pass('Old JWT rejected after password change');

        const freshToken = generateToken({
            userId: passwordUser.user_id,
            role: passwordUser.role,
            tokenVersion: passwordUser.token_version
        });

        // 27. Fresh JWT accepted

        await api
            .get(base + '/profile')
            .set(
                'Authorization',
                'Bearer ' + freshToken
            )
            .expect(200);

        pass('Fresh JWT accepted after password change');

        // 28. Incorrect version rejected

        const invalidVersionToken = generateToken({
            userId: passwordUser.user_id,
            role: passwordUser.role,
            tokenVersion: passwordUser.token_version + 1
        });

        await api
            .get(base + '/profile')
            .set(
                'Authorization',
                'Bearer ' + invalidVersionToken
            )
            .expect(401);

        pass('Incorrect token version rejected');

        // 29. Password rate limiting

        await api
            .patch(base + '/password')
            .set(
                'Authorization',
                'Bearer ' + freshToken
            )
            .send({
                currentPassword: newPassword,
                newPassword: 'AnotherPassword123!',
                confirmPassword: 'AnotherPassword123!'
            })
            .expect(429);

        pass('Password change rate limit enforced');

        // 30. Inactive account protection

        await prisma.user.update({

            where: {
                user_id: doctor.user_id
            },

            data: {
                is_active: false
            }
        });

        await api

            .get(`${base}/profile`)

            .set(
                'Authorization',
                `Bearer ${doctor.token}`
            )

            .expect(401);

        pass('Inactive account rejected');

        console.log(
            `\nAll ${passed} settings API tests passed`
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

                await UserPreference.deleteMany({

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
