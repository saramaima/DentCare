
const express = require('express');

const authenticate =
    require('../middleware/auth.middleware');

const authorize =
    require('../middleware/role.middleware');

const validate =
    require('../middleware/validation.middleware');

const {
    reportValidator
} = require('../validators/dashboard.validator');

const createDashboardRouter = (
    dashboardController,
    activeAccount
) => {

    const router = express.Router();

    router.use(authenticate);
    router.use(activeAccount);

    router.get(
        '/',
        authorize(
            'ADMIN',
            'DOCTOR',
            'PATIENT'
        ),

        (req, res, next) =>
            dashboardController.getDashboard(
                req,
                res,
                next
            )
    );

    router.get(
        '/reports',
        authorize('ADMIN'),
        reportValidator,
        validate,

        (req, res, next) =>
            dashboardController.getReport(
                req,
                res,
                next
            )
    );

    return router;
};

module.exports = createDashboardRouter;
