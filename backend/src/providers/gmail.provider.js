const { google } = require('googleapis');

class GmailProvider {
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

        this.gmail = google.gmail({
            version: 'v1',
            auth
        });
    }

    async send({ to, subject, text }) {
        if (
            typeof to !== 'string' ||
            !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to)
        ) {
            throw new Error('Invalid email recipient');
        }

        if (
            typeof subject !== 'string' ||
            /[\r\n]/.test(subject)
        ) {
            throw new Error('Invalid email subject');
        }

        const encodedSubject =
            '=?UTF-8?B?' +
            Buffer.from(subject, 'utf8').toString('base64') +
            '?=';

        const message = [
            `To: ${to}`,
            `Subject: ${encodedSubject}`,
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: base64',
            '',
            Buffer.from(text, 'utf8')
                .toString('base64')
                .match(/.{1,76}/g)?.join('\r\n') || ''
        ].join('\r\n');

        const raw = Buffer.from(message)
            .toString('base64url');

        try {
            const result =
                await this.gmail.users.messages.send({
                    userId: 'me',
                    requestBody: { raw }
                });

            return {
                messageId: result.data.id
            };
        } catch (error) {
            console.error(
                'Gmail delivery failed:',
                error.response?.status || 'Unknown error'
            );

            throw new Error('Unable to send email');
        }
    }
}

module.exports = GmailProvider;