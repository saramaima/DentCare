
class NotificationRepository {

    constructor(notificationModel) {
        this.notificationModel = notificationModel;
    }

    async findAll(userId, filters) {

        const query = { userId };

        if (filters.isRead !== undefined) {
            query.isRead = filters.isRead;
        }

        if (filters.type) {
            query.type = filters.type;
        }

        const skip =
            (filters.page - 1) * filters.limit;

        const [notifications, total] =
            await Promise.all([

                this.notificationModel
                    .find(query)
                    .sort({ createdAt: -1, _id: -1 })
                    .skip(skip)
                    .limit(filters.limit)
                    .lean(),

                this.notificationModel
                    .countDocuments(query)
            ]);

        return {
            notifications,
            pagination: {
                page: filters.page,
                limit: filters.limit,
                total,
                totalPages:
                    Math.ceil(total / filters.limit)
            }
        };
    }

    async countUnread(userId) {

        return this.notificationModel
            .countDocuments({
                userId,
                isRead: false
            });
    }

    async markAsRead(userId, notificationId) {

        const updated =
            await this.notificationModel
                .findOneAndUpdate(
                    {
                        _id: notificationId,
                        userId,
                        isRead: false
                    },
                    {
                        $set: {
                            isRead: true,
                            readAt: new Date()
                        }
                    },
                    {
                        returnDocument: 'after'
                    }
                ).lean();

        if (updated) {
            return updated;
        }

        return this.notificationModel
            .findOne({
                _id: notificationId,
                userId
            }).lean();
    }

    async markAllAsRead(userId) {

        return this.notificationModel
            .updateMany(
                {
                    userId,
                    isRead: false
                },
                {
                    $set: {
                        isRead: true,
                        readAt: new Date()
                    }
                }
            );
    }

    async create(data) {

        return this.notificationModel
            .create(data);
    }
}

module.exports = NotificationRepository;
