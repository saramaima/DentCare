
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
            throw new Error(
                'Invalid request body'
            );
        }

        if (
            Object.keys(value).some(
                key => !fields.includes(key)
            )
        ) {
            throw new Error(
                'Unsupported fields'
            );
        }

        return true;
    });

const invoiceIdValidator = [

    param('id')
        .isInt({
            min: 1,
            max: 2147483647
        })
        .toInt()
];

const invoiceListValidator = [

    query('search')
        .optional()
        .isString()
        .bail()
        .trim()
        .isLength({
            min: 1,
            max: 100
        }),

    query('paymentStatus')
        .optional()
        .isString()
        .bail()
        .isIn(['PAID', 'UNPAID']),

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

    query('sortBy')
        .optional()
        .isString()
        .bail()
        .isIn([
            'createdAt',
            'finalAmount',
            'totalAmount',
            'paidAt'
        ]),

    query('sortOrder')
        .optional()
        .isString()
        .bail()
        .isIn(['asc', 'desc'])
];

const updateDiscountValidator = [

    allowOnly(['discount']),

    body('discount').custom(value => {

        if (
            !['number', 'string'].includes(
                typeof value
            ) ||
            !/^\d{1,8}(\.\d{1,2})?$/.test(
                String(value)
            )
        ) {
            throw new Error(
                'Discount must be a valid non-negative amount'
            );
        }

        return true;
    })
];

const paymentValidator = [

    allowOnly(['confirmed']),

    body('confirmed').custom(value => {

        if (value !== true) {
            throw new Error(
                'Payment must be confirmed'
            );
        }

        return true;
    })
];

module.exports = {
    invoiceIdValidator,
    invoiceListValidator,
    updateDiscountValidator,
    paymentValidator
};
