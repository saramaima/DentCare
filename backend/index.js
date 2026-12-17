require('dotenv').config();
const express = require('express');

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
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
