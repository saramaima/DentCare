'use strict';

// Run from DentCareApp/backend. Uses only new test identities.
// Real HTTP middleware, MySQL transactions and MongoDB notifications.
// The Google calendar is simulated. No email provider is supplied.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { createRequire } = require('node:module');
const local = createRequire(path.resolve('package.json'));
const tag = randomUUID();
let stage = 'development configuration';
let count = 0;
function pass(label) {
    console.log('PASS ' + (++count) + ' ' + label);
}

async function seed(db, passwordHash, days, utc) {
    return db.$transaction(async tx => {
        const users = [];
        async function person(key, role) {
            const data = {
                email: 'closure-' + key + '-' + tag + '@dentcare.example',
                full_name: 'Closure test ' + key,
                role, phone: '0590000000', password_hash: passwordHash,
                is_active: true, token_version: 0
            };
            if (role === 'DOCTOR') data.doctor = { create: {
                specialization: 'General dentistry', license_number: key + '-' + tag,
                google_calendar_id: 'test-' + key + '-' + tag + '@dentcare.example'
            } };
            if (role === 'PATIENT') data.patient = { create: {
                date_of_birth: new Date('2000-01-01T00:00:00Z'), gender: 'FEMALE'
            } };
            const u = await tx.user.create({ data, select: {
                user_id: true, role: true, token_version: true, email: true,
                patient: { select: { patient_id: true } },
                doctor: { select: { doctor_id: true, google_calendar_id: true } }
            } });
            users.push(u);
            return u;
        }
        const admin = await person('admin', 'ADMIN');
        const owner = await person('d1', 'DOCTOR');
        const other = await person('d2', 'DOCTOR');
        const first = await person('p1', 'PATIENT');
        const second = await person('p2', 'PATIENT');
        const doctorId = owner.doctor.doctor_id;
        const otherId = other.doctor.doctor_id;
        const service = await tx.service.create({ data: {
            name: 'Closure test ' + tag, price: '155.00', duration_minutes: 45, is_active: true
        } });
        const serviceId = service.service_id;
        for (const doctor_id of [doctorId, otherId]) {
            await tx.doctorService.create({ data: { doctor_id, service_id: serviceId } });
        }
        const clock = t => new Date('1970-01-01T' + t + ':00.000Z');
        const shift = (doctor_id, date, start, end) => tx.doctorSchedule.create({ data: {
            doctor_id, work_date: new Date(date + 'T00:00:00.000Z'),
            start_time: clock(start), end_time: clock(end), is_available: true
        } });
        const original = await shift(doctorId, days[0], '08:00', '10:00');
        const target = await shift(doctorId, days[1], '11:00', '16:00');
        const outside = await shift(otherId, days[1], '11:00', '12:00');
        const book = (doctor_id, patient, date, start, end) => tx.appointment.create({ data: {
            doctor_id, patient_id: patient.patient.patient_id, service_id: serviceId,
            start_at: utc(date, start), end_at: utc(date, end),
            booked_price: '93.75', status: 'CONFIRMED'
        } });
        // The original duration and price differ from the current service.
        const a = await book(doctorId, first, days[0], '09:00', '09:30');
        const b = await book(doctorId, second, days[0], '09:30', '10:00');
        const c = await book(otherId, first, days[1], '11:00', '11:30');
        return { admin, owner, other, first, second, users, doctorId, otherId,
            serviceId, original, target, outside, a, b, c };
    }, { timeout: 20000 });
}

function fixtureFilter(f) {
    return {
        service_id: f.serviceId,
        doctor_id: { in: [f.doctorId, f.otherId] },
        patient_id: { in: [f.first.patient.patient_id, f.second.patient.patient_id] }
    };
}
function notifications(f, ids) {
    return { type: 'APPOINTMENT', referenceId: { $in: ids },
        userId: { $in: f.users.map(u => u.user_id) } };
}

