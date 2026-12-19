
const express = require('express');
const { rateLimit } = require('express-rate-limit');

const {
    registerValidator,
    loginValidator,
    verifyOtpValidator
} = require('../validators/auth.validator');

const validate =
    require('../middleware/validation.middleware');

const createAuthRouter = (authController) => {
    const router = express.Router();

    const loginLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 10,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: {
            success: false,
            message: 'Too many login requests. Please try again later.'
        }
    });

    const otpLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 20,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: {
            success: false,
            message: 'Too many verification requests. Please try again later.'
        }
    });

    router.post(
        '/register',
        registerValidator,
        validate,
        (req, res, next) =>
            authController.register(req, res, next)
    );

    router.post(
        '/login',
        loginLimiter,
        loginValidator,
        validate,
        (req, res, next) =>
            authController.login(req, res, next)
    );

    router.post(
        '/verify-otp',
        otpLimiter,
        verifyOtpValidator,
        validate,
        (req, res, next) =>
            authController.verifyOTP(req, res, next)
    );

    return router;
};

module.exports = createAuthRouter;
