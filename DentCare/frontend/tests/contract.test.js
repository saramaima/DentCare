import { describe, expect, test } from 'vitest';
import { mockRequest } from '../src/api/mock.js';
import { appointmentActions, canAccess } from '../src/routes/permissions.js';
import { clinicDate } from '../src/i18n/format.js';

async function signIn(name) {
  return (await mockRequest('/auth/login','POST',{email:name+'@dentcare.test',password:'DentCareDemo!'})).data.token;
}
const call = (path,method,body,token,params = {}) => mockRequest(path,method,body,new URLSearchParams(params),token);

describe('DentCare frontend contract', () => {
  test('role navigation and status actions match the specification', () => {
    expect(canAccess('ADMIN','invoices')).toBe(true);
    expect(canAccess('DOCTOR','invoices')).toBe(false);
    expect(canAccess('PATIENT','patients')).toBe(false);
    expect(appointmentActions('PATIENT','CONFIRMED','2099-01-01T08:00:00Z')).toEqual(['reschedule','cancel']);
    expect(appointmentActions('DOCTOR','CONFIRMED','2020-01-01T08:00:00Z')).toEqual(['IN_PROGRESS','NO_SHOW']);
    expect(appointmentActions('ADMIN','COMPLETED','2020-01-01T08:00:00Z')).toEqual([]);
  });

  test('mock hides another patient’s detail and ignores role in public registration', async () => {
    const token = await signIn('sample');
    await expect(call('/appointments/1','GET',{},token)).rejects.toMatchObject({status:404});
    await expect(call('/invoices/1','GET',{},token)).rejects.toMatchObject({status:404});
    const result = await call('/auth/register','POST',{fullName:'Fictional Test',email:'fictional@dentcare.test',password:'ExamplePass!',phone:'',role:'ADMIN'});
    expect(result.data.user.role).toBe('PATIENT');
    expect(result.data.user).not.toHaveProperty('password');
  });

  test('fixture filters booked slots and returns a conflict if a different patient picks a newly booked slot', async () => {
    const token = await signIn('patient');
    const other = await signIn('sample');
    const date = clinicDate(Date.now() + 86400000);
    const params = {doctorId:1,serviceId:2,date};
    const before = await call('/appointments/available-slots','GET',{},token,params);
    const existing = await call('/appointments/1','GET',{},token);
    expect(before.data.slots.some((slot) => slot.startAt === existing.data.startAt)).toBe(false);
    const booking = {doctorId:1,serviceId:2,startAt:before.data.slots[0].startAt};
    await expect(call('/appointments','POST',booking,token)).resolves.toMatchObject({data:{status:'CONFIRMED',bookedPrice:'100.00'}});
    await expect(call('/appointments','POST',booking,other)).rejects.toMatchObject({status:409,code:'SLOT_UNAVAILABLE'});
  });

  test('bulk schedule previews conflicts and rejects the whole fixture batch', async () => {
    const token = await signIn('doctor');
    const fromDate = clinicDate(Date.now()+86400000);
    const toDate = clinicDate(Date.now()+2*86400000);
    const body = {fromDate,toDate,weekdays:[0,1,2,3,4,5,6],startTime:'09:00',endTime:'12:00'};
    const path = '/doctors/1/schedules';
    const preview = await call(path+'/bulk/preview','POST',body,token);
    expect(preview.data.conflicts).toHaveLength(2);
    const before = await call(path,'GET',{},token);
    await expect(call(path+'/bulk','POST',{...body,confirm:true},token)).rejects.toMatchObject({status:409});
    expect(await call(path,'GET',{},token)).toEqual(before);
  });

  test('saved preferences persist between fixture sign-ins and use the documented keys', async () => {
    const token = await signIn('patient');
    const preferences = {language:'ar',theme:'dark',emailReminders:false};
    await call('/me/preferences','PUT',preferences,token);
    expect((await call('/me/preferences','GET',{},await signIn('patient'))).data).toEqual(preferences);
  });
});
