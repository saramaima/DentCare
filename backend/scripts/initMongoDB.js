
require('dotenv').config();

const mongoose = require('mongoose');
const connectMongoDB = require('../src/config/mongodb.config');
const OtpRateLimit = require('../src/models/otpRateLimit.model');
const LoginRateLimit =require('../src/models/loginRateLimit.model');
    
    
const Notification = require('../src/models/notification.model');
const UserPreference = require('../src/models/userPreference.model');
const ActivityLog = require('../src/models/activityLog.model');
const OtpChallenge = require('../src/models/otpChallenge.model');

async function main() {
    try {
        await connectMongoDB();

const models = [
    Notification,
    UserPreference,
    ActivityLog,
    OtpChallenge,
    OtpRateLimit,
    LoginRateLimit
];

        for (const Model of models) {

            await Model.createCollection();

            await Model.createIndexes();

            const indexes = await Model.collection.indexes();

            console.log(
                'Collection ready:',
                Model.collection.name
            );

            console.log(
                'Indexes:',
                indexes.map(index => index.name).join(', ')
            );
        }

        console.log(
            'MongoDB initialization completed successfully'
        );

    } finally {
        await mongoose.disconnect();
    }
}

main().catch(error => {
    console.error('Initialization failed:', error.message);
    process.exitCode = 1;
});
