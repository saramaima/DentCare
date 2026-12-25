
class NotificationEventRepository {

    constructor(prisma) {
        this.prisma = prisma;
    }

    async getAppointmentRecipients(appointmentId) {

        return this.prisma.appointment.findUnique({

            where: {
                appointment_id: appointmentId
            },

            select: {
                appointment_id: true,
                start_at: true,

                patient: {
                    select: {
                        user_id: true
                    }
                },

                doctor: {
                    select: {
                        user_id: true
                    }
                },

                service: {
                    select: {
                        name: true
                    }
                },

                invoice: {
                    select: {
                        invoice_id: true
                    }
                }
            }
        });
    }

    async getInvoiceRecipient(invoiceId) {

        return this.prisma.invoice.findUnique({

            where: {
                invoice_id: invoiceId
            },

            select: {
                invoice_id: true,

                appointment: {
                    select: {

                        patient: {
                            select: {
                                user_id: true
                            }
                        }
                    }
                }
            }
        });
    }
}

module.exports = NotificationEventRepository;
