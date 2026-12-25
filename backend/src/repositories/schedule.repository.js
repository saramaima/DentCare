
const AppError = require('../utils/appError');
const {
    clinicDateTimeToUTC
} = require('../utils/dateTime.utils');
const scheduleSelect = {
    schedule_id: true,
    doctor_id: true,
    work_date: true,
    start_time: true,
    end_time: true,
    is_available: true,
    doctor: {
        select: {
            specialization: true,
            user: {
                select: {
                    full_name: true
                }
            }
        }
    }
};

class ScheduleRepository {

    constructor(prisma) {
        this.prisma = prisma;
    }

    toDate(value) {
        return new Date(`${value}T00:00:00.000Z`);
    }

    toTime(value) {
        return new Date(
            `1970-01-01T${value}:00.000Z`
        );
    }

    async findAll({
        role,
        userId,
        doctorId,
        fromDate,
        toDate,
        isAvailable,
        page = 1,
        limit = 10,
        sortOrder = 'asc'
    }) {

        const where = {};

        if (role === 'DOCTOR') {
            where.doctor = {
                user_id: userId
            };
        }

        if (doctorId !== undefined) {
            where.doctor_id = doctorId;
        }

        if (typeof isAvailable === 'boolean') {
            where.is_available = isAvailable;
        }

        if (fromDate || toDate) {

            where.work_date = {};

            if (fromDate) {
                where.work_date.gte =
                    this.toDate(fromDate);
            }

            if (toDate) {
                where.work_date.lte =
                    this.toDate(toDate);
            }
        }

        const [schedules, total] =
            await this.prisma.$transaction([

                this.prisma.doctorSchedule.findMany({
                    where,
                    select: scheduleSelect,
                    orderBy: [
                        { work_date: sortOrder },
                        { start_time: sortOrder },
                        { schedule_id: 'asc' }
                    ],
                    skip: (page - 1) * limit,
                    take: limit
                }),

                this.prisma.doctorSchedule.count({
                    where
                })
            ]);

        return {
            schedules,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        };
    }

    async findById(scheduleId, role, userId) {

        const where = {
            schedule_id: scheduleId
        };

        if (role === 'DOCTOR') {
            where.doctor = {
                user_id: userId
            };
        }

        return this.prisma.doctorSchedule.findFirst({
            where,
            select: scheduleSelect
        });
    }

    async lockDoctor(tx, doctorId) {

        const rows = await tx.$queryRaw`
            SELECT doctor_id
            FROM doctors
            WHERE doctor_id = ${doctorId}
            FOR UPDATE
        `;

        if (rows.length === 0) {
            throw new AppError(
                'Doctor not found',
                404
            );
        }

        const doctor = await tx.doctor.findUnique({
            where: {
                doctor_id: doctorId
            },
            select: {
                user: {
                    select: {
                        is_active: true
                    }
                }
            }
        });

        if (!doctor.user.is_active) {
            throw new AppError(
                'Doctor is inactive',
                409
            );
        }
    }

    async ensureNoOverlap(
        tx,
        data,
        excludedId
    ) {

        const where = {
            doctor_id: data.doctorId,
            work_date: this.toDate(data.workDate),
            OR: [
                {
                    start_time: {
                        lt: this.toTime(data.endTime)
                    },
                    end_time: {
                        gt: this.toTime(data.startTime)
                    }
                },
                {
                    start_time:
                        this.toTime(data.startTime)
                }
            ]
        };

        if (excludedId !== undefined) {
            where.schedule_id = {
                not: excludedId
            };
        }

        const conflict =
            await tx.doctorSchedule.findFirst({
                where
            });

        if (conflict) {
            throw new AppError(
                `Schedule conflict on ${data.workDate}`,
                409
            );
        }
    }

    buildData(data) {

        return {
            doctor_id: data.doctorId,
            work_date: this.toDate(data.workDate),
            start_time: this.toTime(data.startTime),
            end_time: this.toTime(data.endTime),
            is_available: true
        };
    }

    async create(data) {

        return this.prisma.$transaction(async tx => {

            await this.lockDoctor(
                tx,
                data.doctorId
            );

            await this.ensureNoOverlap(
                tx,
                data
            );

            return tx.doctorSchedule.create({
                data: this.buildData(data),
                select: scheduleSelect
            });
        });
    }

    async previewBulk(items) {

        const conflicts = [];
        const validSchedules = [];

        await this.prisma.$transaction(async tx => {

            await this.lockDoctor(
                tx,
                items[0].doctorId
            );

            for (const item of items) {

                try {

                    await this.ensureNoOverlap(
                        tx,
                        item
                    );

                    validSchedules.push(item);

                } catch (error) {

                    if (error.statusCode !== 409) {
                        throw error;
                    }

                    conflicts.push({
                        workDate: item.workDate,
                        message: error.message
                    });
                }
            }
        });

        return {
            totalRequested: items.length,
            validCount: validSchedules.length,
            conflictCount: conflicts.length,
            validSchedules,
            conflicts,
            canConfirm: conflicts.length === 0
        };
    }

    async createBulk(items) {

        return this.prisma.$transaction(async tx => {

            await this.lockDoctor(
                tx,
                items[0].doctorId
            );

            for (const item of items) {

                await this.ensureNoOverlap(
                    tx,
                    item
                );
            }

            const result =
                await tx.doctorSchedule.createMany({
                    data: items.map(
                        item => this.buildData(item)
                    )
                });

            return {
                createdCount: result.count
            };
        });
    }


