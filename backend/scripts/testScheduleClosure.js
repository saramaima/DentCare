'use strict';
// Standalone tests. No .env, database, Google, or email connection.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Service = require('../src/services/scheduleClosure.service');

const admin = { role: 'ADMIN', userId: 10 };
const doctor = { role: 'DOCTOR', userId: 20 };
class AppError extends Error {
    constructor(message, statusCode) { super(message); this.statusCode = statusCode; }
}
const at = t => new Date('2090-01-02T' + t + ':00.000Z');
const row = (id, patient, start, end, doc = 1) => ({
    appointment_id: id, patient_id: patient, service_id: id,
    doctor_id: doc, start_at: at(start), end_at: at(end), updated_at: at('01:00'),
    booked_price: 105, status: 'CONFIRMED'
});
const between = (r, w) => r.start_at < w.start_at.lt && w.end_at.gt < r.end_at;
const request = (a = '11:00', b = '12:00') => ({
    confirm: true,
    replacements: [a, b].map((t, i) => ({ appointmentId: i + 1, startAt: at(t).toISOString() }))
});
function fixture() {
    const shift = {
        schedule_id: 7, doctor_id: 1, work_date: at('00:00'), is_available: true,
        startAt: at('09:00'), endAt: at('10:00'),
        doctor: { google_calendar_id: 'test', user: { is_active: true } }
    };
    const state = {
        shift, other: [{ startAt: at('10:00'), endAt: at('15:00') }],
        visits: [row(1, 1, '09:00', '09:30'), row(2, 2, '09:30', '10:00')],
        closures: [], proposals: [], notifications: [], busy: [], locks: []
    };
    const db = {
        doctorSchedule: {
            findFirst: async ({ where }) => where.schedule_id === 7 &&
                (!where.doctor || where.doctor.user_id === 20) ? state.shift : null,
            findMany: async () => state.other,
            update: async ({ data }) => Object.assign(state.shift, data)
        },
        scheduleClosure: {
            findMany: async ({ where }) => state.closures.filter(c => between(c, where)),
            findFirst: async ({ where }) => state.closures.find(c => between(c, where)),
            create: async ({ data }) => {
                state.closures.push(data);
                return { closure_id: 44 };
            }
        },
        appointment: {
            findMany: async ({ where }) => state.visits.filter(v =>
                where.status.in.includes(v.status) && between(v, where) &&
                (where.OR ? v.doctor_id === 1 || where.OR[1].patient_id.in.includes(v.patient_id)
                    : v.doctor_id === where.doctor_id)),
            updateMany: async ({ where, data }) => {
                Object.assign(state.visits.find(v => v.appointment_id === where.appointment_id), data);
                return { count: 1 };
            }
        },
        closureRescheduleProposal: { create: async ({ data }) => {
            if (state.failWrite && state.proposals.length === 1) throw new Error('Injected failure');
            state.proposals.push(data);
        } },
        $queryRaw: async (sql, id) => { state.locks.push([sql[0].split('FROM ')[1].split(' ')[0], id]); },
        $transaction: async fn => {
            if (state.beforeLock) state.beforeLock();
            const snapshot = structuredClone({
                visits: state.visits, closures: state.closures, shift: state.shift, proposals: state.proposals
            });
            try {
                const data = await fn(db);
                state.committed = true;
                return data;
            } catch (err) {
                Object.assign(state, snapshot);
                throw err;
            }
        }
    };
    const service = new Service({
        prisma: db, AppError,
        scheduleRepository: {
            getScheduleData: s => s, getScheduleBounds: s => ({ start: s.startAt, end: s.endAt }),
            getLockedSchedule: async () => state.locks.push(['doctors', 1])
        },
        appointmentRepository: {
            getCalendarBusyPeriods: async () => {
                if (state.offline) throw new AppError('Offline', 503);
                return state.busy;
            },
            validateBookingStart: d => {
                if (d <= new Date() || d.getTime() % 300000 !== 0) throw new AppError('Invalid time', 400);
            },
            getBookingResources: async () => ({ duration_minutes: 50 }),
            ensureWithinSchedule: async (tx, d, start, end) => {
                if (!state.other.some(s => s.startAt <= start && end <= s.endAt)) throw new AppError('Hours', 409);
            },
            ensureNoConflict: async (tx, m) => {
                if (state.visits.some(v => v.appointment_id !== m.excludedId &&
                    (v.doctor_id === m.doctorId || v.patient_id === m.patientId) &&
                    v.start_at < m.endAt && m.startAt < v.end_at)) throw new AppError('Conflict', 409);
            }
        },
        notificationEventService: { appointmentChanged: async (id, event) => {
            state.notifications.push([id, event, state.committed]);
        } }
    });
    return { state, service };
}

