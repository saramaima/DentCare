
const helmet = require('helmet');
const cors = require('cors');
const { rateLimit } = require('express-rate-limit');

const configureSecurity = (app) => {
    // Security headers
    app.use(helmet());

    // Cross-Origin Resource Sharing
    app.use(cors({
        origin: process.env.CLIENT_URL || 'http://localhost:5173',
        methods: [
    'GET',
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
    'OPTIONS'
],
        allowedHeaders: ['Content-Type', 'Authorization']
    }));

    // API rate limiting
    const limiter = rateLimit({
        windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 900000),
        limit: Number(process.env.RATE_LIMIT_MAX || 100),
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: {
            success: false,
            message: 'Too many requests. Please try again later.'
        }
    });

    app.use('/api', limiter);
};

module.exports = configureSecurity;
