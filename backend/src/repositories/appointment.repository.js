
const AppError = require('../utils/appError');
const { DateTime } = require('luxon');

const {
    CLINIC_TIME_ZONE,
    clinicDateTimeToUTC
} = require('../utils/dateTime.utils');

const appointmentSelect = {
    appointment_id: true,
    patient_id: true,
    doctor_id: true,
    service_id: true,
    start_at: true,
    end_at: true,
    status: true,
    booked_price: true,
    notes: true,
    created_at: true,
    updated_at: true,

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
            specialization: true,
            user: {
                select: {
                    full_name: true
                }
            }
        }
    },

    service: {
        select: {
            service_id: true,
            name: true
        }
    }
};

class AppointmentRepository {

    constructor(prisma, calendarProvider = null) {
    this.prisma = prisma;
    this.calendarProvider = calendarProvider;
}
async getCalendarBusyPeriods(
    tx,
    doctorId,
    startAt,
    endAt
) {
    const doctor = await tx.doctor.findUnique({
        where: {
            doctor_id: doctorId
        },
        select: {
            google_calendar_id: true
        }
    });

    if (!doctor || !doctor.google_calendar_id) {
        return [];
    }

    if (!this.calendarProvider) {
        throw new AppError(
            'Google Calendar service is unavailable',
            503
        );
    }

    try {
        return await this.calendarProvider.getBusyPeriods(
            doctor.google_calendar_id,
            startAt,
            endAt
        );
    } catch (error) {
        throw new AppError(
            'Unable to verify doctor calendar availability',
            503
        );
    }
}

async ensureCalendarAvailable(
    tx,
    doctorId,
    startAt,
    endAt
) {
    const busyPeriods = await this.getCalendarBusyPeriods(
        tx,
        doctorId,
        startAt,
        endAt
    );

    const hasConflict = busyPeriods.some(period =>
        startAt < period.end &&
        endAt > period.start
    );

    if (hasConflict) {
        throw new AppError(
            'Selected time conflicts with doctor Google Calendar',
            409
        );
    }
}


    getAccessFilter(user) {

        if (user.role === 'ADMIN') {
            return {};
        }

        if (user.role === 'DOCTOR') {
            return {
                doctor: {
                    user_id: user.userId
                }
            };
        }

        if (user.role === 'PATIENT') {
            return {
                patient: {
                    user_id: user.userId
                }
            };
        }

        throw new AppError('Access denied', 403);
    }

    async findAll({
        user,
        doctorId,
        patientId,
        serviceId,
        search,
        status,
        fromDate,
        toDate,
        page = 1,
        limit = 10,
        sortOrder = 'asc'
    }) {

        const where = {
            ...this.getAccessFilter(user)
        };

        if (doctorId !== undefined) {
            where.doctor_id = doctorId;
        }

        if (patientId !== undefined) {
            where.patient_id = patientId;
        }

        if (serviceId !== undefined) {
            where.service_id = serviceId;
        }

        if (search) {
            where.AND = [{ OR: [
                { doctor: { user: { full_name: { contains: search } } } },
                { patient: { user: { full_name: { contains: search } } } },
                { service: { name: { contains: search } } }
            ] }];
        }

        if (status) {
            where.status = status;
        }

        if (fromDate || toDate) {

            where.start_at = {};

            if (fromDate) {
                where.start_at.gte =
                    clinicDateTimeToUTC(
                        fromDate,
                        '00:00'
                    );
            }

            if (toDate) {

                const nextDate = DateTime
                    .fromISO(toDate, {
                        zone: CLINIC_TIME_ZONE
                    })
                    .plus({ days: 1 })
                    .toISODate();

                where.start_at.lt =
                    clinicDateTimeToUTC(
                        nextDate,
                        '00:00'
                    );
            }
        }

        const [appointments, total] =
            await this.prisma.$transaction([

                this.prisma.appointment.findMany({
                    where,
                    select: appointmentSelect,
                    orderBy: [
                        { start_at: sortOrder },
                        { appointment_id: 'asc' }
                    ],
                    skip: (page - 1) * limit,
                    take: limit
                }),

                this.prisma.appointment.count({
                    where
                })
            ]);

        return {
            appointments,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        };
    }

    async findById(appointmentId, user) {

        return this.prisma.appointment.findFirst({
            where: {
                appointment_id: appointmentId,
                ...this.getAccessFilter(user)
            },
            select: appointmentSelect
        });
    }

    async findPatientByUserId(userId) {

        return this.prisma.patient.findUnique({
            where: {
                user_id: userId
            },
            select: {
                patient_id: true
            }
        });
    }

