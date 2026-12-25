import { api, ApiError, session } from './client.js';

export const defaults = {language:'en', theme:'light', emailReminders:true};

export function profileOf(data) {
  const p = data?.user ?? data ?? {};
  const fields = {
    id:p.id ?? p.userId ?? p.user_id,
    fullName:p.fullName ?? p.full_name ?? p.name,
    email:p.email, phone:p.phone, role:p.role,
    doctorId:p.doctorId ?? p.doctor_id ?? p.doctor?.doctor_id ?? p.doctor?.doctorId ?? data?.doctor_id,
    patientId:p.patientId ?? p.patient_id ?? p.patient?.patient_id ?? p.patient?.patientId ?? data?.patient_id,
    avatarUrl:p.avatarUrl,
  };
  return Object.fromEntries(Object.entries(fields).filter(([,v]) => v !== undefined));
}

export async function loadAccount(token, loginUser, signal) {
  const [profile, settings] = await Promise.allSettled([
    api('/settings/profile', {signal}), api('/settings/preferences', {signal}),
  ]);
  if (!token || signal?.aborted || session.read() !== token) throw new ApiError(401, 'SESSION_EXPIRED');
  const fallback = profileOf(loginUser);
  const current = profileOf(profile.value?.data);
  if (fallback.id != null && current.id != null && String(fallback.id) !== String(current.id)) {
    throw new ApiError(0, 'BAD_LOGIN_RESPONSE');
  }
  const user = {...fallback, ...current};
  if (!['ADMIN','DOCTOR','PATIENT'].includes(user.role)) {
    throw profile.reason || new ApiError(0,'BAD_LOGIN_RESPONSE');
  }
  const prefs = settings.value?.data;
  return {user, preferences:{
    language:prefs?.language?.toLowerCase() === 'ar' ? 'ar' : 'en',
    theme:prefs?.theme?.toLowerCase() === 'dark' ? 'dark' : 'light',
    emailReminders:prefs?.emailReminders ?? defaults.emailReminders,
  }};
}

export function digits(value) {
  return value.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16)).trim();
}

export async function requestAccess(mode, input, remember = false, signal) {
  if (!['register','login','verify-otp'].includes(mode)) throw new ApiError(0,'BAD_FORM');
  let body = input;
  if (mode === 'login') body = {email:input.email.trim(), password:input.password};
  if (mode === 'verify-otp') {
    body = {challengeId:input.challengeId, otp:digits(input.otp)};
    if (!body.challengeId || !/^\d{6}$/.test(body.otp)) throw new ApiError(400, 'SIX_DIGITS');
  }
  const {data} = await api('/auth/' + mode, {method:'POST', body, signal});
  if (signal?.aborted) throw new DOMException('Cancelled','AbortError');
  if (mode === 'register' && !(__DENTCARE_MOCK__ && data?.token)) return {registered:true};
  if (mode === 'login' && !__DENTCARE_MOCK__) {
    if (typeof data?.challengeId !== 'string' || !data.challengeId.trim()) {
      throw new ApiError(0,'BAD_LOGIN_RESPONSE');
    }
    return {challengeId:data.challengeId, expiresAt:data.expiresAt, remember, email:body.email};
  }
  session.save(data?.token,remember);
  try {
    return await loadAccount(data.token, data.user, signal);
  } catch (error) {
    if (session.read() === data.token) session.clear();
    throw error;
  }
}

export async function updateProfile({fullName,phone}) {
  const {data} = await api('/settings/profile', {method:'PATCH',body:{fullName,phone}});
  return {...{fullName,phone}, ...profileOf(data)};
}

export async function changePassword({currentPassword,newPassword,confirmPassword}) {
  if (!newPassword || newPassword !== confirmPassword) throw new ApiError(400,'PASSWORD_MISMATCH');
  const body = {currentPassword,newPassword};
  if (!__DENTCARE_MOCK__) body['confirmPassword'] = confirmPassword;
  return api('/settings/password', {method:'PATCH',body});
}
