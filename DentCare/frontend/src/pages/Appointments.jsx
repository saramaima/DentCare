import { useState } from 'react';
import { Alert, Box, Button, Stack, Tab, Tabs, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { ConfirmAction, ErrorNotice, Field, Form, List, Modal, Page, Resource, Status } from '../components/Common.jsx';
import { appointmentStatuses, dates, options } from '../components/formFields.js';
import { useApp } from '../context/AppContext.jsx';
import { useChoices, useResource } from '../hooks/useResource.js';
import { clinicDate, displayTime, money, serviceName } from '../i18n/format.js';
import { appointmentActions } from '../routes/permissions.js';
import { Schedules } from './Schedules.jsx';

function Booking({ close, finish, existing, defaultDoctor, defaultService }) {
  const { user,t,preferences,online } = useApp();
  const [selection,setSelection] = useState({ doctorId:existing?.doctorId ?? defaultDoctor ?? '', serviceId:existing?.serviceId ?? defaultService ?? '',
    date:existing ? clinicDate(existing.startAt) : clinicDate(), patientId:'' });
  const [slotError,setSlotError] = useState(null);
  const { doctorId,serviceId,date,patientId } = selection;
  const doctors = useChoices(existing ? null : '/doctors',user.role === 'ADMIN' ? {active:true} : {});
  const services = useChoices(existing ? null : '/services',user.role === 'ADMIN' ? {active:true} : {});
  const patients = useChoices(!existing && user.role === 'ADMIN' ? '/patients' : null,{active:true});
  const slots = useResource(online && doctorId && serviceId && date >= clinicDate() ? '/appointments/available-slots' : null,{doctorId,serviceId,date});
  const matchingDoctors = (doctors.data || []).filter((doctor) => !serviceId || doctor.services?.some((service) => service.id === Number(serviceId)));
  const matchingServices = (services.data || []).filter((service) => !doctorId || (doctors.data || []).find((doctor) => doctor.id === Number(doctorId))?.services?.some((offered) => offered.id === service.id));
  const language = preferences.language;
  const set = (key,value) => { setSlotError(null); setSelection((old) => ({...old,[key]:value})); };
  const submit = async ({ startAt }) => {
    setSlotError(null);
    try {
      if (existing) return await api('/appointments/'+existing.id+'/reschedule',{method:'PATCH',body:{startAt}});
      const body = {doctorId:Number(doctorId),serviceId:Number(serviceId),startAt};
      if (user.role === 'ADMIN') body.patientId = Number(patientId);
      return await api('/appointments',{method:'POST',body});
    } catch (error) {
      if (error.status === 409 || error.status === 503) { setSlotError(error); slots.refresh(); }
      throw error;
    }
  };
  return <Modal title={existing ? 'Reschedule' : 'Book appointment'} close={close}>
    <Stack gap={1.5}>
      <ErrorNotice error={slotError}/>
      {!online && <Alert severity="warning">{t('Booking requires an internet connection.')}</Alert>}
      {!existing && <Resource resource={doctors}>{() => <Resource resource={services}>{() => <>
        <Field field={{ name:'serviceId',label:'Service',options:[['','Choose an option'],...matchingServices.map((s) => [s.id,serviceName(s,language)])] }} value={serviceId} set={(value) => set('serviceId',value)}/>
        <Field field={{ name:'doctorId',label:'Doctor',options:[['','Choose an option'],...matchingDoctors.map((d) => [d.id,d.fullName])] }} value={doctorId} set={(value) => set('doctorId',value)}/>
      </>}</Resource>}</Resource>}
      {!existing && user.role === 'ADMIN' && <Resource resource={patients}>{(rows) => <Field
        field={{ name:'patientId',label:'Patient',options:[['','Choose an option'],...rows.map((p) => [p.id,p.fullName])] }} value={patientId} set={(value) => set('patientId',value)}/>}</Resource>}
      <Field field={{name:'date',label:'Date',type:'date',minValue:clinicDate()}} value={date} set={(value) => set('date',value)}/>
      {online && doctorId && serviceId && date >= clinicDate() && <Resource resource={slots}>{(data) => {
        const list = (data.slots || []).filter((slot) => Date.parse(slot.startAt) > Date.now() && (!existing || Date.parse(slot.startAt) !== Date.parse(existing.startAt)));
        if (!list.length) return <Alert severity="info">{t('No results')}</Alert>;
        return <Form key={[doctorId,serviceId,date].join('/')} fields={[{name:'startAt',label:'Available times',required:true,
          options:list.map((slot) => [slot.startAt,displayTime(slot.startAt,language,false)+' – '+displayTime(slot.endAt,language,false)])}]}
          disabled={!existing && user.role === 'ADMIN' && !patientId}
          validate={({startAt}) => Date.parse(startAt) <= Date.now() ? {startAt:'Choose a future slot'} : {}}
          submitLabel={existing ? 'Reschedule' : 'Booking'} submit={submit} completed={finish}/>;
      }}</Resource>}
    </Stack>
  </Modal>;
}

const actionNames = { reschedule:'Reschedule', cancel:'Cancel appointment', IN_PROGRESS:'Start visit',
  COMPLETED:'Complete visit', NO_SHOW:'Mark no-show' };
export function Appointments() {
  const [params,setParams] = useSearchParams();
  const { user,t,preferences } = useApp();
  const [tab,setTab] = useState(0);
  const [dialog,setDialog] = useState(null);
  const [revision,setRevision] = useState(0);
  const language = preferences.language;
  const canBook = user.role !== 'DOCTOR';
  const doctorList = useChoices(user.role !== 'DOCTOR' ? '/doctors' : null);
  const ownVisit = useResource(tab === 1 && user.role === 'DOCTOR' && !user.doctorId ? '/appointments' : null, {page:1,limit:1});
  const incomingView = params.get('view');
  const view = dialog?.mode === 'view' ? dialog.row.id : incomingView;
  const record = useResource(view ? '/appointments/'+view : null,{},revision);
  const openDefault = canBook && params.get('book') === '1';
  function close() { setDialog(null); if (incomingView || openDefault) setParams({}, { replace:true }); }
  function finish() { close(); setRevision((v) => v+1); }
  const columns = [
    {key:'id',label:'ID'}, {key:'patientName',label:'Patient'}, {key:'doctorName',label:'Doctor'},
    {key:'service',label:'Service',render:(row) => language === 'ar' ? row.serviceNameAr : row.serviceNameEn},
    {key:'startAt',label:'Start',render:(row) => displayTime(row.startAt,language)},
    {key:'endAt',label:'End',render:(row) => displayTime(row.endAt,language)},
    {key:'status',label:'Status',render:(row) => <Status value={row.status}/>},
    {key:'bookedPrice',label:'Price',render:(row) => money(row.bookedPrice,language)},
  ];
  const renderActions = (row) => appointmentActions(user.role,row.status,row.startAt).map((mode) =>
    <Button key={mode} size="small" onClick={() => { if (incomingView) setParams({}, {replace:true}); setDialog({mode,row}); }}>{t(actionNames[mode])}</Button>);
  return <Page title="Appointments" action={canBook && <Button variant="contained" onClick={() => setDialog({mode:'book'})}>{t('Book appointment')}</Button>}>
    {user.role === 'DOCTOR' && <Tabs value={tab} onChange={(_,v) => setTab(v)} aria-label={t('Appointments')}><Tab label={t('Appointments')}/><Tab label={t('Schedule')}/></Tabs>}
    {tab === 1 && user.role === 'DOCTOR' ? (ownVisit.loading ? <Resource resource={ownVisit}/> : <Schedules doctorId={user.doctorId || ownVisit.data?.[0]?.doctorId}/>) :
      <List path="/appointments" columns={columns} refreshKey={revision} done={revision > 0}
        filters={[...dates,{name:'status',label:'Status',options:[['','All'],...options(appointmentStatuses)]},
          ...(user.role === 'DOCTOR' ? [] : [{name:'doctorId',label:'Doctor',options:[['','All'],...(doctorList.data || []).map((d) => [d.id,d.fullName])]}])]}
        sorts={[['startAt','Start'],['status','Status'],['bookedPrice','Price']]}
        actions={(row) => <><Button size="small" onClick={() => setDialog({mode:'view',row})}>{t('View')}</Button>{renderActions(row)}</>}/>}
    {view && <Modal title="Appointment details" close={close}><Resource resource={record}>{(row) =>
      <Stack gap={1}>{columns.map((c) => <Box key={c.key} sx={{display:'flex',gap:1,alignItems:'center'}}>
        <Typography fontWeight={650}>{t(c.label)}</Typography>{c.render ? c.render(row) : row[c.key] ?? '—'}</Box>)}
        <Stack direction="row" flexWrap="wrap">{renderActions(row)}</Stack></Stack>}</Resource></Modal>}
    {(openDefault || dialog?.mode === 'book' || dialog?.mode === 'reschedule') &&
      <Booking close={close} finish={finish} existing={dialog?.mode === 'reschedule' ? dialog.row : undefined}
        defaultDoctor={params.get('doctorId') ? Number(params.get('doctorId')) : undefined}
        defaultService={params.get('serviceId') ? Number(params.get('serviceId')) : undefined}/>}
    {dialog && ['cancel','IN_PROGRESS','COMPLETED','NO_SHOW'].includes(dialog.mode) &&
      <ConfirmAction title={actionNames[dialog.mode]} close={close} completed={finish}
        fields={dialog.mode === 'cancel' ? [{name:'reason',label:'Cancellation reason',multiline:true}] : []}
        submit={(body) => dialog.mode === 'cancel' ? api('/appointments/'+dialog.row.id+'/cancel',{method:'PATCH',body}) :
          api('/appointments/'+dialog.row.id+'/status',{method:'PATCH',body:{status:dialog.mode}})}/>}
  </Page>;
}
