
const express = require('express');

const authenticate =
    require('../middleware/auth.middleware');

const authorize =
    require('../middleware/role.middleware');

const validate =
    require('../middleware/validation.middleware');

const {
    doctorIdValidator,
    doctorListValidator,
    createDoctorValidator,
    updateDoctorValidator,
    doctorStatusValidator
} = require('../validators/doctor.validator');

const createDoctorRouter = (
    doctorController,
    activeAccount
) => {

    const router = express.Router();

    router.use(authenticate);
    router.use(activeAccount);

    router.get(
        '/',
        authorize('ADMIN', 'DOCTOR', 'PATIENT'),
        doctorListValidator,
        validate,
        (req, res, next) =>
            doctorController.getAll(req, res, next)
    );

    router.get(
        '/:id',
        authorize('ADMIN', 'DOCTOR', 'PATIENT'),
        doctorIdValidator,
        validate,
        (req, res, next) =>
            doctorController.getById(req, res, next)
    );

    router.post(
        '/',
        authorize('ADMIN'),
        createDoctorValidator,
        validate,
        (req, res, next) =>
            doctorController.create(req, res, next)
    );

    router.patch(
        '/:id/status',
        authorize('ADMIN'),
        doctorIdValidator,
        doctorStatusValidator,
        validate,
        (req, res, next) =>
            doctorController.updateStatus(req, res, next)
    );

    router.patch(
        '/:id',
        authorize('ADMIN'),
        doctorIdValidator,
        updateDoctorValidator,
        validate,
        (req, res, next) =>
            doctorController.update(req, res, next)
    );

    return router;
};

module.exports = createDoctorRouter;
