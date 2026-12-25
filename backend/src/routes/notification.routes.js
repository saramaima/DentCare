
const express = require('express');

const authenticate =
    require('../middleware/auth.middleware');

const authorize =
    require('../middleware/role.middleware');

const validate =
    require('../middleware/validation.middleware');

const {
    listNotificationsValidator,
    notificationIdValidator
} = require('../validators/notification.validator');

const createNotificationRouter = (
    notificationController,
    activeAccount
) => {

    const router = express.Router();

    router.use(authenticate);

    router.use(activeAccount);

    router.use(
        authorize(
            'ADMIN',
            'DOCTOR',
            'PATIENT'
        )
    );

    router.get(
        '/',
        listNotificationsValidator,
        validate,
        (req, res, next) =>
            notificationController
                .getNotifications(
                    req, res, next
                )
    );

    router.get(
        '/unread-count',
        (req, res, next) =>
            notificationController
                .getUnreadCount(
                    req, res, next
                )
    );

    router.patch(
        '/read-all',
        (req, res, next) =>
            notificationController
                .markAllAsRead(
                    req, res, next
                )
    );

    router.patch(
        '/:id/read',
        notificationIdValidator,
        validate,
        (req, res, next) =>
            notificationController
                .markAsRead(
                    req, res, next
                )
    );

    return router;
};

module.exports = createNotificationRouter;
