require('dotenv').config();

const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const crypto = require('node:crypto');

const connectMongoDB = require('../src/config/mongodb.config');
const OtpRateLimit = require('../src/models/otpRateLimit.model');
const OtpRateLimitRepository = require('../src/repositories/otpRateLimit.repository');

const main = async () => {
    if (process.env.NODE_ENV !== 'development') {
        throw new Error('Test allowed only in development');
    }

    // Outside the SQL signed integer ID range
    const userId = crypto.randomInt(
        3000000000,
        4000000000
    );

    const purpose = 'LOGIN';
    const filter = { userId, purpose };

    try {
        await connectMongoDB();
        await OtpRateLimit.init();

        const repository =
            new OtpRateLimitRepository(OtpRateLimit);

        // Test 1: Concurrent OTP requests
        const results = await Promise.all(
            Array.from(
                { length: 5 },
                () => repository.reserveRequest(
                    userId,
                    purpose
                )
            )
        );

        assert.equal(
            results.filter(Boolean).length,
            1
        );

        console.log(
            'PASS: Concurrent OTP requests controlled'
        );

        // Test 2: Resend cooldown
        const blocked = await repository.reserveRequest(
            userId,
            purpose
        );

        assert.equal(blocked, null);

        console.log('PASS: Resend cooldown enforced');

        // Test 3: Maximum requests
        await OtpRateLimit.updateOne(
            filter,
            {
                $set: {
                    requestCount: 5,
                    lastRequestedAt: new Date(
                        Date.now() - 61000
                    )
                }
            }
        );

        const requestLimit =
            await repository.reserveRequest(
                userId,
                purpose
            );

        assert.equal(requestLimit, null);

        console.log('PASS: Account request limit enforced');

        // Test 4: Concurrent verification attempts
        const attempts = await Promise.all(
            Array.from(
                { length: 15 },
                () => repository.reserveVerificationAttempt(
                    userId,
                    purpose
                )
            )
        );

        assert.equal(
            attempts.filter(Boolean).length,
            10
        );

        console.log(
            'PASS: Account verification limit enforced'
        );

        // Test 5: Reset expired windows
        const oldDate = new Date(
            Date.now() - 16 * 60 * 1000
        );

        await OtpRateLimit.updateOne(
            filter,
            {
                $set: {
                    requestWindowStartedAt: oldDate,
                    attemptWindowStartedAt: oldDate,
                    lastRequestedAt: oldDate
                }
            }
        );

        const allowed = await repository.reserveRequest(
            userId,
            purpose
        );

        assert.ok(allowed);
        assert.equal(allowed.requestCount, 1);
        assert.equal(allowed.failedAttempts, 0);

        console.log('PASS: Expired windows reset');

        console.log(
            '\nAll OTP rate limit tests passed'
        );

    } finally {
        try {
            if (mongoose.connection.readyState === 1) {
                await OtpRateLimit.deleteOne(filter);

                console.log('Test record cleaned up');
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