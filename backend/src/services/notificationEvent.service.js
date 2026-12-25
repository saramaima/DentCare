
const { DateTime } = require('luxon');

const {
    CLINIC_TIME_ZONE
} = require('../utils/dateTime.utils');

class NotificationEventService {

    constructor(
        notificationEventRepository,
        notificationService,
        appointmentMail = null
    ) {
        this.appointmentMail = appointmentMail;

        this.notificationEventRepository =
            notificationEventRepository;

        this.notificationService =
            notificationService;
    }

    async sendNotifications(notifications) {

        const results = await Promise.allSettled(

            notifications.map(data =>
                this.notificationService
                    .createNotification(data)
            )
        );

        results.forEach(result => {

            if (result.status === 'rejected') {

                console.warn(
                    'Notification delivery failed'
                );
            }
        });
    }

    async appointmentChanged(
        appointmentId,
        event
    ) {

        try {

            const appointment =
                await this.notificationEventRepository
                    .getAppointmentRecipients(
                        appointmentId
                    );

            if (!appointment) {
                return;
            }

            const patientId =
                appointment.patient.user_id;

            const doctorId =
                appointment.doctor.user_id;

            const serviceName =
                appointment.service.name;

            const appointmentTime =
                DateTime.fromJSDate(
                    appointment.start_at,
                    {
                        zone: CLINIC_TIME_ZONE
                    }
                ).toFormat('yyyy-MM-dd HH:mm');

            const notifications = [];

            const addAppointmentNotification = (
                userId,
                title,
                message
            ) => {

                notifications.push({
                    userId,
                    title,
                    message,
                    type: 'APPOINTMENT',
                    referenceId: appointmentId
                });
            };

            switch (event) {

                case 'CREATED':

                    addAppointmentNotification(
                        patientId,
                        'Appointment confirmed',
                        `Your ${serviceName} appointment is confirmed for ${appointmentTime}.`
                    );

                    addAppointmentNotification(
                        doctorId,
                        'New appointment',
                        `A new ${serviceName} appointment is scheduled for ${appointmentTime}.`
                    );

                    break;

                case 'RESCHEDULED':

                    addAppointmentNotification(
                        patientId,
                        'Appointment rescheduled',
                        `Your appointment has been moved to ${appointmentTime}.`
                    );

                    addAppointmentNotification(
                        doctorId,
                        'Appointment rescheduled',
                        `An appointment has been moved to ${appointmentTime}.`
                    );

                    break;

                case 'CANCELLED':

                    addAppointmentNotification(
                        patientId,
                        'Appointment cancelled',
                        `Your ${serviceName} appointment has been cancelled.`
                    );

                    addAppointmentNotification(
                        doctorId,
                        'Appointment cancelled',
                        `A ${serviceName} appointment has been cancelled.`
                    );

                    break;

                case 'IN_PROGRESS':

                    addAppointmentNotification(
                        patientId,
                        'Appointment started',
                        'Your appointment is now in progress.'
                    );

                    break;

                case 'COMPLETED':

                    addAppointmentNotification(
                        patientId,
                        'Appointment completed',
                        'Your dental appointment has been completed.'
                    );

                    if (appointment.invoice) {

                        notifications.push({

                            userId: patientId,

                            title: 'New invoice',

                            message:
                                'Your appointment invoice is now available.',

                            type: 'INVOICE',

                            referenceId:
                                appointment.invoice.invoice_id
                        });
                    }

                    break;

                case 'NO_SHOW':

                    addAppointmentNotification(
                        patientId,
                        'Missed appointment',
                        'Your appointment has been marked as missed.'
                    );

                    break;

                default:
                    return;
            }

            await this.sendNotifications(notifications);
            if (this.appointmentMail) {
                this.appointmentMail.send(appointmentId, event)
                    .catch(() => console.warn('Appointment email was not delivered'));
            }

        } catch (error) {

            console.warn(
                'Appointment notification failed'
            );
        }
    }

    async invoicePaid(invoiceId) {

        try {

            const invoice =
                await this.notificationEventRepository
                    .getInvoiceRecipient(invoiceId);

            if (!invoice) {
                return;
            }

            await this.sendNotifications([{

                userId:
                    invoice.appointment.patient.user_id,

                title: 'Invoice paid',

                message:
                    'Your invoice has been marked as paid.',

                type: 'INVOICE',

                referenceId: invoiceId
            }]);

        } catch (error) {

            console.warn(
                'Invoice notification failed'
            );
        }
    }
}

module.exports = NotificationEventService;
