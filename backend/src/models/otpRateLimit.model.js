const mongoose = require('mongoose');

const otpRateLimitSchema = new mongoose.Schema(
    {
        userId: {
            type: Number,
            required: true,
            min: 1,
            validate: Number.isInteger
        },

        purpose: {
            type: String,
            enum: ['LOGIN', 'PASSWORD_RESET'],
            required: true
        },

        requestCount: {
            type: Number,
            default: 0,
            min: 0
        },

        failedAttempts: {
            type: Number,
            default: 0,
            min: 0
        },

        requestWindowStartedAt: {
            type: Date,
            default: Date.now
        },

        attemptWindowStartedAt: {
            type: Date,
            default: Date.now
        },

        lastRequestedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        collection: 'otp_rate_limits'
    }
);

otpRateLimitSchema.index(
    { userId: 1, purpose: 1 },
    { unique: true }
);

module.exports = mongoose.model(
    'OtpRateLimit',
    otpRateLimitSchema
);