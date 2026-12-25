class UserPreferenceRepository {
    constructor(userPreferenceModel) {
        this.userPreferenceModel = userPreferenceModel;
    }

    async ensureForUser(userId) {
        return this.userPreferenceModel.findOneAndUpdate(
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
        );
    }
}

module.exports = UserPreferenceRepository;