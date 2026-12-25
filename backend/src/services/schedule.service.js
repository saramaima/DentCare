
const AppError = require('../utils/appError');
const {
    clinicDateTimeToUTC
} = require('../utils/dateTime.utils');


class ScheduleService {

    constructor(scheduleRepository) {
        this.scheduleRepository =
            scheduleRepository;
    }

    validateDate(value) {

        if (
            typeof value !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(value)
        ) {
            throw new AppError(
                'Invalid work date',
                400
            );
        }

        const date = new Date(
            `${value}T00:00:00.000Z`
        );

        if (
            Number.isNaN(date.getTime()) ||
            date.toISOString().slice(0, 10) !== value
        ) {
            throw new AppError(
                'Invalid work date',
                400
            );
        }

        return value;
    }

    getClinicToday() {

        const parts = new Intl.DateTimeFormat(
            'en-CA',
            {
                timeZone: 'Asia/Gaza',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit'
            }
        ).formatToParts(new Date());

        const getPart = type =>
            parts.find(part =>
                part.type === type
            ).value;

        return [
            getPart('year'),
            getPart('month'),
            getPart('day')
        ].join('-');
    }

    validateSchedule(data) {

        this.validateDate(data.workDate);

        if (data.workDate < this.getClinicToday()) {
            throw new AppError(
                'Cannot create schedules in the past',
                400
            );
        }

        const timePattern =
            /^([01]\d|2[0-3]):[0-5]\d$/;

        if (
            typeof data.startTime !== 'string' ||
            typeof data.endTime !== 'string' ||
            !timePattern.test(data.startTime) ||
            !timePattern.test(data.endTime)
        ) {
            throw new AppError(
                'Invalid schedule time',
                400
            );
        }

        if (data.startTime >= data.endTime) {
            throw new AppError(
                'End time must be after start time',
                400
            );
        }

        if (
            !Number.isInteger(data.doctorId) ||
            data.doctorId < 1 ||
            data.doctorId > 2147483647
        ) {
            throw new AppError(
                'Invalid doctor ID',
                400
            );
        }

        clinicDateTimeToUTC(
    data.workDate,
    data.startTime
);

clinicDateTimeToUTC(
    data.workDate,
    data.endTime
);

    }

    async getSchedules(query, user) {

        if (
            !['ADMIN', 'DOCTOR'].includes(user.role)
        ) {
            throw new AppError(
                'Access denied',
                403
            );
        }

        if (query.fromDate) {
            this.validateDate(query.fromDate);
        }

        if (query.toDate) {
            this.validateDate(query.toDate);
        }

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

        let isAvailable;

        if (query.isAvailable === 'true') {
            isAvailable = true;
        }

        if (query.isAvailable === 'false') {
            isAvailable = false;
        }

        return this.scheduleRepository.findAll({
            role: user.role,
            userId: user.userId,
            doctorId: query.doctorId
                ? Number(query.doctorId)
                : undefined,
            fromDate: query.fromDate,
            toDate: query.toDate,
            isAvailable,
            page: Number(query.page || 1),
            limit: Number(query.limit || 10),
            sortOrder: query.sortOrder || 'asc'
        });
    }

    async getScheduleById(scheduleId, user) {

        if (
            !['ADMIN', 'DOCTOR'].includes(user.role)
        ) {
            throw new AppError(
                'Access denied',
                403
            );
        }

        const schedule =
            await this.scheduleRepository.findById(
                scheduleId,
                user.role,
                user.userId
            );

        if (!schedule) {
            throw new AppError(
                'Schedule not found',
                404
            );
        }

        return schedule;
    }

    async createSchedule(data) {

        this.validateSchedule(data);

        return this.scheduleRepository.create(
            data
        );
    }

    buildBulkItems(data) {

        if (
            !Array.isArray(data.workDates) ||
            data.workDates.length < 1 ||
            data.workDates.length > 31
        ) {
            throw new AppError(
                'Provide between 1 and 31 work dates',
                400
            );
        }

        if (
            new Set(data.workDates).size !==
            data.workDates.length
        ) {
            throw new AppError(
                'Duplicate work dates are not allowed',
                400
            );
        }

        const items = data.workDates.map(
            workDate => ({
                doctorId: data.doctorId,
                workDate,
                startTime: data.startTime,
                endTime: data.endTime
            })
        );

        for (const item of items) {
            this.validateSchedule(item);
        }

        return items;
    }

    async previewBulk(data) {

        const items =
            this.buildBulkItems(data);

        return this.scheduleRepository.previewBulk(
            items
        );
    }

    async confirmBulk(data) {

        if (data.confirmed !== true) {
            throw new AppError(
                'Bulk confirmation is required',
                400
            );
        }

        const items =
            this.buildBulkItems(data);

        return this.scheduleRepository.createBulk(
            items
        );
    }


    async updateSchedule(scheduleId, data) {

        return this.scheduleRepository.update(
            scheduleId,
            data,
            updated =>
                this.validateSchedule(updated)
        );
    }

    async updateScheduleStatus(
        scheduleId,
        isAvailable
    ) {

        return this.scheduleRepository.updateStatus(
            scheduleId,
            isAvailable,
            data =>
                this.validateSchedule(data)
        );
    }

}

module.exports = ScheduleService;
