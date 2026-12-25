
require('dotenv').config();

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mongoose = require('mongoose');

const connectMongoDB = require('../src/config/mongodb.config');

const OtpChallenge = require('../src/models/otpChallenge.model');
const OtpRateLimit = require('../src/models/otpRateLimit.model');

const OtpChallengeRepository =
    require('../src/repositories/otpChallenge.repository');

const OtpRateLimitRepository =
    require('../src/repositories/otpRateLimit.repository');

const OtpService = require('../src/services/otp.service');

const main = async () => {
    if (process.env.NODE_ENV !== 'development') {
        throw new Error('Test allowed only in development');
    }

    const userId = crypto.randomInt(
        3000000000,
        4000000000
    );

    const purpose = 'LOGIN';
    const filter = { userId, purpose };

    const reset = async () => {
        await OtpChallenge.deleteMany(filter);
        await OtpRateLimit.deleteMany(filter);
    };

    const allowResend = async () => {
        await OtpRateLimit.updateOne(
            filter,
            {
                $set: {
                    lastRequestedAt: new Date(
                        Date.now() - 61000
                    )
                }
            }
        );
    };

    const wrongCode = (otp) =>
        otp === '000000' ? '111111' : '000000';

    try {
        await connectMongoDB();

        await OtpChallenge.init();
        await OtpRateLimit.init();

        const repository =
            new OtpChallengeRepository(OtpChallenge);

        const rateLimitRepository =
            new OtpRateLimitRepository(OtpRateLimit);

        const service = new OtpService(
            repository,
            rateLimitRepository
        );

        // Test 1: Generate OTP
        const challenge =
            await service.createChallenge(userId, purpose, 0);

        assert.match(challenge.otp, /^\d{6}$/);
        assert.ok(challenge.challengeId);
        assert.ok(challenge.expiresAt > new Date());

        console.log('PASS: OTP generated successfully');

        // Test 2: Cooldown
        await assert.rejects(
            () => service.createChallenge(userId, purpose, 0),
            { statusCode: 429 }
        );

        console.log('PASS: Resend cooldown enforced');

        // Test 3: Wrong OTP
        await assert.rejects(
            () => service.verifyChallenge(
                challenge.challengeId,
                wrongCode(challenge.otp)
            ),
            { statusCode: 400 }
        );

        const stored =
            await repository.findByChallengeId(
                challenge.challengeId
            );

        assert.equal(stored.attempts, 1);

        console.log('PASS: Wrong OTP rejected');

        // Test 4: Correct OTP
        const result = await service.verifyChallenge(
            challenge.challengeId,
            challenge.otp
        );

        assert.equal(result.verified, true);
        assert.equal(result.userId, userId);
        assert.equal(result.tokenVersion, 0);

        console.log('PASS: Correct OTP verified');

        // Test 5: Prevent reuse
        await assert.rejects(
            () => service.verifyChallenge(
                challenge.challengeId,
                challenge.otp
            ),
            { statusCode: 400 }
        );

        console.log('PASS: OTP reuse prevented');

        // Test 6: Maximum challenge attempts
        await reset();

        const second =
            await service.createChallenge(userId, purpose, 0);

        for (let i = 0; i < 5; i++) {
            await assert.rejects(
                () => service.verifyChallenge(
                    second.challengeId,
                    wrongCode(second.otp)
                ),
                { statusCode: 400 }
            );
        }

        const locked =
            await repository.findByChallengeId(
                second.challengeId
            );

        assert.equal(locked.attempts, 5);

        await assert.rejects(
            () => service.verifyChallenge(
                second.challengeId,
                second.otp
            ),
            { statusCode: 400 }
        );

        console.log('PASS: Maximum attempts enforced');

        // Test 7: Expired OTP
        await reset();

        const third =
            await service.createChallenge(userId, purpose, 0);

        await OtpChallenge.updateOne(
            { challengeId: third.challengeId },
            {
                $set: {
                    expiresAt: new Date(Date.now() - 1000)
                }
            }
        );

        await assert.rejects(
            () => service.verifyChallenge(
                third.challengeId,
                third.otp
            ),
            { statusCode: 400 }
        );

        console.log('PASS: Expired OTP rejected');

        // Test 8: Concurrent requests
        await reset();

        const requests = await Promise.allSettled(
            Array.from(
                { length: 5 },
                () => service.createChallenge(userId, purpose, 0)
            )
        );

        assert.equal(
            requests.filter(
                item => item.status === 'fulfilled'
            ).length,
            1
        );

        for (const item of requests) {
            if (item.status === 'rejected') {
                assert.equal(item.reason.statusCode, 429);
            }
        }

        assert.equal(
            await OtpChallenge.countDocuments({
                ...filter,
                isInvalidated: false,
                consumedAt: null
            }),
            1
        );

        console.log('PASS: Concurrent requests controlled');

        // Test 9: Concurrent verification
        const active = requests.find(
            item => item.status === 'fulfilled'
        ).value;

        const verifications = await Promise.allSettled(
            Array.from(
                { length: 5 },
                () => service.verifyChallenge(
                    active.challengeId,
                    active.otp
                )
            )
        );

        assert.equal(
            verifications.filter(
                item => item.status === 'fulfilled'
            ).length,
            1
        );

        for (const item of verifications) {
            if (item.status === 'rejected') {
                assert.equal(item.reason.statusCode, 400);
            }
        }

        console.log('PASS: Concurrent OTP reuse prevented');

        // Test 10: Account request limit
        await reset();

        let previous;

        for (let i = 0; i < 5; i++) {
            const current =
                await service.createChallenge(userId, purpose, 0);

            if (previous) {
                const old =
                    await repository.findByChallengeId(
                        previous.challengeId
                    );

                assert.equal(old.isInvalidated, true);
            }

            previous = current;

            await allowResend();
        }

        await assert.rejects(
            () => service.createChallenge(userId, purpose, 0),
            { statusCode: 429 }
        );

        console.log('PASS: Account request limit enforced');

        // Test 11: Account verification limit
        await reset();

        for (let round = 0; round < 2; round++) {
            const current =
                await service.createChallenge(userId, purpose, 0);

            for (let i = 0; i < 5; i++) {
                await assert.rejects(
                    () => service.verifyChallenge(
                        current.challengeId,
                        wrongCode(current.otp)
                    ),
                    { statusCode: 400 }
                );
            }

            await allowResend();
        }

        const limits = await OtpRateLimit.findOne(filter);

        assert.equal(limits.failedAttempts, 10);

        await assert.rejects(
            () => service.createChallenge(userId, purpose, 0),
            { statusCode: 429 }
        );

        console.log('PASS: Account verification limit enforced');

        console.log('\nAll OTP service tests passed');

    } finally {
        try {
            if (mongoose.connection.readyState === 1) {
                await reset();

                console.log('Test data cleaned up');
            }
        } finally {
            await mongoose.disconnect();
        }
    }
};

main().catch(error => {
    console.error('Test failed:', error.message);
    process.exitCode = 1;
});
