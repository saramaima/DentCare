
class SettingsRepository {

    constructor(prisma, preferenceModel) {

        this.prisma = prisma;
        this.preferenceModel = preferenceModel;
    }

    async getProfile(userId) {

        return this.prisma.user.findUnique({
            where: {
                user_id: userId
            },
            select: {
                user_id: true,
                full_name: true,
                email: true,
                phone: true,
                role: true,
                created_at: true
            }
        });
    }

    async updateProfile(userId, data) {

        return this.prisma.user.update({
            where: {
                user_id: userId
            },
            data: {
                ...(data.fullName !== undefined && {
                    full_name: data.fullName
                }),

                ...(data.phone !== undefined && {
                    phone: data.phone
                })
            },
            select: {
                user_id: true,
                full_name: true,
                email: true,
                phone: true,
                role: true,
                created_at: true
            }
        });
    }

    async getPreferences(userId) {

        return this.preferenceModel.findOneAndUpdate(
            { userId },

            {
                $setOnInsert: {
                    userId,
                    language: 'en',
                    theme: 'light',
                    emailReminders: true
                }
            },

            {
                upsert: true,
                returnDocument: 'after',
                runValidators: true
            }
        ).lean();
    }

    async updatePreferences(userId, data) {

        return this.preferenceModel.findOneAndUpdate(
            { userId },

            {
                $set: data,

                $setOnInsert: {
                    userId
                }
            },

            {
                upsert: true,
                returnDocument: 'after',
                runValidators: true,
                setDefaultsOnInsert: true
            }
        ).lean();
    }

    async getPassword(userId) {

        return this.prisma.user.findUnique({
            where: {
                user_id: userId
            },
            select: {
                password_hash: true,
                is_active: true
            }
        });
    }

    async updatePassword(
    userId,
    oldHash,
    newHash
) {
    return this.prisma.user.updateMany({
        where: {
            user_id: userId,
            password_hash: oldHash,
            is_active: true
        },
        data: {
            password_hash: newHash,
            token_version: {
                increment: 1
            }
        }
    });
}
}

module.exports = SettingsRepository;
