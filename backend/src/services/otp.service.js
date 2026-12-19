const AppError = require('../utils/appError');

const {
    generateOTP,
    generateChallengeId,
    hashOTP,
    verifyOTP
} = require('../utils/otp.utils');

class OtpService {
    constructor(otpChallengeRepository) {
        this.otpChallengeRepository = otpChallengeRepository;

        this.expirationMinutes = 5;
        this.resendCooldownSeconds = 60;
        this.maxAttempts = 5;
    }

    async createChallenge(userId, purpose = 'LOGIN') {
        const latest =
            await this.otpChallengeRepository.findLatest(
                userId,
                purpose
            );

        if (latest) {
            const elapsedSeconds =
                (Date.now() - latest.lastSentAt.getTime()) / 1000;

            if (elapsedSeconds < this.resendCooldownSeconds) {
                throw new AppError(
                    'Please wait before requesting another OTP',
                    429
                );
            }
        }

        const otp = generateOTP();
        const challengeId = generateChallengeId();

        const expiresAt = new Date(
            Date.now() + this.expirationMinutes * 60 * 1000
        );

        await this.otpChallengeRepository.invalidatePrevious(
            userId,
            purpose
        );

        await this.otpChallengeRepository.create({
            userId,
            challengeId,
            otpHash: hashOTP(otp, challengeId),
            purpose,
            attempts: 0,
            expiresAt,
            lastSentAt: new Date()
        });

        return {
            challengeId,
            otp,
            expiresAt
        };
    }

    async verifyChallenge(challengeId, otp, purpose = 'LOGIN') {
        const challenge =
            await this.otpChallengeRepository.findByChallengeId(
                challengeId
            );

        if (
            !challenge ||
            challenge.purpose !== purpose ||
            challenge.isInvalidated ||
            challenge.consumedAt ||
            challenge.expiresAt.getTime() <= Date.now() ||
            challenge.attempts >= this.maxAttempts
        ) {
            throw new AppError(
                'Invalid or expired OTP',
                400
            );
        }

        const isValid = verifyOTP(
            otp,
            challengeId,
            challenge.otpHash
        );

        if (!isValid) {
            await this.otpChallengeRepository.incrementAttempts(
                challengeId
            );

            throw new AppError('Invalid OTP', 400);
        }

        const consumed =
            await this.otpChallengeRepository.consume(
                challengeId
            );

        if (!consumed) {
            throw new AppError(
                'Invalid or expired OTP',
                400
            );
        }

        return {
            userId: consumed.userId,
            verified: true
        };
    }
}

module.exports = OtpService;