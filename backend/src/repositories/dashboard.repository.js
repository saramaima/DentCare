
const AppError = require('../utils/appError');
const { DateTime } = require('luxon');

const {
    CLINIC_TIME_ZONE
} = require('../utils/dateTime.utils');

const statuses = [
    'CONFIRMED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
    'NO_SHOW'
];

class DashboardRepository {

    constructor(prisma) {
        this.prisma = prisma;
    }

    getTodayRange() {

        const today = DateTime.now()
            .setZone(CLINIC_TIME_ZONE)
            .startOf('day');

        return {
            gte: today.toUTC().toJSDate(),

            lt: today.plus({ days: 1 })
                .toUTC()
                .toJSDate()
        };
    }

    formatStatusCounts(groups) {

        return Object.fromEntries(
            statuses.map(status => [

                status,

                groups.find(
                    item => item.status === status
                )?._count._all || 0
            ])
        );
    }

    async getFinancialSummary(tx, where = {}) {

        const groups = await tx.invoice.groupBy({
            by: ['payment_status'],
            where,

            _sum: {
                final_amount: true
            },

            _count: {
                _all: true
            }
        });

        const paid = groups.find(
            item => item.payment_status === 'PAID'
        );

        const unpaid = groups.find(
            item => item.payment_status === 'UNPAID'
        );

        return {
            paidAmount:
                paid?._sum.final_amount?.toFixed(2)
                || '0.00',

            unpaidAmount:
                unpaid?._sum.final_amount?.toFixed(2)
                || '0.00',

            paidInvoices:
                paid?._count._all || 0,

            unpaidInvoices:
                unpaid?._count._all || 0
        };
    }

    async getUpcomingAppointments(
        tx,
        where = {},
        limit = 5
    ) {

        return tx.appointment.findMany({
            where: {
                ...where,

                status: 'CONFIRMED',

                start_at: {
                    gte: new Date()
                }
            },

            orderBy: [
                { start_at: 'asc' },
                { appointment_id: 'asc' }
            ],

            take: limit,

            select: {
                appointment_id: true,
                start_at: true,
                end_at: true,
                status: true,

                patient: {
                    select: {
                        patient_id: true,

                        user: {
                            select: {
                                full_name: true
                            }
                        }
                    }
                },

                doctor: {
                    select: {
                        doctor_id: true,

                        user: {
                            select: {
                                full_name: true
                            }
                        }
                    }
                },

                service: {
                    select: {
                        name: true
                    }
                }
            }
        });
    }

    async getAdminDashboard() {

        const todayRange = this.getTodayRange();

        return this.prisma.$transaction(
            async tx => {

                const [
                    totalPatients,
                    totalDoctors,
                    activeServices,
                    totalAppointments,
                    todayAppointments,
                    statusGroups
                ] = await Promise.all([

                    tx.patient.count({
                        where: {
                            user: { is_active: true }
                        }
                    }),

                    tx.doctor.count({
                        where: {
                            user: { is_active: true }
                        }
                    }),

                    tx.service.count({
                        where: {
                            is_active: true
                        }
                    }),

                    tx.appointment.count(),

                    tx.appointment.count({
                        where: {
                            start_at: todayRange,

                            status: {
                                not: 'CANCELLED'
                            }
                        }
                    }),

                    tx.appointment.groupBy({
                        by: ['status'],

                        _count: {
                            _all: true
                        }
                    })
                ]);

                const financial =
                    await this.getFinancialSummary(tx);

                const upcomingAppointments =
                    await this.getUpcomingAppointments(tx);

                return {
                    role: 'ADMIN',

                    summary: {
                        totalPatients,
                        totalDoctors,
                        activeServices,
                        totalAppointments,
                        todayAppointments
                    },

                    appointmentsByStatus:
                        this.formatStatusCounts(
                            statusGroups
                        ),

                    financial,

                    upcomingAppointments
                };
            }
        );
    }

    async getDoctorDashboard(userId) {

        const todayRange = this.getTodayRange();

        const today = DateTime.now()
            .setZone(CLINIC_TIME_ZONE)
            .toISODate();

        return this.prisma.$transaction(
            async tx => {

                const doctor = await tx.doctor.findUnique({
                    where: {
                        user_id: userId
                    }
                });

                if (!doctor) {
                    throw new AppError(
                        'Doctor profile not found',
                        404
                    );
                }

                const where = {
                    doctor_id: doctor.doctor_id
                };

                const [
                    totalAppointments,
                    todayAppointments,
                    completedAppointments,
                    totalPatients,
                    statusGroups,
                    todaySchedules
                ] = await Promise.all([

                    tx.appointment.count({
                        where
                    }),

                    tx.appointment.count({
                        where: {
                            ...where,
                            start_at: todayRange,

                            status: {
                                not: 'CANCELLED'
                            }
                        }
                    }),

                    tx.appointment.count({
                        where: {
                            ...where,
                            status: 'COMPLETED'
                        }
                    }),

                    tx.patient.count({
                        where: {
                            appointments: {
                                some: where
                            }
                        }
                    }),

                    tx.appointment.groupBy({
                        by: ['status'],
                        where,

                        _count: {
                            _all: true
                        }
                    }),

                    tx.doctorSchedule.findMany({
                        where: {
                            ...where,

                            work_date: new Date(
                                `${today}T00:00:00.000Z`
                            ),

                            is_available: true
                        },

                        orderBy: {
                            start_time: 'asc'
                        },

                        select: {
                            schedule_id: true,
                            work_date: true,
                            start_time: true,
                            end_time: true
                        }
                    })
                ]);

                const upcomingAppointments =
                    await this.getUpcomingAppointments(
                        tx,
                        where
                    );

                return {
                    role: 'DOCTOR',

                    summary: {
                        totalAppointments,
                        todayAppointments,
                        completedAppointments,
                        totalPatients
                    },

                    appointmentsByStatus:
                        this.formatStatusCounts(
                            statusGroups
                        ),

                    todaySchedules,

                    upcomingAppointments
                };
            }
        );
    }

