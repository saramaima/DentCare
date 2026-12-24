'use strict';

const { suggest, interval, overlaps, duration } = require('./closureSlots');
const { createHash } = require('node:crypto');
const SEARCH_DAYS = 31;
const idOk = id => Number.isInteger(id) && id >= 1 && id <= 2147483647;
const positiveIds = ids => [...new Set(ids)].sort((a, b) => a - b);
const fields = (object, allowed) => object && typeof object === 'object' &&
    !Array.isArray(object) && Object.keys(object).every(k => allowed.includes(k));
const dateTime = /^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
function validTime(s) {
    if (typeof s !== 'string' || !dateTime.test(s) || !Number.isFinite(Date.parse(s))) return false;
    const date = s.slice(0, 10);
    return new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) === date;
}

class ScheduleClosureService {
    constructor({ prisma, scheduleRepository, appointmentRepository, notificationEventService, AppError }) {
        this.db = prisma;
        this.schedules = scheduleRepository;
        this.bookings = appointmentRepository;
        this.events = notificationEventService;
        this.AppError = AppError;
    }

    fail(message, status = 409) {
        throw new this.AppError(message, status);
    }

    bounds(shift) {
        const { start, end } = this.schedules.getScheduleBounds(this.schedules.getScheduleData(shift));
        return { startAt: start, endAt: end };
    }

    async load(db, id, user) {
        if (!idOk(id)) this.fail('Invalid schedule ID', 400);
        if (!idOk(user?.userId) || !['ADMIN', 'DOCTOR'].includes(user.role)) this.fail('Access denied', 403);
        const shift = await db.doctorSchedule.findFirst({
            where: {
                schedule_id: id,
                ...(user.role === 'DOCTOR' ? { doctor: { user_id: user.userId } } : {})
            },
            include: { doctor: { select: {
                google_calendar_id: true, user: { select: { is_active: true } }
            } } }
        });
        if (!shift) this.fail('Schedule not found', 404);
        if (!shift.is_available || !shift.doctor.user.is_active) this.fail('Schedule unavailable');
        const source = this.bounds(shift);
        if (source.endAt <= new Date()) this.fail('Schedule has ended');
        const where = {
            doctor_id: shift.doctor_id,
            start_at: { lt: source.endAt }, end_at: { gt: source.startAt }
        };
        const closed = await db.scheduleClosure.findFirst({
            where: { ...where, status: 'ACTIVE' }, select: { closure_id: true }
        });
        if (closed) this.fail('Schedule already closed');
        const rows = await db.appointment.findMany({
            where: { ...where, status: { in: ['CONFIRMED', 'IN_PROGRESS'] } },
            select: {
                appointment_id: true, patient_id: true, service_id: true, status: true,
                start_at: true, end_at: true, updated_at: true
            },
            orderBy: [{ start_at: 'asc' }, { appointment_id: 'asc' }]
        });
        if (rows.some(row => row.status !== 'CONFIRMED' || row.start_at <= new Date() || duration(row) <= 0)) {
            this.fail('Resolve started or in-progress appointments before closing');
        }
        const version = createHash('sha256').update(JSON.stringify([
            id, shift.doctor_id, shift.doctor.google_calendar_id, source, rows
        ])).digest('hex');
        return { shift, source, rows, version };
    }

    async calendar(doctorId, startAt, endAt) {
        const busy = await this.bookings.getCalendarBusyPeriods(this.db, doctorId, startAt, endAt);
        if (!Array.isArray(busy) || busy.some(p => !(p?.start instanceof Date) ||
            !(p.end instanceof Date) || !(p.start < p.end))) {
            this.fail('Calendar availability unavailable', 503);
        }
        return busy.map(p => ({ startAt: p.start, endAt: p.end }));
    }

