
class NotificationController {

    constructor(notificationService) {

        this.notificationService =
            notificationService;
    }

    async getNotifications(req, res, next) {

        try {

            const data =
                await this.notificationService
                    .getNotifications(
                        req.user.userId,
                        req.query
                    );

            return res.status(200).json({
                success: true,
                data
            });

        } catch (error) {
            next(error);
        }
    }

    async getUnreadCount(req, res, next) {

        try {

            const data =
                await this.notificationService
                    .getUnreadCount(
                        req.user.userId
                    );

            return res.status(200).json({
                success: true,
                data
            });

        } catch (error) {
            next(error);
        }
    }

    async markAsRead(req, res, next) {

        try {

            const data =
                await this.notificationService
                    .markAsRead(
                        req.user.userId,
                        req.params.id
                    );

            return res.status(200).json({
                success: true,
                message: 'Notification marked as read',
                data
            });

        } catch (error) {
            next(error);
        }
    }

    async markAllAsRead(req, res, next) {

        try {

            const data =
                await this.notificationService
                    .markAllAsRead(
                        req.user.userId
                    );

            return res.status(200).json({
                success: true,
                message: 'All notifications marked as read',
                data
            });

        } catch (error) {
            next(error);
        }
    }
}

module.exports = NotificationController;
