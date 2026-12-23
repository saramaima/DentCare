require('dotenv').config();

const LoginRateLimit =
    require('./src/models/loginRateLimit.model');

const connectMongoDB =
    require('./src/config/mongodb.config');

const getPrisma =
    require('./src/config/prisma.config');

const OtpChallenge =
    require('./src/models/otpChallenge.model');

const OtpRateLimit =
    require('./src/models/otpRateLimit.model');

const GmailProvider =
    require('./src/providers/gmail.provider');
const CalendarProvider =
    require('./src/providers/calendar.provider');
const createApp = require('./app');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {

        // Initialize Gmail Provider
        const emailProvider = new GmailProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            refreshToken: process.env.GOOGLE_REFRESH_TOKEN
        });

        console.log('Gmail provider initialized');
        const calendarProvider = new CalendarProvider({
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    refreshToken: process.env.GOOGLE_REFRESH_TOKEN
});

console.log('Google Calendar provider initialized');

        // Connect to SQL
        const prisma = await getPrisma();

        await prisma.$connect();

        console.log('SQL connected successfully');

        // Connect to MongoDB
        await connectMongoDB();

        // Ensure security indexes are ready
        await OtpChallenge.createIndexes();
        await OtpRateLimit.createIndexes();
        await LoginRateLimit.createIndexes();

        // Create Express application
        const app = createApp({
    prisma,
    emailProvider,
    calendarProvider
});
        // Start listening
        app.listen(PORT, () => {
            console.log(
                `Server running on port ${PORT}`
            );
        });

    } catch (error) {

        console.error(
            'Failed to start server:',
            error.message
        );

        process.exit(1);
    }
};

startServer();