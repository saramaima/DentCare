
require('dotenv').config();

const express = require('express');

// Database Connections
const connectMongoDB = require('./src/config/mongodb.config');
const getPrisma = require('./src/config/prisma.config');

// Security Middleware
const configureSecurity = require('./src/middleware/security.middleware');

// Health Module
const HealthService = require('./src/services/health.service');
const HealthController = require('./src/controllers/health.controller');
const createHealthRouter = require('./src/routes/health.routes');

// Authentication Module
const UserRepository = require('./src/repositories/user.repository');
const UserPreferenceRepository = require('./src/repositories/userPreference.repository');
const UserPreference = require('./src/models/userPreference.model');
const AuthService = require('./src/services/auth.service');
const AuthController = require('./src/controllers/auth.controller');
const createAuthRouter = require('./src/routes/auth.routes');

// Middleware
const requestLogger = require('./src/middleware/logger.middleware');
const notFound = require('./src/middleware/notFound.middleware');
const errorHandler = require('./src/middleware/error.middleware');

const app = express();
const PORT = process.env.PORT || 5000;

// Global Middleware
app.use(requestLogger);
configureSecurity(app);
app.use(express.json());

// Start Server
const startServer = async () => {

    try {

        // Connect to SQL
        const prisma = await getPrisma();
        await prisma.$connect();

        console.log('SQL connected successfully');

        // Connect to MongoDB
        await connectMongoDB();

        // Health Dependency Injection
        const healthService = new HealthService();
        const healthController = new HealthController(healthService);

        // Authentication Dependency Injection
        const userRepository = new UserRepository(prisma);
        const userPreferenceRepository = new UserPreferenceRepository(UserPreference);
        const authService = new AuthService(userRepository,userPreferenceRepository);
        const authController = new AuthController(authService);

        // Routes
        app.use('/api/health', createHealthRouter(healthController));
        app.use('/api/auth', createAuthRouter(authController));

        app.get('/', (req, res) => {
            res.send('DentCare Backend is running!');
        });

        // Error Handling
        app.use(notFound);
        app.use(errorHandler);

        // Start Listening
        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });

    } catch (error) {

        console.error('Failed to start server:', error.message);
        process.exit(1);

    }
};

startServer();
