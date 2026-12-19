require('dotenv').config();

const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const connectMongoDB = require('../src/config/mongodb.config');
const OtpChallenge = require('../src/models/otpChallenge.model');
const OtpChallengeRepository = require('../src/repositories/otpChallenge.repository');
const OtpService = require('../src/services/otp.service');

const main = async () => {
    if (process.env.NODE_ENV !== 'development') {
        throw new Error('Test allowed only in development');
    }

    // Isolated test user ID
    const userId = 2147483647;
    const purpose = 'LOGIN';

    try {
        await connectMongoDB();

        const repository =
            new OtpChallengeRepository(OtpChallenge);

        const service = new OtpService(repository);

        await OtpChallenge.deleteMany({ userId, purpose });

        // Test 1: Create OTP
        const challenge =
            await service.createChallenge(userId, purpose);

        assert.match(challenge.otp, /^\d{6}$/);
        assert.ok(challenge.challengeId);
        assert.ok(challenge.expiresAt > new Date());

        console.log('PASS: OTP generated successfully');

        // Test 2: Resend cooldown
        await assert.rejects(
            () => service.createChallenge(userId, purpose),
            { statusCode: 429 }
        );

        console.log('PASS: Resend cooldown enforced');

        // Test 3: Wrong OTP
        const wrongOtp =
            challenge.otp === '000000' ? '111111' : '000000';

        await assert.rejects(
            () => service.verifyChallenge(
                challenge.challengeId,
                wrongOtp
            ),
            { statusCode: 400 }
        );

        const stored = await repository.findByChallengeId(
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

        // Test 6: Maximum failed attempts
        await OtpChallenge.deleteMany({ userId, purpose });

        const second =
            await service.createChallenge(userId, purpose);

        const wrongSecond =
            second.otp === '000000' ? '111111' : '000000';

        for (let i = 0; i < 5; i++) {
            await assert.rejects(
                () => service.verifyChallenge(
                    second.challengeId,
                    wrongSecond
                ),
                { statusCode: 400 }
            );
        }

        const locked = await repository.findByChallengeId(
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
        await OtpChallenge.deleteMany({ userId, purpose });

        const third =
            await service.createChallenge(userId, purpose);

        await OtpChallenge.updateOne(
            { challengeId: third.challengeId },
            { $set: { expiresAt: new Date(Date.now() - 1000) } }
        );

        await assert.rejects(
            () => service.verifyChallenge(
                third.challengeId,
                third.otp
            ),
            { statusCode: 400 }
        );

        console.log('PASS: Expired OTP rejected');

        console.log('\nAll OTP service tests passed');

    } finally {
        try {
            if (mongoose.connection.readyState === 1) {
                await OtpChallenge.deleteMany({
                    userId,
                    purpose
                });

                console.log('Test challenges cleaned up');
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