    async plan(db, state) {
        const { shift, rows, source, version } = state;
        const result = { scheduleId: shift.schedule_id, version, affected: [], canConfirm: true };
        if (!rows.length) return result;
        const until = new Date(shift.work_date);
        until.setUTCDate(until.getUTCDate() + SEARCH_DAYS);
        const shifts = (await db.doctorSchedule.findMany({
            where: {
                doctor_id: shift.doctor_id, is_available: true, schedule_id: { not: shift.schedule_id },
                work_date: { gte: shift.work_date, lt: until }
            },
            orderBy: [{ work_date: 'asc' }, { start_time: 'asc' }]
        })).map(s => this.bounds(s)).sort((a, b) => a.startAt - b.startAt);
        const common = [source];
        const personal = new Map(rows.map(row => [row.patient_id, []]));
        if (shifts.length) {
            const from = shifts[0].startAt;
            const to = shifts[shifts.length - 1].endAt;
            const range = { start_at: { lt: to }, end_at: { gt: from } };
            const [booked, closures] = await Promise.all([
                db.appointment.findMany({
                    where: {
                        ...range, status: { in: ['CONFIRMED', 'IN_PROGRESS'] },
                        OR: [{ doctor_id: shift.doctor_id }, { patient_id: { in: [...personal.keys()] } }]
                    },
                    select: { doctor_id: true, patient_id: true, start_at: true, end_at: true }
                }),
                db.scheduleClosure.findMany({
                    where: { ...range, doctor_id: shift.doctor_id, status: 'ACTIVE' },
                    select: { start_at: true, end_at: true }
                })
            ]);
            for (const row of booked) {
                if (row.doctor_id === shift.doctor_id) common.push(interval(row));
                else personal.get(row.patient_id)?.push(interval(row));
            }
            common.push(...closures.map(interval));
            const busy = await this.calendar(shift.doctor_id, from, to);
            common.push(...busy);
        }
        result.affected = suggest(rows, shifts, common, personal, new Date());
        result.canConfirm = result.affected.every(item => item.suggested !== null);
        return result;
    }

    async preview(id, user) {
        return this.plan(this.db, await this.load(this.db, id, user));
    }

    choices(body, state) {
        if (!fields(body, ['confirm', 'replacements', 'reason', 'version']) ||
            body.confirm !== true || !Array.isArray(body.replacements) ||
            (body.reason !== undefined && (typeof body.reason !== 'string' || body.reason.length > 255))) {
            this.fail('Confirm with replacements and an optional reason', 400);
        }
        if (body.version !== undefined && body.version !== state.version) this.fail('Refresh the preview');
        const times = new Map();
        for (const item of body.replacements) {
            if (!fields(item, ['appointmentId', 'startAt']) || !idOk(item.appointmentId) ||
                times.has(item.appointmentId) || !validTime(item.startAt)) {
                this.fail('Invalid or duplicate replacement', 400);
            }
            const start = new Date(item.startAt);
            this.bookings.validateBookingStart(start);
            times.set(item.appointmentId, start);
        }
        if (times.size !== state.rows.length || state.rows.some(a => !times.has(a.appointment_id))) {
            this.fail('Provide exactly one replacement for every affected appointment');
        }
        const moves = state.rows.map(row => {
            const startAt = times.get(row.appointment_id);
            return { row, startAt, endAt: new Date(+startAt + duration(row)) };
        });
        for (const [i, move] of moves.entries()) {
            if (overlaps(move, state.source) || moves.slice(0, i).some(m => overlaps(m, move))) {
                this.fail('Replacement overlaps the closure or another replacement');
            }
        }
        return moves;
    }

    async lock(tx, { rows, shift }) {
        // Match the booking lock order globally, including multi-service batches.
        for (const id of positiveIds(rows.map(r => r.service_id))) {
            await tx.$queryRaw`SELECT service_id FROM services WHERE service_id = ${id} FOR UPDATE`;
        }
        await this.schedules.getLockedSchedule(tx, shift.schedule_id);
        for (const id of positiveIds(rows.map(r => r.patient_id))) {
            await tx.$queryRaw`SELECT patient_id FROM patients WHERE patient_id = ${id} FOR UPDATE`;
        }
        for (const id of positiveIds(rows.map(r => r.appointment_id))) {
            await tx.$queryRaw`SELECT appointment_id FROM appointments WHERE appointment_id = ${id} FOR UPDATE`;
        }
    }

