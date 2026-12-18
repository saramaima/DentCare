
const { body } = require('express-validator');

const loginValidator = [
    body('email')
        .isString()
        .withMessage('Email must be a string')
        .bail()
        .trim()
        .isEmail()
        .withMessage('Please enter a valid email'),

    body('password')
        .isString()
        .withMessage('Password must be a string')
        .bail()
        .notEmpty()
        .withMessage('Password is required')
        .bail()
        .custom(value => {
            if (Buffer.byteLength(value, 'utf8') > 72) {
                throw new Error('Password is too long');
            }

            return true;
        })
];

const verifyOtpValidator = [
    body('challengeId')
        .isString()
        .withMessage('Challenge ID is required')
        .bail()
        .isUUID(4)
        .withMessage('Invalid challenge ID'),

    body('otp')
        .isString()
        .withMessage('OTP must be a string')
        .bail()
        .matches(/^[0-9]{6}$/)
        .withMessage('OTP must contain exactly 6 digits')
];

module.exports = {
    loginValidator,
    verifyOtpValidator
};
