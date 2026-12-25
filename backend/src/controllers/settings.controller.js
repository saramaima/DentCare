
class SettingsController {

    constructor(settingsService) {

        this.settingsService =
            settingsService;
    }

    async getProfile(req, res, next) {

        try {

            const data =
                await this.settingsService
                    .getProfile(req.user.userId);

            return res.status(200).json({
                success: true,
                data
            });

        } catch (error) {
            next(error);
        }
    }

    async updateProfile(req, res, next) {

        try {

            const data =
                await this.settingsService
                    .updateProfile(
                        req.user.userId,
                        req.body
                    );

            return res.status(200).json({
                success: true,
                message: 'Profile updated',
                data
            });

        } catch (error) {
            next(error);
        }
    }

    async getPreferences(req, res, next) {

        try {

            const data =
                await this.settingsService
                    .getPreferences(
                        req.user.userId
                    );

            return res.status(200).json({
                success: true,
                data
            });

        } catch (error) {
            next(error);
        }
    }

    async updatePreferences(req, res, next) {

        try {

            const data =
                await this.settingsService
                    .updatePreferences(
                        req.user.userId,
                        req.body
                    );

            return res.status(200).json({
                success: true,
                message: 'Preferences updated',
                data
            });

        } catch (error) {
            next(error);
        }
    }

    async changePassword(req, res, next) {

        try {

            const result =
                await this.settingsService
                    .changePassword(
                        req.user.userId,
                        req.body
                    );

            return res.status(200).json({
                success: true,
                message: result.message
            });

        } catch (error) {
            next(error);
        }
    }
}

module.exports = SettingsController;
