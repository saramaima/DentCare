
const {
    hashPassword,
    comparePassword
} = require('../utils/password.utils');

const AppError = require('../utils/appError');

class AuthService {

    constructor(userRepository, userPreferenceRepository) {
    this.userRepository = userRepository;
    this.userPreferenceRepository = userPreferenceRepository;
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
}

module.exports = AuthService;
