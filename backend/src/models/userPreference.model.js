
const mongoose = require('mongoose');

const userPreferenceSchema = new mongoose.Schema(
    {
        userId: {
            type: Number,
            required: true,
            unique: true,
            min: 1,
            validate: Number.isInteger
        },

        language: {
            type: String,
            enum: ['en', 'ar'],
            default: 'en'
        },

        theme: {
            type: String,
            enum: ['light', 'dark', 'system'],
            default: 'light'
        },

        emailReminders: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true,
        collection: 'user_preferences'
    }
);

module.exports = mongoose.model(
    'UserPreference',
    userPreferenceSchema
);
