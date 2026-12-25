
const AppError = require('../utils/appError');

const {
    getClinicToday
} = require('../utils/dateTime.utils');

class AppointmentService {

    
    constructor(
    appointmentRepository,
    notificationEventService = null
) {

    this.appointmentRepository =
        appointmentRepository;

    this.notificationEventService =
        notificationEventService;
}

    async getAppointments(query, user) {

        if (
            query.fromDate &&
            query.toDate &&
            query.fromDate > query.toDate
        ) {
            throw new AppError(
                'Invalid date range',
                400
            );
        }

        return this.appointmentRepository.findAll({

            user,

            doctorId: query.doctorId
                ? Number(query.doctorId)
                : undefined,

            patientId: query.patientId
                ? Number(query.patientId)
                : undefined,

            serviceId: query.serviceId
                ? Number(query.serviceId)
                : undefined,

            status: query.status,
            search: user.role === 'ADMIN' ? query.search : undefined,

            fromDate: query.fromDate,

            toDate: query.toDate,

            page: Number(query.page || 1),

            limit: Number(query.limit || 10),

            sortOrder: query.sortOrder || 'asc'
        });
    }

    async getAppointmentById(
        appointmentId,
        user
    ) {

        const appointment =
            await this.appointmentRepository.findById(
                appointmentId,
                user
            );

        if (!appointment) {
            throw new AppError(
                'Appointment not found',
                404
            );
        }

        return appointment;
    }

    async getPatientId(userId) {

        const patient =
            await this.appointmentRepository
                .findPatientByUserId(userId);

        if (!patient) {
            throw new AppError(
                'Patient profile not found',
                404
            );
        }

        return patient.patient_id;
    }

    async getAvailableSlots(query, user) {

        if (query.date < getClinicToday()) {
            throw new AppError(
                'Cannot search past dates',
                400
            );
        }

        let patientId;

        if (user.role === 'PATIENT') {

            patientId = await this.getPatientId(
                user.userId
            );
        }

        if (query.patientId !== undefined) {
            if (user.role !== 'ADMIN') throw new AppError('Access denied', 403);
            patientId = Number(query.patientId);
        }
        const input = {
            doctorId: Number(query.doctorId), serviceId: Number(query.serviceId),
            patientId, date: query.date
        };
        return query.findNext === 'true'
            ? this.appointmentRepository.findNextSlots(input)
            : this.appointmentRepository.getAvailableSlots(input);
    }

    async createAppointment(data, user) {

        let patientId;

        if (user.role === 'PATIENT') {

            if (data.patientId !== undefined) {
                throw new AppError(
                    'Patients cannot select another patient ID',
                    403
                );
            }

            patientId = await this.getPatientId(
                user.userId
            );

        } else if (user.role === 'ADMIN') {

            if (!data.patientId) {
                throw new AppError(
                    'Patient ID is required',
                    400
                );
            }

            patientId = data.patientId;

        } else {

            throw new AppError(
                'Access denied',
                403
            );
        }

        const appointment =
    await this.appointmentRepository.create({

        patientId,

        doctorId: data.doctorId,

        serviceId: data.serviceId,

        startAt: data.startAt,

        notes: data.notes
    });

if (this.notificationEventService) {

    await this.notificationEventService
        .appointmentChanged(
            appointment.appointment_id,
            'CREATED'
        );
}

return appointment;
    }

    
async rescheduleAppointment(
    appointmentId,
    startAt,
    user
) {

    if (
        !['ADMIN', 'PATIENT'].includes(user.role)
    ) {

        throw new AppError(
            'Access denied',
            403
        );
    }

    const appointment =
        await this.appointmentRepository.reschedule(
            appointmentId,
            startAt,
            user
        );

    if (this.notificationEventService) {

        await this.notificationEventService
            .appointmentChanged(
                appointmentId,
                'RESCHEDULED'
            );
    }

    return appointment;
}


    validateStatusTransition(
        appointment,
        newStatus,
        user
    ) {

        const permissions = {

            ADMIN: [
                'CANCELLED',
                'NO_SHOW'
            ],

            DOCTOR: [
                'IN_PROGRESS',
                'COMPLETED',
                'NO_SHOW'
            ],

            PATIENT: [
                'CANCELLED'
            ]
        };

        const allowed =
            permissions[user.role] || [];

        if (!allowed.includes(newStatus)) {

            throw new AppError(
                'You cannot perform this status change',
                403
            );
        }

        const transitions = {

            CONFIRMED: [
                'IN_PROGRESS',
                'CANCELLED',
                'NO_SHOW'
            ],

            IN_PROGRESS: [
                'COMPLETED'
            ],

            COMPLETED: [],

            CANCELLED: [],

            NO_SHOW: []
        };

        const validTransitions =
            transitions[appointment.status] || [];

        if (!validTransitions.includes(newStatus)) {

            throw new AppError(
                'Invalid appointment status transition',
                409
            );
        }

        const now = new Date();

        if (
            newStatus === 'CANCELLED' &&
            appointment.start_at <= now
        ) {
            throw new AppError(
                'Appointment has already started',
                409
            );
        }

        if (
            newStatus === 'IN_PROGRESS' &&
            appointment.start_at > now
        ) {
            throw new AppError(
                'Appointment has not started yet',
                409
            );
        }

        if (
            newStatus === 'IN_PROGRESS' &&
            appointment.end_at <= now
        ) {
            throw new AppError(
                'Appointment time has already ended',
                409
            );
        }

        if (
            newStatus === 'NO_SHOW' &&
            appointment.end_at > now
        ) {
            throw new AppError(
                'Appointment time has not ended yet',
                409
            );
        }
    }

    
async updateAppointmentStatus(
    appointmentId,
    status,
    user
) {

    const appointment =
        await this.appointmentRepository
            .updateStatus(

                appointmentId,

                status,

                user,

                (appointment, newStatus, currentUser) =>
                    this.validateStatusTransition(
                        appointment,
                        newStatus,
                        currentUser
                    )
            );

    if (this.notificationEventService) {

        await this.notificationEventService
            .appointmentChanged(
                appointmentId,
                status
            );
    }

    return appointment;
}

}

module.exports = AppointmentService;
