// Fictional in-memory fixtures for frontend development. Only enabled by VITE_USE_MOCK.
import { ApiError } from './client.js';
import { appointmentActions } from '../routes/permissions.js';
import { clinicDate, clinicTimeZone } from '../i18n/format.js';

const now = () => new Date().toISOString();
const futureDay = (days) => clinicDate(Date.now()+days*86400000);
const demoPassword = 'DentCareDemo!';
const role = { A:'ADMIN', D:'DOCTOR', P:'PATIENT' };
const credentials = [
  { id:1, fullName:'Demo Admin', email:'admin@dentcare.test', role:role.A },
  { id:2, fullName:'Dr. Lina Saleh', email:'doctor@dentcare.test', role:role.D, doctorId:1 },
  { id:3, fullName:'Demo Patient', email:'patient@dentcare.test', role:role.P, patientId:1 },
  { id:4, fullName:'Sample Patient', email:'sample@dentcare.test', role:role.P, patientId:2 },
  { id:5, fullName:'Dr. Adam Noor', email:'adam@dentcare.test', role:role.D, doctorId:2 },
].map((user) => ({ ...user, phone:'', isActive:true, password:demoPassword, version:0 }));
const services = [
  {id:1,nameEn:'Dental examination',nameAr:'فحص الأسنان',description:'',price:'60.00',durationMinutes:30,isActive:true},
  {id:2,nameEn:'Cleaning',nameAr:'تنظيف الأسنان',description:'',price:'100.00',durationMinutes:30,isActive:true},
  {id:3,nameEn:'Consultation',nameAr:'استشارة',description:'',price:'45.00',durationMinutes:15,isActive:true},
];
const doctors = [
  {id:1,userId:2,specialization:'General dentistry',licenseNumber:'DEMO001',experienceYears:6,bio:'',serviceIds:[1,2,3]},
  {id:2,userId:5,specialization:'Restorative dentistry',licenseNumber:'DEMO002',experienceYears:4,bio:'',serviceIds:[1,3]},
];
const patients = [{id:1,userId:3},{id:2,userId:4}];
const schedules = doctors.flatMap((doctor) => [1,2,3,4,5,6,7].map((day) =>
  ({id:doctor.id*10+day,doctorId:doctor.id,workDate:futureDay(day),startTime:'09:00',endTime:'15:00',isAvailable:true})));
const bookings = [
  {id:1,doctorId:1,serviceId:2,patientId:1,startAt:instant(futureDay(1),'10:00'),endAt:instant(futureDay(1),'10:30'),
    status:'CONFIRMED',bookedPrice:'100.00',createdAt:now()},
  {id:2,doctorId:1,serviceId:1,patientId:1,startAt:instant(futureDay(-1),'10:00'),endAt:instant(futureDay(-1),'10:30'),
    status:'COMPLETED',bookedPrice:'60.00',createdAt:now()},
];
const invoices = [{id:1,appointmentId:2,subtotal:'60.00',discount:'0.00',total:'60.00',paymentStatus:'UNPAID',createdAt:now(),paidAt:null}];
const preferences = new Map();
const notifications = [{id:'demo-1',userId:3,title:'Appointment confirmed',message:'Your appointment has been confirmed.',appointmentId:1,isRead:false,createdAt:now()}];

