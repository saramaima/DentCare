
const { body } =
    require('express-validator');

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

const profileValidator = [

    allowOnly([
        'fullName',
        'phone'
    ]),

    body('fullName')
        .optional()
        .isString()
        .bail()
        .trim()
        .isLength({
            min: 3,
            max: 100
        }),

    body('phone')
        .optional()
        .isString()
        .bail()
        .trim()
        .matches(/^\+?[0-9]{7,15}$/)
];

const preferencesValidator = [

    allowOnly([
        'language',
        'theme',
        'emailReminders'
    ]),

    body('language')
        .optional()
        .isString()
        .bail()
        .isIn(['en', 'ar']),

    body('theme')
        .optional()
        .isString()
        .bail()
        .isIn([
            'light',
            'dark',
            'system'
        ]),

    body('emailReminders')
        .optional()
        .custom(value => {

            if (typeof value !== 'boolean') {

                throw new Error(
                    'Email reminders must be boolean'
                );
            }

            return true;
        })
];

const passwordValidator = [

    allowOnly([
        'currentPassword',
        'newPassword',
        'confirmPassword'
    ]),

    body('currentPassword')
        .isString()
        .bail()
        .notEmpty()
        .bail()
        .custom(value =>
            Buffer.byteLength(value, 'utf8') <= 72
        ),

    body('newPassword')
        .isString()
        .bail()
        .isLength({ min: 8 })
        .bail()
        .custom(value => {

            if (
                Buffer.byteLength(
                    value,
                    'utf8'
                ) > 72
            ) {

                throw new Error(
                    'Password is too long'
                );
            }

            if (
                !/[A-Z]/.test(value) ||
                !/[a-z]/.test(value) ||
                !/[0-9]/.test(value)
            ) {

                throw new Error(
                    'Password must contain uppercase, lowercase and number'
                );
            }

            return true;
        }),

    body('confirmPassword')
        .isString()
        .bail()
        .custom((value, { req }) => {

            if (value !== req.body.newPassword) {

                throw new Error(
                    'Passwords do not match'
                );
            }

            return true;
        })
];

module.exports = {
    profileValidator,
    preferencesValidator,
    passwordValidator
};
