
const AppError = require('../utils/appError');

const {
    generateOTP,
    generateChallengeId,
    hashOTP,
    verifyOTP
} = require('../utils/otp.utils');

class OtpService {
    constructor(
        otpChallengeRepository,
        otpRateLimitRepository
    ) {
        this.otpChallengeRepository = otpChallengeRepository;
        this.otpRateLimitRepository = otpRateLimitRepository;

        this.expirationMinutes = 5;
        this.maxAttempts = 5;
    }

    async createChallenge(
        userId,
        purpose = 'LOGIN',
        tokenVersion
    ) {
        if (
            !Number.isSafeInteger(tokenVersion) ||
            tokenVersion < 0
        ) {
            throw new AppError(
                'Invalid account version',
                400
            );
        }

        await this.otpRateLimitRepository.ensureRecord(
            userId,
            purpose
        );

        return this.otpChallengeRepository.withTransaction(
            async (session) => {

                const reservation =
                    await this.otpRateLimitRepository.reserveRequest(
                        userId,
                        purpose,
                        session
                    );

                if (!reservation) {
                    throw new AppError(
                        'Too many OTP requests. Please try again later',
                        429
                    );
                }

                const otp = generateOTP();
                const challengeId = generateChallengeId();

                const expiresAt = new Date(
                    Date.now() +
                    this.expirationMinutes * 60 * 1000
                );

                await this.otpChallengeRepository.invalidatePrevious(
                    userId,
                    purpose,
                    session
                );

                await this.otpChallengeRepository.create(
                    {
                        userId,
                        tokenVersion,
                        challengeId,
                        otpHash: hashOTP(otp, challengeId),
                        purpose,
                        attempts: 0,
                        expiresAt,
                        lastSentAt: new Date()
                    },
                    session
                );

                return {
                    challengeId,
                    otp,
                    expiresAt
                };
            }
        );
    }

    async verifyChallenge(
        challengeId,
        otp,
        purpose = 'LOGIN'
    ) {
        const challenge =
            await this.otpChallengeRepository.findByChallengeId(
                challengeId
            );

        if (
            !challenge ||
            !Number.isSafeInteger(challenge.tokenVersion) ||
            challenge.tokenVersion < 0 ||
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

        const reservation =
            await this.otpRateLimitRepository.reserveVerificationAttempt(
                challenge.userId,
                purpose
            );

        if (!reservation) {
            throw new AppError(
                'Too many verification attempts. Please try again later',
                429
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
            tokenVersion: consumed.tokenVersion,
            verified: true
        };
    }

    async invalidateChallenge(challengeId) {
        return this.otpChallengeRepository.invalidateChallenge(
            challengeId
        );
    }
}

module.exports = OtpService;
