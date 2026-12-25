
const crypto = require('node:crypto');

const {
    hashPassword,
    comparePassword
} = require('../utils/password.utils');

const { generateToken } = require('../utils/jwt.utils');

const AppError = require('../utils/appError');

class AuthService {

    constructor(
        userRepository,
        userPreferenceRepository,
        otpService,
        emailService,
        loginRateLimitRepository
    ) {
        this.userRepository = userRepository;

        this.userPreferenceRepository =
            userPreferenceRepository;

        this.otpService = otpService;

        this.emailService = emailService;

        this.loginRateLimitRepository =
            loginRateLimitRepository;

        this.dummyPasswordHash = null;
    }

    async registerPatient(data) {

        const email = data.email.trim().toLowerCase();

        const emailExists =
            await this.userRepository.emailExists(email);

        if (emailExists) {
            throw new AppError(
                'Email already exists',
                409
            );
        }

        const passwordHash =
            await hashPassword(data.password);

        try {

            const user =
                await this.userRepository.createPatient({
                    fullName: data.fullName,
                    email,
                    passwordHash,
                    phone: data.phone,
                    dateOfBirth: new Date(data.dateOfBirth),
                    gender: data.gender,
                    address: data.address
                });

            try {

                await this.userPreferenceRepository.ensureForUser(
                    user.user_id
                );

            } catch (error) {

                console.warn(
                    'Failed to initialize preferences for user:',
                    user.user_id
                );
            }

            return {
                message: 'Patient registered successfully',
                user
            };

        } catch (error) {

            if (error.code === 'P2002') {
                throw new AppError(
                    'Email already exists',
                    409
                );
            }

            throw error;
        }
    }

    async verifyCredentials(email, password) {

        const reservation =
            await this.loginRateLimitRepository.reserveAttempt(
                email
            );

        if (!reservation) {
            throw new AppError(
                'Too many login attempts. Please try again later.',
                429
            );
        }

        const user =
            await this.userRepository.findByEmail(email);

        // Dummy hash for unknown accounts
        if (!this.dummyPasswordHash) {

            this.dummyPasswordHash = hashPassword(
                crypto.randomBytes(32).toString('hex')
            );
        }

        const dummyHash = await this.dummyPasswordHash;

        const passwordHash =
            user ? user.password_hash : dummyHash;

        const passwordValid = await comparePassword(
            password,
            passwordHash
        );

        if (
            !user ||
            !user.is_active ||
            !passwordValid
        ) {
            throw new AppError(
                'Invalid email or password',
                401
            );
        }

        await this.loginRateLimitRepository.resetAttempts(
            reservation
        );

        return {
            userId: user.user_id,
            fullName: user.full_name,
            email: user.email,
            role: user.role,
            tokenVersion: user.token_version
        };
    }

    async login(email, password) {

        const user = await this.verifyCredentials(
            email,
            password
        );

        const challenge =
            await this.otpService.createChallenge(
                user.userId,
                'LOGIN',
                user.tokenVersion
            );

        try {

            await this.emailService.sendLoginOTP(
                user.email,
                challenge.otp
            );

        } catch (error) {

            await this.otpService.invalidateChallenge(
                challenge.challengeId
            );

            throw new AppError(
                'Unable to send verification code. Please try again later.',
                503
            );
        }

        return {
            message: 'Verification code sent successfully',
            challengeId: challenge.challengeId,
            expiresAt: challenge.expiresAt,
            requiresOtp: true
        };
    }

    async beginRecovery(email) {
        const user = await this.userRepository.findByEmail(email);
        // Unknown, inactive and throttled addresses receive an opaque receipt.
        if (!user?.is_active) return crypto.randomUUID();
        let challenge;
        try {
            challenge = await this.otpService.createChallenge(user.user_id,'PASSWORD_RESET',user.token_version);
        } catch (error) {
            if (error.statusCode === 429) return crypto.randomUUID();
            throw error;
        }
        // Do not expose mail delivery or the OTP in the API response.
        this.emailService.sendResetOTP(user.email,challenge.otp).catch(async () => {
            await this.otpService.invalidateChallenge(challenge.challengeId);
            console.warn('Recovery message could not be delivered');
        }).catch(() => console.warn('Unable to invalidate recovery challenge'));
        return challenge.challengeId;
    }

    async finishRecovery({challengeId,otp,newPassword}) {
        const verified = await this.otpService.verifyChallenge(challengeId,otp,'PASSWORD_RESET');
        const changed = await this.userRepository.replacePasswordAtVersion(
            verified.userId,verified.tokenVersion,await hashPassword(newPassword)
        );
        if (!changed) throw new AppError('Invalid or expired code',400);
    }

    async verifyLoginOTP(challengeId, otp) {

        const verification =
            await this.otpService.verifyChallenge(
                challengeId,
                otp,
                'LOGIN'
            );

        const user =
            await this.userRepository.findById(
                verification.userId
            );

        if (
            !user ||
            !user.is_active ||
            user.token_version !== verification.tokenVersion
        ) {
            throw new AppError(
                'Account changed. Please log in again.',
                401
            );
        }

        const token = generateToken({
            userId: user.user_id,
            role: user.role,
            tokenVersion: user.token_version
        });

        return {
            message: 'Login successful',
            token,
            user: {
                userId: user.user_id,
                fullName: user.full_name,
                email: user.email,
                phone: user.phone,
                role: user.role
            }
        };
    }
}

module.exports = AuthService;
