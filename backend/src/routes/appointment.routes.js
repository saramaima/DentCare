
const express = require('express');

const authenticate =
    require('../middleware/auth.middleware');

const authorize =
    require('../middleware/role.middleware');

const validate =
    require('../middleware/validation.middleware');

const {
    appointmentIdValidator,
    createAppointmentValidator,
    appointmentListValidator,
    availableSlotsValidator,
    rescheduleValidator,
    appointmentStatusValidator
} = require('../validators/appointment.validator');

const createAppointmentRouter = (
    appointmentController,
    activeAccount
) => {

    const router = express.Router();

    router.use(authenticate);
    router.use(activeAccount);

    router.get(
        '/available-slots',
        authorize('ADMIN', 'DOCTOR', 'PATIENT'),
        availableSlotsValidator,
        validate,
        (req, res, next) =>
            appointmentController.getAvailableSlots(
                req, res, next
            )
    );

    router.get(
        '/',
        authorize('ADMIN', 'DOCTOR', 'PATIENT'),
        appointmentListValidator,
        validate,
        (req, res, next) =>
            appointmentController.getAll(
                req, res, next
            )
    );

    router.get(
        '/:id',
        authorize('ADMIN', 'DOCTOR', 'PATIENT'),
        appointmentIdValidator,
        validate,
        (req, res, next) =>
            appointmentController.getById(
                req, res, next
            )
    );

    router.post(
        '/',
        authorize('ADMIN', 'PATIENT'),
        createAppointmentValidator,
        validate,
        (req, res, next) =>
            appointmentController.create(
                req, res, next
            )
    );

    router.patch(
        '/:id/reschedule',
        authorize('ADMIN', 'PATIENT'),
        appointmentIdValidator,
        rescheduleValidator,
        validate,
        (req, res, next) =>
            appointmentController.reschedule(
                req, res, next
            )
    );

    router.patch(
        '/:id/status',
        authorize('ADMIN', 'DOCTOR', 'PATIENT'),
        appointmentIdValidator,
        appointmentStatusValidator,
        validate,
        (req, res, next) =>
            appointmentController.updateStatus(
                req, res, next
            )
    );

    return router;
};

module.exports = createAppointmentRouter;
