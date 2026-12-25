
require('dotenv').config();

const Notification = require('../src/models/notification.model');
const ActivityLog = require('../src/models/activityLog.model');
const mongoose = require('mongoose');

const getPrisma = require('../src/config/prisma.config');
const connectMongoDB = require('../src/config/mongodb.config');

const UserPreference = require('../src/models/userPreference.model');

async function main() {

    if (process.env.NODE_ENV !== 'development') {
        throw new Error(
            'Demo seed is allowed only in development'
        );
    }

    const prisma = await getPrisma();

    try {

        await prisma.$connect();
        console.log('SQL connected successfully');

        await connectMongoDB();

        // Read demo users from SQL

        const users = await prisma.user.findMany({
            where: {
                email: {
                    endsWith: '@dentcare.example'
                }
            },
            select: {
                user_id: true,
                full_name: true,
                role: true
            }
        });

        console.log('Demo SQL users found:', users.length);

        // Create preferences in MongoDB

        for (const user of users) {

            await UserPreference.updateOne(
                {
                    userId: user.user_id
                },
                {
                    $setOnInsert: {
                        userId: user.user_id,
                        language: 'en',
                        theme: 'light',
                        emailReminders: true
                    }
                },
                {
                    upsert: true,
                    runValidators: true
                }
            );

            console.log(
                'Preferences ready:',
                user.full_name
            );
        }

        console.log(
            'Total preferences:',
            await UserPreference.countDocuments()
        );








        
        // Create demo notifications

        const demoAppointments = await prisma.appointment.findMany({
            where: {
                status: 'CONFIRMED',
                notes: 'Demo appointment'
            },
            include: {
                patient: true,
                doctor: {
                    include: {
                        user: true
                    }
                },
                service: true
            }
        });

        const notifications = [];

        for (const appointment of demoAppointments) {

            notifications.push({
                userId: appointment.patient.user_id,
                title: 'Appointment Confirmed',
                message:
                    'Your appointment with ' +
                    appointment.doctor.user.full_name +
                    ' has been confirmed.',
                type: 'APPOINTMENT',
                referenceId: appointment.appointment_id
            });
        }

        // Create invoice notifications

        const invoices = await prisma.invoice.findMany({
            where: {
                appointment: {
                    notes: 'Demo appointment'
                }
            },
            include: {
                appointment: {
                    include: {
                        patient: true
                    }
                }
            }
        });

        for (const invoice of invoices) {

            const isPaid = invoice.payment_status === 'PAID';

            notifications.push({
                userId: invoice.appointment.patient.user_id,
                title: isPaid ? 'Invoice Paid' : 'New Invoice',
                message: isPaid
                    ? 'Your invoice has been paid successfully.'
                    : 'Your dental treatment invoice is ready.',
                type: 'INVOICE',
                referenceId: invoice.invoice_id
            });
        }

        // Doctor notification

        const doctorAppointment = demoAppointments.find(
            appointment =>
                appointment.doctor.user.email ===
                'ahmad@dentcare.example'
        );

        if (doctorAppointment) {

            notifications.push({
                userId: doctorAppointment.doctor.user_id,
                title: 'New Appointment',
                message: 'You have a new confirmed appointment.',
                type: 'APPOINTMENT',
                referenceId: doctorAppointment.appointment_id
            });
        }

        // Admin notification

        const admin = users.find(
            user => user.role === 'ADMIN'
        );

        if (admin) {

            notifications.push({
                userId: admin.user_id,
                title: 'Welcome to DentCare',
                message: 'Your administration account is ready.',
                type: 'SYSTEM',
                referenceId: null
            });
        }

        // Save notifications in MongoDB

        for (const notification of notifications) {

            await Notification.updateOne(
                {
                    userId: notification.userId,
                    title: notification.title,
                    type: notification.type,
                    referenceId: notification.referenceId
                },
                {
                    $setOnInsert: {
                        ...notification,
                        isRead: false,
                        readAt: null
                    }
                },
                {
                    upsert: true,
                    runValidators: true
                }
            );

            console.log(
                'Notification ready:',
                notification.title
            );
        }

        console.log(
            'Total notifications:',
            await Notification.countDocuments()
        );


        // Create demo activity logs

        const adminUser = users.find(
            user => user.role === 'ADMIN'
        );

        const demoDoctor = await prisma.doctor.findFirstOrThrow({
            where: {
                user: {
                    email: 'ahmad@dentcare.example'
                }
            }
        });

        const demoService = await prisma.service.findUniqueOrThrow({
            where: {
                name: 'Dental Examination'
            }
        });

        const mariamAppointment =
            await prisma.appointment.findFirstOrThrow({
                where: {
                    notes: 'Demo appointment',
                    status: 'CONFIRMED',
                    patient: {
                        user: {
                            email: 'mariam@dentcare.example'
                        }
                    }
                },
                include: {
                    patient: true
                }
            });

        const completedAppointment =
            await prisma.appointment.findFirstOrThrow({
                where: {
                    doctor_id: demoDoctor.doctor_id,
                    status: 'COMPLETED',
                    notes: 'Demo appointment'
                }
            });

        const paidInvoice =
            await prisma.invoice.findUniqueOrThrow({
                where: {
                    appointment_id:
                        completedAppointment.appointment_id
                }
            });

        const omarUser = await prisma.user.findUniqueOrThrow({
            where: {
                email: 'omar@dentcare.example'
            }
        });

        const activityLogs = [
            {
                userId: adminUser.user_id,
                role: 'ADMIN',
                action: 'CREATE_DOCTOR',
                entityType: 'DOCTOR',
                entityId: demoDoctor.doctor_id,
                description: 'Admin created a doctor account'
            },
            {
                userId: adminUser.user_id,
                role: 'ADMIN',
                action: 'CREATE_SERVICE',
                entityType: 'SERVICE',
                entityId: demoService.service_id,
                description: 'Admin created a dental service'
            },
            {
                userId: mariamAppointment.patient.user_id,
                role: 'PATIENT',
                action: 'BOOK_APPOINTMENT',
                entityType: 'APPOINTMENT',
                entityId: mariamAppointment.appointment_id,
                description: 'Patient booked an appointment'
            },
            {
                userId: demoDoctor.user_id,
                role: 'DOCTOR',
                action: 'COMPLETE_APPOINTMENT',
                entityType: 'APPOINTMENT',
                entityId: completedAppointment.appointment_id,
                description: 'Doctor completed an appointment',
                metadata: {
                    oldStatus: 'IN_PROGRESS',
                    newStatus: 'COMPLETED'
                }
            },
            {
                userId: adminUser.user_id,
                role: 'ADMIN',
                action: 'PAY_INVOICE',
                entityType: 'INVOICE',
                entityId: paidInvoice.invoice_id,
                description: 'Admin recorded an invoice payment',
                metadata: {
                    paymentStatus: 'PAID',
                    amount: paidInvoice.final_amount.toString()
                }
            },
            {
                userId: omarUser.user_id,
                role: 'PATIENT',
                action: 'UPDATE_PREFERENCES',
                entityType: 'SETTINGS',
                entityId: null,
                description: 'Patient updated preferences'
            }
        ];

        for (const log of activityLogs) {

            await ActivityLog.updateOne(
                {
                    userId: log.userId,
                    action: log.action,
                    entityType: log.entityType,
                    entityId: log.entityId,
                    'metadata.demo': true
                },
                {
                    $setOnInsert: {
                        ...log,
                        metadata: {
                            ...log.metadata,
                            demo: true
                        }
                    }
                },
                {
                    upsert: true,
                    runValidators: true
                }
            );

            console.log('Activity ready:', log.action);
        }

        console.log(
            'Total activity logs:',
            await ActivityLog.countDocuments()
        );


        
        console.log('MongoDB seed completed successfully');

    } finally {

        await Promise.allSettled([
            prisma.$disconnect(),
            mongoose.disconnect()
        ]);
    }
}

main().catch(error => {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
});