async function cleanup(db, Notification, f, mongoReady) {
    const visits = await db.appointment.findMany({
        where: fixtureFilter(f), select: { appointment_id: true }
    });
    const ids = visits.map(v => v.appointment_id);
    const doctors = [f.doctorId, f.otherId];
    const userIds = f.users.map(u => u.user_id);
    if (mongoReady && ids.length) {
        const filter = notifications(f, ids);
        await Notification.deleteMany(filter);
        assert.equal(await Notification.countDocuments(filter), 0);
    }
    await db.$transaction(async tx => {
        const owners = { OR: f.users.map(u => ({ user_id: u.user_id, email: u.email })) };
        assert.equal(await tx.user.count({ where: owners }), f.users.length, 'Test identity mismatch');
        const own = { doctor_id: f.doctorId, created_by_user_id: f.admin.user_id,
            start_at: f.begin, end_at: f.end };
        const closures = await tx.scheduleClosure.findMany({ where: own, select: { closure_id: true } });
        const closureIds = closures.map(c => c.closure_id);
        if (closureIds.length) {
            const where = { closure_id: { in: closureIds }, appointment_id: { in: ids } };
            const proposals = await tx.closureRescheduleProposal.findMany({
                where, select: { proposal_id: true }
            });
            if (proposals.length) {
                await tx.closureRescheduleOption.deleteMany({
                    where: { proposal_id: { in: proposals.map(p => p.proposal_id) } }
                });
            }
            await tx.closureRescheduleProposal.deleteMany({ where });
            await tx.scheduleClosure.deleteMany({ where: own });
        }
        await tx.appointment.deleteMany({ where: {
            ...fixtureFilter(f), appointment_id: { in: ids }
        } });
        await tx.doctorSchedule.deleteMany({ where: {
            schedule_id: { in: [f.original, f.target, f.outside].map(s => s.schedule_id) },
            doctor_id: { in: doctors }
        } });
        await tx.doctorService.deleteMany({ where: {
            service_id: f.serviceId, doctor_id: { in: doctors }
        } });
        await tx.service.deleteMany({ where: { service_id: f.serviceId, name: 'Closure test ' + tag } });
        await tx.doctor.deleteMany({ where: {
            doctor_id: { in: doctors }, user_id: { in: userIds }
        } });
        await tx.patient.deleteMany({ where: {
            patient_id: fixtureFilter(f).patient_id, user_id: { in: userIds }
        } });
        const removed = await tx.user.deleteMany({ where: owners });
        assert.equal(removed.count, f.users.length);
    }, { timeout: 20000 });
}

