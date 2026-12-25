'use strict';
const path = require('node:path');
const fs = require('node:fs');
const {spawnSync} = require('node:child_process');
process.chdir(__dirname);
const envFile = process.env.DOTENV_CONFIG_PATH || path.join(__dirname, '.env');
if (!fs.existsSync(envFile)) {
    console.error('Local backend environment file not found.');
    process.exit(1);
}
const result = require('dotenv').config({path:envFile, quiet:true});
if (result.error) { console.error('Cannot read the local environment file.'); process.exit(1); }
const needed = ['DATABASE_URL','MONGODB_URI','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET',
    'GOOGLE_REFRESH_TOKEN','JWT_SECRET','OTP_SECRET'];
const missing = needed.filter(key=>!process.env[key]);
if (missing.length) {console.error('Missing backend settings:',missing.join(', ')); process.exit(1);}
if (['OTP_SECRET','JWT_SECRET'].some(k=>process.env[k].length<64)) {
    console.error('Both server secrets must contain at least 64 characters.');
    process.exit(1);
}
if (!fs.existsSync(path.resolve('../frontend/dist/index.html'))) {
    console.error('Build the frontend first or extract the complete ZIP.');process.exit(1);
}
process.env.PORT='5180';
process.env.CLIENT_URL='http://127.0.0.1:5180';
process.env.DENTCARE_SERVE_UI='true';
const client = 'src/generated/prisma/client.mts';
if (!fs.existsSync(client) || fs.statSync(client).mtimeMs < fs.statSync('prisma/schema.prisma').mtimeMs) {
    console.log('Generating Prisma client for this copy. No migrations will be applied.');
    const generated = spawnSync(process.execPath, ['node_modules/prisma/build/index.js','generate'],{stdio:'inherit'});
    if (generated.status!==0) process.exit(1);
}
require('./index.js');
