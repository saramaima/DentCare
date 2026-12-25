
const express = require('express');

const authenticate =
    require('../middleware/auth.middleware');

const authorize =
    require('../middleware/role.middleware');

const validate =
    require('../middleware/validation.middleware');

const LoginRateLimit =
    require('../models/loginRateLimit.model');

const LoginRateLimitRepository =
    require('../repositories/loginRateLimit.repository');

const {
    profileValidator,
    preferencesValidator,
    passwordValidator
} = require('../validators/settings.validator');

const createSettingsRouter = (
    settingsController,
    activeAccount,
    rateLimitRepository =
        new LoginRateLimitRepository(LoginRateLimit)
) => {

    const router = express.Router();

    const passwordLimiter = async (
        req, res, next
    ) => {
        try {
            const reservation =
                await rateLimitRepository
                    .reservePasswordChangeAttempt(
                        req.user.userId
                    );

            if (!reservation) {
                return res.status(429).json({
                    success: false,
                    message:
                        'Too many password change attempts'
                });
            }

            return next();

        } catch (error) {
            return next(error);
        }
    };

    router.use(authenticate);
    router.use(activeAccount);

    router.use(
        authorize(
            'ADMIN',
            'DOCTOR',
            'PATIENT'
        )
    );

    router.get(
        '/profile',
        (req, res, next) =>
            settingsController.getProfile(
                req, res, next
            )
    );

    router.patch(
        '/profile',
        profileValidator,
        validate,
        (req, res, next) =>
            settingsController.updateProfile(
                req, res, next
            )
    );

    router.get(
        '/preferences',
        (req, res, next) =>
            settingsController.getPreferences(
                req, res, next
            )
    );

    router.patch(
        '/preferences',
        preferencesValidator,
        validate,
        (req, res, next) =>
            settingsController.updatePreferences(
                req, res, next
            )
    );

    router.patch(
        '/password',
        passwordLimiter,
        passwordValidator,
        validate,
        (req, res, next) =>
            settingsController.changePassword(
                req, res, next
            )
    );

    return router;
};

module.exports = createSettingsRouter;
