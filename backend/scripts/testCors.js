
require('dotenv').config();

const assert = require('node:assert/strict');
const express = require('express');
const request = require('supertest');

const configureSecurity =
    require('../src/middleware/security.middleware');

async function main() {
    const app = express();

    configureSecurity(app);

    app.get('/api/test', (req, res) => {
        res.json({ success: true });
    });

    const origin =
        process.env.CLIENT_URL ||
        'http://localhost:5173';

    const response = await request(app)
        .get('/api/test')
        .set('Origin', origin)
        .expect(200);

    assert.equal(
        response.headers['access-control-allow-origin'],
        origin
    );

    console.log('PASS: Frontend origin allowed');

    for (const method of [
        'GET', 'POST', 'PUT', 'PATCH', 'DELETE'
    ]) {
        const preflight = await request(app)
            .options('/api/test')
            .set('Origin', origin)
            .set('Access-Control-Request-Method', method)
            .set(
                'Access-Control-Request-Headers',
                'Content-Type, Authorization'
            )
            .expect(204);

        assert.equal(
            preflight.headers['access-control-allow-origin'],
            origin
        );

        assert.ok(
            preflight.headers['access-control-allow-methods']
                .split(',')
                .map(value => value.trim())
                .includes(method)
        );

        const headers =
            preflight.headers['access-control-allow-headers']
                .toLowerCase()
                .split(',')
                .map(value => value.trim());

        assert.ok(headers.includes('authorization'));
        assert.ok(headers.includes('content-type'));

        console.log(`PASS: ${method} preflight allowed`);
    }

    const blocked = await request(app)
        .get('/api/test')
        .set('Origin', 'https://unauthorized.example')
        .expect(200);

    assert.notEqual(
        blocked.headers['access-control-allow-origin'],
        'https://unauthorized.example'
    );

    console.log('PASS: Unauthorized origin not allowed');

    assert.equal(
        response.headers['x-content-type-options'],
        'nosniff'
    );

    assert.ok(
        response.headers['content-security-policy']
    );

    assert.equal(
        response.headers['x-powered-by'],
        undefined
    );

    console.log('PASS: Helmet security headers');

    console.log(
        '\nAll 8 CORS and security header tests passed'
    );
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