test('Read-only preview assigns separate primary slots and three options', async () => {
    const { state, service } = fixture();
    const before = structuredClone(state);
    const p = await service.preview(7, doctor);
    assert.deepEqual(state, before);
    assert.equal(p.affected.length, 2);
    assert.equal(p.affected[0].alternatives.length, 3);
    assert.equal(+p.affected[0].suggested.startAt, +at('10:00'));
    assert.equal(+p.affected[1].suggested.startAt, +at('10:30'));
});
test('Two patients, SQL, another doctor, a closure and Google busy periods', async () => {
    const { state, service } = fixture();
    state.visits.push(row(3, 1, '10:00', '11:00', 4), row(4, 8, '11:00', '11:30'));
    state.busy = [{ start: at('11:30'), end: at('12:00') }];
    state.closures.push({ start_at: at('12:00'), end_at: at('12:30') });
    const p = await service.preview(7, admin);
    assert.equal(+p.affected[0].suggested.startAt, +at('12:30'));
    assert.equal(+p.affected[1].suggested.startAt, +at('10:00'));
});
test('No alternative leaves original visit intact', async () => {
    const { state, service } = fixture();
    state.other = [];
    const p = await service.preview(7, admin);
    assert.equal(p.canConfirm, false);
    assert.equal(p.affected[0].suggested, null);
    assert.equal(state.closures.length, 0);
});
test('Manual times retain price, duration and ID, notify only after commit', async () => {
    const { service, state } = fixture();
    const plan = await service.preview(7, admin);
    const result = await service.confirm(7, { ...request('13:00', '13:30'), version: plan.version }, admin);
    assert.equal(result.rescheduledCount, 2);
    assert.equal(state.shift.is_available, false);
    assert.equal(+state.visits[0].end_at, +at('13:30'));
    assert.equal(state.visits[0].booked_price, 105);
    assert.equal(state.proposals[0].options.create.length, 3);
    assert.equal(state.proposals[1].status, 'RESCHEDULED');
    assert.deepEqual(state.notifications, [[1, 'RESCHEDULED', true], [2, 'RESCHEDULED', true]]);
    assert.deepEqual(state.locks.map(l => l[0]), ['services','services','doctors','patients','patients','appointments','appointments']);
    await assert.rejects(service.confirm(7, request(), admin), { statusCode: 409 });
});
test('Owner can close empty shift with explicit confirmation', async () => {
    const { service, state } = fixture();
    state.visits = [];
    await service.confirm(7, { confirm: true, replacements: [] }, doctor);
    assert.equal(state.closures[0].created_by_user_id, 20);
    assert.deepEqual(state.notifications, []);
});
test('Patient rejected and other doctor cannot read or close', async () => {
    const { service } = fixture();
    await assert.rejects(service.preview(7, { role: 'PATIENT', userId: 1 }), { statusCode: 403 });
    await assert.rejects(service.confirm(7, request(), { role: 'DOCTOR', userId: 22 }), { statusCode: 404 });
});
for (const [name, modify, code] of [
    ['In progress', s => { s.visits[0].status = 'IN_PROGRESS'; }, 409],
    ['Calendar unavailable', s => { s.offline = true; }, 503],
    ['Google conflict', s => { s.busy.push({ start: at('11:05'), end: at('11:10') }); }, 409],
    ['Other doctor for this patient', s => { s.visits.push(row(3, 1, '11:15', '11:45', 8)); }, 409],
    ['Active closure', s => { s.closures.push({ start_at: at('11:05'), end_at: at('11:15') }); }, 409],
    ['Missing replacement', (s, b) => b.replacements.pop(), 409],
    ['Duplicate ID', (s, b) => { b.replacements[1].appointmentId = 1; }, 400],
    ['Unconfirmed', (s, b) => { b.confirm = 'true'; }, 400],
    ['Original shift', (s, b) => Object.assign(b, request('09:00')), 409],
    ['Overlapping replacements', (s, b) => Object.assign(b, request('11:45')), 409],
    ['Outside shift', (s, b) => Object.assign(b, request('16:00')), 409],
    ['Off grid', (s, b) => Object.assign(b, request('11:03')), 400],
    ['Client price', (s, b) => { b.replacements[0].price = 1; }, 400],
    ['Stale version', (s, b) => { b.version = 'old'; }, 409],
    ['New appointment before lock', s => { s.beforeLock = () => s.visits.push(row(5, 9, '09:15', '09:45')); }, 409],
    ['Taken target before lock', s => { s.beforeLock = () => s.visits.push(row(5, 9, '12:05', '12:35')); }, 409]
]) {
    test(name + ' blocks all moves', async () => {
        const { service, state } = fixture();
        const body = request();
        modify(state, body);
        await assert.rejects(service.confirm(7, body, admin), { statusCode: code });
        assert.equal(state.shift.is_available, true);
        assert.equal(+state.visits[0].start_at, +at('09:00'));
        assert.deepEqual(state.notifications, []);
        assert.deepEqual(state.proposals, []);
    });
}
test('Second proposal failure rolls back whole transaction', async () => {
    const { state, service } = fixture();
    state.failWrite = true;
    await assert.rejects(service.confirm(7, request(), admin), /Injected failure/);
    assert.equal(state.shift.is_available, true);
    assert.equal(+state.visits[0].start_at, +at('09:00'));
    assert.equal(state.closures.length, 0);
    assert.equal(state.proposals.length, 0);
    assert.equal(state.notifications.length, 0);
});
