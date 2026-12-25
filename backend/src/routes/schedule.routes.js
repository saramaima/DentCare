
const express = require('express');

const authenticate =
    require('../middleware/auth.middleware');

const authorize =
    require('../middleware/role.middleware');

const validate =
    require('../middleware/validation.middleware');

const {
    scheduleIdValidator,
    scheduleListValidator,
    createScheduleValidator,
    updateScheduleValidator,
    scheduleStatusValidator,
    previewBulkValidator,
    confirmBulkValidator
} = require('../validators/schedule.validator');

const createScheduleRouter = (
    scheduleController,
    activeAccount
) => {

    const router = express.Router();

    router.use(authenticate);
    router.use(activeAccount);

    router.get(
        '/',
        authorize('ADMIN', 'DOCTOR'),
        scheduleListValidator,
        validate,
        (req, res, next) =>
            scheduleController.getAll(req, res, next)
    );

    router.post(
        '/bulk/preview',
        authorize('ADMIN'),
        previewBulkValidator,
        validate,
        (req, res, next) =>
            scheduleController.previewBulk(req, res, next)
    );

    router.post(
        '/bulk/confirm',
        authorize('ADMIN'),
        confirmBulkValidator,
        validate,
        (req, res, next) =>
            scheduleController.confirmBulk(req, res, next)
    );

    router.get(
        '/:id',
        authorize('ADMIN', 'DOCTOR'),
        scheduleIdValidator,
        validate,
        (req, res, next) =>
            scheduleController.getById(req, res, next)
    );

    router.post(
        '/',
        authorize('ADMIN'),
        createScheduleValidator,
        validate,
        (req, res, next) =>
            scheduleController.create(req, res, next)
    );

    router.patch(
        '/:id/status',
        authorize('ADMIN'),
        scheduleIdValidator,
        scheduleStatusValidator,
        validate,
        (req, res, next) =>
            scheduleController.updateStatus(req, res, next)
    );

    router.patch(
        '/:id',
        authorize('ADMIN'),
        scheduleIdValidator,
        updateScheduleValidator,
        validate,
        (req, res, next) =>
            scheduleController.update(req, res, next)
    );

    return router;
};

module.exports = createScheduleRouter;