    async getLockedSchedule(tx, scheduleId) {

        const initial =
            await tx.doctorSchedule.findUnique({
                where: {
                    schedule_id: scheduleId
                }
            });

        if (!initial) {
            throw new AppError(
                'Schedule not found',
                404
            );
        }

        await this.lockDoctor(
            tx,
            initial.doctor_id
        );

        const rows = await tx.$queryRaw`
            SELECT schedule_id
            FROM doctor_schedules
            WHERE schedule_id = ${scheduleId}
            FOR UPDATE
        `;

        if (rows.length === 0) {
            throw new AppError(
                'Schedule not found',
                404
            );
        }

        return tx.doctorSchedule.findUnique({
            where: {
                schedule_id: scheduleId
            }
        });
    }

    getScheduleData(schedule) {

        return {
            doctorId: schedule.doctor_id,

            workDate: schedule.work_date
                .toISOString().slice(0, 10),

            startTime: schedule.start_time
                .toISOString().slice(11, 16),

            endTime: schedule.end_time
                .toISOString().slice(11, 16)
        };
    }

    getScheduleBounds(data) {

        return {
            start: clinicDateTimeToUTC(
                data.workDate,
                data.startTime
            ),

            end: clinicDateTimeToUTC(
                data.workDate,
                data.endTime
            )
        };
    }

    async ensureAppointmentsProtected(
        tx,
        current,
        replacement
    ) {

        if (!current.is_available) {
            return;
        }

        const oldData =
            this.getScheduleData(current);

        const oldBounds =
            this.getScheduleBounds(oldData);

        const appointments =
            await tx.appointment.findMany({
                where: {
                    doctor_id: current.doctor_id,

                    start_at: {
                        lt: oldBounds.end
                    },

                    end_at: {
                        gt: oldBounds.start
                    },

                    OR: [
                        {
                            status: 'CONFIRMED',
                            end_at: {
                                gt: new Date()
                            }
                        },
                        {
                            status: 'IN_PROGRESS'
                        }
                    ]
                }
            });

        if (appointments.length === 0) {
            return;
        }

        if (!replacement) {
            throw new AppError(
                'Schedule has active appointments',
                409
            );
        }

        const newBounds =
            this.getScheduleBounds(replacement);

        const hasConflict = appointments.some(
            appointment =>
                appointment.start_at < newBounds.start ||
                appointment.end_at > newBounds.end
        );

        if (hasConflict) {
            throw new AppError(
                'Schedule update conflicts with active appointments',
                409
            );
        }
    }

    async update(
        scheduleId,
        changes,
        validateSchedule
    ) {

        return this.prisma.$transaction(
            async tx => {

                const current =
                    await this.getLockedSchedule(
                        tx,
                        scheduleId
                    );

                if (!current.is_available) {
                    const old = this.getScheduleBounds(this.getScheduleData(current));
                    const closed = await tx.scheduleClosure.findFirst({
                        where: {
                            doctor_id: current.doctor_id, status: 'ACTIVE',
                            start_at: { lt: old.end }, end_at: { gt: old.start }
                        }
                    });
                    if (closed) {
                        throw new AppError('Reopen the closed shift before editing it', 409);
                    }
                }

                const updated = {
                    ...this.getScheduleData(current),
                    ...changes
                };

                validateSchedule(updated);

                await this.ensureNoOverlap(
                    tx,
                    updated,
                    scheduleId
                );

                await this.ensureAppointmentsProtected(
                    tx,
                    current,
                    updated
                );

                return tx.doctorSchedule.update({
                    where: {
                        schedule_id: scheduleId
                    },

                    data: {
                        work_date: this.toDate(
                            updated.workDate
                        ),

                        start_time: this.toTime(
                            updated.startTime
                        ),

                        end_time: this.toTime(
                            updated.endTime
                        )
                    },

                    select: scheduleSelect
                });
            },
            {
                isolationLevel: 'ReadCommitted'
            }
        );
    }

    async updateStatus(
        scheduleId,
        isAvailable,
        validateSchedule
    ) {

        return this.prisma.$transaction(
            async tx => {

                const current =
                    await this.getLockedSchedule(
                        tx,
                        scheduleId
                    );

                if (
                    current.is_available ===
                    isAvailable
                ) {
                    return tx.doctorSchedule.findUnique({
                        where: {
                            schedule_id: scheduleId
                        },
                        select: scheduleSelect
                    });
                }

                if (!isAvailable) {

                    await this.ensureAppointmentsProtected(
                        tx,
                        current,
                        null
                    );

                } else {

                    const data =
                        this.getScheduleData(current);

                    const bounds = this.getScheduleBounds(data);
                    await tx.scheduleClosure.updateMany({
                        where: {
                            doctor_id: current.doctor_id, status: 'ACTIVE',
                            start_at: bounds.start, end_at: bounds.end
                        },
                        data: { status: 'CANCELLED' }
                    });

                    validateSchedule(data);

                    await this.ensureNoOverlap(
                        tx,
                        data,
                        scheduleId
                    );
                }

                return tx.doctorSchedule.update({
                    where: {
                        schedule_id: scheduleId
                    },

                    data: {
                        is_available: isAvailable
                    },

                    select: scheduleSelect
                });
            },
            {
                isolationLevel: 'ReadCommitted'
            }
        );
    }

}

module.exports = ScheduleRepository;
