
const {
    body,
    param,
    query
} = require('express-validator');

const doctorIdValidator = [
    param('id')
        .isInt({ min: 1, max: 2147483647 })
        .withMessage('Invalid doctor ID')
        .toInt()
];

const doctorListValidator = [

    query('search')
        .optional()
        .isString()
        .bail()
        .trim()
        .isLength({ max: 100 }),

    query('specialization')
        .optional()
        .isString()
        .bail()
        .trim()
        .isLength({ min: 1, max: 100 }),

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
        .isIn([
            'name',
            'specialization',
            'experience'
        ]),

    query('sortOrder')
        .optional()
        .isIn(['asc', 'desc'])
];

const createDoctorValidator = [

    body('fullName')
        .isString()
        .bail()
        .trim()
        .isLength({ min: 3, max: 100 })
        .withMessage('Invalid full name'),

    body('email')
        .isString()
        .bail()
        .trim()
        .isEmail()
        .bail()
        .isLength({ max: 255 })
        .toLowerCase(),

    body('password')
        .isString()
        .bail()
        .isLength({ min: 8 })
        .bail()
        .custom(value =>
            Buffer.byteLength(value, 'utf8') <= 72
        )
        .matches(/[A-Z]/)
        .matches(/[a-z]/)
        .matches(/[0-9]/)
        .withMessage('Invalid password'),

    body('phone')
        .isString()
        .bail()
        .trim()
        .matches(/^\+?[0-9]{8,15}$/),

    body('specialization')
        .isString()
        .bail()
        .trim()
        .isLength({ min: 2, max: 100 }),

    body('licenseNumber')
        .isString()
        .bail()
        .trim()
        .isLength({ min: 2, max: 50 }),

    body('experienceYears')
        .isInt({ min: 0, max: 70 })
        .toInt(),

    body('bio')
        .optional({ values: 'null' })
        .isString()
        .bail()
        .trim()
        .isLength({ max: 2000 }),

    body('role')
        .not()
        .exists(),

    body('isActive')
        .not()
        .exists()
];

const updateDoctorValidator = [

    body().custom(value => {

        const allowedFields = [
            'fullName',
            'phone',
            'specialization',
            'licenseNumber',
            'experienceYears',
            'bio'
        ];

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
    }),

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

    body('specialization')
        .optional()
        .isString()
        .bail()
        .trim()
        .isLength({ min: 2, max: 100 }),

    body('licenseNumber')
        .optional()
        .isString()
        .bail()
        .trim()
        .isLength({ min: 2, max: 50 }),

    body('experienceYears')
        .optional()
        .isInt({ min: 0, max: 70 })
        .toInt(),

    body('bio')
        .optional({ values: 'null' })
        .isString()
        .bail()
        .trim()
        .isLength({ max: 2000 })
];

const doctorStatusValidator = [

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
    doctorIdValidator,
    doctorListValidator,
    createDoctorValidator,
    updateDoctorValidator,
    doctorStatusValidator
};
