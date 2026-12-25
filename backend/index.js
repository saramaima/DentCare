'use strict';
require('dotenv').config({path: process.env.DOTENV_CONFIG_PATH || '.env'});

const LoginRateLimit = require('./src/models/loginRateLimit.model');
const connectMongoDB = require('./src/config/mongodb.config');
const getPrisma = require('./src/config/prisma.config');
const OtpChallenge = require('./src/models/otpChallenge.model');
const OtpRateLimit = require('./src/models/otpRateLimit.model');
const GmailProvider = require('./src/providers/gmail.provider');
const CalendarProvider = require('./src/providers/calendar.provider');
const ActivityLog = require('./src/models/activityLog.model');
const AppointmentMail = require('./src/services/appointmentMail.service');
const createApp = require('./app');

const bundled = process.env.DENTCARE_SERVE_UI === 'true';
const port = Number(process.env.PORT || 5000);

async function startServer() {
    const credentials = {
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        refreshToken: process.env.GOOGLE_REFRESH_TOKEN
    };
    const emailProvider = new GmailProvider(credentials);
    const calendarProvider = new CalendarProvider(credentials);
    const prisma = await getPrisma();
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
    console.log('SQL connected successfully');
    await connectMongoDB();
    await Promise.all([OtpChallenge, OtpRateLimit, LoginRateLimit].map(model => model.createIndexes()));
    let appointmentMail = null;
    if (process.env.DENTCARE_VISIT_EMAILS === 'true') {
        const deliveries = require('./src/models/reminder.model');
        await deliveries.createIndexes();
        appointmentMail = new AppointmentMail({
            db: prisma, provider: emailProvider, deliveries,
            preferences: require('./src/models/userPreference.model')
        });
    }

    const app = createApp({
        prisma, emailProvider, calendarProvider, appointmentMail,
        activityLogWriter: entry => ActivityLog.create(entry)
    });
    const server = app.listen(port, bundled ? '127.0.0.1' : undefined, () => {
        console.log('DentCare is ready at http://127.0.0.1:' + port + (bundled ? '/login' : '/api/health'));
        if (appointmentMail) appointmentMail.start();
        if (bundled && process.platform === 'win32' && port === 5180) {
            require('node:child_process').execFile('cmd.exe',
                ['/d','/c','start', 'http://127.0.0.1:5180/login'], () => {});
        }
    });
    server.on('error',error=>{
        console.error('Could not listen on port',port,error.code);
        process.exit(1);
    });
}

startServer().catch(error => {
    console.error('Could not start DentCare. Check MySQL, MongoDB and the backend environment file.',
        error.code || error.name);
    process.exit(1);
});
