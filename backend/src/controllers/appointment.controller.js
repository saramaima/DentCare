
class AppointmentController {

    constructor(appointmentService) {
        this.appointmentService =
            appointmentService;
    }

    async getAll(req, res, next) {

        try {

            const result =
                await this.appointmentService
                    .getAppointments(
                        req.query,
                        req.user
                    );

            return res.status(200).json({
                success: true,
                data: result.appointments,
                pagination: result.pagination
            });

        } catch (error) {
            next(error);
        }
    }

    async getById(req, res, next) {

        try {

            const appointment =
                await this.appointmentService
                    .getAppointmentById(
                        Number(req.params.id),
                        req.user
                    );

            return res.status(200).json({
                success: true,
                data: appointment
            });

        } catch (error) {
            next(error);
        }
    }

    async getAvailableSlots(req, res, next) {

        try {

            const slots =
                await this.appointmentService
                    .getAvailableSlots(
                        req.query,
                        req.user
                    );

            return res.status(200).json({
                success: true,
                data: slots
            });

        } catch (error) {
            next(error);
        }
    }

    async create(req, res, next) {

        try {

            const appointment =
                await this.appointmentService
                    .createAppointment(
                        req.body,
                        req.user
                    );

            return res.status(201).json({
                success: true,
                message: 'Appointment confirmed successfully',
                data: appointment
            });

        } catch (error) {
            next(error);
        }
    }

    async reschedule(req, res, next) {

        try {

            const appointment =
                await this.appointmentService
                    .rescheduleAppointment(
                        Number(req.params.id),
                        req.body.startAt,
                        req.user
                    );

            return res.status(200).json({
                success: true,
                message: 'Appointment rescheduled successfully',
                data: appointment
            });

        } catch (error) {
            next(error);
        }
    }

    async updateStatus(req, res, next) {

        try {

            const appointment =
                await this.appointmentService
                    .updateAppointmentStatus(
                        Number(req.params.id),
                        req.body.status,
                        req.user
                    );

            return res.status(200).json({
                success: true,
                message: 'Appointment status updated successfully',
                data: appointment
            });

        } catch (error) {
            next(error);
        }
    }
}

module.exports = AppointmentController;
