// Simulated responses only. All HTTP requests are intercepted by this Node process.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const lib = file => import(pathToFileURL(resolve(process.argv[2] || 'src',file)).href);
const calls=[];
let next;
globalThis.fetch=async(url,opts)=>{
  const parsed=new URL(url,'http://example.invalid');
  calls.push({path:parsed.pathname,params:parsed.searchParams,method:opts.method,auth:opts.headers.Authorization});
  assert.equal(opts.method,'GET');
  if (next?.status) return Response.json({success:false,message:next.message},{status:next.status});
  return Response.json({success:true,...next});
};
globalThis.__DENTCARE_MOCK__=false;
globalThis.sessionStorage={getItem:()=> 'example.token.value'};
globalThis.localStorage={getItem:()=>null};
const {api}=await lib('api/client.js');
const {assignment,bookingOptions,upcomingSlots}=await lib('api/booking.js');
const {serviceName}=await lib('i18n/format.js');
const {errorLabel,translate}=await lib('i18n/index.js');
let count=0;
async function check(label,task){await task();console.log('PASS '+(++count)+' '+label);}
async function get(path,data){
  next={data};
  return (await api(path)).data;
}
const service={service_id:8,name:'Example treatment',duration_minutes:35,price:'19.00',is_active:true};
const doctor={doctor_id:5,user:{full_name:'Example doctor',is_active:true},services:[{doctor_id:5,service_id:8,service}]};
const services=await get('/services',[service,{service_id:7,name:'Other'}]);
const doctors=await get('/doctors',[doctor,{doctor_id:6,user:{full_name:'Other'},services:[{service_id:7}]}]);
await check('service ID, bilingual fallback, duration and price',()=>{
  assert.equal(services[0].id,8);assert.equal(services[0].durationMinutes,35);assert.equal(services[0].price,'19.00');
  for(const lang of ['en','ar']) assert.equal(serviceName(services[0],lang),service.name);
});
await check('existing translations and numeric IDs',async()=>{
  const [s]=await get('/services',[{id:'8',nameEn:'Exam',nameAr:'فحص'}]);
  assert.equal(serviceName(s,'ar'),'فحص');assert.equal(serviceName(s,'en'),'Exam');assert.equal(s.id,8);
});
await check('doctor name and nested assignments',()=>{
  assert.equal(doctors[0].id,5);assert.equal(doctors[0].fullName,'Example doctor');
  assert.equal(doctors[0].services[0].id,8);
});
await check('selecting service first',()=>{
  assert.deepEqual(bookingOptions(doctors,services,'','8').matchingDoctors.map(d=>d.id),[5]);
});
await check('selecting doctor first',()=>{
  assert.deepEqual(bookingOptions(doctors,services,6,'').matchingServices.map(s=>s.id),[7]);
});
await check('no invalid or mismatched URL selections',()=>{
  assert.equal(bookingOptions(doctors,services,5,7).canCheck,false);
  assert.equal(bookingOptions(doctors,services,'unknown',8).canCheck,false);
  assert.equal(bookingOptions(doctors,services,5,8).canCheck,true);
});
await check('service-side assignments with nested doctors',async()=>{
  const [s]=await get('/services',[{...service,doctors:[{doctor:{doctor_id:6}}]}]);
  const d=await get('/doctors',[{doctor_id:5,full_name:'First'},{doctorId:6,fullName:'Second'}]);
  assert.deepEqual(bookingOptions(d,[s],null,8).matchingDoctors.map(row=>row.id),[6]);
});
await check('absent assignments allow server verification, explicit empty assignment does not',async()=>{
  const [a,b]=await get('/doctors',[{doctor_id:5,user:{full_name:'Doctor'}},{...doctor,services:[]}]);
  assert.equal(assignment(a,services[0]),undefined);assert.equal(assignment(b,services[0]),false);
  assert.equal(bookingOptions([a],services,5,8).canCheck,true);
});
await check('inactive or unnamed rows do not create blank choices',async()=>{
  const s=await get('/services',[{...service,is_active:false},{service_id:4},{name:'Missing ID'}]);
  const d=await get('/doctors',[{...doctor,user:{full_name:'Inactive',is_active:false}}]);
  const options=bookingOptions(d,s,'','');
  assert.deepEqual(options.matchingDoctors,[]);assert.deepEqual(options.matchingServices,[]);
});
await check('patient selection for an administrator',async()=>{
  const [p]=await get('/patients',[{patient_id:9,user:{full_name:'Sample'}}]);
  assert.equal(p.id,9);assert.equal(p.fullName,'Sample');
});
await check('catalog pagination and detail',async()=>{
  next={data:{services:[service],pagination:{totalPages:3}}};
  const result=await api('/services');assert.equal(result.meta.totalPages,3);assert.equal(result.data[0].id,8);
  assert.equal((await get('/doctors/5',doctor)).services[0].nameEn,service.name);
});
const startAt='2035-03-05T08:00:00.000Z';
const endAt='2035-03-05T08:35:00.000Z';
const now=Date.parse('2035-03-04T08:00:00Z');
await check('available slots use the correct IDs and clinic date',async()=>{
  next={data:{slots:[{startAt,endAt}]}};
  const {data}=await api('/appointments/available-slots',{query:{doctorId:doctors[0].id,serviceId:services[0].id,date:'2035-03-05'}});
  const call=calls.at(-1);
  assert.equal(call.path,'/api/appointments/available-slots');assert.equal(call.method,'GET');
  assert.equal(call.params.toString(),'doctorId=5&serviceId=8&date=2035-03-05');
  assert.equal(call.auth,'Bearer example.token.value');assert.deepEqual(upcomingSlots(data,null,now),[{startAt,endAt}]);
});
await check('no old, malformed or unchanged replacement times',()=>{
  assert.deepEqual(upcomingSlots({slots:[{startAt,endAt}]},startAt,now),[]);
  assert.deepEqual(upcomingSlots([{startAt,endAt},{startAt:1}],null,now+7*86400000),[]);
  assert.deepEqual(upcomingSlots({slots:[]},null,now),[]);assert.equal(upcomingSlots({},null,now),null);
});
await check('mismatched doctor and service return a useful message',async()=>{
  next={status:409,message:'Doctor does not provide this service'};
  await assert.rejects(api('/appointments/available-slots'),error=>error.code==='PAIR_UNAVAILABLE' &&
    translate('ar',errorLabel(error))!==errorLabel(error));
});
console.log('All '+count+' booking checks passed. No live requests.');
