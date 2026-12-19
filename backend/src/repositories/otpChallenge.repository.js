class OtpChallengeRepository {
    constructor(otpChallengeModel) {
        this.otpChallengeModel = otpChallengeModel;
    }

    async create(data) {
        return this.otpChallengeModel.create(data);
    }

    async findByChallengeId(challengeId) {
        return this.otpChallengeModel
            .findOne({ challengeId })
            .select('+otpHash');
    }

    async findLatest(userId, purpose) {
        return this.otpChallengeModel
            .findOne({ userId, purpose })
            .sort({ createdAt: -1 });
    }

    async invalidatePrevious(userId, purpose) {
        return this.otpChallengeModel.updateMany(
            {
                userId,
                purpose,
                consumedAt: null,
                isInvalidated: false
            },
            {
                $set: { isInvalidated: true }
            }
        );
    }

    async incrementAttempts(challengeId) {
        return this.otpChallengeModel.findOneAndUpdate(
            {
                challengeId,
                consumedAt: null,
                isInvalidated: false,
                expiresAt: { $gt: new Date() },
                attempts: { $lt: 5 }
            },
            {
                $inc: { attempts: 1 }
            },
            {
                returnDocument: 'after'
            }
        );
    }

    async consume(challengeId) {
        return this.otpChallengeModel.findOneAndUpdate(
            {
                challengeId,
                consumedAt: null,
                isInvalidated: false,
                expiresAt: { $gt: new Date() },
                attempts: { $lt: 5 }
            },
            {
                $set: { consumedAt: new Date() }
            },
            {
                returnDocument: 'after'
            }
        );
    }
}

module.exports = OtpChallengeRepository;