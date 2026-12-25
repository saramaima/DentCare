
const AppError = require('../utils/appError');

const {
    hashPassword,
    comparePassword
} = require('../utils/password.utils');

class SettingsService {

    constructor(settingsRepository) {

        this.settingsRepository =
            settingsRepository;
    }

    formatPreferences(preferences) {

        return {
            language: preferences.language,
            theme: preferences.theme,
            emailReminders:
                preferences.emailReminders
        };
    }

    async getProfile(userId) {

        const profile =
            await this.settingsRepository
                .getProfile(userId);

        if (!profile) {

            throw new AppError(
                'User not found',
                404
            );
        }

        return profile;
    }

    async updateProfile(userId, data) {

        return this.settingsRepository
            .updateProfile(userId, {
                fullName: data.fullName,
                phone: data.phone
            });
    }

    async getPreferences(userId) {

        const preferences =
            await this.settingsRepository
                .getPreferences(userId);

        return this.formatPreferences(
            preferences
        );
    }

    async updatePreferences(userId, data) {

        const allowed = {};

        for (const field of [
            'language',
            'theme',
            'emailReminders'
        ]) {

            if (data[field] !== undefined) {
                allowed[field] = data[field];
            }
        }

        const preferences =
            await this.settingsRepository
                .updatePreferences(
                    userId,
                    allowed
                );

        return this.formatPreferences(
            preferences
        );
    }

    async changePassword(userId, data) {

        const user =
            await this.settingsRepository
                .getPassword(userId);

        if (!user || !user.is_active) {

            throw new AppError(
                'Account unavailable',
                401
            );
        }

        const valid = await comparePassword(
            data.currentPassword,
            user.password_hash
        );

        if (!valid) {

            throw new AppError(
                'Incorrect current password',
                400
            );
        }

        const samePassword =
            await comparePassword(
                data.newPassword,
                user.password_hash
            );

        if (samePassword) {

            throw new AppError(
                'New password must be different',
                400
            );
        }

        const newHash =
            await hashPassword(
                data.newPassword
            );

        const result =
            await this.settingsRepository
                .updatePassword(
                    userId,
                    user.password_hash,
                    newHash
                );

        if (result.count !== 1) {

            throw new AppError(
                'Account changed. Please try again.',
                409
            );
        }

        return {
            message:
                'Password changed successfully'
        };
    }
}

module.exports = SettingsService;
