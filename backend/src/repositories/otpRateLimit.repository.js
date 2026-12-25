
class OtpRateLimitRepository {
    constructor(otpRateLimitModel) {
        this.otpRateLimitModel = otpRateLimitModel;

        this.windowMs = 15 * 60 * 1000;
        this.cooldownMs = 60 * 1000;
        this.maxRequests = 5;
        this.maxFailedAttempts = 10;
    }

    async ensureRecord(userId, purpose, session = null) {
        try {
            await this.otpRateLimitModel.updateOne(
                { userId, purpose },
                {
                    $setOnInsert: {
                        userId,
                        purpose,
                        requestCount: 0,
                        failedAttempts: 0,
                        requestWindowStartedAt: new Date(),
                        attemptWindowStartedAt: new Date(),
                        lastRequestedAt: null
                    }
                },
                { upsert: true, session }
            );
        } catch (error) {
            if (session || error.code !== 11000) {
                throw error;
            }
        }
    }

    async resetExpiredWindows(userId, purpose, session = null) {
        const now = new Date();

        const cutoff = new Date(
            now.getTime() - this.windowMs
        );

        await this.otpRateLimitModel.updateOne(
            {
                userId,
                purpose,
                requestWindowStartedAt: { $lte: cutoff }
            },
            {
                $set: {
                    requestCount: 0,
                    requestWindowStartedAt: now
                }
            },
            { session }
        );

        await this.otpRateLimitModel.updateOne(
            {
                userId,
                purpose,
                attemptWindowStartedAt: { $lte: cutoff }
            },
            {
                $set: {
                    failedAttempts: 0,
                    attemptWindowStartedAt: now
                }
            },
            { session }
        );
    }

    async reserveRequest(userId, purpose, session = null) {
        await this.ensureRecord(userId, purpose, session);

        await this.resetExpiredWindows(
            userId,
            purpose,
            session
        );

        const now = new Date();

        const cooldownCutoff = new Date(
            now.getTime() - this.cooldownMs
        );

        return this.otpRateLimitModel.findOneAndUpdate(
            {
                userId,
                purpose,
                requestCount: { $lt: this.maxRequests },
                failedAttempts: { $lt: this.maxFailedAttempts },
                $or: [
                    { lastRequestedAt: null },
                    {
                        lastRequestedAt: {
                            $lte: cooldownCutoff
                        }
                    }
                ]
            },
            {
                $inc: { requestCount: 1 },
                $set: { lastRequestedAt: now }
            },
            {
                returnDocument: 'after',
                session
            }
        );
    }

    async reserveVerificationAttempt(userId, purpose) {
        await this.ensureRecord(userId, purpose);

        await this.resetExpiredWindows(userId, purpose);

        // Counts all verification attempts.
        return this.otpRateLimitModel.findOneAndUpdate(
            {
                userId,
                purpose,
                failedAttempts: {
                    $lt: this.maxFailedAttempts
                }
            },
            {
                $inc: { failedAttempts: 1 }
            },
            {
                returnDocument: 'after'
            }
        );
    }
}

module.exports = OtpRateLimitRepository;
