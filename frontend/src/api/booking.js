import { clinicDate } from '../i18n/format.js';

// Adapt the clinic's SQL responses at the API boundary without changing write payloads.
function idOf(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 2147483647 ? n : undefined;
}

function label(...values) {
  return values.find(v => typeof v === 'string' && v.trim())?.trim();
}

function active(row) {
  const states = [row.isActive,row.is_active,row.user?.isActive,row.user?.is_active]
    .filter(v => v != null);
  return states.length ? states.every(v => ![false,0,'0','false'].includes(v)) : undefined;
}

function links(...sources) {
  const list = sources.find(Array.isArray);
  if (!list) return undefined;
  // An absent relation is unknown. An explicit empty array means no assignments.
  return list;
}

function serviceRow(item, includeDoctors = true) {
  const row = item?.service && typeof item.service === 'object' ? item.service : item ?? {};
  const id = idOf(row.service_id ?? row.serviceId ?? item?.service_id ?? item?.serviceId ?? row.id ?? row);
  const name = label(row.name,row.serviceName,row.service_name,item?.service,row.name?.en,row.name?.ar);
  const en = label(row.nameEn,row.name_en,row.name?.en);
  const ar = label(row.nameAr,row.name_ar,row.name?.ar);
  const result = {
    ...(typeof row === 'object' ? row : {}), id,
    nameEn:en || name || ar, nameAr:ar || name || en,
    durationMinutes:row.durationMinutes ?? row.duration_minutes,
    isActive:active(row),
  };
  if (includeDoctors) {
    const assignments = links(row.doctors,row.doctorIds,row.doctor_ids,row.doctorServices,row.doctor_services,row.assignedDoctors);
    if (assignments) {
      const ids = assignments.map(link => {
        const doctor = link?.doctor ?? link;
        return idOf(doctor?.doctor_id ?? doctor?.doctorId ?? link?.doctor_id ?? link?.doctorId ?? doctor?.id ?? doctor);
      }).filter(Boolean);
      if (!assignments.length || ids.length) result.doctorIds = ids;
    }
  }
  return result;
}

function personRow(item, kind) {
  const row = item?.[kind] && typeof item[kind] === 'object' ? item[kind] : item ?? {};
  const user = row.user || item.user || {};
  const result = {
    ...row,
    id:idOf(row[kind+'_id'] ?? row[kind+'Id'] ?? item[kind+'_id'] ?? row.id),
    email:row.email ?? user.email, phone:row.phone ?? user.phone,
    licenseNumber:row.licenseNumber ?? row.license_number,
    dateOfBirth:(row.dateOfBirth ?? row.date_of_birth)?.slice(0,10),
    createdAt:row.createdAt ?? row.created_at ?? user.created_at,
    fullName:label(row.fullName,row.full_name,user.fullName,user.full_name,row[kind+'Name'],row[kind+'_name'],row.name,user.name),
    isActive:active({...row,user}),
    experienceYears:row.experienceYears ?? row.experience_years,
  };
  if (kind === 'doctor') {
    const assignments = links(row.services,row.serviceIds,row.service_ids,row.doctorServices,row.doctor_services,row.offeredServices);
    if (assignments) {
      const offerings = assignments.map(s => serviceRow(s,false)).filter(s => s.id);
      // Counts or names alone cannot establish which IDs are assigned.
      result.services = assignments.length && !offerings.length ? undefined : offerings;
    } else result.services = undefined;
  }
  return result;
}

export function catalogResult(path,result) {
  const match = /^\/(services|doctors|patients)(?:\/(\d+))?$/.exec(path);
  if (!match) return result;
  const [,collection,identifier] = match;
  const kind = collection.slice(0,-1);
  const convert = row => kind === 'service' ? serviceRow(row) : personRow(row,kind);
  const payload = result.data;
  if (identifier) return payload ? {...result,data:convert(payload)} : result;
  const rows = Array.isArray(payload) ? payload : payload?.[collection] ?? payload?.items;
  if (!Array.isArray(rows)) return result;
  return {...result,data:rows.map(convert),meta:result.meta ?? payload?.pagination ?? payload?.meta};
}

