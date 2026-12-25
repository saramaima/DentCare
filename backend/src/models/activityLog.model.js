
const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema(
    {
        userId: {
            type: Number,
            required: true,
            min: 1,
            validate: Number.isInteger
        },

        role: {
            type: String,
            enum: ['ADMIN', 'DOCTOR', 'PATIENT'],
            required: true
        },

        action: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        entityType: {
            type: String,
            enum: [
                'USER',
                'DOCTOR',
                'PATIENT',
                'SERVICE',
                'SCHEDULE',
                'APPOINTMENT',
                'INVOICE',
                'SETTINGS',
                'AUTH'
            ],
            required: true
        },

        entityId: {
            type: Number,
            default: null
        },

        description: {
            type: String,
            required: true,
            trim: true,
            maxlength: 500
        },

        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: () => ({})
        }
    },
    {
        timestamps: {
            createdAt: true,
            updatedAt: false
        },
        collection: 'activity_logs'
    }
);

activityLogSchema.index({
    userId: 1,
    createdAt: -1
});

activityLogSchema.index({
    entityType: 1,
    entityId: 1,
    createdAt: -1
});

module.exports = mongoose.model(
    'ActivityLog',
    activityLogSchema
);
