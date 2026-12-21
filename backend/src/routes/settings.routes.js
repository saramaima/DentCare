
const express = require('express');

const { rateLimit } =
    require('express-rate-limit');

const authenticate =
    require('../middleware/auth.middleware');

const authorize =
    require('../middleware/role.middleware');

const validate =
    require('../middleware/validation.middleware');

const {
    profileValidator,
    preferencesValidator,
    passwordValidator
} = require('../validators/settings.validator');

const createSettingsRouter = (
    settingsController,
    activeAccount
) => {

    const router = express.Router();

    const passwordLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 5,

        keyGenerator: req =>
            String(req.user.userId),

        standardHeaders: 'draft-8',
        legacyHeaders: false,

        message: {
            success: false,
            message:
                'Too many password change attempts'
        }
    });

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
