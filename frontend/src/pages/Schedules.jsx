import { useState } from 'react';
import { Alert, Button, Paper, Stack, Typography } from '@mui/material';
import { api } from '../api/client.js';
import { bulkBody, closureBody } from '../api/schedules.js';
import { ConfirmAction, DataTable, Field, Form, Modal, Page, Resource } from '../components/Common.jsx';
import { dates } from '../components/formFields.js';
import { useResource, useChoices } from '../hooks/useResource.js';
import { clinicDate, displayTime } from '../i18n/format.js';
import { useApp } from '../context/AppContext.jsx';

const times = [{name:'startTime',label:'Start time',type:'time',required:true},{name:'endTime',label:'End time',type:'time',required:true}];
const weekdays = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const validateTime = body => body.startTime >= body.endTime ? {endTime:'End must be after start'} : {};
const workDate = {name:'workDate',label:'Work date',type:'date',required:true};

export function SchedulePage() {
  const [doctor,setDoctor]=useState('');
  const staff=useChoices('/doctors',{isActive:true});
  const {t}=useApp();
  return <Page title="Schedules" module="schedules" adminReference>
    <Paper variant="outlined" sx={{p:2}}>
      <Resource resource={staff} empty>{rows=><Stack gap={2}>
        <Field field={{name:'doctorId',label:'Doctor',options:[['','Choose an option'],...rows.map(r=>[r.id,r.fullName])]}}
          value={doctor} set={setDoctor}/>
        {doctor ? <Schedules key={doctor} doctorId={doctor}/> : <Alert severity="info">{t('Choose a doctor to manage working hours.')}</Alert>}
      </Stack>}</Resource>
    </Paper>
  </Page>;
}

function BulkSchedule({doctorId,close,finish}) {
  const [preview,setPreview]=useState(null);
  const [draft,setDraft]=useState({weekdays:[],fromDate:clinicDate(),toDate:clinicDate()});
  const {t}=useApp();
  const fields=[...dates.map(field=>({...field,required:true,minValue:clinicDate()})),
    {name:'weekdays',label:'Weekdays',type:'multiple',options:weekdays.map((name,index)=>[index,name])},...times];
  return <Modal title="Bulk schedule" close={close}><Stack gap={2}>
    {!preview ? <Form key="choose" fields={fields} initial={draft} submitLabel="Preview" validate={values=>{
      const duration=(Date.parse(values.toDate)-Date.parse(values.fromDate))/86400000;
      const errors=validateTime(values);
      if (duration<0 || duration>30 || values.fromDate<clinicDate()) errors.toDate='Choose a date range up to 31 days';
      else if (values.fromDate && values.toDate && (!values.weekdays?.length || !bulkBody(doctorId,values).workDates.length))
        errors.weekdays='Select a weekday inside the date range.';
      return errors;
    }} submit={async values=>{
      const body=bulkBody(doctorId,values);
      const {data}=await api('/schedules/bulk/preview',{method:'POST',body});
      setDraft(values); return {body,...data};
    }} completed={setPreview}/> : <>
      <Typography fontWeight={700}>{t('Generated dates')} · {preview.validCount} / {preview.totalRequested}</Typography>
      <Typography>{preview.validSchedules.map(s=>s.workDate).join(', ')}</Typography>
      {preview.conflicts.length>0 && <Alert severity="warning">{t('Conflicts')} · {preview.conflicts.map(s=>s.workDate).join(', ')}</Alert>}
      <Button onClick={()=>setPreview(null)}>{t('Edit')}</Button>
      <Form key="confirm" fields={[]} disabled={!preview.canConfirm || !preview.validCount} submitLabel="Confirm"
        submit={()=>api('/schedules/bulk/confirm',{method:'POST',body:{...preview.body,confirmed:true}})} completed={finish}/>
    </>}
  </Stack></Modal>;
}

