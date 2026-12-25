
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



const registerValidator = [

    body('fullName')
        .isString()
        .withMessage('Full name must be text')
        .bail()
        .trim()
        .isLength({ min: 3, max: 100 })
        .withMessage('Full name must be 3 to 100 characters'),

    body('email')
    .isString()
    .withMessage('Email must be a string')
    .bail()
    .trim()
    .isEmail()
    .withMessage('Please enter a valid email')
    .bail()
    .isLength({ max: 255 })
    .toLowerCase(),


    body('password')
        .isString()
        .bail()
        .isLength({ min: 8 })
        .withMessage('Password must be at least 8 characters')
        .bail()
        .custom(value => Buffer.byteLength(value, 'utf8') <= 72)
        .withMessage('Password must not exceed 72 bytes')
        .matches(/[A-Z]/)
        .withMessage('Password must contain an uppercase letter')
        .matches(/[a-z]/)
        .withMessage('Password must contain a lowercase letter')
        .matches(/[0-9]/)
        .withMessage('Password must contain a number'),

    body('phone')
        .isString()
        .bail()
        .trim()
        .matches(/^\+?[0-9]{8,15}$/)
        .withMessage('Please enter a valid phone number'),

    body('dateOfBirth')
        .isString()
        .bail()
        .matches(/^\d{4}-\d{2}-\d{2}$/)
        .withMessage('Date must be YYYY-MM-DD')
        .bail()
        .isISO8601({ strict: true })
        .withMessage('Please enter a valid birth date')
        .bail()
        .custom(value => {
            const date = new Date(value);
            const today = new Date().toISOString().slice(0, 10);

            return date.getUTCFullYear() >= 1900 &&
                value <= today;
        })
        .withMessage('Birth date must be valid and not in the future'),

    body('gender')
    .isString()
    .bail()
    .isIn(['MALE', 'FEMALE'])
    .withMessage('Gender must be MALE or FEMALE'),

    body('address')
        .optional()
        .isString()
        .bail()
        .trim()
        .isLength({ max: 255 })
        .withMessage('Address must not exceed 255 characters'),

    body('role')
        .not()
        .exists()
        .withMessage('Role cannot be specified during registration')

];

module.exports = {
    loginValidator,
    verifyOtpValidator,
    registerValidator
};
