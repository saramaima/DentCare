
const express = require('express');

const authenticate =
    require('../middleware/auth.middleware');

const authorize =
    require('../middleware/role.middleware');

const validate =
    require('../middleware/validation.middleware');

const {
    patientIdValidator,
    patientListValidator,
    createPatientValidator,
    updatePatientValidator,
    updateMyProfileValidator,
    patientStatusValidator
} = require('../validators/patient.validator');

const createPatientRouter = (
    patientController,
    activeAccount
) => {

    const router = express.Router();

    router.use(authenticate);
    router.use(activeAccount);

    router.get(
        '/me',
        authorize('PATIENT'),
        (req, res, next) =>
            patientController.getMe(req, res, next)
    );

    router.patch(
        '/me',
        authorize('PATIENT'),
        updateMyProfileValidator,
        validate,
        (req, res, next) =>
            patientController.updateMe(req, res, next)
    );

    router.get(
        '/',
        authorize('ADMIN', 'DOCTOR'),
        patientListValidator,
        validate,
        (req, res, next) =>
            patientController.getAll(req, res, next)
    );

    router.get(
        '/:id',
        authorize('ADMIN', 'DOCTOR'),
        patientIdValidator,
        validate,
        (req, res, next) =>
            patientController.getById(req, res, next)
    );

    router.post(
        '/',
        authorize('ADMIN'),
        createPatientValidator,
        validate,
        (req, res, next) =>
            patientController.create(req, res, next)
    );

    router.patch(
        '/:id/status',
        authorize('ADMIN'),
        patientIdValidator,
        patientStatusValidator,
        validate,
        (req, res, next) =>
            patientController.updateStatus(req, res, next)
    );

    router.patch(
        '/:id',
        authorize('ADMIN'),
        patientIdValidator,
        updatePatientValidator,
        validate,
        (req, res, next) =>
            patientController.update(req, res, next)
    );

    return router;
};

module.exports = createPatientRouter;