function Closure({row,close,finish}) {
  const {t,preferences,online}=useApp();
  const [preview,setPreview]=useState(null);
  const [values,setValues]=useState({});
  const path='/schedules/'+row.id+'/closure';
  const plan=preview && closureBody(preview,values);
  const ready=plan?.replacements.every(r=>r.startAt && Date.parse(r.startAt)>Date.now());
  const set=(key,value)=>setValues(old=>({...old,[key]:value}));
  return <Modal title="Close schedule" close={close}><Stack gap={1.5}>
    <Typography dir="ltr">{row.workDate} · {row.startTime} – {row.endTime}</Typography>
    {!preview ? <Form key="preview" fields={[]} submitLabel="Preview"
      submit={async()=> (await api(path+'/preview',{method:'POST',body:{}})).data}
      completed={data=>{
        setValues(Object.fromEntries(data.affected.map(item=>[item.appointment.appointmentId,item.suggested?.startAt || 'manual'])));
        setPreview(data);
      }}/> : <>
      <Typography fontWeight={700}>{t('Affected appointments')} · {preview.affected.length}</Typography>
      {!preview.affected.length && <Alert severity="info">{t('No affected appointments')}</Alert>}
      {preview.affected.map(({appointment,alternatives})=>{
        const key=appointment.appointmentId;
        return <Paper key={key} variant="outlined" sx={{p:1.5}}><Stack gap={1.5}>
          <Typography>#{key} · {t('Patient')} #{appointment.patientId} · {displayTime(appointment.startAt,preferences.language)}</Typography>
          <Field field={{name:String(key),label:'Choose replacement',options:[
            ...alternatives.map(s=>[s.startAt,displayTime(s.startAt,preferences.language)+' – '+displayTime(s.endAt,preferences.language,false)]),
            ['manual','Select a different time']
          ]}} value={values[key]} set={v=>set(key,v)}/>
          {values[key]==='manual' && <Field field={{name:'time'+key,label:'Clinic time (Asia/Gaza)',type:'datetime-local',step:300}}
            value={values['time'+key]} set={v=>set('time'+key,v)}/>}
        </Stack></Paper>;
      })}
      {!ready && <Alert severity="warning">{t('Select a valid future time for each appointment.')}</Alert>}
      <Field field={{name:'reason',label:'Reason (optional)',max:255}} value={values.reason} set={v=>set('reason',v)}/>
      <Button onClick={()=>setPreview(null)}>{t('Refresh preview')}</Button>
      <Form key="commit" fields={[]} disabled={!online || !ready} submitLabel="Confirm"
        submit={()=>api(path,{method:'POST',body:plan})} completed={finish}/>
    </>}
  </Stack></Modal>;
}

export function Schedules({doctorId}) {
  const {t,user}=useApp();
  const admin=user.role==='ADMIN';
  const [dialog,setDialog]=useState(null);
  const [revision,setRevision]=useState(0);
  const [query,setQuery]=useState({fromDate:clinicDate()});
  const resource=useChoices('/schedules',{...query,...(admin && {doctorId})},revision);
  const close=()=>setDialog(null);
  const finish=()=>{close();setRevision(n=>n+1);};
  return <Stack gap={1.5}>
    <Stack direction="row" flexWrap="wrap" gap={1} alignItems="center">
      <Typography variant="h6" component="h2" sx={{flex:1}}>{t(admin?'Schedule editor':'Schedule')}</Typography>
      {admin && <>
        <Button variant="outlined" onClick={()=>setDialog({mode:'edit'})}>{t('Add schedule')}</Button>
        <Button variant="contained" onClick={()=>setDialog({mode:'bulk'})}>{t('Bulk schedule')}</Button>
      </>}
    </Stack>
    <Stack direction="row" flexWrap="wrap" gap={1}>
      {dates.map(field=><Field key={field.name} field={field} value={query[field.name]} set={v=>setQuery(old=>({...old,[field.name]:v}))}/>)}
    </Stack>
    {!!revision && <Alert severity="success">{t('Saved successfully')}</Alert>}
    <Resource resource={resource}>{rows=>rows.length ? <DataTable rows={rows} columns={[
      {key:'workDate',label:'Work date'},{key:'startTime',label:'Start time'},{key:'endTime',label:'End time'},
      {key:'isAvailable',label:'Status',render:r=>t(r.isAvailable?'Active':'Inactive')},
    ]} actions={row=>row.workDate>=clinicDate() && <>
      {admin && row.isAvailable && <Button onClick={()=>setDialog({mode:'edit',row})}>{t('Edit')}</Button>}
      {row.isAvailable && <Button onClick={()=>setDialog({mode:'closure',row})}>{t('Close schedule')}</Button>}
      {admin && !row.isAvailable && <Button onClick={()=>setDialog({mode:'reopen',row})}>{t('Reopen schedule')}</Button>}
    </>}/> : <Alert severity="info">{t('No shifts in this date range.')}</Alert>}</Resource>
    {dialog?.mode==='edit' && <Modal title={dialog.row?'Edit schedule':'Add schedule'} close={close}><Form
      fields={[{...workDate,minValue:clinicDate()},...times]} initial={dialog.row || {workDate:clinicDate()}} validate={validateTime}
      submit={body=>dialog.row ? api('/schedules/'+dialog.row.id,{method:'PATCH',body}) :
        api('/schedules',{method:'POST',body:{...body,doctorId:Number(doctorId)}})} completed={finish}/></Modal>}
    {dialog?.mode==='bulk' && <BulkSchedule doctorId={doctorId} close={close} finish={finish}/>}
    {dialog?.mode==='closure' && <Closure row={dialog.row} close={close} finish={finish}/>}
    {dialog?.mode==='reopen' && <ConfirmAction title="Reopen schedule" close={close}
      submit={()=>api('/schedules/'+dialog.row.id+'/status',{method:'PATCH',body:{isAvailable:true}})} completed={finish}/>}
  </Stack>;
}
