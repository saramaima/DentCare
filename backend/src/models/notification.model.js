
const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
    {
        userId: {
            type: Number,
            required: true,
            min: 1
        },

        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150
        },

        message: {
            type: String,
            required: true,
            trim: true,
            maxlength: 1000
        },

        type: {
            type: String,
            enum: [
                'APPOINTMENT',
                'INVOICE',
                'REMINDER',
                'SYSTEM'
            ],
            required: true
        },

        referenceId: {
            type: Number,
            default: null
        },

        isRead: {
            type: Boolean,
            default: false
        },

        readAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        collection: 'notifications'
    }
);

notificationSchema.index({
    userId: 1,
    isRead: 1,
    createdAt: -1
});

module.exports = mongoose.model(
    'Notification',
    notificationSchema
);
