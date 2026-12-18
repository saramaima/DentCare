require('dotenv').config();
const express = require('express');
const connectMongoDB = require('./src/config/mongodb.config');
const configureSecurity = require('./src/middleware/security.middleware');

const HealthService = require('./src/services/health.service');
const HealthController = require('./src/controllers/health.controller');
const createHealthRouter = require('./src/routes/health.routes');

const requestLogger = require('./src/middleware/logger.middleware');
const notFound = require('./src/middleware/notFound.middleware');
const errorHandler = require('./src/middleware/error.middleware');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(requestLogger);
configureSecurity(app);
app.use(express.json());

// Dependency Injection
const healthService = new HealthService();
const healthController = new HealthController(healthService);

// Routes
app.use('/api/health', createHealthRouter(healthController));

app.get('/', (req, res) => {
    res.send('DentCare Backend is running!');
});

// Error Handling
app.use(notFound);
app.use(errorHandler);

// Start Server
const startServer = async () => {
    try {
        await connectMongoDB();

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });

    } catch (error) {
        console.error('Failed to start server:', error.message);
        process.exit(1);
    }
};

startServer();