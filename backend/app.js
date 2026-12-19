
const express = require('express');

// Security
const configureSecurity =
    require('./src/middleware/security.middleware');

// Health Module
const HealthService =
    require('./src/services/health.service');

const HealthController =
    require('./src/controllers/health.controller');

const createHealthRouter =
    require('./src/routes/health.routes');

// Authentication Repositories
const UserRepository =
    require('./src/repositories/user.repository');

const UserPreferenceRepository =
    require('./src/repositories/userPreference.repository');

const OtpChallengeRepository =
    require('./src/repositories/otpChallenge.repository');

const OtpRateLimitRepository =
    require('./src/repositories/otpRateLimit.repository');

// MongoDB Models
const UserPreference =
    require('./src/models/userPreference.model');

const OtpChallenge =
    require('./src/models/otpChallenge.model');

const OtpRateLimit =
    require('./src/models/otpRateLimit.model');

// Services
const AuthService =
    require('./src/services/auth.service');

const OtpService =
    require('./src/services/otp.service');

const EmailService =
    require('./src/services/email.service');

// Controllers and Routes
const AuthController =
    require('./src/controllers/auth.controller');

const createAuthRouter =
    require('./src/routes/auth.routes');

// Middleware
const requestLogger =
    require('./src/middleware/logger.middleware');

const notFound =
    require('./src/middleware/notFound.middleware');

const errorHandler =
    require('./src/middleware/error.middleware');

const createApp = ({ prisma, emailProvider = null }) => {

    const app = express();

    // Global Middleware
    app.use(requestLogger);
    configureSecurity(app);
    app.use(express.json({ limit: '100kb' }));

    // Health Dependency Injection
    const healthService = new HealthService();

    const healthController =
        new HealthController(healthService);

    // Authentication Dependency Injection
    const userRepository =
        new UserRepository(prisma);

    const userPreferenceRepository =
        new UserPreferenceRepository(UserPreference);

    const otpChallengeRepository =
        new OtpChallengeRepository(OtpChallenge);

    const otpRateLimitRepository =
        new OtpRateLimitRepository(OtpRateLimit);

    const otpService = new OtpService(
        otpChallengeRepository,
        otpRateLimitRepository
    );

    const emailService =
        new EmailService(emailProvider);

    const authService = new AuthService(
        userRepository,
        userPreferenceRepository,
        otpService,
        emailService
    );

    const authController =
        new AuthController(authService);

    // Routes
    app.use(
        '/api/health',
        createHealthRouter(healthController)
    );

    app.use(
        '/api/auth',
        createAuthRouter(authController)
    );

    app.get('/', (req, res) => {
        res.send('DentCare Backend is running!');
    });

    // Error Handling
    app.use(notFound);
    app.use(errorHandler);

    return app;
};

module.exports = createApp;
