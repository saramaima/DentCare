import { catalogResult } from './booking.js';
const base = (import.meta.env?.VITE_API_BASE_URL ||
  (import.meta.env?.DEV ? 'http://localhost:5000/api' : '/api')).replace(/\/$/, '');
const tokenKey = 'dentcare.session';

export class ApiError extends Error {
  constructor(status, code, message, fields = {}) {
    super(message || code);
    Object.assign(this, { status, code, fields });
  }
}

function validToken(value) {
  return typeof value === 'string' && value.length > 0 &&
    !/\s/.test(value) && !['undefined','null','false'].includes(value);
}

export const session = {
  read() {
    for (const storage of [sessionStorage, globalThis.localStorage]) {
      const value = storage?.getItem(tokenKey);
      if (validToken(value)) return value;
      if (value != null) storage.removeItem(tokenKey);
    }
    return null;
  },
  save(token, remember = false) {
    if (!validToken(token)) throw new ApiError(0, 'BAD_LOGIN_RESPONSE');
    const destination = remember ? localStorage : sessionStorage;
    const other = remember ? sessionStorage : localStorage;
    destination.setItem(tokenKey, token);
    other.removeItem(tokenKey);
  },
  clear() {
    sessionStorage.removeItem(tokenKey);
    globalThis.localStorage?.removeItem(tokenKey);
  },
};

function errorFor(path, status, result) {
  const message = result?.error?.message || result?.message || '';
  const code = result?.error?.code;
  let reason;
  if (status === 429) reason = 'RATE_LIMIT';
  else if (['/auth/verify-otp','/auth/reset-password'].includes(path) && [400,401,404,409,410,422].includes(status)) reason = 'INVALID_OTP';
  else if (path === '/auth/login' && (status === 401 || /invalid email or password/i.test(message))) reason = 'INVALID_CREDENTIALS';
  else if (path === '/auth/register' && status === 409) reason = 'DUPLICATE_EMAIL';
  else if (path === '/appointments/available-slots' && status === 409 && /does not provide|not assigned/i.test(message)) reason = 'PAIR_UNAVAILABLE';
  else if (path === '/appointments/available-slots' && status === 409) reason = 'CHECK_AVAILABILITY';
  else if (status === 503 && (path.startsWith('/appointments') || path.startsWith('/schedules'))) reason = 'CALENDAR_UNAVAILABLE';
  else if (status === 409 && path.startsWith('/appointments') && /conflicts|outside doctor working hours/.test(message)) reason = 'SLOT_UNAVAILABLE';
  else if (status === 409 && path.startsWith('/schedules') && /conflict|overlap|active appointments/i.test(message)) reason = 'SHIFT_CONFLICT';
  else if (status === 409 && path.includes('/closure')) reason = 'REVIEW_CLOSURE';
  else if (status === 409 && !code) reason = 'CONFLICT';
  else if (status === 401) reason = 'SESSION_EXPIRED';
  else if (path === '/settings/password' && /incorrect current password/i.test(message)) reason = 'CURRENT_PASSWORD';
  else if (path === '/settings/password' && /must be different/i.test(message)) reason = 'SAME_PASSWORD';
  else if (status === 503 && path.startsWith('/auth/')) reason = 'SIGN_IN_UNAVAILABLE';
  else if (status === 404 && path.startsWith('/auth/')) reason = 'AUTH_ROUTE';
  else if ([400,422].includes(status) && !code) reason = 'BAD_FORM';
  else if (status >= 500 && status !== 503) reason = 'SERVER_ERROR';
  else if (status >= 200 && status < 300) reason = 'BAD_RESPONSE';
  // Only show localized messages. Never render raw server errors or submitted values.
  const fields = result?.error?.fields || {};
  return new ApiError(status, reason || code || 'UNEXPECTED', undefined, fields);
}

function appointment(row) {
  return {
    ...row,
    id: row.id ?? row.appointment_id ?? row.appointmentId,
    doctorId: row.doctorId ?? row.doctor_id,
    patientId: row.patientId ?? row.patient_id,
    serviceId: row.serviceId ?? row.service_id,
    startAt: row.startAt ?? row.start_at,
    endAt: row.endAt ?? row.end_at,
    bookedPrice: row.bookedPrice ?? row.booked_price,
    doctorName: row.doctorName ?? row.doctor?.user?.full_name,
    patientName: row.patientName ?? row.patient?.user?.full_name,
    serviceName: row.serviceName ?? row.service?.name,
    serviceNameEn: row.serviceNameEn ?? row.service?.name ?? row.serviceName,
    serviceNameAr: row.serviceNameAr ?? row.service?.name ?? row.serviceName,
  };
}

