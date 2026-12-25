const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { google } = require('googleapis');

async function main() {
  const credentialsPath = path.join(
    process.env.USERPROFILE,
    'Documents',
    'dentcare-google-credentials.json'
  );

  const { installed } = JSON.parse(
    fs.readFileSync(credentialsPath, 'utf8')
  );

  const state = crypto.randomBytes(32).toString('hex');

  const server = http.createServer();

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const redirectUri =
    `http://127.0.0.1:${server.address().port}`;

  const oauth2Client = new google.auth.OAuth2(
    installed.client_id,
    installed.client_secret,
    redirectUri
  );

  const { codeVerifier, codeChallenge } =
    await oauth2Client.generateCodeVerifierAsync();

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    scope: [
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/calendar.freebusy'
    ]
  });

  server.on('request', async (req, res) => {
    const url = new URL(req.url, redirectUri);

    if (url.pathname !== '/') {
      res.writeHead(404);
      return res.end();
    }

    if (url.searchParams.get('state') !== state) {
      res.writeHead(400);
      return res.end('Invalid state.');
    }

    const code = url.searchParams.get('code');

    if (!code) {
      res.writeHead(400);
      res.end('Authorization failed.');
      server.close();
      return;
    }

    try {
      const { tokens } = await oauth2Client.getToken({
        code,
        codeVerifier
      });

      if (!tokens.refresh_token) {
        throw new Error('Missing refresh token');
      }

      const tokenPath = path.join(
        process.env.USERPROFILE,
        'Documents',
        'dentcare-google-token.json'
      );

      fs.writeFileSync(
        tokenPath,
        JSON.stringify(tokens, null, 2),
        { mode: 0o600 }
      );

      res.end('DentCare authorization successful!');
      console.log('SUCCESS: Google token saved.');
    } catch {
      res.writeHead(500);
      res.end('Token exchange failed.');
      console.error('Google authorization failed.');
      process.exitCode = 1;
    } finally {
      server.close();
    }
  });

  console.log('Open this URL in your browser:');
  console.log(authUrl);
}

main().catch(() => {
  console.error('Unable to start Google authorization.');
  process.exitCode = 1;
});