    async lockResources(
        tx,
        serviceId,
        doctorId,
        patientId
    ) {

        // Always use the same locking order:
        // Service -> Doctor -> Patient

        const services = await tx.$queryRaw`
            SELECT service_id
            FROM services
            WHERE service_id = ${serviceId}
            FOR UPDATE
        `;

        if (services.length === 0) {
            throw new AppError(
                'Service not found',
                404
            );
        }

        const doctors = await tx.$queryRaw`
            SELECT doctor_id
            FROM doctors
            WHERE doctor_id = ${doctorId}
            FOR UPDATE
        `;

        if (doctors.length === 0) {
            throw new AppError(
                'Doctor not found',
                404
            );
        }

        const patients = await tx.$queryRaw`
            SELECT patient_id
            FROM patients
            WHERE patient_id = ${patientId}
            FOR UPDATE
        `;

        if (patients.length === 0) {
            throw new AppError(
                'Patient not found',
                404
            );
        }
    }

    async getBookingResources(
        tx,
        doctorId,
        serviceId,
        patientId
    ) {

        const service = await tx.service.findUnique({
            where: {
                service_id: serviceId
            }
        });

        if (!service || !service.is_active) {
            throw new AppError(
                'Service is unavailable',
                409
            );
        }

        const doctor = await tx.doctor.findUnique({
            where: {
                doctor_id: doctorId
            },
            include: {
                user: true
            }
        });

        if (!doctor || !doctor.user.is_active) {
            throw new AppError(
                'Doctor is unavailable',
                409
            );
        }

        const assignment =
            await tx.doctorService.findUnique({
                where: {
                    doctor_id_service_id: {
                        doctor_id: doctorId,
                        service_id: serviceId
                    }
                }
            });

        if (!assignment) {
            throw new AppError(
                'Doctor does not provide this service',
                409
            );
        }

        if (patientId !== undefined) {

            const patient =
                await tx.patient.findUnique({
                    where: {
                        patient_id: patientId
                    },
                    include: {
                        user: true
                    }
                });

            if (!patient || !patient.user.is_active) {
                throw new AppError(
                    'Patient is unavailable',
                    409
                );
            }
        }

        return service;
    }

    async getScheduleBounds(
        tx,
        doctorId,
        date
    ) {

        const schedules =
            await tx.doctorSchedule.findMany({
                where: {
                    doctor_id: doctorId,

                    work_date: new Date(
                        `${date}T00:00:00.000Z`
                    ),

                    is_available: true
                },

                orderBy: {
                    start_time: 'asc'
                }
            });

        return schedules.map(schedule => {

            const startTime = schedule.start_time
                .toISOString().slice(11, 16);

            const endTime = schedule.end_time
                .toISOString().slice(11, 16);

            return {
                start: clinicDateTimeToUTC(
                    date,
                    startTime
                ),

                end: clinicDateTimeToUTC(
                    date,
                    endTime
                )
            };
        });
    }

    async ensureWithinSchedule(
        tx,
        doctorId,
        startAt,
        endAt
    ) {

        const localStart = DateTime.fromJSDate(
            startAt,
            { zone: CLINIC_TIME_ZONE }
        );

        const date = localStart.toISODate();

        const schedules =
            await this.getScheduleBounds(
                tx,
                doctorId,
                date
            );

        const isCovered = schedules.some(
            schedule =>
                startAt >= schedule.start &&
                endAt <= schedule.end
        );

        if (!isCovered) {
            throw new AppError(
                'Appointment is outside doctor working hours',
                409
            );
        }
    }

    async ensureNoConflict(
        tx,
        {
            doctorId,
            patientId,
            startAt,
            endAt,
            excludedId
        }
    ) {

        const where = {

            status: {
                in: ['CONFIRMED', 'IN_PROGRESS']
            },

            start_at: {
                lt: endAt
            },

            end_at: {
                gt: startAt
            },

            OR: [
                { doctor_id: doctorId },
                { patient_id: patientId }
            ]
        };

        if (excludedId !== undefined) {
            where.appointment_id = {
                not: excludedId
            };
        }

        const conflict =
            await tx.appointment.findFirst({
                where,
                select: {
                    appointment_id: true
                }
            });

        if (conflict) {
            throw new AppError(
                'Selected time conflicts with an existing appointment',
                409
            );
        }
    }

    validateBookingStart(startAt) {

        const local = DateTime.fromJSDate(
            startAt,
            { zone: CLINIC_TIME_ZONE }
        );

        if (
            !local.isValid ||
            startAt <= new Date()
        ) {
            throw new AppError(
                'Appointment must be in the future',
                400
            );
        }

        if (
            local.minute % 5 !== 0 ||
            local.second !== 0 ||
            local.millisecond !== 0
        ) {
            throw new AppError(
                'Appointment must start on a 5-minute interval',
                400
            );
        }
    }

