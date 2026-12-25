// Local checks use a fake fetch and memory storage. No server or mailbox is contacted.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
globalThis.__DENTCARE_MOCK__ = false;
function storage() {
  const values = new Map();
  return { getItem:k=>values.get(k)??null, setItem:(k,v)=>values.set(k,String(v)), removeItem:k=>values.delete(k) };
}
globalThis.sessionStorage=storage();
globalThis.localStorage=storage();
globalThis.window = new EventTarget();
const source=file=>pathToFileURL(resolve(process.argv[2] || 'src',file)).href;
const {api,session}=await import(source('api/client.js'));
const {requestAccess,loadAccount,changePassword,updateProfile,profileOf,digits}=await import(source('api/account.js'));
const {translate,errorLabel}=await import(source('i18n/index.js'));
let requests=[], responses=[], expireCount=0;
window.addEventListener('dentcare:expired',()=>{expireCount++;});
globalThis.fetch=async(url,opts)=>{
  const {pathname}=new URL(url,'http://example.invalid');
  requests.push({path:pathname,method:opts.method,auth:opts.headers.Authorization,body:opts.body && JSON.parse(opts.body)});
  const res=responses.shift();
  if (!res) throw new Error('No response queued');
  return Response.json(res.body,{status:res.status});
};
function ok(data,extra={}) { responses.push({status:200,body:{success:true,data,...extra}}); }
function fail(status,message) { responses.push({status,body:{success:false,message}}); }
const key='dentcare.session';
const challengeId='12345678-1234-4123-8123-123456789abc';
const email='test@example.invalid';
const creds={email,password:'fixture-only'};
const user={user_id:77,full_name:'Example Patient',role:'PATIENT',patient:{patient_id:14}};
const prefs={language:'ar',theme:'dark',emailReminders:false};
const check=async (label,test)=>{
  requests=[]; responses=[]; session.clear();
  await test();
  assert.equal(responses.length,0);
  console.log('PASS '+label);
};
const verify=(remember=false)=>requestAccess('verify-otp',{challengeId,otp:'٠١٢٣٤٥'},remember);
await check('invalid legacy entries removed only for this app',async()=>{
  localStorage.setItem('other','ok'); sessionStorage.setItem(key,'undefined');localStorage.setItem(key,'null');
  assert.equal(session.read(),null);assert.equal(localStorage.getItem('other'),'ok');
  for(const token of [null,undefined,'','undefined','null','  ']) assert.throws(()=>session.save(token));
});
await check('password step does not start a session or read protected endpoints',async()=>{
  ok({challengeId,requiresOtp:true,expiresAt:new Date(Date.now()+300000)});
  const result=await requestAccess('login',{...creds,role:'ADMIN'},true);
  assert.equal(result.challengeId,challengeId); assert.equal(result.remember,true);
  assert.equal(result.password,undefined); assert.equal(session.read(),null);
  assert.deepEqual(requests,[{path:'/api/auth/login',method:'POST',body:creds,auth:undefined}]);
});
await check('reject direct tokens and missing challenges at login',async()=>{
  ok({token:'unexpected',user});await assert.rejects(requestAccess('login',creds),{code:'BAD_LOGIN_RESPONSE'});
  assert.equal(session.read(),null);
});
await check('registration never authenticates a live account',async()=>{
  ok(user);assert.deepEqual(await requestAccess('register',creds),{registered:true});
  assert.equal(session.read(),null);assert.equal(requests.length,1);
});
await check('no verification request for incomplete input',async()=>{
  await assert.rejects(requestAccess('verify-otp',{challengeId,otp:'012'}),{code:'SIX_DIGITS'});
  assert.equal(requests.length,0);assert.equal(digits('۰۱۲۳۴۵'),'012345');
});
await check('incorrect code keeps the session empty',async()=>{
  fail(400,'Invalid code');await assert.rejects(verify(),{code:'INVALID_OTP'});
  assert.equal(session.read(),null);assert.equal(requests.length,1);
});
await check('missing token after verification is rejected',async()=>{
  ok({user});await assert.rejects(verify(),{code:'BAD_LOGIN_RESPONSE'});assert.equal(session.read(),null);
});
for(const remember of [false,true]) await check('OTP with leading zero and remember='+remember,async()=>{
  ok({token:'example.token.value',user}); ok(user); ok(prefs);
  const account=await verify(remember);
  assert.equal(account.user.id,77);assert.equal(account.user.fullName,user.full_name);
  assert.equal(account.user.patientId,14);assert.deepEqual(account.preferences,prefs);
  assert.deepEqual(requests.map(x=>x.path),['/api/auth/verify-otp','/api/settings/profile','/api/settings/preferences']);
  assert.deepEqual(requests[0].body,{challengeId,otp:'012345'});assert.equal(requests[0].auth,undefined);
  assert(requests.slice(1).every(x=>x.auth==='Bearer example.token.value'));
  assert.equal((remember?localStorage:sessionStorage).getItem(key),'example.token.value');
  assert.equal((remember?sessionStorage:localStorage).getItem(key),null);
});
await check('restoring a saved session uses the settings endpoints',async()=>{
  session.save('saved');ok({userId:42,fullName:'Doctor',role:'DOCTOR',doctorId:12});ok(prefs);
  const {user}=await loadAccount('saved');assert.equal(user.id,42);assert.equal(user.doctorId,12);
  assert.equal(requests.length,2);
});
await check('rejected profile expires the session',async()=>{
  ok({token:'expired',user});fail(401,'expired');ok(prefs);
  await assert.rejects(verify(),{code:'SESSION_EXPIRED'});assert.equal(session.read(),null);assert.equal(expireCount,1);
});
await check('wrong email or password, limit and downtime have clear messages',async()=>{
  for (const [status,code] of [[401,'INVALID_CREDENTIALS'],[429,'RATE_LIMIT'],[503,'SIGN_IN_UNAVAILABLE']]) {
    fail(status,'example');
    await assert.rejects(requestAccess('login',creds),{code});
    assert.notEqual(translate('ar',errorLabel({code})),errorLabel({code}));
  }
});
await check('patient profile updates allow only two fields',async()=>{
  session.save('fixture');ok(user);
  await updateProfile({fullName:'Patient',phone:'0590000000',role:'ADMIN',email});
  assert.equal(requests[0].path,'/api/settings/profile'); assert.equal(requests[0].method,'PATCH');
  assert.deepEqual(requests[0].body,{fullName:'Patient',phone:'0590000000'});
  assert.equal(profileOf({...user,password_hash:'private'}).password_hash,undefined);
});
await check('confirmation is validated before sending a password change',async()=>{
  await assert.rejects(changePassword({newPassword:'new',confirmPassword:'different'}),{code:'PASSWORD_MISMATCH'});
  assert.equal(requests.length,0);ok(null);
  await changePassword({currentPassword:'old',newPassword:'new',confirmPassword:'new'});
  assert.equal(requests[0].path,'/api/settings/password');assert.equal(requests[0].method,'PATCH');
  assert.equal(Object.values(requests[0].body).length,3);
});
await check('dashboard appointment names, timestamps and pagination',async()=>{
  ok([{appointment_id:7,start_at:'2030-01-01T10:00:00Z',doctor:{user:{full_name:'Dr. Example'}},service:{name:'Exam'}}],{pagination:{totalPages:3}});
  const r=await api('/appointments');assert.equal(r.data[0].id,7);assert.equal(r.data[0].doctorName,'Dr. Example');
  assert.equal(r.data[0].serviceName,'Exam');assert.equal(r.meta.totalPages,3);assert.equal(r.data[0].startAt,'2030-01-01T10:00:00Z');
});
await check('late verification after leaving the page cannot create a session',async()=>{
  ok({token:'aborted',user});const abort=new AbortController();
  const p=requestAccess('verify-otp',{challengeId,otp:'123456'},false,abort.signal);abort.abort();
  await assert.rejects(p,{name:'AbortError'});assert.equal(session.read(),null);
});
