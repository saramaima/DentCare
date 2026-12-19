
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
        emailService
    ) {
        this.userRepository = userRepository;
        this.userPreferenceRepository = userPreferenceRepository;
        this.otpService = otpService;
        this.emailService = emailService;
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
        const user =
            await this.userRepository.findByEmail(email);

        if (!user || !user.is_active) {
            throw new AppError(
                'Invalid email or password',
                401
            );
        }

        const passwordValid =
            await comparePassword(
                password,
                user.password_hash
            );

        if (!passwordValid) {
            throw new AppError(
                'Invalid email or password',
                401
            );
        }

        return {
            userId: user.user_id,
            fullName: user.full_name,
            email: user.email,
            role: user.role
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
                'LOGIN'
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

        if (!user || !user.is_active) {
            throw new AppError(
                'Account is unavailable',
                401
            );
        }

        const token = generateToken({
            userId: user.user_id,
            role: user.role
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
