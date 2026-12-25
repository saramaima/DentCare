const test = require('node:test');
const assert = require('node:assert/strict');
const Mail = require('../src/services/appointmentMail.service');

function setup() {
    const sent=[], claims=new Set();
    const visit={appointment_id:1, start_at:new Date(Date.now()+23.5*3600000),
        status:'CONFIRMED',patient:{user:{is_active:true,user_id:3,email:'clinic@dentcare.example'}}};
    const prefs={emailReminders:true,language:'ar'};
    const mail=new Mail({db:{appointment:{findUnique:async()=>visit,findMany:async()=>[visit]}},
        preferences:{findOne:async()=>prefs},provider:{send:async data=>sent.push(data)},
        deliveries:{async create(row){if(claims.has(row._id))throw Object.assign(new Error(),{code:11000});claims.add(row._id);}}});
    return {mail,prefs,sent,visit};
}
test('Preference and active user are required',async()=>{
    const {mail,prefs,sent,visit}=setup();
    prefs.emailReminders=false;await mail.send(1,'CREATED');await mail.remind();
    prefs.emailReminders=true;visit.patient.user.is_active=false;await mail.send(1,'RESCHEDULED');
    assert.equal(sent.length,0);
});
test('Only the recorded patient receives the event in the chosen language',async()=>{
    const {mail,sent,visit}=setup();
    await mail.send(1,'CREATED');await mail.send(1,'RESCHEDULED');
    visit.status='CANCELLED';await mail.send(1,'CANCELLED');await mail.remind();
    assert.equal(sent.length,3);
    assert.ok(sent.every(m=>m.to===visit.patient.user.email && m.text.includes('Asia/Gaza')));
    assert.match(sent[0].subject,/تأكيد/);
});
test('Two scans for one appointment time claim a single reminder',async()=>{
    const {mail,sent}=setup();await Promise.all([mail.remind(),mail.remind()]);assert.equal(sent.length,1);
});
test('A rescheduled time cannot send the old reminder',async()=>{
    const {mail,visit,sent}=setup();await mail.send(1,'REMINDER',new Date(+visit.start_at-60000));assert.equal(sent.length,0);
});