async function exercise(db, f, Notification, days, utc) {
    const createApp = local('./app');
    const { generateToken } = local('./src/utils/jwt.utils');
    const request = local('supertest');
    const dest = time => utc(days[1], time);
    const busy = [{ start: dest('11:30'), end: dest('12:00') }];
    let offline = false;
    let calls = 0;
    const app = createApp({ prisma: db, calendarProvider: {
        async getBusyPeriods(id, start, end) {
            assert.equal(id, f.owner.doctor.google_calendar_id);
            calls++;
            if (offline) throw new Error('Simulated calendar outage');
            return busy.filter(p => p.start < end && start < p.end);
        }
    } });
    const auth = u => 'Bearer ' + generateToken({
        userId: u.user_id, role: u.role, tokenVersion: u.token_version
    });
    const base = '/api/schedules/' + f.original.schedule_id;
    const close = base + '/closure';
    const preview = close + '/preview';
    const api = request(app);
    const send = (url, user, body = {}) => api.post(url).set('Authorization', auth(user)).send(body);
    const visits = () => db.appointment.findMany({
        where: fixtureFilter(f), orderBy: { appointment_id: 'asc' }
    });
    const shift = () => db.doctorSchedule.findUnique({ where: { schedule_id: f.original.schedule_id } });
    const noteFilter = notifications(f, [f.a.appointment_id, f.b.appointment_id]);
    const closures = () => db.scheduleClosure.findMany({
        where: { doctor_id: f.doctorId }, include: { proposals: {
            orderBy: { appointment_id: 'asc' }, include: { options: { orderBy: { option_order: 'asc' } } }
        } }
    });
    const slots = async () => {
        const r = await api.get('/api/appointments/available-slots').query({
            doctorId: f.doctorId, serviceId: f.serviceId, date: days[0]
        }).set('Authorization', auth(f.first)).expect(200);
        return r.body.data.slots;
    };
    const snapshot = async () => (await visits()).map(v => [
        v.appointment_id, v.start_at.toISOString(), v.end_at.toISOString(), v.status,
        String(v.booked_price), v.updated_at.toISOString()
    ]);
    const start = await snapshot();
    async function unchanged() {
        assert.deepEqual(await snapshot(), start);
        assert.equal((await shift()).is_available, true);
        assert.equal((await closures()).length, 0);
        assert.equal(await Notification.countDocuments(noteFilter), 0);
    }

    stage = 'permissions';
    await api.post(preview).send({}).expect(401);
    await send(preview, f.first).expect(403);
    await send(close, f.first).expect(403);
    await send(preview, f.other).expect(404);
    await send(close, f.other).expect(404);
    pass('Unauthenticated, patient and unrelated doctor requests rejected');

    stage = 'read-only preview';
    const before = await slots();
    assert.ok(before.some(s => s.startAt === f.begin.toISOString()));
    const ownerPlan = (await send(preview, f.owner).expect(200)).body.data;
    const plan = (await send(preview, f.admin).expect(200)).body.data;
    assert.deepEqual(ownerPlan, plan);
    assert.equal(plan.scheduleId, f.original.schedule_id);
    assert.equal(plan.canConfirm, true);
    assert.ok(plan.version);
    assert.deepEqual(plan.affected.map(v => v.appointment.appointmentId),
        [f.a.appointment_id, f.b.appointment_id]);
    await unchanged();
    pass('Admin and assigned doctor can preview without changing records');

    stage = 'proposed times';
    const [a, b] = plan.affected;
    for (const item of plan.affected) {
        assert.equal(item.alternatives.length, 3);
        assert.deepEqual(item.suggested, item.alternatives[0]);
        for (const slot of item.alternatives) {
            const from = new Date(slot.startAt), to = new Date(slot.endAt);
            assert.equal(to - from, 30 * 60000);
            assert.ok(from >= dest('11:00') && to <= dest('16:00'));
            assert.ok(to <= busy[0].start || from >= busy[0].end);
            if (item === a) assert.ok(from >= f.c.end_at);
        }
    }
    assert.ok(a.suggested.endAt <= b.suggested.startAt || b.suggested.endAt <= a.suggested.startAt);
    assert.ok(calls >= 2);
    pass('Three alternatives respect actual duration, patient conflicts and simulated calendar');
    const replace = (first, second) => [
        { appointmentId: f.a.appointment_id, startAt: first },
        { appointmentId: f.b.appointment_id, startAt: second }
    ];
    const manual = dest('14:00').toISOString();
    assert.ok(!b.alternatives.some(s => s.startAt === manual));
    const payload = { version: plan.version, confirm: true, reason: 'Closure API test',
        replacements: replace(a.suggested.startAt, manual) };
    const confirm = (changes = {}) => send(close, f.admin, { ...payload, ...changes });

    stage = 'validation and unresolved appointments';
    await confirm({ confirm: 'true' }).expect(400);
    await confirm({ replacements: payload.replacements.slice(0, 1) }).expect(409);
    await confirm({ replacements: replace(manual, manual) }).expect(409);
    await confirm({ replacements: replace(f.a.start_at.toISOString(), manual) }).expect(409);
    await confirm({ replacements: replace(f.c.start_at.toISOString(), manual) }).expect(409);
    await confirm({ version: 'outdated' }).expect(409);
    await unchanged();
    pass('Incomplete, stale and conflicting plans leave SQL and notifications unchanged');

    stage = 'calendar recheck';
    busy.push({ start: dest('14:05'), end: dest('14:15') });
    await confirm().expect(409);
    busy.pop();
    offline = true;
    await confirm().expect(503);
    offline = false;
    await unchanged();
    pass('New external conflict and calendar outage prevent confirmation');

    stage = 'concurrent confirmations';
    const attempts = await Promise.allSettled([confirm(), confirm()]);
    for (const result of attempts) if (result.status === 'rejected') throw result.reason;
    const results = attempts.map(r => r.value);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    const data = results.find(r => r.status === 200).body.data;
    assert.equal(data.rescheduledCount, 2);
    assert.equal((await shift()).is_available, false);
    const stored = await closures();
    assert.equal(stored.length, 1);
    const closure = stored[0];
    assert.equal(closure.closure_id, data.closureId);
    assert.equal(closure.created_by_user_id, f.admin.user_id);
    assert.equal(closure.status, 'ACTIVE');
    assert.equal(+closure.start_at, +f.begin);
    assert.equal(+closure.end_at, +f.end);
    pass('Exactly one of two concurrent confirmations closes the selected shift');

    stage = 'persisted proposals, appointments and options';
    const after = await visits();
    assert.equal(after.length, 3);
    assert.equal(closure.proposals.length, 2);
    for (const [i, old] of [f.a, f.b].entries()) {
        const saved = after[i], choice = payload.replacements[i], proposal = closure.proposals[i];
        for (const field of ['appointment_id', 'doctor_id', 'patient_id', 'service_id', 'status']) {
            assert.equal(saved[field], old[field]);
        }
        assert.equal(saved.start_at.toISOString(), choice.startAt);
        assert.equal(saved.end_at - saved.start_at, old.end_at - old.start_at);
        assert.equal(String(saved.booked_price), String(old.booked_price));
        assert.equal(proposal.appointment_id, old.appointment_id);
        assert.equal(proposal.status, 'RESCHEDULED');
        assert.equal(+proposal.proposed_start_at, +saved.start_at);
        assert.equal(+proposal.proposed_end_at, +saved.end_at);
        assert.deepEqual(proposal.options.map(o => o.option_order), [1, 2, 3]);
        assert.deepEqual(proposal.options.map(o => ({
            startAt: o.start_at.toISOString(), endAt: o.end_at.toISOString()
        })), plan.affected[i].alternatives);
    }
    assert.equal(+after[2].start_at, +f.c.start_at);
    pass('Suggested and manual moves preserve price, duration, identity and saved options');

    stage = 'notification recipients';
    const notes = await Notification.find(noteFilter).lean();
    assert.equal(notes.length, 4);
    for (const [visit, patient] of [[f.a, f.first], [f.b, f.second]]) {
        const matched = notes.filter(n => n.referenceId === visit.appointment_id);
        assert.deepEqual(matched.map(n => n.userId).sort(), [f.owner.user_id, patient.user_id].sort());
        assert.ok(matched.every(n => n.title === 'Appointment rescheduled' && n.isRead === false));
    }
    pass('Each patient and the doctor receive exactly one notification per move');

    stage = 'closed shift protection';
    assert.deepEqual(await slots(), []);
    await send('/api/appointments', f.first, {
        doctorId: f.doctorId, serviceId: f.serviceId, startAt: f.begin.toISOString()
    }).expect(409);
    await api.patch('/api/appointments/' + f.a.appointment_id + '/reschedule')
        .set('Authorization', auth(f.first)).send({ startAt: f.begin.toISOString() }).expect(409);
    assert.equal(await Notification.countDocuments(noteFilter), 4);
    pass('Closed shift disappears and rejects new and rescheduled bookings');

    stage = 'administrative reopening';
    await api.patch(base + '/status').set('Authorization', auth(f.admin))
        .send({ isAvailable: true }).expect(200);
    assert.equal((await shift()).is_available, true);
    assert.equal((await closures())[0].status, 'CANCELLED');
    assert.ok((await slots()).some(s => s.startAt === f.begin.toISOString()));
    assert.deepEqual((await visits()).map(v => +v.start_at), after.map(v => +v.start_at));
    pass('Reopening restores availability without undoing the moves');
}

