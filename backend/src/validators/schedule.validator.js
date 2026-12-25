
const {
    body,
    param,
    query
} = require('express-validator');

const allowOnly = fields =>
    body().custom(value => {

        if (
            !value ||
            typeof value !== 'object' ||
            Array.isArray(value) ||
            Object.keys(value).length === 0
        ) {
            throw new Error('Invalid request body');
        }

        if (
            Object.keys(value).some(
                key => !fields.includes(key)
            )
        ) {
            throw new Error('Unsupported fields');
        }

        return true;
    });

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const timePattern =
    /^([01]\d|2[0-3]):[0-5]\d$/;

const validateDoctorId = value => {

    if (
        !Number.isInteger(value) ||
        value < 1 ||
        value > 2147483647
    ) {
        throw new Error('Invalid doctor ID');
    }

    return true;
};

const scheduleIdValidator = [
    param('id')
        .isInt({ min: 1, max: 2147483647 })
        .toInt()
];

const scheduleListValidator = [

    query('doctorId')
        .optional()
        .isString()
        .bail()
        .isInt({ min: 1, max: 2147483647 }),

    query('fromDate')
        .optional()
        .isString()
        .bail()
        .matches(datePattern),

    query('toDate')
        .optional()
        .isString()
        .bail()
        .matches(datePattern),

    query('isAvailable')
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

    query('sortOrder')
        .optional()
        .isString()
        .bail()
        .isIn(['asc', 'desc'])
];

const createScheduleValidator = [

    allowOnly([
        'doctorId',
        'workDate',
        'startTime',
        'endTime'
    ]),

    body('doctorId')
        .custom(validateDoctorId),

    body('workDate')
        .isString()
        .bail()
        .matches(datePattern),

    body('startTime')
        .isString()
        .bail()
        .matches(timePattern),

    body('endTime')
        .isString()
        .bail()
        .matches(timePattern)
];

const updateScheduleValidator = [

    allowOnly([
        'workDate',
        'startTime',
        'endTime'
    ]),

    body('workDate')
        .optional()
        .isString()
        .bail()
        .matches(datePattern),

    body('startTime')
        .optional()
        .isString()
        .bail()
        .matches(timePattern),

    body('endTime')
        .optional()
        .isString()
        .bail()
        .matches(timePattern)
];

const scheduleStatusValidator = [

    allowOnly(['isAvailable']),

    body('isAvailable')
        .custom(value => {

            if (typeof value !== 'boolean') {
                throw new Error(
                    'isAvailable must be boolean'
                );
            }

            return true;
        })
];

const bulkFields = [
    'doctorId',
    'workDates',
    'startTime',
    'endTime'
];

const bulkRules = () => [

    body('doctorId')
        .custom(validateDoctorId),

    body('workDates')
        .isArray({ min: 1, max: 31 })
        .bail()
        .custom(dates => {

            if (
                dates.some(date =>
                    typeof date !== 'string' ||
                    !datePattern.test(date)
                )
            ) {
                throw new Error(
                    'Invalid work dates'
                );
            }

            if (
                new Set(dates).size !==
                dates.length
            ) {
                throw new Error(
                    'Duplicate dates are not allowed'
                );
            }

            return true;
        }),

    body('startTime')
        .isString()
        .bail()
        .matches(timePattern),

    body('endTime')
        .isString()
        .bail()
        .matches(timePattern)
];

const previewBulkValidator = [

    allowOnly(bulkFields),

    ...bulkRules()
];

const confirmBulkValidator = [

    allowOnly([
        ...bulkFields,
        'confirmed'
    ]),

    ...bulkRules(),

    body('confirmed')
        .custom(value => {

            if (value !== true) {
                throw new Error(
                    'Bulk confirmation is required'
                );
            }

            return true;
        })
];

module.exports = {
    scheduleIdValidator,
    scheduleListValidator,
    createScheduleValidator,
    updateScheduleValidator,
    scheduleStatusValidator,
    previewBulkValidator,
    confirmBulkValidator
};
