
require('dotenv').config();

const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const crypto = require('node:crypto');

const connectMongoDB =
    require('../src/config/mongodb.config');

const LoginRateLimit =
    require('../src/models/loginRateLimit.model');

const LoginRateLimitRepository =
    require('../src/repositories/loginRateLimit.repository');

async function main() {

    if (process.env.NODE_ENV !== 'development') {
        throw new Error(
            'Tests must run in development mode'
        );
    }

    const userId = crypto.randomInt(
        1000000000,
        2000000000
    );

    const anotherUserId = userId + 1;

    const email =
        `rate-limit-${crypto.randomUUID()}@example.com`;

    const repository =
        new LoginRateLimitRepository(LoginRateLimit);

    const accountKey =
        repository.getPasswordChangeKey(userId);

    const anotherAccountKey =
        repository.getPasswordChangeKey(anotherUserId);

    const loginKey =
        repository.getAccountKey(email);

    try {

        await connectMongoDB();
        await LoginRateLimit.init();

        // Test 1: First five attempts allowed

        for (let i = 1; i <= 5; i++) {

            const result =
                await repository
                    .reservePasswordChangeAttempt(userId);

            assert.ok(result);
            assert.equal(result.attempts, i);
        }

        console.log('PASS: Five attempts allowed');

        // Test 2: Sixth attempt blocked

        const blocked =
            await repository
                .reservePasswordChangeAttempt(userId);

        assert.equal(blocked, null);

        console.log('PASS: Sixth attempt blocked');

        // Test 3: Persistent storage

        const newRepository =
            new LoginRateLimitRepository(LoginRateLimit);

        const stillBlocked =
            await newRepository
                .reservePasswordChangeAttempt(userId);

        assert.equal(stillBlocked, null);

        console.log(
            'PASS: Limit persists across repository instances'
        );

        // Test 4: Separate user

        const anotherUser =
            await repository
                .reservePasswordChangeAttempt(
                    anotherUserId
                );

        assert.ok(anotherUser);
        assert.equal(anotherUser.attempts, 1);

        console.log('PASS: User limits isolated');

        // Test 5: Login remains independent

        const loginAttempt =
            await repository.reserveAttempt(email);

        assert.ok(loginAttempt);
        assert.equal(loginAttempt.attempts, 1);

        console.log(
            'PASS: Login and password limits independent'
        );

        // Test 6: Window expiration

        await LoginRateLimit.updateOne(
            { accountKey },
            {
                $set: {
                    windowStartedAt: new Date(
                        Date.now() -
                        repository.windowMs -
                        1000
                    )
                }
            }
        );

        const afterExpiration =
            await repository
                .reservePasswordChangeAttempt(userId);

        assert.ok(afterExpiration);
        assert.equal(afterExpiration.attempts, 1);

        console.log('PASS: Expired window resets');

        // Test 7: Concurrent attempts

        await LoginRateLimit.deleteOne({
            accountKey
        });

        const concurrentResults =
            await Promise.all(
                Array.from(
                    { length: 10 },
                    () => repository
                        .reservePasswordChangeAttempt(
                            userId
                        )
                )
            );

        const accepted =
            concurrentResults.filter(Boolean);

        assert.equal(accepted.length, 5);

        console.log(
            'PASS: Concurrent attempts limited atomically'
        );

        console.log(
            '\nAll 7 password rate limit tests passed'
        );

    } finally {

        if (mongoose.connection.readyState === 1) {

            await LoginRateLimit.deleteMany({
                accountKey: {
                    $in: [
                        accountKey,
                        anotherAccountKey,
                        loginKey
                    ]
                }
            });

            console.log('Test data cleaned up');
        }

        await mongoose.disconnect();
    }
}

main().catch(error => {
    console.error('Test failed:', error);
    process.exitCode = 1;
});