async function main() {
    local('dotenv').config();
    if (process.env.NODE_ENV !== 'development') {
        stage = 'NODE_ENV must be development';
        throw new Error('Development only');
    }
    const host = new URL(process.env.DATABASE_URL).hostname;
    if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) {
        stage = 'a local MySQL development connection is required';
        throw new Error('Expected local MySQL');
    }
    const { DateTime } = local('luxon');
    const { clinicDateTimeToUTC: utc, CLINIC_TIME_ZONE } = local('./src/utils/dateTime.utils');
    const { hashPassword } = local('./src/utils/password.utils');
    const mongoose = local('mongoose');
    const connect = local('./src/config/mongodb.config');
    const Notification = local('./src/models/notification.model');
    const getPrisma = local('./src/config/prisma.config');
    const db = await getPrisma();
    let f, mongoReady = false;
    try {
        stage = 'SQL and MongoDB connections';
        await db.$connect();
        await connect();
        await db.closureRescheduleOption.count();
        const today = DateTime.now().setZone(CLINIC_TIME_ZONE);
        const days = [90, 91].map(days => today.plus({ days }).toISODate());
        const begin = utc(days[0], '08:00'), end = utc(days[0], '10:00');
        stage = 'temporary accounts and appointments';
        f = await seed(db, await hashPassword(randomUUID()), days, utc);
        f.begin = begin;
        f.end = end;
        assert.equal(await Notification.countDocuments({ userId: {
            $in: f.users.map(u => u.user_id)
        } }), 0, 'Unexpected pre-existing MongoDB references for temporary SQL users');
        mongoReady = true;
        await exercise(db, f, Notification, days, utc);
        assert.equal(count, 10);
    } finally {
        try {
            if (f) {
                try {
                    await cleanup(db, Notification, f, mongoReady);
                    console.log('Temporary closure records cleaned up');
                } catch (e) {
                    console.error('Cleanup failed. Test run ID:', tag);
                    throw e;
                }
            }
        } finally {
            await Promise.allSettled([db.$disconnect(), mongoose.disconnect()]);
        }
    }
    console.log('All 10 schedule closure API checks passed');
}
main().catch(err => {
    console.error('FAIL during ' + stage);
    const detail = err.code === 'ERR_ASSERTION' || /^expected \d{3}/i.test(err.message)
        ? err.message.slice(0, 320)
        : (err.code || err.name) + ' (check local configuration or server output)';
    console.error(detail);
    process.exitCode = 1;
});
