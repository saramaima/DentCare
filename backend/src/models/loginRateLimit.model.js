
const mongoose = require('mongoose');

const loginRateLimitSchema = new mongoose.Schema(
    {
        accountKey: {
            type: String,
            required: true,
            unique: true
        },

        attempts: {
            type: Number,
            default: 0,
            min: 0
        },

        windowStartedAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: true,
        collection: 'login_rate_limits'
    }
);

loginRateLimitSchema.index(
    { updatedAt: 1 },
    { expireAfterSeconds: 86400 }
);

module.exports = mongoose.model(
    'LoginRateLimit',
    loginRateLimitSchema
);
