
const crypto = require('node:crypto');

class LoginRateLimitRepository {
    constructor(model) {
        this.model = model;
        this.maxAttempts = 5;
        this.windowMs = 15 * 60 * 1000;
    }

    getAccountKey(email) {
        return crypto
            .createHash('sha256')
            .update(email.trim().toLowerCase())
            .digest('hex');
    }

    async reserveAttempt(email) {
        const accountKey = this.getAccountKey(email);

        try {
            await this.model.updateOne(
                { accountKey },
                {
                    $setOnInsert: {
                        accountKey,
                        attempts: 0,
                        windowStartedAt: new Date()
                    }
                },
                { upsert: true }
            );
        } catch (error) {
            if (error.code !== 11000) {
                throw error;
            }
        }

        const now = new Date();

        const cutoff = new Date(
            now.getTime() - this.windowMs
        );

        await this.model.updateOne(
            {
                accountKey,
                windowStartedAt: { $lte: cutoff }
            },
            {
                $set: {
                    attempts: 0,
                    windowStartedAt: now
                }
            }
        );

        return this.model.findOneAndUpdate(
            {
                accountKey,
                attempts: { $lt: this.maxAttempts }
            },
            {
                $inc: { attempts: 1 }
            },
            {
                returnDocument: 'after'
            }
        );
    }

    async resetAttempts(reservation) {
        return this.model.updateOne(
            {
                _id: reservation._id,
                attempts: reservation.attempts,
                windowStartedAt:
                    reservation.windowStartedAt
            },
            {
                $set: {
                    attempts: 0,
                    windowStartedAt: new Date()
                }
            }
        );
    }
}

module.exports = LoginRateLimitRepository;