    // Skip days without shifts. Never reserve a slot during a search.
    async findNextSlots(input) {
        const first = new Date(input.date + 'T00:00:00.000Z');
        const after = new Date(first);
        after.setUTCDate(after.getUTCDate() + 14);
        const where = {doctor_id: input.doctorId, is_available: true};
        const days = await this.prisma.doctorSchedule.findMany({
            where: {...where, work_date: {gte: first, lt: after}},
            select: {work_date: true}, distinct: ['work_date'], orderBy: {work_date: 'asc'}
        });
        for (const shift of days) {
            const date = shift.work_date.toISOString().slice(0,10);
            const result = await this.getAvailableSlots({...input, date});
            if (result.slots.length) return {...result, searched: true};
        }
        if (!days.length) {
            await this.getBookingResources(this.prisma, input.doctorId, input.serviceId, input.patientId);
        }
        const next = await this.prisma.doctorSchedule.findFirst({
            where: {...where, work_date: {gte: after}},
            select: {work_date: true}, orderBy: {work_date:'asc'}
        });
        return {searched: true, date: input.date, slots: [],
            nextWorkDate: next?.work_date.toISOString().slice(0,10) ?? null};
    }

    async getAvailableSlots({
        doctorId,
        serviceId,
        patientId,
        date
    }) {

        return this.prisma.$transaction(
            async tx => {

                const service =
                    await this.getBookingResources(
                        tx,
                        doctorId,
                        serviceId,
                        patientId
                    );

                const schedules =
                    await this.getScheduleBounds(
                        tx,
                        doctorId,
                        date
                    );

                const duration =
                    service.duration_minutes;

                const slots = [];
                const now = new Date();

                if (schedules.length === 0) {
                    return {
                        doctorId,
                        serviceId,
                        date,
                        durationMinutes: duration,
                        price: service.price,
                        slots
                    };
                }

                const startOfRange =
                    schedules[0].start;

                const endOfRange =
                    schedules[schedules.length - 1].end;
                const calendarBusyPeriods =
    await this.getCalendarBusyPeriods(
        tx,
        doctorId,
        startOfRange,
        endOfRange
    );

                const resources = [
                    { doctor_id: doctorId }
                ];

                if (patientId !== undefined) {
                    resources.push({
                        patient_id: patientId
                    });
                }

                const appointments =
                    await tx.appointment.findMany({
                        where: {

                            OR: resources,

                            status: {
                                in: [
                                    'CONFIRMED',
                                    'IN_PROGRESS'
                                ]
                            },

                            start_at: {
                                lt: endOfRange
                            },

                            end_at: {
                                gt: startOfRange
                            }
                        },

                        select: {
                            start_at: true,
                            end_at: true
                        }
                    });

                const step = 5 * 60 * 1000;
                const durationMs = duration * 60 * 1000;

                for (const schedule of schedules) {

                    const first = Math.ceil(
                        schedule.start.getTime() / step
                    ) * step;

                    for (
                        let time = first;
                        time + durationMs <=
                            schedule.end.getTime();
                        time += step
                    ) {

                        const startAt = new Date(time);

                        const endAt = new Date(
                            time + durationMs
                        );

                        if (startAt <= now) {
                            continue;
                        }

                        const databaseConflict =
    appointments.some(
        appointment =>
            startAt < appointment.end_at &&
            endAt > appointment.start_at
    );

const calendarConflict =
    calendarBusyPeriods.some(
        period =>
            startAt < period.end &&
            endAt > period.start
    );

const conflict =
    databaseConflict || calendarConflict;

                        if (!conflict) {

                            slots.push({
                                startAt:
                                    startAt.toISOString(),

                                endAt:
                                    endAt.toISOString(),

                                localStartTime:
                                    DateTime.fromJSDate(
                                        startAt,
                                        {
                                            zone:
                                                CLINIC_TIME_ZONE
                                        }
                                    ).toFormat('HH:mm'),

                                localEndTime:
                                    DateTime.fromJSDate(
                                        endAt,
                                        {
                                            zone:
                                                CLINIC_TIME_ZONE
                                        }
                                    ).toFormat('HH:mm')
                            });
                        }
                    }
                }

                return {
                    doctorId,
                    serviceId,
                    date,
                    durationMinutes: duration,
                    price: service.price,
                    slots
                };
            },
            {
                isolationLevel: 'ReadCommitted'
            }
        );
    }