function normalizeResult(path, result) {
  const normalized = { ...result, meta:result.meta ?? result.pagination };
  const rows = convert => Array.isArray(result.data) ? result.data.map(convert) :
    result.data && convert(result.data);
  if (/^\/invoices(?:\/\d+)?$/.test(path)) {
    normalized.data = rows(row => {
      const visit = appointment(row.appointment || {});
      return {...row, id:row.invoice_id ?? row.id, appointmentId:row.appointment_id ?? row.appointmentId,
        patientName:row.patientName ?? visit.patientName, doctorName:visit.doctorName,
        serviceName:visit.serviceName, serviceNameEn:visit.serviceNameEn, serviceNameAr:visit.serviceNameAr,
        subtotal:row.total_amount ?? row.subtotal, total:row.final_amount ?? row.total,
        createdAt:row.created_at ?? row.createdAt, paidAt:row.paid_at ?? row.paidAt,
        paymentStatus:row.payment_status ?? row.paymentStatus};
    });
  } else if (/^\/schedules(?:\/\d+)?$/.test(path)) {
    normalized.data = rows(row => ({...row, id:row.schedule_id ?? row.id, doctorId:row.doctor_id ?? row.doctorId,
      workDate:row.work_date?.slice(0,10) ?? row.workDate, isAvailable:row.is_available ?? row.isAvailable,
      startTime:row.start_time?.slice(11,16) ?? row.startTime, endTime:row.end_time?.slice(11,16) ?? row.endTime}));
  } else if (path === '/dashboard' && result.data) {
    const data = result.data;
    normalized.data = {...data,upcoming:(data.upcomingAppointments || []).map(appointment),
      metrics:{patients:data.summary?.totalPatients, doctors:data.summary?.totalDoctors,
        appointments:data.summary?.todayAppointments}};
  } else if (path === '/dashboard/reports' && result.data) {
    const data = result.data;
    normalized.data = {...data,metrics:{paidRevenue:data.collectedRevenue},
      statusBreakdown:Object.entries(data.appointmentsByStatus || {}).map(([status,count])=>({status,count}))};
  } else if (path === '/appointments' && Array.isArray(result.data)) {
    normalized.data = result.data.map(appointment);
  } else if (/^\/appointments\/\d+$/.test(path) && result.data) {
    normalized.data = appointment(result.data);
  } else if (path === '/notifications') {
    const rows = Array.isArray(result.data) ? result.data : result.data?.notifications;
    if (!Array.isArray(rows)) throw new ApiError(200, 'BAD_RESPONSE');
    normalized.data = rows.map(row => ({...row, id:row.id ?? row._id}));
    normalized.meta = {...(normalized.meta ?? result.data?.pagination),
      unreadCount:result.unreadCount ?? result.data?.unreadCount ?? normalized.meta?.unreadCount};
  }
  return normalized;
}

export async function api(path, { method = 'GET', body, query = {}, signal } = {}) {
  const params = new URLSearchParams(
    Object.entries(query).filter(([, value]) => value !== '' && value != null),
  );
  const token = session.read();
  const publicAuth = path.startsWith('/auth/');
  try {
    if (__DENTCARE_MOCK__) {
      const { mockRequest } = await import('./mock.js');
      const mockPath = {'/settings/profile':'/me','/settings/preferences':'/me/preferences','/settings/password':'/me/password'}[path] || path;
      const verb = mockPath === '/me/preferences' && method === 'PATCH' ? 'PUT' : method;
      return await mockRequest(mockPath, verb, body, params, token);
    }
    const headers = { Accept:'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token && !publicAuth) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(base + path + (params.size ? '?' + params : ''), {
      method, headers, signal, cache:'no-store',
      body:body === undefined ? undefined : JSON.stringify(body),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.success !== true) throw errorFor(path, response.status, result);
    const responseData = normalizeResult(path, result);
    return method === 'GET' ? catalogResult(path,responseData) : responseData;
  } catch (error) {
    if (error.status === 401 && !publicAuth && token && !signal?.aborted && session.read() === token) {
      session.clear();
      window.dispatchEvent(new Event('dentcare:expired'));
    }
    if (error.name === 'AbortError' || error instanceof ApiError) throw error;
    throw new ApiError(0, navigator.onLine ? 'CONNECTION_FAILED' : 'OFFLINE');
  }
}
