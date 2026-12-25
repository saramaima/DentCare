
const express = require('express');

const authenticate =
    require('../middleware/auth.middleware');

const authorize =
    require('../middleware/role.middleware');

const validate =
    require('../middleware/validation.middleware');

const {
    serviceIdValidator,
    serviceListValidator,
    createServiceValidator,
    updateServiceValidator,
    serviceStatusValidator,
    serviceDoctorsValidator
} = require('../validators/service.validator');

const createServiceRouter = (
    serviceController,
    activeAccount
) => {

    const router = express.Router();

    router.use(authenticate);
    router.use(activeAccount);

    router.get(
        '/',
        authorize('ADMIN', 'DOCTOR', 'PATIENT'),
        serviceListValidator,
        validate,
        (req, res, next) =>
            serviceController.getAll(req, res, next)
    );

    router.get(
        '/:id/doctors',
        authorize('ADMIN', 'DOCTOR', 'PATIENT'),
        serviceIdValidator,
        validate,
        (req, res, next) =>
            serviceController.getDoctors(req, res, next)
    );

    router.get(
        '/:id',
        authorize('ADMIN', 'DOCTOR', 'PATIENT'),
        serviceIdValidator,
        validate,
        (req, res, next) =>
            serviceController.getById(req, res, next)
    );

    router.post(
        '/',
        authorize('ADMIN'),
        createServiceValidator,
        validate,
        (req, res, next) =>
            serviceController.create(req, res, next)
    );

    router.patch(
        '/:id/status',
        authorize('ADMIN'),
        serviceIdValidator,
        serviceStatusValidator,
        validate,
        (req, res, next) =>
            serviceController.updateStatus(req, res, next)
    );

    router.put(
        '/:id/doctors',
        authorize('ADMIN'),
        serviceIdValidator,
        serviceDoctorsValidator,
        validate,
        (req, res, next) =>
            serviceController.updateDoctors(req, res, next)
    );

    router.patch(
        '/:id',
        authorize('ADMIN'),
        serviceIdValidator,
        updateServiceValidator,
        validate,
        (req, res, next) =>
            serviceController.update(req, res, next)
    );

    return router;
};

module.exports = createServiceRouter;
