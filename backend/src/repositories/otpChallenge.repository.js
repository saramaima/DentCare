
class OtpChallengeRepository {
    constructor(otpChallengeModel) {
        this.otpChallengeModel = otpChallengeModel;
    }

    async withTransaction(operation) {
        return this.otpChallengeModel.db.transaction(operation);
    }

    async create(data, session = null) {
        const documents = await this.otpChallengeModel.create(
            [data],
            { session }
        );

        return documents[0];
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

    async invalidatePrevious(userId, purpose, session = null) {
        return this.otpChallengeModel.updateMany(
            {
                userId,
                purpose,
                consumedAt: null,
                isInvalidated: false
            },
            {
                $set: { isInvalidated: true }
            },
            { session }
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


    async invalidateChallenge(challengeId) {
    return this.otpChallengeModel.updateOne(
        {
            challengeId,
            consumedAt: null
        },
        {
            $set: {
                isInvalidated: true
            }
        }
    );
}
}

module.exports = OtpChallengeRepository;
