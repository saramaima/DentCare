
const {
    body,
    param,
    query
} = require('express-validator');

const {
    registerValidator
} = require('./auth.validator');

const patientIdValidator = [
    param('id')
        .isInt({ min: 1, max: 2147483647 })
        .withMessage('Invalid patient ID')
        .toInt()
];

const patientListValidator = [

    query('search')
        .optional()
        .isString()
        .bail()
        .trim()
        .isLength({ max: 100 }),

    query('gender')
        .optional()
        .isString()
        .bail()
        .isIn(['MALE', 'FEMALE']),

    query('isActive')
        .optional()
        .isString()
        .bail()
        .isIn(['true', 'false']),

    query('page')
        .optional()
        .isInt({ min: 1, max: 1000000 }),

    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 }),

    query('sortBy')
        .optional()
        .isString()
        .bail()
        .isIn([
            'name',
            'dateOfBirth',
            'createdAt'
        ]),

    query('sortOrder')
        .optional()
        .isString()
        .bail()
        .isIn(['asc', 'desc'])
];

const allowOnly = (allowedFields) => {

    return body().custom(value => {

        if (
            !value ||
            typeof value !== 'object' ||
            Array.isArray(value)
        ) {
            throw new Error('Invalid request body');
        }

        const fields = Object.keys(value);

        if (fields.length === 0) {
            throw new Error(
                'At least one field is required'
            );
        }

        if (
            fields.some(
                field => !allowedFields.includes(field)
            )
        ) {
            throw new Error(
                'Request contains unsupported fields'
            );
        }

        return true;
    });
};

const profileFields = [
    'fullName',
    'phone',
    'address'
];

const commonProfileValidators = [

    body('fullName')
        .optional()
        .isString()
        .bail()
        .trim()
        .isLength({ min: 3, max: 100 }),

    body('phone')
        .optional()
        .isString()
        .bail()
        .trim()
        .matches(/^\+?[0-9]{8,15}$/),

    body('address')
        .optional({ values: 'null' })
        .isString()
        .bail()
        .trim()
        .isLength({ max: 255 })
];

const createPatientValidator = [

    allowOnly([
        'fullName',
        'email',
        'password',
        'phone',
        'dateOfBirth',
        'gender',
        'address'
    ]),

    ...registerValidator
];

const updatePatientValidator = [

    allowOnly([
        ...profileFields,
        'dateOfBirth',
        'gender'
    ]),

    ...commonProfileValidators,

    body('dateOfBirth')
        .optional()
        .isString()
        .bail()
        .matches(/^\d{4}-\d{2}-\d{2}$/)
        .bail()
        .isISO8601({ strict: true })
        .bail()
        .custom(value => {

            const date = new Date(value);

            const today =
                new Date().toISOString().slice(0, 10);

            return date.getUTCFullYear() >= 1900 &&
                value <= today;
        })
        .withMessage('Invalid birth date'),

    body('gender')
        .optional()
        .isString()
        .bail()
        .isIn(['MALE', 'FEMALE'])
];

const updateMyProfileValidator = [

    allowOnly(profileFields),

    ...commonProfileValidators
];

const patientStatusValidator = [

    allowOnly(['isActive']),

    body('isActive')
        .custom(value => {

            if (typeof value !== 'boolean') {
                throw new Error(
                    'isActive must be a boolean'
                );
            }

            return true;
        })
];

module.exports = {
    patientIdValidator,
    patientListValidator,
    createPatientValidator,
    updatePatientValidator,
    updateMyProfileValidator,
    patientStatusValidator
};
