
const mongoose = require('mongoose');

const otpChallengeSchema = new mongoose.Schema(
    {
        userId: {
            type: Number,
            required: true,
            min: 1,
            validate: Number.isInteger
        },

        tokenVersion: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isSafeInteger
},
        challengeId: {
            type: String,
            required: true,
            unique: true
        },

        otpHash: {
            type: String,
            required: true,
            select: false,
            match: /^[a-f0-9]{64}$/
        },

        purpose: {
            type: String,
            enum: ['LOGIN', 'PASSWORD_RESET'],
            default: 'LOGIN'
        },

        attempts: {
            type: Number,
            default: 0,
            min: 0,
            max: 5,
            validate: Number.isInteger
        },

        expiresAt: {
            type: Date,
            required: true
        },

        lastSentAt: {
            type: Date,
            default: Date.now
        },

        consumedAt: {
            type: Date,
            default: null
        },

        isInvalidated: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true,
        collection: 'otp_challenges'
    }
);

otpChallengeSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
);

otpChallengeSchema.index({
    userId: 1,
    purpose: 1,
    createdAt: -1
});

module.exports = mongoose.model(
    'OtpChallenge',
    otpChallengeSchema
);