function instant(date, time) {
  const seed = new Date(date+'T'+time+':00Z');
  const tz = new Intl.DateTimeFormat('en',{timeZone:clinicTimeZone,timeZoneName:'longOffset'}).formatToParts(seed).find((part) => part.type === 'timeZoneName').value;
  return new Date(date+'T'+time+':00'+(tz.slice(3) || '+00:00')).toISOString();
}
const success = (data) => ({success:true,data:structuredClone(data)});
function fail(status,code,fields) { throw new ApiError(status,code,undefined,fields); }
const byId = (rows,id) => rows.find((row) => row.id === Number(id));
function requiredRow(rows,id) { return byId(rows,id) || fail(404,'NOT_FOUND'); }
const nextId = (rows) => Math.max(0,...rows.map((row) => Number(row.id)))+1;
const toMoney = (value) => Number(value).toFixed(2);
const timestamp = (value) => typeof value === 'number' ? value : Date.parse(value);
const overlap = (a,b,c,d) => timestamp(a) < timestamp(d) && timestamp(b) > timestamp(c);
const activeVisit = (booking) => booking.status === 'IN_PROGRESS' || booking.status === 'CONFIRMED' && Date.parse(booking.startAt) > Date.now();
const userResult = ({password,version,patientId,...user}) => user;
function details(table,row,viewer) {
  if (table === 'services') return row;
  if (table === 'doctors') {
    const user = requiredRow(credentials,row.userId);
    return {id:row.id,fullName:user.fullName,specialization:row.specialization,experienceYears:row.experienceYears,bio:row.bio,
      isActive:user.isActive, services:services.filter((service) => row.serviceIds.includes(service.id) && (viewer.role === role.A || service.isActive)),
      ...(viewer.role === role.A ? {licenseNumber:row.licenseNumber,email:user.email,phone:user.phone} : {})};
  }
  const user = requiredRow(credentials,row.userId);
  return {id:row.id,fullName:user.fullName,...(viewer.role === role.A ?
    {email:user.email,phone:user.phone,dateOfBirth:row.dateOfBirth,gender:row.gender,address:row.address,isActive:user.isActive} : {})};
}
function appointment(row) {
  const doctor = requiredRow(doctors,row.doctorId);
  const patient = requiredRow(patients,row.patientId);
  const service = requiredRow(services,row.serviceId);
  return {...row,doctorName:requiredRow(credentials,doctor.userId).fullName,patientName:requiredRow(credentials,patient.userId).fullName,
    serviceNameEn:service.nameEn,serviceNameAr:service.nameAr};
}
function invoice(row) {
  const visit = appointment(requiredRow(bookings,row.appointmentId));
  return {...row,patientId:visit.patientId,patientName:visit.patientName};
}
function datesMatch(date,query) {
  return (!query.get('fromDate') || date >= query.get('fromDate')) && (!query.get('toDate') || date <= query.get('toDate'));
}
function paginate(rows,query,extra = {}) {
  const page = Math.max(1,Number(query.get('page')) || 1);
  const limit = Math.min(100,Math.max(1,Number(query.get('limit')) || 10));
  const search = query.get('search')?.toLowerCase();
  const sort = query.get('sortBy');
  let filtered = search ? rows.filter((row) => Object.values(row).some((value) =>
    ['string','number'].includes(typeof value) && String(value).toLowerCase().includes(search))) : rows;
  if (sort && filtered.length && Object.hasOwn(filtered[0],sort)) filtered = [...filtered].sort((a,b) =>
    String(a[sort] ?? '').localeCompare(String(b[sort] ?? ''),undefined,{numeric:true}) * (query.get('sortOrder') === 'desc' ? -1 : 1));
  return {...success(filtered.slice((page-1)*limit,page*limit)),meta:{page,limit,total:filtered.length,totalPages:Math.ceil(filtered.length/limit),...extra}};
}
function requireRole(viewer,...roles) {
  if (!roles.includes(viewer.role)) fail(403,'FORBIDDEN');
}
const canSeeVisit = (viewer,row) => viewer.role === role.A || viewer.role === role.P && viewer.patientId === row.patientId ||
  viewer.role === role.D && viewer.doctorId === row.doctorId;
const canSeePatient = (viewer,row) => viewer.role === role.A || viewer.role === role.D &&
  bookings.some((booking) => booking.doctorId === viewer.doctorId && booking.patientId === row.id);
