const { google } = require('googleapis');

class CalendarProvider {
    constructor({ clientId, clientSecret, refreshToken }) {
        if (!clientId || !clientSecret || !refreshToken) {
            throw new Error('Missing Google OAuth credentials');
        }

        const auth = new google.auth.OAuth2(
            clientId,
            clientSecret
        );

        auth.setCredentials({
            refresh_token: refreshToken
        });

        this.calendar = google.calendar({
            version: 'v3',
            auth
        });
    }

    async getBusyPeriods(calendarId, start, end) {
        try {
            const response = await this.calendar.freebusy.query({
                requestBody: {
                    timeMin: new Date(start).toISOString(),
                    timeMax: new Date(end).toISOString(),
                    timeZone: 'Asia/Gaza',
                    items: [{ id: calendarId }]
                }
            });

            const result =
                response.data.calendars?.[calendarId];

            if (!result || result.errors?.length ||
                !Array.isArray(result.busy)) {
                throw new Error('Calendar availability unavailable');
            }

            return result.busy.map(period => ({
                start: new Date(period.start),
                end: new Date(period.end)
            }));

        } catch (error) {
            console.error(
                'Google Calendar request failed:',
                error.response?.status || 'Unavailable'
            );

            throw new Error('Unable to retrieve calendar availability');
        }
    }

    async isAvailable(calendarId, start, end) {
        const busyPeriods = await this.getBusyPeriods(
            calendarId,
            start,
            end
        );

        const requestedStart = new Date(start);
        const requestedEnd = new Date(end);

        return !busyPeriods.some(period =>
            requestedStart < period.end &&
            requestedEnd > period.start
        );
    }
}

module.exports = CalendarProvider;