    async confirm(id, body, user) {
        const initial = await this.load(this.db, id, user);
        const moves = this.choices(body, initial);
        const doctorId = initial.shift.doctor_id;
        // Check Google again at confirmation, before acquiring database locks.
        // Keep queries short even for manual replacements on distant dates.
        const byDay = new Map();
        for (const move of moves) {
            const date = move.startAt.toISOString().slice(0, 10);
            const span = byDay.get(date) || { start: move.startAt, end: move.endAt };
            if (move.startAt < span.start) span.start = move.startAt;
            if (move.endAt > span.end) span.end = move.endAt;
            byDay.set(date, span);
        }
        const plan = await this.plan(this.db, initial);
        for (const { start, end } of byDay.values()) {
            const busy = await this.calendar(doctorId, start, end);
            if (moves.some(move => busy.some(b => overlaps(move, b)))) this.fail('Calendar conflict');
        }
        const result = await this.db.$transaction(async tx => {
            await this.lock(tx, initial);
            const fresh = await this.load(tx, id, user);
            if (fresh.version !== initial.version) this.fail('Schedule changed. Refresh the preview');
            for (const { row, startAt, endAt } of moves) {
                this.bookings.validateBookingStart(startAt);
                await this.bookings.getBookingResources(tx, doctorId, row.service_id, row.patient_id);
                await this.bookings.ensureWithinSchedule(tx, doctorId, startAt, endAt);
                await this.bookings.ensureNoConflict(tx, {
                    doctorId, patientId: row.patient_id, startAt, endAt, excludedId: row.appointment_id
                });
                const blocked = await tx.scheduleClosure.findFirst({
                    where: { doctor_id: doctorId, status: 'ACTIVE', start_at: { lt: endAt }, end_at: { gt: startAt } },
                    select: { closure_id: true }
                });
                if (blocked) this.fail('Replacement overlaps another closure');
            }
            const closure = await tx.scheduleClosure.create({
                data: {
                    doctor_id: doctorId, created_by_user_id: user.userId,
                    start_at: fresh.source.startAt, end_at: fresh.source.endAt,
                    status: 'ACTIVE', reason: body.reason?.trim() || null
                }
            });
            for (const [i, { row, startAt, endAt }] of moves.entries()) {
                const changed = await tx.appointment.updateMany({
                    where: {
                        appointment_id: row.appointment_id, status: 'CONFIRMED',
                        updated_at: row.updated_at, start_at: row.start_at, end_at: row.end_at
                    },
                    data: { start_at: startAt, end_at: endAt }
                });
                if (changed.count !== 1) this.fail('Appointment changed. Refresh the preview');
                const options = plan.affected[i].alternatives.map((slot, j) => ({
                    option_order: j + 1, start_at: slot.startAt, end_at: slot.endAt
                }));
                await tx.closureRescheduleProposal.create({
                    data: {
                        closure_id: closure.closure_id, appointment_id: row.appointment_id,
                        proposed_start_at: startAt, proposed_end_at: endAt, status: 'RESCHEDULED',
                        ...(options.length ? { options: { create: options } } : {})
                    }
                });
            }
            await tx.doctorSchedule.update({
                where: { schedule_id: id }, data: { is_available: false }
            });
            return { scheduleId: id, closureId: closure.closure_id, rescheduledCount: moves.length };
        }, { isolationLevel: 'ReadCommitted', timeout: 15000 });
        for (const { row } of moves) {
            try {
                await this.events.appointmentChanged(row.appointment_id, 'RESCHEDULED');
            } catch {
                console.warn('Reschedule notification failed after closure commit');
            }
        }
        return result;
    }
}
module.exports = ScheduleClosureService;
