require('dotenv').config();

const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const connectMongoDB = require('../src/config/mongodb.config');
const OtpChallenge = require('../src/models/otpChallenge.model');
const OtpChallengeRepository = require('../src/repositories/otpChallenge.repository');

const {
    generateOTP,
    generateChallengeId,
    hashOTP,
    verifyOTP
} = require('../src/utils/otp.utils');

const main = async () => {
    if (process.env.NODE_ENV !== 'development') {
        throw new Error('Test allowed only in development');
    }

    const challengeId = generateChallengeId();
    const otp = generateOTP();

    try {
        await connectMongoDB();

        const repository = new OtpChallengeRepository(
            OtpChallenge
        );

        await repository.create({
            userId: 1,
            tokenVersion: 0,
            challengeId,
            otpHash: hashOTP(otp, challengeId),
            purpose: 'LOGIN',
            attempts: 0,
            expiresAt: new Date(Date.now() + 5 * 60 * 1000)
        });

        console.log('PASS: OTP challenge created');

        const challenge = await repository.findByChallengeId(
            challengeId
        );

        assert.ok(challenge);
        assert.ok(
            verifyOTP(otp, challengeId, challenge.otpHash)
        );

        console.log('PASS: OTP challenge retrieved and verified');

        const updated = await repository.incrementAttempts(
            challengeId
        );

        assert.equal(updated.attempts, 1);

        console.log('PASS: Failed attempts incremented');

        const consumed = await repository.consume(challengeId);

        assert.ok(consumed.consumedAt);

        console.log('PASS: OTP consumed successfully');

        const reused = await repository.consume(challengeId);

        assert.equal(reused, null);

        console.log('PASS: OTP reuse prevented');

        console.log('\nAll OTP repository tests passed');

    } finally {
        try {
            if (mongoose.connection.readyState === 1) {
                await OtpChallenge.deleteOne({ challengeId });
                console.log('Test challenge cleaned up');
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