// Prefer confirmed assignments. If both lists omit the relationship,
// the server still authoritatively checks the pair via available-slots.
export function assignment(doctor,service) {
  if (!doctor || !service || doctor.isActive === false || service.isActive === false) return false;
  const byDoctor = Array.isArray(doctor.services)
    ? doctor.services.some(offered => offered.id === service.id && offered.isActive !== false) : undefined;
  const byService = Array.isArray(service.doctorIds)
    ? service.doctorIds.includes(doctor.id) : undefined;
  if (byDoctor === false || byService === false) return false;
  return byDoctor ?? byService;
}

export function bookingOptions(doctors,services,doctorId,serviceId) {
  const staff = doctors.filter(row => row.id && row.fullName && row.isActive !== false);
  const treatments = services.filter(row => row.id && (row.nameEn || row.nameAr) && row.isActive !== false);
  const doctor = staff.find(row => row.id === Number(doctorId));
  const service = treatments.find(row => row.id === Number(serviceId));
  return {
    doctor,service,
    matchingDoctors:service ? staff.filter(d => assignment(d,service) !== false) : staff,
    matchingServices:doctor ? treatments.filter(s => assignment(doctor,s) !== false) : treatments,
    canCheck:Boolean(doctor && service && assignment(doctor,service) !== false),
  };
}

export function upcomingSlots(data, existingStart, now = Date.now()) {
  const slots = Array.isArray(data) ? data : data?.slots;
  if (!Array.isArray(slots)) return null;
  const parsed = slots.map(slot => ({
    startAt:slot?.startAt ?? slot?.start_at,
    endAt:slot?.endAt ?? slot?.end_at,
  }));
  return parsed.filter(slot => {
    const start = Date.parse(slot.startAt);
    return start > now && start !== Date.parse(existingStart) && Date.parse(slot.endAt) > start;
  });
}

// Iterate clinic calendar dates, independent of the browser's time zone or DST.
export const searchDays = 14;
export function plusDays(day,offset) {
  const date = new Date(day+'T00:00:00Z');
  date.setUTCDate(date.getUTCDate()+offset);
  return date.toISOString().slice(0,10);
}

export function slotsForDay(data,day,existingStart,now=Date.now()) {
  const raw = Array.isArray(data) ? data : data?.slots;
  if (!Array.isArray(raw)) return null;
  const clean = upcomingSlots(data,existingStart,now);
  const valid = clean.filter(s => clinicDate(s.startAt) === day);
  if (raw.length && !valid.length && raw.some(s => {
    const start = s?.startAt ?? s?.start_at;
    const end = s?.endAt ?? s?.end_at;
    return !Number.isFinite(Date.parse(start)) || !(Date.parse(end) > Date.parse(start)) || clinicDate(start) !== day;
  })) return null;
  return valid.sort((a,b) => Date.parse(a.startAt)-Date.parse(b.startAt));
}

export async function findFirstSlot(request,{doctorId,serviceId,patientId,from,existingStart,signal,onProgress,onWindow}) {
  if (!idOf(doctorId) || !idOf(serviceId)) throw new Error('Missing doctor or service');
  for (let offset=0;offset<searchDays;offset++) {
    signal.throwIfAborted();
    const date = plusDays(from,offset);
    onProgress?.(offset+1);
    const {data} = await request('/appointments/available-slots',{
      method:'GET',query:{doctorId,serviceId,date,findNext:true,...(patientId && {patientId})},signal,
    });
    signal.throwIfAborted();
    // A paired server searches up to 14 days in one request. Older builds return a single day.
    const day = data?.searched ? data.date : date;
    if (data?.searched && (day < from || day >= plusDays(from,searchDays))) {
      throw Object.assign(new Error('Invalid search date'),{code:'BAD_RESPONSE'});
    }
    const times = slotsForDay(data,day,existingStart);
    if (!times) throw Object.assign(new Error('Invalid availability response'),{code:'BAD_RESPONSE'});
    if (times.length) return {date:day,startAt:times[0].startAt};
    if (data?.searched) {onWindow?.(data.nextWorkDate); return null;}
  }
  return null;
}
