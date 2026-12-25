
const AppError = require('../utils/appError');

class NotificationService {

    constructor(notificationRepository) {

        this.notificationRepository =
            notificationRepository;
    }

    formatNotification(notification) {

        return {
            id: String(notification._id),
            title: notification.title,
            message: notification.message,
            type: notification.type,
            referenceId:
                notification.referenceId ?? null,
            isRead: notification.isRead,
            readAt: notification.readAt,
            createdAt: notification.createdAt
        };
    }

    async getNotifications(userId, query) {

        const filters = {
            page: Number(query.page || 1),
            limit: Number(query.limit || 10),
            type: query.type
        };

        if (query.isRead !== undefined) {
            filters.isRead =
                query.isRead === 'true';
        }

        const result =
            await this.notificationRepository
                .findAll(userId, filters);

        return {
            notifications:
                result.notifications.map(
                    notification =>
                        this.formatNotification(
                            notification
                        )
                ),
            pagination: result.pagination,
            unreadCount: await this.notificationRepository.countUnread(userId)
        };
    }

    async getUnreadCount(userId) {

        const count =
            await this.notificationRepository
                .countUnread(userId);

        return {
            unreadCount: count
        };
    }

    async markAsRead(userId, notificationId) {

        const notification =
            await this.notificationRepository
                .markAsRead(
                    userId,
                    notificationId
                );

        if (!notification) {

            throw new AppError(
                'Notification not found',
                404
            );
        }

        return this.formatNotification(
            notification
        );
    }

    async markAllAsRead(userId) {

        const result =
            await this.notificationRepository
                .markAllAsRead(userId);

        return {
            updatedCount: result.modifiedCount
        };
    }

    async createNotification(data) {

        return this.notificationRepository
            .create({
                userId: data.userId,
                title: data.title,
                message: data.message,
                type: data.type,
                referenceId: data.referenceId
            });
    }
}

module.exports = NotificationService;