    async getPatientDashboard(userId) {

        return this.prisma.$transaction(
            async tx => {

                const patient =
                    await tx.patient.findUnique({
                        where: {
                            user_id: userId
                        }
                    });

                if (!patient) {
                    throw new AppError(
                        'Patient profile not found',
                        404
                    );
                }

                const where = {
                    patient_id: patient.patient_id
                };

                const [
                    totalAppointments,
                    completedAppointments,
                    upcomingCount,
                    statusGroups
                ] = await Promise.all([

                    tx.appointment.count({
                        where
                    }),

                    tx.appointment.count({
                        where: {
                            ...where,
                            status: 'COMPLETED'
                        }
                    }),

                    tx.appointment.count({
                        where: {
                            ...where,

                            status: 'CONFIRMED',

                            start_at: {
                                gte: new Date()
                            }
                        }
                    }),

                    tx.appointment.groupBy({
                        by: ['status'],
                        where,

                        _count: {
                            _all: true
                        }
                    })
                ]);

                const financial =
                    await this.getFinancialSummary(
                        tx,
                        {
                            appointment: where
                        }
                    );

                const upcomingAppointments =
                    await this.getUpcomingAppointments(
                        tx,
                        where
                    );

                return {
                    role: 'PATIENT',

                    summary: {
                        totalAppointments,
                        completedAppointments,
                        upcomingCount
                    },

                    appointmentsByStatus:
                        this.formatStatusCounts(
                            statusGroups
                        ),

                    financial,

                    nextAppointment:
                        upcomingAppointments[0] || null,

                    upcomingAppointments
                };
            }
        );
    }

    async getAdminReport(startDate, endDate) {

        const dateRange = {
            gte: startDate,
            lt: endDate
        };

        return this.prisma.$transaction(
            async tx => {

                const [
                    byStart,
                    appointmentGroups,
                    collected,
                    popularServices
                ] = await Promise.all([

                    tx.appointment.groupBy({
                        by: ['start_at'], where: {start_at: dateRange}, _count: {_all:true}
                    }),
                    tx.appointment.groupBy({
                        by: ['status'],
                        where: {
                            start_at: dateRange
                        },

                        _count: {
                            _all: true
                        }
                    }),

                    tx.invoice.aggregate({
                        where: {
                            payment_status: 'PAID',
                            paid_at: dateRange
                        },

                        _sum: {
                            final_amount: true
                        },

                        _count: {
                            _all: true
                        }
                    }),

                    tx.appointment.groupBy({
                        by: ['service_id'],

                        where: {
                            start_at: dateRange,
                            status: 'COMPLETED'
                        },

                        _count: {
                            service_id: true
                        },

                        orderBy: [
                            {
                                _count: {
                                    service_id: 'desc'
                                }
                            },
                            {
                                service_id: 'asc'
                            }
                        ],

                        take: 5
                    })
                ]);

                const services =
                    await tx.service.findMany({
                        where: {
                            service_id: {
                                in: popularServices.map(
                                    item => item.service_id
                                )
                            }
                        },

                        select: {
                            service_id: true,
                            name: true
                        }
                    });

                const daily = new Map();
                for (let d = DateTime.fromJSDate(startDate, {zone: CLINIC_TIME_ZONE});
                    d.toMillis() < endDate.getTime(); d = d.plus({days:1})) {
                    daily.set(d.toISODate(), 0);
                }
                for (const group of byStart) {
                    const day = DateTime.fromJSDate(group.start_at, {zone: CLINIC_TIME_ZONE}).toISODate();
                    daily.set(day,(daily.get(day) || 0) + group._count._all);
                }
                return {
                    trend: [...daily].map(([date,count]) => ({date,count})),
                    appointmentsByStatus:
                        this.formatStatusCounts(
                            appointmentGroups
                        ),

                    totalAppointments:
                        appointmentGroups.reduce(
                            (total, item) =>
                                total + item._count._all,
                            0
                        ),

                    collectedRevenue:
                        collected._sum.final_amount
                            ?.toFixed(2) || '0.00',

                    paidInvoices:
                        collected._count._all,

                    popularServices:
                        popularServices.map(item => ({

                            serviceId:
                                item.service_id,

                            name:
                                services.find(
                                    service =>
                                        service.service_id
                                        === item.service_id
                                )?.name || null,

                            completedAppointments:
                                item._count.service_id
                        }))
                };
            }
        );
    }
}

module.exports = DashboardRepository;
