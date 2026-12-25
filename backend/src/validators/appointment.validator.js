
const {
    body,
    param,
    query
} = require('express-validator');

const statuses = [
    'CONFIRMED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
    'NO_SHOW'
];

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

const validateId = value => {

    if (
        !Number.isInteger(value) ||
        value < 1 ||
        value > 2147483647
    ) {
        throw new Error('Invalid ID');
    }

    return true;
};

const validateStartAt = value => {

    if (
        typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)
    ) {
        throw new Error(
            'startAt must be a UTC ISO timestamp'
        );
    }

    const date = new Date(value);

    if (
        Number.isNaN(date.getTime()) ||
        date.toISOString() !== (
            value.includes('.')
                ? value
                : value.replace('Z', '.000Z')
        )
    ) {
        throw new Error('Invalid appointment date');
    }

    if (date <= new Date()) {
        throw new Error(
            'Appointment must be in the future'
        );
    }

    if (
        date.getUTCSeconds() !== 0 ||
        date.getUTCMilliseconds() !== 0
    ) {
        throw new Error(
            'Appointment time must use whole minutes'
        );
    }

    return true;
};

const appointmentIdValidator = [

    param('id')
        .isInt({
            min: 1,
            max: 2147483647
        })
        .toInt()
];

const createAppointmentValidator = [

    allowOnly([
        'patientId',
        'doctorId',
        'serviceId',
        'startAt',
        'notes'
    ]),

    body('patientId')
        .optional()
        .custom(validateId),

    body('doctorId')
        .custom(validateId),

    body('serviceId')
        .custom(validateId),

    body('startAt')
        .custom(validateStartAt),

    body('notes')
        .optional({ values: 'null' })
        .isString()
        .bail()
        .trim()
        .isLength({ max: 1000 })
];

const appointmentListValidator = [
    query('search').optional().isString().bail().trim().isLength({max:100}),

    query('doctorId')
        .optional()
        .isString()
        .bail()
        .isInt({
            min: 1,
            max: 2147483647
        }),

    query('patientId')
        .optional()
        .isString()
        .bail()
        .isInt({
            min: 1,
            max: 2147483647
        }),

    query('serviceId')
        .optional()
        .isString()
        .bail()
        .isInt({
            min: 1,
            max: 2147483647
        }),

    query('status')
        .optional()
        .isString()
        .bail()
        .isIn(statuses),

    query('fromDate')
        .optional()
        .isString()
        .bail()
        .matches(/^\d{4}-\d{2}-\d{2}$/)
        .isISO8601({ strict: true }),

    query('toDate')
        .optional()
        .isString()
        .bail()
        .matches(/^\d{4}-\d{2}-\d{2}$/)
        .isISO8601({ strict: true }),

    query('page')
        .optional()
        .isString()
        .bail()
        .isInt({
            min: 1,
            max: 1000000
        }),

    query('limit')
        .optional()
        .isString()
        .bail()
        .isInt({
            min: 1,
            max: 100
        }),

    query('sortOrder')
        .optional()
        .isString()
        .bail()
        .isIn(['asc', 'desc'])
];

const availableSlotsValidator = [
    query('findNext').optional().isString().bail().isIn(['true','false']),
    query('patientId').optional().isString().bail().isInt({min:1,max:2147483647}),

    query('doctorId')
        .isString()
        .bail()
        .isInt({
            min: 1,
            max: 2147483647
        }),

    query('serviceId')
        .isString()
        .bail()
        .isInt({
            min: 1,
            max: 2147483647
        }),

    query('date')
        .isString()
        .bail()
        .matches(/^\d{4}-\d{2}-\d{2}$/)
        .isISO8601({ strict: true })
];

const rescheduleValidator = [

    allowOnly(['startAt']),

    body('startAt')
        .custom(validateStartAt)
];

const appointmentStatusValidator = [

    allowOnly(['status']),

    body('status')
        .isString()
        .bail()
        .isIn([
            'IN_PROGRESS',
            'COMPLETED',
            'CANCELLED',
            'NO_SHOW'
        ])
];

module.exports = {
    appointmentIdValidator,
    createAppointmentValidator,
    appointmentListValidator,
    availableSlotsValidator,
    rescheduleValidator,
    appointmentStatusValidator
};
