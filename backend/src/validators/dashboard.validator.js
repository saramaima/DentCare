
const { query } =
    require('express-validator');

const { DateTime } =
    require('luxon');

const validateDate = value => {

    if (
        typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {

        throw new Error(
            'Date must use YYYY-MM-DD format'
        );
    }

    const date = DateTime.fromISO(
        value,
        { zone: 'UTC' }
    );

    if (
        !date.isValid ||
        date.toISODate() !== value
    ) {

        throw new Error(
            'Invalid calendar date'
        );
    }

    return true;
};

const reportValidator = [

    query('fromDate')
        .optional()
        .custom(validateDate),

    query('toDate')
        .optional()
        .custom(validateDate)
];

module.exports = {
    reportValidator
};
