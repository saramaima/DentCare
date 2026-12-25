import { clinicTimeZone } from '../i18n/format.js';
import { plusDays } from './booking.js';

export function bulkBody(doctorId, {fromDate,toDate,weekdays,startTime,endTime}) {
  const workDates = [];
  for (let i=0; i<=30; i++) {
    const day=plusDays(fromDate,i);
    if (day>toDate) break;
    if (weekdays.includes(new Date(day+'T00:00:00Z').getUTCDay())) workDates.push(day);
  }
  return {doctorId:Number(doctorId),workDates,startTime,endTime};
}

// Convert a wall-clock time in the clinic, independent of the device time zone.
// Reject ambiguous or nonexistent minutes on daylight-saving transitions.
const wallClock = new Intl.DateTimeFormat('en-CA',{
  timeZone:clinicTimeZone,year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'
});
function wall(ms) {
  const p=Object.fromEntries(wallClock.formatToParts(ms).map(x=>[x.type,x.value]));
  return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;
}
export function clinicInstant(input) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(input)) return null;
  const base=Date.parse(input+'Z');
  if (!Number.isFinite(base)) return null;
  const matches=new Set();
  for (const time of [base-86400000,base,base+86400000]) {
    const offset=Date.parse(wall(time)+'Z')-time;
    if (wall(base-offset)===input) matches.add(base-offset);
  }
  return matches.size===1 ? new Date([...matches][0]).toISOString() : null;
}
export function closureBody(preview,values) {
  const replacements=preview.affected.map(({appointment:{appointmentId}})=>{
    const choice=values[appointmentId];
    return {appointmentId,startAt:choice==='manual' ? clinicInstant(values['time'+appointmentId]) : choice};
  });
  return {confirm:true,version:preview.version,replacements,...(values.reason?.trim() && {reason:values.reason.trim()})};
}
