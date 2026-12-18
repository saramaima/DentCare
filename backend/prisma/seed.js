
require('dotenv').config();

const getPrisma = require('../src/config/prisma.config');
const { hashPassword } = require('../src/utils/password.utils');

async function main() {
    if (process.env.NODE_ENV !== 'development') {
    throw new Error(
        'Demo seed is allowed only in development'
    );
}
    const prisma = await getPrisma();

    try {


        // Create initial Admin account

        const adminEmail = process.env.SEED_ADMIN_EMAIL;
        const adminPassword = process.env.SEED_ADMIN_PASSWORD;

        if (!adminEmail || !adminPassword || adminPassword.length < 12) {
            throw new Error('Valid Admin credentials are required');
        }

        const adminHash = await hashPassword(adminPassword);

        const admin = await prisma.user.upsert({
            where: {
                email: adminEmail
            },
            update: {},
            create: {
                full_name: 'DentCare Admin',
                email: adminEmail,
                password_hash: adminHash,
                phone: '0000000000',
                role: 'ADMIN',
                is_active: true
            }
        });

        if (admin.role !== 'ADMIN') {
            throw new Error('Seed email belongs to a non-admin account');
        }

        console.log('Admin account ready:', admin.email);





        // Create demo doctors

        const demoPassword = process.env.SEED_DEMO_PASSWORD;

        if (!demoPassword || demoPassword.length < 12) {
            throw new Error('Valid demo password is required');
        }

        const demoHash = await hashPassword(demoPassword);

        const doctors = [
            {
                full_name: 'Dr. Ahmad Ali',
                email: 'ahmad@dentcare.example',
                phone: '0000000001',
                specialization: 'General Dentistry',
                license_number: 'DEMO-D001',
                experience_years: 5,
                bio: 'Experienced general dentist.'
            },
            {
                full_name: 'Dr. Mohammed Omar',
                email: 'mohammed@dentcare.example',
                phone: '0000000002',
                specialization: 'Endodontics',
                license_number: 'DEMO-D002',
                experience_years: 8,
                bio: 'Specialist in root canal treatment.'
            },
            {
                full_name: 'Dr. Noor Khaled',
                email: 'noor@dentcare.example',
                phone: '0000000003',
                specialization: 'Cosmetic Dentistry',
                license_number: 'DEMO-D003',
                experience_years: 4,
                bio: 'Specialist in cosmetic dental care.'
            }
        ];

        for (const doctor of doctors) {
            await prisma.$transaction(async (tx) => {

                const user = await tx.user.upsert({
                    where: {
                        email: doctor.email
                    },
                    update: {},
                    create: {
                        full_name: doctor.full_name,
                        email: doctor.email,
                        password_hash: demoHash,
                        phone: doctor.phone,
                        role: 'DOCTOR',
                        is_active: true
                    }
                });

                if (user.role !== 'DOCTOR') {
                    throw new Error(
                        'Seed email belongs to a non-doctor account'
                    );
                }

                await tx.doctor.upsert({
                    where: {
                        user_id: user.user_id
                    },
                    update: {},
                    create: {
                        user_id: user.user_id,
                        specialization: doctor.specialization,
                        license_number: doctor.license_number,
                        experience_years: doctor.experience_years,
                        bio: doctor.bio
                    }
                });
            });

            console.log('Doctor ready:', doctor.full_name);
        }

        console.log(
            'Total doctors:',
            await prisma.doctor.count()
        );




        // Create demo patients

        const patients = [
            {
                full_name: 'Omar Hassan',
                email: 'omar@dentcare.example',
                phone: '0000000011',
                date_of_birth: '1998-05-12',
                gender: 'MALE',
                address: 'Gaza'
            },
            {
                full_name: 'Lina Ahmad',
                email: 'lina@dentcare.example',
                phone: '0000000012',
                date_of_birth: '2001-08-20',
                gender: 'FEMALE',
                address: 'Gaza'
            },
            {
                full_name: 'Yousef Ali',
                email: 'yousef@dentcare.example',
                phone: '0000000013',
                date_of_birth: '1995-03-15',
                gender: 'MALE',
                address: 'Gaza'
            },
            {
                full_name: 'Mariam Khaled',
                email: 'mariam@dentcare.example',
                phone: '0000000014',
                date_of_birth: '2000-11-10',
                gender: 'FEMALE',
                address: 'Gaza'
            },
            {
                full_name: 'Huda Mohammed',
                email: 'huda@dentcare.example',
                phone: '0000000015',
                date_of_birth: '1990-07-25',
                gender: 'FEMALE',
                address: 'Gaza'
            }
        ];

        for (const patient of patients) {
            await prisma.$transaction(async (tx) => {

                const user = await tx.user.upsert({
                    where: {
                        email: patient.email
                    },
                    update: {},
                    create: {
                        full_name: patient.full_name,
                        email: patient.email,
                        password_hash: demoHash,
                        phone: patient.phone,
                        role: 'PATIENT',
                        is_active: true
                    }
                });

                if (user.role !== 'PATIENT') {
                    throw new Error(
                        'Seed email belongs to a non-patient account'
                    );
                }

                await tx.patient.upsert({
                    where: {
                        user_id: user.user_id
                    },
                    update: {},
                    create: {
                        user_id: user.user_id,
                        date_of_birth: new Date(
                            patient.date_of_birth + 'T00:00:00Z'
                        ),
                        gender: patient.gender,
                        address: patient.address
                    }
                });
            });

            console.log('Patient ready:', patient.full_name);
        }

        console.log(
            'Total patients:',
            await prisma.patient.count()
        );

        console.log(
            'Total users:',
            await prisma.user.count()
        );





        // Create demo doctor schedules

        const scheduleDoctors = [
            {
                email: 'ahmad@dentcare.example',
                start: '08:00:00',
                end: '14:00:00'
            },
            {
                email: 'mohammed@dentcare.example',
                start: '09:00:00',
                end: '15:00:00'
            },
            {
                email: 'noor@dentcare.example',
                start: '10:00:00',
                end: '16:00:00'
            }
        ];

        const workDates = [
            '2026-12-20',
            '2026-12-21',
            '2026-12-22',
            '2026-12-23',
            '2026-12-24'
        ];

        for (const item of scheduleDoctors) {

            const doctor = await prisma.doctor.findFirstOrThrow({
                where: {
                    user: {
                        email: item.email
                    }
                }
            });

            for (const date of workDates) {

                const workDate = new Date(date + 'T00:00:00Z');

                const startTime = new Date(
                    '1970-01-01T' + item.start + 'Z'
                );

                const endTime = new Date(
                    '1970-01-01T' + item.end + 'Z'
                );

                await prisma.doctorSchedule.upsert({
                    where: {
                        doctor_id_work_date_start_time: {
                            doctor_id: doctor.doctor_id,
                            work_date: workDate,
                            start_time: startTime
                        }
                    },
                    update: {},
                    create: {
                        doctor_id: doctor.doctor_id,
                        work_date: workDate,
                        start_time: startTime,
                        end_time: endTime,
                        is_available: true
                    }
                });
            }

            console.log('Schedules ready:', item.email);
        }

        console.log(
            'Total schedules:',
            await prisma.doctorSchedule.count()
        );






        const services = [
            {
                name: 'Dental Examination',
                description: 'General dental examination',
                price: 50,
                duration_minutes: 15
            },
            {
                name: 'Teeth Cleaning',
                description: 'Professional teeth cleaning',
                price: 100,
                duration_minutes: 30
            },
            {
                name: 'Dental Filling',
                description: 'Treatment of dental cavities',
                price: 150,
                duration_minutes: 45
            },
            {
                name: 'Tooth Extraction',
                description: 'Removal of a damaged tooth',
                price: 200,
                duration_minutes: 30
            },
            {
                name: 'Root Canal',
                description: 'Root canal treatment',
                price: 400,
                duration_minutes: 60
            },
            {
                name: 'Teeth Whitening',
                description: 'Professional teeth whitening',
                price: 500,
                duration_minutes: 90
            }
        ];

        for (const service of services) {
            await prisma.service.upsert({
                where: { name: service.name },
                update: {},
                create: service
            });

            console.log('Service ready:', service.name);
        }

        console.log(
            'Total services:',
            await prisma.service.count()
        );

        console.log('Services seeded successfully');


        // Assign services to doctors

        const doctorServiceAssignments = [
            {
                email: 'ahmad@dentcare.example',
                services: [
                    'Dental Examination',
                    'Teeth Cleaning',
                    'Dental Filling',
                    'Tooth Extraction'
                ]
            },
            {
                email: 'mohammed@dentcare.example',
                services: [
                    'Dental Examination',
                    'Dental Filling',
                    'Tooth Extraction',
                    'Root Canal'
                ]
            },
            {
                email: 'noor@dentcare.example',
                services: [
                    'Dental Examination',
                    'Teeth Cleaning',
                    'Dental Filling',
                    'Teeth Whitening'
                ]
            }
        ];

        for (const assignment of doctorServiceAssignments) {

            const doctor = await prisma.doctor.findFirstOrThrow({
                where: {
                    user: {
                        email: assignment.email
                    }
                }
            });

            for (const serviceName of assignment.services) {

                const service = await prisma.service.findUniqueOrThrow({
                    where: {
                        name: serviceName
                    }
                });

                await prisma.doctorService.upsert({
                    where: {
                        doctor_id_service_id: {
                            doctor_id: doctor.doctor_id,
                            service_id: service.service_id
                        }
                    },
                    update: {},
                    create: {
                        doctor_id: doctor.doctor_id,
                        service_id: service.service_id
                    }
                });
            }

            console.log(
                'Services assigned:', assignment.email
            );
        }

        console.log(
            'Total doctor-service assignments:',
            await prisma.doctorService.count()
        );





        // Create demo appointments

        const appointments = [
            {
                patient: 'omar',
                doctor: 'ahmad',
                service: 'Dental Examination',
                date: '2026-12-16',
                time: '09:00',
                status: 'COMPLETED'
            },
            {
                patient: 'lina',
                doctor: 'mohammed',
                service: 'Root Canal',
                date: '2026-12-16',
                time: '10:00',
                status: 'COMPLETED'
            },
            {
                patient: 'yousef',
                doctor: 'noor',
                service: 'Teeth Whitening',
                date: '2026-12-17',
                time: '11:00',
                status: 'COMPLETED'
            },
            {
                patient: 'mariam',
                doctor: 'ahmad',
                service: 'Teeth Cleaning',
                date: '2026-12-20',
                time: '09:00',
                status: 'CONFIRMED'
            },
            {
                patient: 'huda',
                doctor: 'mohammed',
                service: 'Dental Filling',
                date: '2026-12-21',
                time: '10:00',
                status: 'CONFIRMED'
            },
            {
                patient: 'omar',
                doctor: 'noor',
                service: 'Teeth Cleaning',
                date: '2026-12-22',
                time: '11:00',
                status: 'CONFIRMED'
            },
            {
                patient: 'lina',
                doctor: 'ahmad',
                service: 'Tooth Extraction',
                date: '2026-12-23',
                time: '10:00',
                status: 'CANCELLED'
            },
            {
                patient: 'yousef',
                doctor: 'mohammed',
                service: 'Dental Examination',
                date: '2026-12-17',
                time: '09:00',
                status: 'NO_SHOW'
            }
        ];

        for (const item of appointments) {

            const patient = await prisma.patient.findFirstOrThrow({
                where: {
                    user: {
                        email: item.patient + '@dentcare.example'
                    }
                }
            });

            const doctor = await prisma.doctor.findFirstOrThrow({
                where: {
                    user: {
                        email: item.doctor + '@dentcare.example'
                    }
                }
            });

            const service = await prisma.service.findUniqueOrThrow({
                where: {
                    name: item.service
                }
            });

            // Verify that the doctor provides the service

            await prisma.doctorService.findUniqueOrThrow({
                where: {
                    doctor_id_service_id: {
                        doctor_id: doctor.doctor_id,
                        service_id: service.service_id
                    }
                }
            });

            // Convert clinic local time to UTC
            // December timezone offset: UTC+02:00

            const startAt = new Date(
                item.date + 'T' + item.time + ':00+02:00'
            );

            const endAt = new Date(
                startAt.getTime() +
                service.duration_minutes * 60 * 1000
            );

            const existing = await prisma.appointment.findFirst({
                where: {
                    patient_id: patient.patient_id,
                    doctor_id: doctor.doctor_id,
                    service_id: service.service_id,
                    start_at: startAt
                }
            });

            if (!existing) {
                await prisma.appointment.create({
                    data: {
                        patient_id: patient.patient_id,
                        doctor_id: doctor.doctor_id,
                        service_id: service.service_id,
                        start_at: startAt,
                        end_at: endAt,
                        booked_price: service.price,
                        status: item.status,
                        notes: 'Demo appointment'
                    }
                });
            }

            console.log(
                'Appointment ready:',
                item.patient,
                item.status
            );
        }

        console.log(
            'Total appointments:',
            await prisma.appointment.count()
        );





        // Create demo invoices

        const completedAppointments =
            await prisma.appointment.findMany({
                where: {
                    status: 'COMPLETED',
                    notes: 'Demo appointment',
                    patient: {
                        user: {
                            email: {
                                endsWith: '@dentcare.example'
                            }
                        }
                    }
                },
                include: {
                    patient: {
                        include: {
                            user: true
                        }
                    },
                    service: true
                }
            });

        for (const appointment of completedAppointments) {

            const patientEmail =
                appointment.patient.user.email;

            const totalAmount = appointment.booked_price;

            const discount =
                patientEmail === 'lina@dentcare.example'
                    ? 50
                    : 0;

            const finalAmount = totalAmount.minus(discount);

            if (finalAmount.isNegative()) {
                throw new Error('Invalid invoice discount');
            }

            const isPaid =
                patientEmail !== 'yousef@dentcare.example';

            await prisma.invoice.upsert({
                where: {
                    appointment_id: appointment.appointment_id
                },
                update: {},
                create: {
                    appointment_id: appointment.appointment_id,
                    total_amount: totalAmount,
                    discount: discount,
                    final_amount: finalAmount,
                    payment_status: isPaid ? 'PAID' : 'UNPAID',
                    paid_at: isPaid ? appointment.end_at : null
                }
            });

            console.log(
                'Invoice ready:',
                appointment.patient.user.full_name
            );
        }

        console.log(
            'Total invoices:',
            await prisma.invoice.count()
        );

        console.log('All demo data seeded successfully');





    } finally {
        await prisma.$disconnect();
    }
}

main().catch(error => {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
});