const canSeeInvoice = (viewer,row) => viewer.role !== role.D && canSeeVisit(viewer,requiredRow(bookings,row.appointmentId));
function scope(test) { if (!test) fail(404,'NOT_FOUND'); }
function addAccount(fields,accountRole) {
  if (credentials.some((u) => u.email.toLowerCase() === fields.email.toLowerCase())) fail(409,'DUPLICATE_EMAIL',{email:'Invalid value'});
  const user = {id:nextId(credentials),fullName:fields.fullName,email:fields.email,phone:fields.phone || '',
    password:fields.password,isActive:true,role:accountRole,version:0};
  credentials.push(user);
  return user;
}
function notify(row,title,message) {
  notifications.unshift({id:'demo-'+crypto.randomUUID(),userId:requiredRow(patients,row.patientId).userId,title,message,appointmentId:row.id,isRead:false,createdAt:now()});
}
function slots(doctorId,serviceId,date,skipSchedule) {
  const doctor = requiredRow(doctors,doctorId);
  const service = requiredRow(services,serviceId);
  if (!requiredRow(credentials,doctor.userId).isActive || !service.isActive || !doctor.serviceIds.includes(service.id)) return [];
  const result = [];
  for (const s of schedules.filter((row) => row.doctorId === doctor.id && row.workDate === date && row.isAvailable && row.id !== skipSchedule)) {
    const end = Date.parse(instant(date,s.endTime));
    for (let start = Date.parse(instant(date,s.startTime)); start + service.durationMinutes*60000 <= end; start += 900000) {
      const finish = start+service.durationMinutes*60000;
      if (start <= Date.now() || bookings.some((row) => row.doctorId === doctor.id && row.status !== 'CANCELLED' &&
          overlap(row.startAt,row.endAt,start,finish))) continue;
      result.push({startAt:new Date(start).toISOString(),endAt:new Date(finish).toISOString()});
    }
  }
  return result;
}
function checkedSlot(doctorId,serviceId,patientId,startAt) {
  const slot = slots(doctorId,serviceId,clinicDate(startAt)).find((p) => Date.parse(p.startAt) === Date.parse(startAt));
  if (!slot || bookings.some((row) => row.patientId === patientId && row.status !== 'CANCELLED' &&
    overlap(row.startAt,row.endAt,slot.startAt,slot.endAt))) fail(409,'SLOT_UNAVAILABLE');
  return slot;
}
function conflict(doctorId,fields,exclude) {
  return schedules.some((s) => s.id !== exclude && s.doctorId === doctorId && s.isAvailable && s.workDate === fields.workDate &&
    s.startTime < fields.endTime && s.endTime > fields.startTime);
}
function newSchedules(doctorId,body) {
  const {fromDate,toDate,weekdays,startTime,endTime} = body;
  const number = (Date.parse(toDate)-Date.parse(fromDate))/86400000;
  if (!Number.isInteger(number) || number < 0 || number > 30 || startTime >= endTime || !weekdays?.length) fail(400,'VALIDATION_ERROR');
  return Array.from({length:number+1},(_,i) => new Date(Date.parse(fromDate)+i*86400000))
    .filter((date) => weekdays.includes(date.getUTCDay()))
    .map((date) => ({doctorId,workDate:date.toISOString().slice(0,10),startTime,endTime,isAvailable:true}));
}
function getAffected(schedule) {
  return bookings.filter((row) => row.doctorId === schedule.doctorId && ['CONFIRMED','IN_PROGRESS'].includes(row.status) &&
    overlap(row.startAt,row.endAt,instant(schedule.workDate,schedule.startTime),instant(schedule.workDate,schedule.endTime)));
}
function replacementSlots(visit,schedule) {
  if (visit.status !== 'CONFIRMED') return [];
  const dates = new Set(schedules.filter((s) => s.id !== schedule.id && s.doctorId === visit.doctorId && s.isAvailable && s.workDate >= clinicDate()).map((s) => s.workDate));
  return [...dates].sort().flatMap((date) => slots(visit.doctorId,visit.serviceId,date,schedule.id)).filter((slot) =>
    !bookings.some((row) => row.patientId === visit.patientId && row.status !== 'CANCELLED' && overlap(row.startAt,row.endAt,slot.startAt,slot.endAt)));
}

