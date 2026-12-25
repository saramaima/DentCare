
const {
    body,
    param,
    query
} = require('express-validator');

const serviceIdValidator = [
    param('id')
        .isInt({ min: 1, max: 2147483647 })
        .withMessage('Invalid service ID')
        .toInt()
];

const serviceListValidator = [

    query('search')
        .optional()
        .isString()
        .bail()
        .trim()
        .isLength({ max: 100 }),

    query('isActive')
        .optional()
        .isString()
        .bail()
        .isIn(['true', 'false']),

    query('minPrice')
        .optional()
        .isString()
        .bail()
        .isFloat({ min: 0, max: 99999999.99 }),

    query('maxPrice')
        .optional()
        .isString()
        .bail()
        .isFloat({ min: 0, max: 99999999.99 }),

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
            'price',
            'duration',
            'createdAt'
        ]),

    query('sortOrder')
        .optional()
        .isString()
        .bail()
        .isIn(['asc', 'desc'])
];

const allowOnly = allowedFields =>
    body().custom(value => {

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

const validatePrice = value => {

    if (
        typeof value !== 'number' &&
        typeof value !== 'string'
    ) {
        throw new Error('Invalid price');
    }

    if (
        !/^\d{1,8}(\.\d{1,2})?$/.test(String(value)) ||
        Number(value) < 0 ||
        Number(value) > 99999999.99
    ) {
        throw new Error(
            'Price must be non-negative with at most two decimal places'
        );
    }

    return true;
};

const validateDuration = value => {

    if (
        !Number.isInteger(value) ||
        value < 5 ||
        value > 480
    ) {
        throw new Error(
            'Duration must be between 5 and 480 minutes'
        );
    }

    return true;
};

const serviceFields = [
    'name',
    'description',
    'price',
    'durationMinutes'
];

const createServiceValidator = [

    allowOnly(serviceFields),

    body('name')
        .isString()
        .bail()
        .trim()
        .isLength({ min: 3, max: 100 }),

    body('description')
        .optional({ values: 'null' })
        .isString()
        .bail()
        .trim()
        .isLength({ max: 2000 }),

    body('price')
        .custom(validatePrice),

    body('durationMinutes')
        .custom(validateDuration)
];

const updateServiceValidator = [

    allowOnly(serviceFields),

    body('name')
        .optional()
        .isString()
        .bail()
        .trim()
        .isLength({ min: 3, max: 100 }),

    body('description')
        .optional({ values: 'null' })
        .isString()
        .bail()
        .trim()
        .isLength({ max: 2000 }),

    body('price')
        .optional()
        .custom(validatePrice),

    body('durationMinutes')
        .optional()
        .custom(validateDuration)
];

const serviceStatusValidator = [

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

const serviceDoctorsValidator = [

    allowOnly(['doctorIds']),

    body('doctorIds')
        .isArray({ max: 100 })
        .withMessage(
            'doctorIds must be an array of up to 100 IDs'
        )
        .bail()
        .custom(ids => {

            if (
                ids.some(id =>
                    !Number.isInteger(id) ||
                    id < 1 ||
                    id > 2147483647
                )
            ) {
                throw new Error(
                    'Invalid doctor ID'
                );
            }

            if (new Set(ids).size !== ids.length) {
                throw new Error(
                    'Duplicate doctor IDs are not allowed'
                );
            }

            return true;
        })
];

module.exports = {
    serviceIdValidator,
    serviceListValidator,
    createServiceValidator,
    updateServiceValidator,
    serviceStatusValidator,
    serviceDoctorsValidator
};
