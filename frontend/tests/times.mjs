import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import fs from 'node:fs';
const base = process.argv[2] || 'src';
const load = file => import(pathToFileURL(resolve(base,file)).href);
const {slotsForDay,findFirstSlot,plusDays,searchDays} = await load('api/booking.js');
const {clinicDate} = await load('i18n/format.js');
const {translate} = await load('i18n/index.js');
let count=0;
async function test(title,task) {
  await task();
  console.log('PASS '+(++count)+' '+title);
}
const from = '2096-02-28';
const opts = () => ({doctorId:4,serviceId:9,from,signal:new AbortController().signal});
const slot = (day,hour='10') => ({startAt:day+'T'+hour+':00:00.000Z',endAt:day+'T'+hour+':30:00.000Z'});
const result=(...slots)=>({data:{slots}});
await test('clinic date across a midnight boundary',()=>{
  const late={startAt:'2096-02-28T23:10:00Z',endAt:'2096-02-28T23:40:00Z'};
  assert.equal(clinicDate(late.startAt),'2096-02-29');
  assert.deepEqual(slotsForDay([late],'2096-02-29'),[late]);
});
await test('date arithmetic crosses month and year boundaries',()=>{
  assert.equal(plusDays(from,1),'2096-02-29');
  assert.equal(plusDays(from,2),'2096-03-01');
  assert.equal(plusDays('2096-12-31',1),'2097-01-01');
});
await test('empty day has no bookable time',()=>assert.deepEqual(slotsForDay({slots:[]},from),[]));
await test('malformed responses and wrong days cannot be booked',()=>{
  assert.equal(slotsForDay({},from),null);
  assert.equal(slotsForDay([{startAt:'bad'}],from),null);
  assert.equal(slotsForDay([slot(plusDays(from,1))],from),null);
});
await test('earliest first and old times removed',()=>{
  const first=slot(from,'09'),second=slot(from,'10');
  assert.deepEqual(slotsForDay([second,first],from),[first,second]);
  assert.deepEqual(slotsForDay([first,second],from,null,Date.parse(first.startAt)),[second]);
});
await test('current visit excluded when rescheduling',()=>{
  const first=slot(from,'09'),second=slot(from,'10');
  assert.deepEqual(slotsForDay([first,second],from,first.startAt),[second]);
});
await test('read-only search ends at first available day',async()=>{
  const days=[], progress=[];
  const found=await findFirstSlot(async (path,options)=>{
    assert.equal(path,'/appointments/available-slots');
    assert.equal(options.method,'GET');assert.equal(options.body,undefined);
    assert.equal(options.query.doctorId,4);assert.equal(options.query.serviceId,9);
    const date = options.query.date;
    days.push(date);
    return days.length === 3 ? result(slot(date,'12'),slot(date,'09')) : result();
  },{...opts(),onProgress:n=>progress.push(n)});
  assert.deepEqual(days,[from,'2096-02-29','2096-03-01']);
  assert.deepEqual(progress,[1,2,3]);
  assert.deepEqual(found,{date:'2096-03-01',startAt:slot('2096-03-01','09').startAt});
});
await test('one empty window is bounded to 14 days',async()=>{
  const dates=[];
  assert.equal(await findFirstSlot(async (_,{query})=>{dates.push(query.date);return result();},opts()),null);
  assert.equal(searchDays,14);assert.equal(dates.length,14);
  assert.equal(plusDays(dates.at(-1),1),plusDays(from,14));
});
await test('cancelled search ignores a delayed response',async()=>{
  const controller=new AbortController();
  await assert.rejects(findFirstSlot(async()=>{controller.abort();return result(slot(from));},
    {...opts(),signal:controller.signal}),{name:'AbortError'});
});
await test('API errors stop immediately',async()=>{
  let requests=0;
  await assert.rejects(findFirstSlot(async()=>{requests++;throw Object.assign(new Error('limit'),{status:429});},opts()),{status:429});
  assert.equal(requests,1);
});
await test('no reads for invalid identifiers',async()=>{
  let requested=false;
  await assert.rejects(findFirstSlot(async()=>{requested=true;},{...opts(),doctorId:0}));
  assert.equal(requested,false);
});
await test('Arabic and English buttons and persistent footer',()=>{
  assert.equal(translate('ar','Confirm booking'),'تأكيد الحجز');
  assert.equal(translate('en','Find earliest time'),'Find earliest time');
  const page=fs.readFileSync(resolve(base,'pages/Appointments.jsx'),'utf8');
  const common=fs.readFileSync(resolve(base,'components/Common.jsx'),'utf8');
  assert.match(page,/primaryAction=\{confirmation\}/);
  assert.match(page,/disabled=\{!canConfirm\}/);
  assert.match(common,/<DialogActions>.*\{primaryAction\}.*<\/DialogActions>/);
});
console.log('All '+count+' schedule search checks passed. No real bookings.');
