
require('dotenv').config();

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');

const createApp = require('../app');

const getPrisma =
    require('../src/config/prisma.config');

const connectMongoDB =
    require('../src/config/mongodb.config');

const OtpChallenge =
    require('../src/models/otpChallenge.model');

const OtpRateLimit =
    require('../src/models/otpRateLimit.model');

const LoginRateLimit =
    require('../src/models/loginRateLimit.model');

const LoginRateLimitRepository =
    require('../src/repositories/loginRateLimit.repository');

const { hashPassword } =
    require('../src/utils/password.utils');

const { verifyToken } =
    require('../src/utils/jwt.utils');

const main = async () => {

    if (process.env.NODE_ENV !== 'development') {
        throw new Error(
            'Test allowed only in development'
        );
    }

    let prisma;
    let testUser;

    const email =
        `auth-test-${crypto.randomUUID()}@dentcare.example`;

    const unknownEmail =
        `unknown-${crypto.randomUUID()}@dentcare.example`;

    const password = 'AuthTest2026!';

    const sentEmails = [];

    const loginRepository =
        new LoginRateLimitRepository(LoginRateLimit);

    const accountKey =
        loginRepository.getAccountKey(email);

    // Fake email provider for automated tests only
    const emailProvider = {
        async send(message) {
            sentEmails.push(message);
        }
    };

    try {

        prisma = await getPrisma();
        await prisma.$connect();

        await connectMongoDB();

        await OtpChallenge.createIndexes();
        await OtpRateLimit.createIndexes();
        await LoginRateLimit.createIndexes();

        testUser = await prisma.user.create({
            data: {
                full_name: 'Authentication Test Patient',
                email,
                password_hash: await hashPassword(password),
                phone: '0590000000',
                role: 'PATIENT',
                is_active: true,
                patient: {
                    create: {
                        date_of_birth: new Date('2000-01-01'),
                        gender: 'FEMALE'
                    }
                }
            }
        });

        const app = createApp({
            prisma,
            emailProvider
        });

        // Test 1: Health API
        await request(app)
            .get('/api/health')
            .expect(200);

        console.log('PASS: Health API');

        // Test 2: Invalid login input
        await request(app)
            .post('/api/auth/login')
            .send({})
            .expect(400);

        console.log('PASS: Login input validation');

        // Test 3: Incorrect password
        await request(app)
            .post('/api/auth/login')
            .send({
                email,
                password: 'WrongPassword123!'
            })
            .expect(401);

        assert.equal(sentEmails.length, 0);

        console.log('PASS: Incorrect password rejected');

        // Test 4: Unknown account
        await request(app)
            .post('/api/auth/login')
            .send({
                email: unknownEmail,
                password
            })
            .expect(401);

        console.log('PASS: Unknown account rejected');

        // Test 5: Successful password verification
        const login = await request(app)
            .post('/api/auth/login')
            .send({ email, password })
            .expect(200);

        const challengeId =
            login.body.data.challengeId;

        assert.ok(challengeId);

        assert.equal(
            login.body.data.requiresOtp,
            true
        );

        assert.equal(sentEmails.length, 1);

        assert.equal(sentEmails[0].to, email);

        const successfulLoginRecord =
            await LoginRateLimit.findOne({ accountKey });

        assert.equal(
            successfulLoginRecord.attempts,
            0
        );

        console.log('PASS: Login challenge created');

        // Test 6: No OTP or JWT exposed
        assert.equal(
            login.body.data.token,
            undefined
        );

        assert.equal(
            login.body.data.otp,
            undefined
        );

        assert.equal(
            login.body.token,
            undefined
        );

        assert.equal(
            login.body.otp,
            undefined
        );

        const otpMatch =
            sentEmails[0].text.match(/\b\d{6}\b/);

        assert.ok(otpMatch);

        const otp = otpMatch[0];

        console.log('PASS: OTP and JWT not exposed');

        // Test 7: Resend cooldown
        await request(app)
            .post('/api/auth/login')
            .send({ email, password })
            .expect(429);

        console.log('PASS: OTP resend cooldown');

        // Test 8: Invalid OTP format
        await request(app)
            .post('/api/auth/verify-otp')
            .send({
                challengeId,
                otp: '123'
            })
            .expect(400);

        console.log('PASS: OTP input validation');

        // Test 9: Wrong OTP
        const wrongOtp =
            otp === '000000' ? '111111' : '000000';

        await request(app)
            .post('/api/auth/verify-otp')
            .send({
                challengeId,
                otp: wrongOtp
            })
            .expect(400);

        console.log('PASS: Incorrect OTP rejected');

        // Test 10: Correct OTP
        const verified = await request(app)
            .post('/api/auth/verify-otp')
            .send({
                challengeId,
                otp
            })
            .expect(200);

        const token = verified.body.data.token;

        assert.ok(token);

        console.log('PASS: Correct OTP accepted');

        // Test 11: JWT claims
        const decoded = verifyToken(token);

        assert.equal(
            decoded.userId,
            testUser.user_id
        );

        assert.equal(decoded.role, 'PATIENT');

        assert.equal(
            decoded.tokenVersion,
            testUser.token_version
        );

        assert.equal(
            verified.body.data.user.password_hash,
            undefined
        );

        console.log('PASS: JWT and user role verified');

        // Test 12: OTP reuse
        await request(app)
            .post('/api/auth/verify-otp')
            .send({
                challengeId,
                otp
            })
            .expect(400);

        console.log('PASS: OTP reuse rejected');

        // Test 13: Inactive account
        await prisma.user.update({
            where: {
                user_id: testUser.user_id
            },
            data: {
                is_active: false
            }
        });

        await request(app)
            .post('/api/auth/login')
            .send({ email, password })
            .expect(401);

        console.log('PASS: Inactive account rejected');

        // Restore test account
        await prisma.user.update({
            where: {
                user_id: testUser.user_id
            },
            data: {
                is_active: true
            }
        });

        // Test 14: Email service unavailable
        await OtpRateLimit.updateOne(
            {
                userId: testUser.user_id,
                purpose: 'LOGIN'
            },
            {
                $set: {
                    lastRequestedAt: new Date(
                        Date.now() - 61000
                    )
                }
            }
        );

        const appWithoutEmail = createApp({ prisma });

        await request(appWithoutEmail)
            .post('/api/auth/login')
            .send({ email, password })
            .expect(503);

        const activeChallenges =
            await OtpChallenge.countDocuments({
                userId: testUser.user_id,
                purpose: 'LOGIN',
                isInvalidated: false,
                consumedAt: null
            });

        assert.equal(activeChallenges, 0);

        console.log(
            'PASS: Email failure handled securely'
        );

        // Test 15: Account-level password protection

        await LoginRateLimit.deleteOne({ accountKey });

        const protectionApp = createApp({
            prisma,
            emailProvider
        });

        for (let i = 0; i < 5; i++) {
            await request(protectionApp)
                .post('/api/auth/login')
                .send({
                    email,
                    password: 'WrongPassword123!'
                })
                .expect(401);
        }

        await request(protectionApp)
            .post('/api/auth/login')
            .send({ email, password })
            .expect(429);

        const blockedRecord =
            await LoginRateLimit.findOne({ accountKey });

        assert.equal(blockedRecord.attempts, 5);

        console.log(
            'PASS: Account password attempt limit enforced'
        );

        // Test 16: Reset expired window

        await LoginRateLimit.updateOne(
            { accountKey },
            {
                $set: {
                    windowStartedAt: new Date(
                        Date.now() - 16 * 60 * 1000
                    )
                }
            }
        );

        await request(protectionApp)
            .post('/api/auth/login')
            .send({
                email,
                password: 'WrongPassword123!'
            })
            .expect(401);

        const resetRecord =
            await LoginRateLimit.findOne({ accountKey });

        assert.equal(resetRecord.attempts, 1);

        console.log(
            'PASS: Expired password attempt window reset'
        );

        
// Prepare application for security tests

        const securityApp = createApp({
            prisma,
            emailProvider
        });

        const newPassword =
            'AuthNewPassword2026!';

        const allowOtpRequest = async () => {
            await OtpRateLimit.updateOne(
                {
                    userId: testUser.user_id,
                    purpose: 'LOGIN'
                },
                {
                    $set: {
                        lastRequestedAt: new Date(
                            Date.now() - 61000
                        )
                    }
                }
            );
        };

        await allowOtpRequest();

        // Test 17: Create pending OTP

        const pendingLogin =
            await request(securityApp)
                .post('/api/auth/login')
                .send({ email, password })
                .expect(200);

        const pendingChallengeId =
            pendingLogin.body.data.challengeId;

        const pendingOtpMatch = sentEmails[
            sentEmails.length - 1
        ].text.match(/\b\d{6}\b/);

        assert.ok(pendingOtpMatch);
        assert.ok(pendingChallengeId);

        const pendingOtp = pendingOtpMatch[0];

        console.log('PASS: Pending OTP created');

        // Test 18: Change password

        await request(securityApp)
            .patch('/api/settings/password')
            .set(
                'Authorization',
                'Bearer ' + token
            )
            .send({
                currentPassword: password,
                newPassword,
                confirmPassword: newPassword
            })
            .expect(200);

        console.log(
            'PASS: Password changed through Settings API'
        );

        // Test 19: Reject old JWT

        await request(securityApp)
            .get('/api/settings/profile')
            .set(
                'Authorization',
                'Bearer ' + token
            )
            .expect(401);

        console.log(
            'PASS: Old JWT rejected after password change'
        );

        // Test 20: Reject pending OTP

        await request(securityApp)
            .post('/api/auth/verify-otp')
            .send({
                challengeId: pendingChallengeId,
                otp: pendingOtp
            })
            .expect(401);

        console.log(
            'PASS: Old OTP rejected after password change'
        );

        // Test 21: Reject old password

        await request(securityApp)
            .post('/api/auth/login')
            .send({ email, password })
            .expect(401);

        console.log(
            'PASS: Old password rejected'
        );

        // Test 22: Login with new password

        await allowOtpRequest();

        const freshLogin =
            await request(securityApp)
                .post('/api/auth/login')
                .send({
                    email,
                    password: newPassword
                })
                .expect(200);

        const freshOtpMatch = sentEmails[
            sentEmails.length - 1
        ].text.match(/\b\d{6}\b/);

        assert.ok(freshOtpMatch);

        const freshVerification =
            await request(securityApp)
                .post('/api/auth/verify-otp')
                .send({
                    challengeId:
                        freshLogin.body.data.challengeId,
                    otp: freshOtpMatch[0]
                })
                .expect(200);

        const freshToken =
            freshVerification.body.data.token;

        assert.ok(freshToken);

        assert.equal(
            verifyToken(freshToken).tokenVersion,
            testUser.token_version + 1
        );

        console.log(
            'PASS: New password and OTP login successful'
        );

        // Test 23: Fresh JWT grants access

        await request(securityApp)
            .get('/api/settings/profile')
            .set(
                'Authorization',
                'Bearer ' + freshToken
            )
            .expect(200);

        console.log(
            'PASS: Fresh JWT grants authenticated access'
        );

        console.log(
            '\nAll 23 authentication API tests passed'
        );

    } finally {

        try {

            if (mongoose.connection.readyState === 1) {

                await LoginRateLimit.deleteMany({
                    accountKey: {
                        $in: [
                            accountKey,
                            loginRepository.getAccountKey(
                                unknownEmail
                            )
                        ]
                    }
                });

                if (testUser) {

                    await OtpChallenge.deleteMany({
                        userId: testUser.user_id
                    });

                    await OtpRateLimit.deleteMany({
                        userId: testUser.user_id
                    });
                }
            }

            if (testUser && prisma) {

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

                console.log('Test data cleaned up');
            }

        } finally {

            try {
                await mongoose.disconnect();
            } finally {
                if (prisma) {
                    await prisma.$disconnect();
                }
            }
        }
    }
};

main().catch(error => {
    console.error('Test failed:', error.message);
    process.exitCode = 1;
});
