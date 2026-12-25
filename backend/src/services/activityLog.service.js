'use strict';

// Only these operation names, descriptions and numeric identifiers are persisted.
// Never serialize a request, response, URL, token or exception into a log.
const roles = new Set(['ADMIN', 'DOCTOR', 'PATIENT']);
const statuses = new Set(['CONFIRMED', 'CANCELLED', 'IN_PROGRESS', 'COMPLETED', 'NO_SHOW']);
const operations = new Map();
const add = (key, entityType, action, description, idField) =>
    operations.set(key, { entityType, action, description, idField });

for (const [group, type, id] of [
    ['doctors', 'DOCTOR', 'doctor_id'],
    ['patients', 'PATIENT', 'patient_id'],
    ['services', 'SERVICE', 'service_id'],
    ['schedules', 'SCHEDULE', 'schedule_id']
]) {
    const name = type[0] + type.slice(1).toLowerCase();
    add('POST ' + group, type, type + '_CREATED', name + ' created', id);
    add('PATCH ' + group + '/:id', type, type + '_UPDATED', name + ' updated');
    add('PATCH ' + group + '/:id/status', type, type + '_STATUS_CHANGED', name + ' status changed');
}
add('PUT services/:id/doctors', 'SERVICE', 'SERVICE_DOCTORS_UPDATED', 'Service assignments updated');
add('POST schedules/bulk/confirm', 'SCHEDULE', 'SCHEDULE_BULK_CREATED', 'Bulk schedule creation confirmed');
add('POST schedules/:id/closure', 'SCHEDULE', 'SCHEDULE_CLOSED', 'Schedule closure confirmed');
add('POST appointments', 'APPOINTMENT', 'APPOINTMENT_CREATED', 'Appointment booked', 'appointment_id');
add('PATCH appointments/:id/reschedule', 'APPOINTMENT', 'APPOINTMENT_RESCHEDULED', 'Appointment rescheduled');
add('PATCH appointments/:id/status', 'APPOINTMENT', 'APPOINTMENT_STATUS_CHANGED', 'Appointment status changed');
add('PATCH invoices/:id/discount', 'INVOICE', 'INVOICE_DISCOUNT_UPDATED', 'Invoice discount updated');
add('PATCH invoices/:id/pay', 'INVOICE', 'INVOICE_PAID', 'Payment recorded');
add('PATCH settings/profile', 'SETTINGS', 'PROFILE_UPDATED', 'Profile updated');
add('PATCH settings/preferences', 'SETTINGS', 'PREFERENCES_UPDATED', 'Preferences updated');
add('PATCH settings/password', 'SETTINGS', 'PASSWORD_CHANGED', 'Password changed');
add('POST auth/login', 'AUTH', 'LOGIN_SUCCEEDED', 'Login completed');
add('POST auth/verify-otp', 'AUTH', 'LOGIN_SUCCEEDED', 'Login completed');
add('POST auth/register', 'USER', 'PATIENT_REGISTERED', 'Patient registered');

const isId = value => Number.isInteger(value) && value > 0 && value <= 2147483647;
const isCount = value => Number.isSafeInteger(value) && value >= 0;

function actor(user) {
    if (!isId(user?.userId) || !roles.has(user.role)) return null;
    return { userId: user.userId, role: user.role };
}

function operation(method, originalUrl) {
    if (typeof originalUrl !== 'string') return null;
    const path = originalUrl.split('?')[0].replace(/\/$/, '').toLowerCase();
    if (!path.startsWith('/api/')) return null;
    const parts = path.slice(5).split('/');
    let id = null;
    if (/^\d+$/.test(parts[1])) {
        id = Number(parts[1]);
        if (!isId(id)) return null;
        parts[1] = ':id';
    } else if (parts[1] === ':id') {
        return null;
    }
    const kind = operations.get(method + ' ' + parts.join('/'));
    return kind ? { ...kind, id, publicAuth: parts[0] === 'auth' } : null;
}

// Capture just the safe, server-produced fields needed after the response finishes.
function facts(op, data, verifyToken) {
    const result = { extra: {} };
    if (op.publicAuth) {
        if (typeof data?.token === 'string' && data.token) {
            result.actor = actor(verifyToken(data.token));
        } else if (op.action === 'PATIENT_REGISTERED') {
            const u = data?.user ?? data;
            if (u?.role === 'PATIENT') {
                result.actor = actor({ userId: u.user_id ?? u.userId, role: u.role });
            }
        }
        return result;
    }
    if (op.idField && isId(data?.[op.idField])) result.id = data[op.idField];
    if (op.action === 'SCHEDULE_BULK_CREATED' && isCount(data?.createdCount)) {
        result.extra.createdCount = data.createdCount;
    }
    if (op.action === 'SCHEDULE_CLOSED') {
        if (isId(data?.closureId)) result.extra.closureId = data.closureId;
        if (isCount(data?.rescheduledCount)) result.extra.rescheduledCount = data.rescheduledCount;
    }
    if (op.action === 'APPOINTMENT_STATUS_CHANGED' && statuses.has(data?.status)) {
        result.extra.status = data.status;
    }
    if (op.action.endsWith('_STATUS_CHANGED') && typeof data?.is_available === 'boolean') {
        result.extra.available = data.is_available;
    }
    if (op.action.endsWith('_STATUS_CHANGED') && typeof data?.is_active === 'boolean') {
        result.extra.active = data.is_active;
    }
    return result;
}

function record(op, authenticated, captured, status) {
    const ok = status >= 200 && status < 300;
    if (!ok && (status < 400 || status > 599)) return null;
    // A challenge receipt is not a login. Rejected public attempts have no verified actor.
    const by = op.publicAuth ? captured?.actor : authenticated;
    if (!by || (op.publicAuth && !ok)) return null;
    if (op.action === 'PATIENT_REGISTERED' && by.role !== 'PATIENT') return null;

    let entityId = op.id;
    if (op.publicAuth || op.entityType === 'SETTINGS') entityId = by.userId;
    else if (op.idField && ok) entityId = captured?.id ?? null;
    const outcome = ok ? 'SUCCESS' : status >= 500 ? 'FAILED' : 'REJECTED';
    return {
        userId: by.userId, role: by.role, entityType: op.entityType, entityId,
        action: ok ? op.action : op.action + '_' + outcome,
        description: ok ? op.description : 'Operation ' + outcome.toLowerCase() + ' (' + op.action + ')',
        metadata: { outcome, httpStatus: status, ...(ok ? captured?.extra : {}) }
    };
}

module.exports = { actor, operation, facts, record };