export async function mockRequest(path,method,body = {},query = new URLSearchParams(),token) {
  const [,section,id,action,sub,operation] = path.split('/');
  if (path === '/health' && method === 'GET') return success({status:'ok'});
  if (section === 'auth') {
    let user;
    if (id === 'register' && method === 'POST') {
      user = addAccount(body,role.P);
      user.patientId = nextId(patients);
      patients.push({id:user.patientId,userId:user.id,dateOfBirth:body.dateOfBirth,gender:body.gender,address:body.address});
    } else if (id === 'login' && method === 'POST') {
      user = credentials.find((u) => u.email.toLowerCase() === body.email.toLowerCase() && u.password === body.password && u.isActive);
      if (!user) fail(401,'INVALID_CREDENTIALS');
    } else fail(404,'NOT_FOUND');
    return success({user:userResult(user),token:'demo:'+user.id+':'+user.version});
  }
  const [prefix,accountId,version] = (token || '').split(':');
  const viewer = byId(credentials,accountId);
  if (prefix !== 'demo' || !viewer?.isActive || viewer.version !== Number(version)) fail(401,'FORBIDDEN');
  if (section === 'me') {
    if (id === 'password' && method === 'PATCH') {
      if (body.currentPassword !== viewer.password) fail(400,'VALIDATION_ERROR',{currentPassword:'Invalid value'});
      viewer.password = body.newPassword;
      viewer.version += 1;
      return success({});
    }
    if (id === 'preferences') {
      if (method === 'PUT') preferences.set(viewer.id,{...body});
      return success(preferences.get(viewer.id) || {language:'en',theme:'light',emailReminders:true});
    }
    if (method === 'PATCH') Object.assign(viewer,{fullName:body.fullName,phone:body.phone || ''});
    return success(userResult(viewer));
  }
  if (section === 'dashboard') {
    const rows = bookings.filter((row) => canSeeVisit(viewer,row) && datesMatch(clinicDate(row.startAt),query));
    const completed = rows.filter((row) => row.status === 'COMPLETED');
    const upcoming = rows.filter((row) => row.status === 'CONFIRMED' && Date.parse(row.startAt) > Date.now()).sort((a,b) => a.startAt.localeCompare(b.startAt));
    const totals = (status) => toMoney(invoices.filter((row) => canSeeInvoice(viewer,row) && row.paymentStatus === status &&
      datesMatch(clinicDate(status === 'PAID' ? row.paidAt : row.createdAt),query)).reduce((sum,row) => sum+Number(row.total),0));
    const metrics = viewer.role === role.A ? {appointments:rows.length,patients:patients.length,doctors:doctors.length,paidRevenue:totals('PAID')} :
      viewer.role === role.D ? {assignedAppointments:rows.length,completedAppointments:completed.length,upcomingCount:upcoming.length} :
      {upcomingCount:upcoming.length,completedCount:completed.length,unpaidBalance:totals('UNPAID')};
    const trend = [...new Set(rows.map((row) => clinicDate(row.startAt)))].sort().map((date) => ({date,count:rows.filter((row) => clinicDate(row.startAt) === date).length}));
    const statusBreakdown = [...new Set(rows.map((row) => row.status))].map((status) => ({status,count:rows.filter((row) => row.status === status).length}));
    return success({metrics,trend,statusBreakdown,upcoming:upcoming.map(appointment)});
  }
  if (section === 'notifications') {
    const own = notifications.filter((n) => n.userId === viewer.id);
    if (method === 'GET') return paginate(own.filter((n) => query.get('unreadOnly') !== 'true' || !n.isRead),query,{unreadCount:own.filter((n) => !n.isRead).length});
    if (method === 'PATCH' && id === 'read-all') {
      const count = own.filter((n) => !n.isRead).length;
      own.forEach((n) => {n.isRead=true;});
      return success({updatedCount:count});
    }
    const row = own.find((n) => n.id === id) || fail(404,'NOT_FOUND');
    row.isRead=true;
    return success(row);
  }
  if (section === 'doctors' && action === 'schedules') {
    requireRole(viewer,role.A,role.D);
    const doctor = requiredRow(doctors,id);
    scope(viewer.role === role.A || viewer.doctorId === doctor.id);
    if (method === 'GET') return success(schedules.filter((s) => s.doctorId === doctor.id && datesMatch(s.workDate,query)));
    if (sub === 'bulk') {
      const rows = newSchedules(doctor.id,body);
      const conflicts = rows.filter((s) => conflict(doctor.id,s)).map((s) => s.workDate);
      if (operation === 'preview') return success({dates:rows.map((s) => s.workDate),conflicts});
      if (!body.confirm || conflicts.length) fail(409,'SCHEDULE_CONFLICT');
      const created = rows.map((s) => { const row={...s,id:nextId(schedules)}; schedules.push(row); return row; });
      return success(created);
    }
    const original = sub ? requiredRow(schedules,sub) : null;
    if (original && original.doctorId !== doctor.id) fail(404,'NOT_FOUND');
    if (original && getAffected(original).length || conflict(doctor.id,body,original?.id)) fail(409,'SCHEDULE_CONFLICT');
    if (original) { Object.assign(original,body); return success(original); }
    const row = {id:nextId(schedules),doctorId:doctor.id,...body,isAvailable:true};
    schedules.push(row);
    return success(row);
  }
  if (section === 'schedules' && action === 'closure') {
    requireRole(viewer,role.A,role.D);
    const schedule = requiredRow(schedules,id);
    scope(viewer.role === role.A || viewer.doctorId === schedule.doctorId);
    const affected = getAffected(schedule);
    if (sub === 'preview') return success({scheduleId:schedule.id,affected:affected.map((row) =>
      ({appointment:appointment(row),alternatives:replacementSlots(row,schedule)}))});
    if (!schedule.isAvailable || !body.confirm || affected.length !== body.replacements?.length) fail(409,'SCHEDULE_CONFLICT');
    const selected = [];
    for (const visit of affected) {
      const requested = body.replacements.find((item) => item.appointmentId === visit.id);
      const slot = requested && replacementSlots(visit,schedule).find((s) => Date.parse(s.startAt) === Date.parse(requested.startAt));
      if (!slot || selected.some((item) => overlap(item.slot.startAt,item.slot.endAt,slot.startAt,slot.endAt))) fail(409,'SCHEDULE_CONFLICT');
      selected.push({visit,slot});
    }
    selected.forEach(({visit,slot}) => {Object.assign(visit,slot); notify(visit,'Appointment rescheduled','Your appointment has been rescheduled.');});
    schedule.isAvailable = false;
    return success({scheduleId:schedule.id});
  }
  if (['doctors','patients','services'].includes(section)) {
    const rows = {doctors,patients,services}[section];
    if (method === 'GET') {
      if (section === 'doctors') requireRole(viewer,role.A,role.P);
      if (section === 'patients') requireRole(viewer,role.A,role.D);
      const allowed = (row) => {
        const info = details(section,row,viewer);
        if (section === 'patients' && !canSeePatient(viewer,row)) return false;
        if (viewer.role === role.P && info.isActive === false) return false;
        if (query.get('active') && String(info.isActive) !== query.get('active')) return false;
        return !query.get('serviceId') || row.serviceIds?.includes(Number(query.get('serviceId')));
      };
      if (id) {
        const row = requiredRow(rows,id);
        scope(allowed(row));
        return success(details(section,row,viewer));
      }
      return paginate(rows.filter(allowed).map((row) => details(section,row,viewer)),query);
    }
    requireRole(viewer,role.A);
    if (method === 'POST') {
      const {password,fullName,email,phone,...rest} = body;
      const row = {id:nextId(rows),...rest};
      if (section === 'services') Object.assign(row,{price:toMoney(row.price),isActive:true});
      else {
        if (section === 'doctors' && doctors.some((d) => d.licenseNumber === rest.licenseNumber)) fail(409,'VALIDATION_ERROR',{licenseNumber:'Invalid value'});
        const account = addAccount(body,section === 'doctors' ? role.D : role.P);
        row.userId = account.id;
        if (section === 'doctors') { row.serviceIds=[]; account.doctorId=row.id; }
        else account.patientId=row.id;
      }
      rows.push(row);
      return success(details(section,row,viewer));
    }
    const row = requiredRow(rows,id);
    const account = section === 'services' ? row : requiredRow(credentials,row.userId);
    const key = {doctors:'doctorId',patients:'patientId',services:'serviceId'}[section];
    if (action === 'active') {
      if (!body.isActive && bookings.some((b) => b[key] === row.id && activeVisit(b))) fail(409,'SCHEDULE_CONFLICT');
      account.isActive=body.isActive;
      if (!account.isActive && section !== 'services') account.version += 1;
    } else if (action === 'services') {
      if (bookings.some((b) => b.doctorId === row.id && !body.serviceIds.includes(b.serviceId) && activeVisit(b))) fail(409,'SCHEDULE_CONFLICT');
      row.serviceIds=body.serviceIds;
    } else if (section === 'services') {
      Object.assign(row,body,{price:toMoney(body.price ?? row.price)});
    } else {
      const {fullName,email,phone,password,...rest} = body;
      if (email && credentials.some((u) => u.id !== account.id && u.email.toLowerCase() === email.toLowerCase())) fail(409,'DUPLICATE_EMAIL',{email:'Invalid value'});
      if (rest.licenseNumber && doctors.some((d) => d.id !== row.id && d.licenseNumber === rest.licenseNumber)) fail(409,'VALIDATION_ERROR',{licenseNumber:'Invalid value'});
      if (fullName !== undefined) account.fullName=fullName;
      if (email !== undefined) account.email=email;
      if (phone !== undefined) account.phone=phone;
      Object.assign(row,rest);
    }
    return success(details(section,row,viewer));
  }
  if (section === 'appointments') {
    if (id === 'available-slots') {
      requireRole(viewer,role.A,role.P);
      const [doctorId,serviceId,date] = ['doctorId','serviceId','date'].map((key) => query.get(key));
      return success({date,doctorId:Number(doctorId),serviceId:Number(serviceId),slots:slots(doctorId,serviceId,date)});
    }
    if (method === 'POST') {
      requireRole(viewer,role.A,role.P);
      const {doctorId,serviceId,startAt} = body;
      const patientId = viewer.role === role.P ? viewer.patientId : Number(body.patientId);
      if (!requiredRow(credentials,requiredRow(patients,patientId).userId).isActive) fail(400,'VALIDATION_ERROR');
      const slot = checkedSlot(doctorId,serviceId,patientId,startAt);
      const visit = {id:nextId(bookings),doctorId,serviceId,patientId,...slot,status:'CONFIRMED',
        bookedPrice:requiredRow(services,serviceId).price,createdAt:now()};
      bookings.push(visit);
      notify(visit,'Appointment confirmed','Your appointment has been confirmed.');
      return success(appointment(visit));
    }
    if (!id) {
      const rows = bookings.filter((row) => canSeeVisit(viewer,row) && datesMatch(clinicDate(row.startAt),query) &&
        ['doctorId','patientId','status'].every((key) => !query.get(key) || String(row[key]) === query.get(key)));
      return paginate(rows.map(appointment),query);
    }
    const visit = requiredRow(bookings,id);
    scope(canSeeVisit(viewer,visit));
    if (method === 'GET') return success(appointment(visit));
    const choices = appointmentActions(viewer.role,visit.status,visit.startAt);
    if (!choices.includes(action === 'status' ? body.status : action)) fail(409,'INVALID_STATUS');
    if (action === 'reschedule') {
      Object.assign(visit,checkedSlot(visit.doctorId,visit.serviceId,visit.patientId,body.startAt));
      notify(visit,'Appointment rescheduled','Your appointment has been rescheduled.');
    } else if (action === 'cancel') {
      visit.status='CANCELLED';
      visit.cancellationReason=body.reason;
      notify(visit,'Appointment cancelled','Your appointment has been cancelled.');
    } else visit.status=body.status;
    return success(appointment(visit));
  }
  if (section === 'invoices') {
    requireRole(viewer,role.A,role.P);
    if (method === 'GET' && !id) return paginate(invoices.filter((row) => canSeeInvoice(viewer,row) &&
      datesMatch(clinicDate(row.createdAt),query) && (!query.get('paymentStatus') || query.get('paymentStatus') === row.paymentStatus)).map(invoice),query);
    if (method === 'GET') {
      const row = requiredRow(invoices,id); scope(canSeeInvoice(viewer,row)); return success(invoice(row));
    }
    requireRole(viewer,role.A);
    if (method === 'POST') {
      const visit = requiredRow(bookings,body.appointmentId);
      if (invoices.some((row) => row.appointmentId === visit.id)) fail(409,'INVOICE_EXISTS');
      const discount = Number(body.discount);
      if (visit.status !== 'COMPLETED' || discount < 0 || discount > Number(visit.bookedPrice)) fail(400,'VALIDATION_ERROR');
      const row = {id:nextId(invoices),appointmentId:visit.id,subtotal:visit.bookedPrice,discount:toMoney(discount),
        total:toMoney(Number(visit.bookedPrice)-discount),paymentStatus:'UNPAID',createdAt:now(),paidAt:null};
      invoices.push(row);
      return success(invoice(row));
    }
    const row = requiredRow(invoices,id);
    if (row.paymentStatus !== 'UNPAID' || body.paymentStatus !== 'PAID') fail(409,'INVALID_STATUS');
    Object.assign(row,{paymentStatus:'PAID',paidAt:now()});
    return success(invoice(row));
  }
  return fail(404,'NOT_FOUND');
}
