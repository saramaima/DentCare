import { useState } from 'react';
import { Alert, Button, Stack, Typography } from '@mui/material';
import { api } from '../api/client.js';
import { DataTable, Field, Form, Modal, Resource } from '../components/Common.jsx';
import { dates } from '../components/formFields.js';
import { useResource } from '../hooks/useResource.js';
import { displayTime } from '../i18n/format.js';
import { useApp } from '../context/AppContext.jsx';

const times = [{name:'startTime',label:'Start time',type:'time',required:true},{name:'endTime',label:'End time',type:'time',required:true}];
const scheduleFields = [{name:'workDate',label:'Work date',type:'date',required:true},...times];
const weekdays = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const bulkFields = [...dates.map((field) => ({...field,required:true})),
  {name:'weekdays',label:'Weekdays',type:'multiple',options:weekdays.map((name,index) => [index,name])},...times];
const validateTime = (body) => body.startTime && body.endTime && body.startTime >= body.endTime ? {endTime:'End must be after start'} : {};

function BulkSchedule({ path, close, finish }) {
  const [preview,setPreview] = useState(null);
  const [draft,setDraft] = useState({weekdays:[]});
  const { t,online } = useApp();
  return <Modal title="Bulk schedule" close={close}><Stack gap={2}>
    {!preview ? <Form fields={bulkFields} initial={draft} submitLabel="Preview" validate={(body) => {
      const duration = (Date.parse(body.toDate)-Date.parse(body.fromDate))/86400000;
      return {...validateTime(body),...(duration < 0 || duration > 30 ? {toDate:'Choose a date range up to 31 days'} : {}),
        ...(!body.weekdays?.length ? {weekdays:'Choose at least one weekday'} : {})};
    }} submit={async (body) => ({ body, preview:(await api(path+'/bulk/preview',{method:'POST',body})).data })}
      completed={(result) => { setDraft(result.body); setPreview(result); }}/> : <>
      <Typography variant="h6">{t('Generated dates')}</Typography>
      <Typography>{preview.preview.dates.map((date) => typeof date === 'string' ? date : date.workDate).join(', ') || t('No results')}</Typography>
      {preview.preview.conflicts.length > 0 && <Alert severity="warning">{t('Conflicts')} {preview.preview.conflicts.map((conflict) => typeof conflict === 'string' ? conflict : [conflict.workDate || conflict.date,conflict.startTime].filter(Boolean).join(' ')).join(', ')}</Alert>}
      <Button onClick={() => setPreview(null)}>{t('Edit')}</Button>
      <Form fields={[]} disabled={!online || Boolean(preview.preview.conflicts.length) || !preview.preview.dates.length} submitLabel="Confirm"
        submit={() => api(path+'/bulk',{method:'POST',body:{...preview.body,confirm:true}})} completed={finish}/>
    </>}
  </Stack></Modal>;
}
function Closure({ row, close, finish }) {
  const { t,preferences } = useApp();
  const [preview,setPreview] = useState(null);
  const path = '/schedules/'+row.id+'/closure';
  return <Modal title="Close schedule" close={close}>
    {!preview ? <Form fields={[]} submitLabel="Preview" submit={async () => (await api(path+'/preview',{method:'POST'})).data} completed={setPreview}/> :
      <Stack spacing={1.4}><Typography variant="h6">{t('Affected appointments')}</Typography>
        {!preview.affected.length && <Typography>{t('No affected appointments')}</Typography>}
        {preview.affected.map(({appointment}) => <Stack key={appointment.id} spacing={.4}
          sx={{ px:1.25, py:1, border:1, borderColor:'divider', borderRadius:1 }}>
          <Typography fontWeight={650}>#{appointment.id} · {appointment.patientName || t('Appointment')}</Typography>
          <Typography variant="body2">
            {displayTime(appointment.startAt,preferences.language)} · {t(appointment.status)}
          </Typography>
        </Stack>)}
        {preview.affected.some((item) => !item.alternatives?.length) && <Alert severity="warning">{t('No alternatives')}</Alert>}
        <Form fields={preview.affected.map((item) => ({
          name:String(item.appointment.id),label:t('Choose replacement')+' '+item.appointment.id,required:true,
          options:item.alternatives.map((slot) => [slot.startAt,displayTime(slot.startAt,preferences.language)]),
        }))} disabled={preview.affected.some((item) => !item.alternatives?.length)}
          submitLabel="Confirm" submit={(values) => api(path,{method:'POST',body:{
            replacements:Object.entries(values).map(([appointmentId,startAt]) => ({appointmentId:Number(appointmentId),startAt})),confirm:true,
          }})} completed={finish}/>
      </Stack>}
  </Modal>;
}
export function Schedules({ doctorId }) {
  const { t } = useApp();
  const [dialog,setDialog] = useState(null);
  const [revision,setRevision] = useState(0);
  const [query,setQuery] = useState({});
  const path = doctorId ? '/doctors/'+doctorId+'/schedules' : null;
  const resource = useResource(path,query,revision);
  const close = () => setDialog(null);
  const finish = () => { close(); setRevision((n) => n+1); };
  if (!doctorId) return <Alert severity="warning">{t('The doctor profile ID was not returned by the server.')}</Alert>;
  return <Stack gap={1.4}>
    <Stack direction="row" flexWrap="wrap" gap={1} alignItems="center">
      <Typography variant="h6" component="h2" sx={{flex:1}}>{t('Schedule editor')}</Typography>
      <Button variant="outlined" onClick={() => setDialog({mode:'edit'})}>{t('Add schedule')}</Button>
      <Button variant="contained" onClick={() => setDialog({mode:'bulk'})}>{t('Bulk schedule')}</Button>
    </Stack>
    <Stack direction="row" flexWrap="wrap" gap={1}>
      {dates.map((field) => <Field key={field.name} field={field} value={query[field.name]} set={(value) => setQuery((old) => ({...old,[field.name]:value}))}/>)}
    </Stack>
    {!!revision && <Alert severity="success">{t('Saved successfully')}</Alert>}
    <Resource resource={resource} empty>{(rows) => <DataTable rows={rows} columns={[
      {key:'workDate',label:'Work date'},{key:'startTime',label:'Start time'},{key:'endTime',label:'End time'},
      {key:'isAvailable',label:'Status',render:(row) => t(row.isAvailable ? 'Active' : 'Inactive')},
    ]} actions={(row) => row.isAvailable && <>
      <Button onClick={() => setDialog({mode:'edit',row})}>{t('Edit')}</Button>
      <Button onClick={() => setDialog({mode:'closure',row})}>{t('Close schedule')}</Button>
    </>}/>}</Resource>
    {dialog?.mode === 'edit' && <Modal title={dialog.row ? 'Edit schedule' : 'Add schedule'} close={close}><Form
      fields={scheduleFields} initial={dialog.row} validate={validateTime}
      submit={(body) => api(path+(dialog.row ? '/'+dialog.row.id : ''),{method:dialog.row ? 'PATCH' : 'POST',body})} completed={finish}/></Modal>}
    {dialog?.mode === 'bulk' && <BulkSchedule path={path} close={close} finish={finish}/>}
    {dialog?.mode === 'closure' && <Closure row={dialog.row} close={close} finish={finish}/>}
  </Stack>;
}