    async create(data) {

        return this.prisma.$transaction(
            async tx => {

                await this.lockResources(
                    tx,
                    data.serviceId,
                    data.doctorId,
                    data.patientId
                );

                const service =
                    await this.getBookingResources(
                        tx,
                        data.doctorId,
                        data.serviceId,
                        data.patientId
                    );

                const startAt =
                    new Date(data.startAt);

                this.validateBookingStart(startAt);

                const endAt = new Date(
                    startAt.getTime() +
                    service.duration_minutes *
                    60 * 1000
                );

                await this.ensureWithinSchedule(
                    tx,
                    data.doctorId,
                    startAt,
                    endAt
                );

                await this.ensureNoConflict(
                    tx,
                    {
                        doctorId: data.doctorId,
                        patientId: data.patientId,
                        startAt,
                        endAt
                    }
                );
                await this.ensureCalendarAvailable(
    tx,
    data.doctorId,
    startAt,
    endAt
);

                return tx.appointment.create({
                    data: {
                        patient_id: data.patientId,
                        doctor_id: data.doctorId,
                        service_id: data.serviceId,
                        start_at: startAt,
                        end_at: endAt,
                        booked_price: service.price,
                        status: 'CONFIRMED',
                        notes: data.notes ?? null
                    },
                    select: appointmentSelect
                });
            },
            {
                isolationLevel: 'ReadCommitted'
            }
        );
    }

    async getLockedAppointment(
        tx,
        appointmentId,
        user
    ) {

        const initial =
            await tx.appointment.findFirst({
                where: {
                    appointment_id: appointmentId,
                    ...this.getAccessFilter(user)
                }
            });

        if (!initial) {
            throw new AppError(
                'Appointment not found',
                404
            );
        }

        await this.lockResources(
            tx,
            initial.service_id,
            initial.doctor_id,
            initial.patient_id
        );

        await tx.$queryRaw`
            SELECT appointment_id
            FROM appointments
            WHERE appointment_id = ${appointmentId}
            FOR UPDATE
        `;

        const appointment =
            await tx.appointment.findFirst({
                where: {
                    appointment_id: appointmentId,
                    ...this.getAccessFilter(user)
                }
            });

        if (!appointment) {
            throw new AppError(
                'Appointment not found',
                404
            );
        }

        return appointment;
    }

    async reschedule(
        appointmentId,
        newStartAt,
        user
    ) {

        return this.prisma.$transaction(
            async tx => {

                const appointment =
                    await this.getLockedAppointment(
                        tx,
                        appointmentId,
                        user
                    );

                if (
                    appointment.status !== 'CONFIRMED' ||
                    appointment.start_at <= new Date()
                ) {
                    throw new AppError(
                        'Appointment cannot be rescheduled',
                        409
                    );
                }

                await this.getBookingResources(
                    tx,
                    appointment.doctor_id,
                    appointment.service_id,
                    appointment.patient_id
                );

                const startAt = new Date(newStartAt);

                this.validateBookingStart(startAt);

                const originalDuration =
                    appointment.end_at.getTime() -
                    appointment.start_at.getTime();

                const endAt = new Date(
                    startAt.getTime() +
                    originalDuration
                );

                await this.ensureWithinSchedule(
                    tx,
                    appointment.doctor_id,
                    startAt,
                    endAt
                );

                await this.ensureNoConflict(
                    tx,
                    {
                        doctorId:
                            appointment.doctor_id,

                        patientId:
                            appointment.patient_id,

                        startAt,
                        endAt,

                        excludedId:
                            appointmentId
                    }
                );
await this.ensureCalendarAvailable(
    tx,
    appointment.doctor_id,
    startAt,
    endAt
);
                return tx.appointment.update({
                    where: {
                        appointment_id: appointmentId
                    },
                    data: {
                        start_at: startAt,
                        end_at: endAt
                    },
                    select: appointmentSelect
                });
            },
            {
                isolationLevel: 'ReadCommitted'
            }
        );
    }

    async updateStatus(
        appointmentId,
        status,
        user,
        validateTransition
    ) {

        return this.prisma.$transaction(
            async tx => {

                const appointment =
                    await this.getLockedAppointment(
                        tx,
                        appointmentId,
                        user
                    );

                validateTransition(
                    appointment,
                    status,
                    user
                );

                const updated =
                    await tx.appointment.update({
                        where: {
                            appointment_id: appointmentId
                        },

                        data: {
                            status
                        },

                        select: appointmentSelect
                    });

                if (status === 'COMPLETED') {

                    await tx.invoice.create({
                        data: {
                            appointment_id:
                                appointmentId,

                            total_amount:
                                appointment.booked_price,

                            discount: 0,

                            final_amount:
                                appointment.booked_price,

                            payment_status: 'UNPAID'
                        }
                    });
                }

                return updated;
            },
            {
                isolationLevel: 'ReadCommitted'
            }
        );
    }
}

module.exports = AppointmentRepository;
