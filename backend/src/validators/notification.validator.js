
const {
    query,
    param
} = require('express-validator');

const listNotificationsValidator = [

    query('page')
        .optional()
        .isInt({
            min: 1,
            max: 100000
        }),

    query('limit')
        .optional()
        .isInt({
            min: 1,
            max: 100
        }),

    query('isRead')
        .optional()
        .isString()
        .bail()
        .isIn(['true', 'false']),

    query('type')
        .optional()
        .isString()
        .bail()
        .isIn([
            'APPOINTMENT',
            'INVOICE',
            'REMINDER',
            'SYSTEM'
        ])
];

const notificationIdValidator = [

    param('id')
        .isMongoId()
        .withMessage(
            'Invalid notification ID'
        )
];

module.exports = {
    listNotificationsValidator,
    notificationIdValidator
};
