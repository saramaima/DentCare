require('dotenv').config();

const { google } = require('googleapis');

async function main() {
    const auth = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET
    );

    auth.setCredentials({
        refresh_token: process.env.GOOGLE_REFRESH_TOKEN
    });

    const calendar = google.calendar({
        version: 'v3',
        auth
    });

    const now = new Date();

    const tomorrow = new Date(
        now.getTime() + 24 * 60 * 60 * 1000
    );

    const response = await calendar.freebusy.query({
        requestBody: {
            timeMin: now.toISOString(),
            timeMax: tomorrow.toISOString(),
            timeZone: 'Asia/Gaza',
            items: [
{ id: process.env.GOOGLE_TEST_CALENDAR_ID }
            ]
        }
    });

const result =
    response.data.calendars?.[process.env.GOOGLE_TEST_CALENDAR_ID];
    if (!result || result.errors?.length) {
        throw new Error('Calendar availability unavailable');
    }

    console.log('PASS: Google Calendar connected successfully.');
    console.log('Busy periods:', result.busy.length);
    console.log(JSON.stringify(result.busy, null, 2));
}

main().catch((error) => {
    console.error('FAIL: Google Calendar integration.');
    console.error(
        'Status:',
        error.response?.status || error.code || error.message
    );

    process.exitCode = 1;
});
