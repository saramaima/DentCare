import { DoctorAppointments } from './doctor/DoctorAppointments.jsx';
import { PatientAppointments } from './patient/PatientAppointments.jsx';
import { PatientBook, PatientHeader } from './patient/PatientUI.jsx';
import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { bookingOptions, slotsForDay, findFirstSlot, plusDays, searchDays } from '../api/booking.js';
import { ConfirmAction, ErrorNotice, Field, Modal, Page, Resource, Status } from '../components/Common.jsx';
import { appointmentStatuses, dates } from '../components/formFields.js';
import { useApp } from '../context/AppContext.jsx';
import { useChoices, useResource } from '../hooks/useResource.js';
import { clinicDate, displayTime, money, serviceName } from '../i18n/format.js';
import { appointmentActions } from '../routes/permissions.js';
import AddOutlined from '@mui/icons-material/AddOutlined';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined';
import { AdminAction, AdminList, AdminMenu, AdminStatus, RecordName } from './admin/AdminList.jsx';
import { adminDoctorPhoto, dateOnly, visitStatus } from './admin/adminDisplay.js';

function Booking({ close, finish, existing, defaultDoctor, defaultService }) {
  const { user,t,preferences,online } = useApp();
  const [selection,setSelection] = useState({ doctorId:existing?.doctorId ?? defaultDoctor ?? '', serviceId:existing?.serviceId ?? defaultService ?? '',
    date:existing ? clinicDate(existing.startAt) : clinicDate(), patientId:'' });
  const [slotError,setSlotError] = useState(null);
  const { doctorId,serviceId,date,patientId } = selection;
  const doctors = useChoices(existing ? null : '/doctors');
  const services = useChoices(existing ? null : '/services');
  const patients = useChoices(!existing && user.role === 'ADMIN' ? '/patients' : null);
  const staff = doctors.data || [];
  const treatments = services.data || [];
  const {doctor,service,matchingDoctors,matchingServices,canCheck} =
    bookingOptions(staff,treatments,doctorId,serviceId);
  const [chosen,setChosen] = useState('');
  const [saving,setSaving] = useState(false);
  const [step,setStep] = useState(0);
  const [emptyRange,setEmptyRange] = useState(null);
  const search = useRef(null);
  const submitting = useRef(false);
  const searching = step > 0;
  const canSearch = Boolean(online && (existing || canCheck) && doctorId && serviceId);
  const today = clinicDate();
  const readyForSlots = canSearch && date >= today;
  const adminPatientId = user.role === 'ADMIN' ? existing?.patientId || patientId : undefined;
  const slots = useResource(readyForSlots ? '/appointments/available-slots' : null,
    {doctorId,serviceId,date,...(adminPatientId && {patientId:adminPatientId})});
  const loaded = readyForSlots && !slots.loading && !slots.error;
  const list = loaded ? slotsForDay(slots.data,date,existing?.startAt) : [];
  const times = list || [];
  const selected = times.find(item => item.startAt === chosen);
  const needsPatient = !existing && user.role === 'ADMIN' && !patientId;
  const canConfirm = Boolean(selected && !needsPatient && !searching && !saving);
  const language = preferences.language;

  useEffect(() => () => search.current?.abort(),[]);
  useEffect(() => {
    if (!online) { search.current?.abort(); setStep(0); setChosen(''); }
  },[online]);

  function stopSearch() {
    search.current?.abort();
    search.current = null;
    setStep(0);
  }

  function change(fields) {
    if (submitting.current) return;
    stopSearch();
    setSlotError(null);
    setChosen('');
    setEmptyRange(null);
    setSelection(old => ({...old,...fields}));
  }
  const set = (key,value) => change({[key]:value});

  async function findTime() {
    if (!canSearch || search.current || submitting.current) return;
    const controller = new AbortController();
    search.current = controller;
    const from = emptyRange?.next && emptyRange.next > today ? emptyRange.next : today;
    setSlotError(null);
    setChosen('');
    try {
      let next = plusDays(from,searchDays);
      const first = await findFirstSlot(api,{
        patientId:adminPatientId, onWindow:value=>{next=value;},
        doctorId,serviceId,from,existingStart:existing?.startAt,signal:controller.signal,onProgress:setStep,
      });
      if (controller.signal.aborted) return;
      if (!first) {
        setEmptyRange({from,to:plusDays(from,searchDays-1),next});
        return;
      }
      setEmptyRange(null);
      setSelection(old => ({...old,date:first.date}));
      setChosen(first.startAt);
      // Check the found time again before enabling the confirmation button.
      slots.refresh();
    } catch (error) {
      if (!controller.signal.aborted) setSlotError(error);
    } finally {
      if (search.current === controller) { search.current = null; setStep(0); }
    }
  }

  async function submit() {
    if (!canConfirm || submitting.current || search.current) return;
    if (Date.parse(selected.startAt) <= Date.now()) {
      setChosen('');
      slots.refresh();
      setSlotError({code:'SLOT_UNAVAILABLE'});
      return;
    }
    submitting.current = true;
    setSaving(true);
    setSlotError(null);
    try {
      const startAt = selected.startAt;
      if (existing) {
        await api('/appointments/'+existing.id+'/reschedule',{method:'PATCH',body:{startAt}});
      } else {
        const body = {doctorId:Number(doctorId),serviceId:Number(serviceId),startAt};
        if (user.role === 'ADMIN') body.patientId = Number(patientId);
        await api('/appointments',{method:'POST',body});
      }
      finish();
    } catch (error) {
      setSlotError(error);
      if (error.status === 409 || error.status === 503) {setChosen(''); slots.refresh();}
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }
  const confirmation = <Button type="button" variant="contained" disabled={!canConfirm} onClick={submit}
        startIcon={<CalendarTodayOutlined/>}>
        {t(saving ? 'Loading' : existing ? 'Confirm reschedule' : 'Confirm booking')}
      </Button>;
  return <Modal primaryAction={confirmation} title={existing ? 'Reschedule' : 'Book appointment'} close={() => {if (!submitting.current) {stopSearch(); close();}}}>
    <Stack gap={1.5}>
      <ErrorNotice error={slotError}/>
      {!online && <Alert severity="warning">{t('Booking requires an internet connection.')}</Alert>}
      {!existing && <Resource resource={doctors}>{() => <Resource resource={services}>{() => <>
        <Field field={{ name:'serviceId',label:'Service',disabled:saving,options:[['','Choose an option'],...matchingServices.map((s) => [s.id,serviceName(s,language)])] }} value={serviceId} set={(value) => set('serviceId',value)}/>
        <Field field={{ name:'doctorId',label:'Doctor',disabled:saving,options:[['','Choose an option'],...matchingDoctors.map((d) => [d.id,d.fullName])] }} value={doctorId} set={(value) => set('doctorId',value)}/>
        {(!matchingServices.length || !matchingDoctors.length) && <Alert severity="info">
          {t(!matchingServices.length ? 'No matching services. Try another doctor.' : 'No matching doctors. Try another service.')}
        </Alert>}
        {((doctorId && !doctor) || (serviceId && !service) || (doctorId && serviceId && !canCheck)) &&
          <Alert severity="warning" action={<Button onClick={() => change({doctorId:'',serviceId:''})}>{t('Reset filters')}</Button>}>
            {t('Select an available doctor and service.')}
          </Alert>}
      </>}</Resource>}</Resource>}
      {!existing && user.role === 'ADMIN' && <Resource resource={patients}>{(rows) => <Field
        field={{ name:'patientId',label:'Patient',disabled:saving,options:[['','Choose an option'],...rows.filter(p => p.id && p.fullName && p.isActive !== false).map((p) => [p.id,p.fullName])] }} value={patientId} set={(value) => set('patientId',value)}/>}</Resource>}
      <Field field={{name:'date',label:'Date',type:'date',minValue:today,disabled:saving}} value={date} set={(value) => set('date',value)}/>
      {canSearch && !date && <Typography variant="body2">{t('Choose today or a later date.')}</Typography>}
      {date && date < today && <Alert severity="warning">{t('Choose today or a later date.')}</Alert>}
      {readyForSlots && slots.loading && <Typography role="status" variant="body2">{t('Loading')}</Typography>}
      {readyForSlots && slots.error && <ErrorNotice error={slots.error} retry={slots.refresh}/>}
      {loaded && !list && <Alert severity="error">{t('Could not read available times.')}</Alert>}
      {loaded && list && !list.length && !emptyRange && !searching &&
        <Alert severity="info">{t('No times available on this date. Choose another date.')}</Alert>}
      {loaded && chosen && !selected && times.length > 0 && <Alert severity="warning">{t('This time is no longer available.')}</Alert>}
      {canSearch && <Stack gap={.75}>
        {emptyRange && !searching && <Alert severity="info" role="status">
          {t('No available times in this range.')} <bdi>{emptyRange.from} – {emptyRange.to}</bdi>
        </Alert>}
        {emptyRange && !emptyRange.next && <Alert severity="info">{t('No later shifts are published. Contact the clinic or select another doctor.')}</Alert>}
        {searching ? <Stack direction="row" alignItems="center" justifyContent="space-between">
          <Typography role="status" variant="body2">{t('Checking days')}…</Typography>
          <Button onClick={stopSearch} type="button">{t('Stop search')}</Button>
        </Stack> : <Button type="button" variant="outlined" startIcon={<ScheduleOutlined/>}
          disabled={saving || (readyForSlots && slots.loading)} onClick={findTime}>
          {t(emptyRange?.next ? 'Check the next 14 days' : 'Find earliest time')}
        </Button>}
        {!searching && !emptyRange && <Typography variant="caption" color="text.secondary">
          {t('Search 14 days from today. You can review the time before booking.')}
        </Typography>}
      </Stack>}
      <Field field={{name:'startAt',label:'Available times',required:true,disabled:!times.length || searching || saving,
        options:times.map(slot => [slot.startAt,displayTime(slot.startAt,language,false)+' – '+displayTime(slot.endAt,language,false)])}}
        value={selected?.startAt || ''} set={value => {setChosen(value);setEmptyRange(null);setSlotError(null);}}/>
      {selected && <Typography variant="body2" fontWeight={700} role="status">
        {displayTime(selected.startAt,language)} – {displayTime(selected.endAt,language,false)}
      </Typography>}
      {!selected && !searching && !times.length && !canSearch && online &&
        <Typography variant="body2" color="text.secondary">{t('Choose a service and doctor to see available times.')}</Typography>}
      {!!times.length && !selected && !searching &&
        <Typography variant="body2" color="text.secondary">{t('Choose a time to enable confirmation.')}</Typography>}
      {needsPatient && <Typography variant="body2" color="text.secondary">{t('Choose a patient before confirming.')}</Typography>}
    </Stack>
  </Modal>;
}

const actionNames = { reschedule:'Reschedule', cancel:'Cancel appointment', IN_PROGRESS:'Start visit',
  COMPLETED:'Complete visit', NO_SHOW:'Mark no-show' };
export function Appointments() {
  const [params,setParams] = useSearchParams();
  const { user,t,preferences,online } = useApp();
  const [dialog,setDialog] = useState(null);
  const [revision,setRevision] = useState(0);
  const language = preferences.language;
  const patient = user.role === 'PATIENT';
  const admin = user.role === 'ADMIN';
  const doctor = user.role === 'DOCTOR';
  const canBook = ['ADMIN','PATIENT'].includes(user.role);
  const incomingView = params.get('view');
  const view = dialog?.mode === 'view' ? dialog.row.id : incomingView;
  const record = useResource(view && !doctor ? '/appointments/'+view : null,{},revision);
  const openDefault = canBook && params.get('book') === '1';
  function close() { setDialog(null); if (!doctor && (incomingView || openDefault)) setParams({}, { replace:true }); }
  function finish() { close(); setRevision((v) => v+1); }
  const columns = [
    {key:'id',label:'ID'}, {key:'patientName',label:'Patient'}, {key:'doctorName',label:'Doctor'},
    {key:'service',label:'Service',render:(row) => language === 'ar' ? row.serviceNameAr : row.serviceNameEn},
    {key:'startAt',label:'Start',render:(row) => displayTime(row.startAt,language)},
    {key:'endAt',label:'End',render:(row) => displayTime(row.endAt,language)},
    {key:'status',label:'Status',render:(row) => <Status value={row.status}/>},
    {key:'bookedPrice',label:'Price',render:(row) => money(row.bookedPrice,language)},
  ];
  const renderActions = (row) => appointmentActions(user.role,row.status,row.startAt,row.endAt).map((mode) =>
    <Button key={mode} size="small" onClick={() => { if (incomingView && !doctor) setParams({}, {replace:true}); setDialog({mode,row}); }}>{t(actionNames[mode])}</Button>);
  const details = <Resource resource={record}>{(row) =>
    <Stack gap={1}>{columns.map((c) => <Box key={c.key} sx={{display:'flex',gap:1,alignItems:'center'}}>
      <Typography variant="body2" fontWeight={680}>{t(c.label)}</Typography>{c.render ? c.render(row) : row[c.key] ?? '—'}</Box>)}
      <Stack direction="row" flexWrap="wrap">{renderActions(row)}</Stack></Stack>
  }</Resource>;
  const adminColumns = [
    {key:'id',label:'#'},{key:'patientName',label:'Patient',render:(row) => <RecordName text={row.patientName}/>},
    {key:'doctorName',label:'Doctor',render:(row) => <RecordName text={row.doctorName} photo={adminDoctorPhoto(row.doctorId,row.doctorAvatarUrl)}/>},
    {key:'date',label:'Date',render:(row) => <Stack direction="row" alignItems="center" gap={.65}><CalendarTodayOutlined sx={{fontSize:17}}/>{dateOnly(row.startAt,language)}</Stack>},
    {key:'time',label:'Time',render:(row) => <Stack direction="row" alignItems="center" gap={.65}><ScheduleOutlined sx={{fontSize:17}}/>{displayTime(row.startAt,language,false)}</Stack>},
    columns.find((column) => column.key === 'service'),
    {key:'status',label:'Status',render:(row) => {
      const [state,text] = visitStatus(row.status);
      return <AdminStatus state={state} text={text}/>;
    }},
  ];
  const adminList = admin && <AdminList path="/appointments" columns={adminColumns} pageSize={8} searchLabel="Search by patient, doctor or service…"
    reset sortDate refreshKey={revision}
    filters={[...dates,{name:'status',label:'Status',emptyLabel:'All Statuses',options:[['','All Statuses'],...appointmentStatuses.map((status) => [status,visitStatus(status)[1]])]}]}
    actions={(row) => {
      const permitted = appointmentActions(user.role,row.status,row.startAt,row.endAt);
      return <>
        <AdminAction kind="view" label="View" onClick={() => setDialog({mode:'view',row})}/>
        {permitted.includes('reschedule') && <AdminAction kind="edit" label="Reschedule" onClick={() => setDialog({mode:'reschedule',row})}/>}
        {permitted.includes('cancel') && <AdminAction kind="remove" label="Cancel appointment" onClick={() => setDialog({mode:'cancel',row})}/>}
        <AdminMenu items={permitted.filter((mode) => !['reschedule','cancel'].includes(mode)).map((mode) => ({
          label:actionNames[mode],run:() => setDialog({mode,row}),
        }))}/>
      </>;
    }}/>;
  const Layout = admin ? Page : Stack;
  const layout = !admin ? {gap:2.2} : {adminReference:admin,title:'Appointments',module:'appointments',
    description:'View, search, and manage clinic appointments.',
    action:canBook && <Button variant="contained" startIcon={<AddOutlined/>} disabled={!online} onClick={() => setDialog({mode:'book'})}>{t('Add Appointment')}</Button>};
  return <Layout {...layout}>
    {patient && <PatientHeader title="My appointments" icon={CalendarTodayOutlined}
      description="View, manage, and book your dental appointments." action={<PatientBook/>}/>}
    {doctor ? <DoctorAppointments revision={revision} actions={renderActions}/> :
      admin ? adminList : <PatientAppointments revision={revision} onAction={(mode,row)=>setDialog({mode,row})}/>}
    {view && !doctor && <Modal title="Appointment details" close={close}>{details}</Modal>}
    {(openDefault || dialog?.mode === 'book' || dialog?.mode === 'reschedule') &&
      <Booking close={close} finish={finish} existing={dialog?.mode === 'reschedule' ? dialog.row : undefined}
        defaultDoctor={params.get('doctorId') ? Number(params.get('doctorId')) : undefined}
        defaultService={params.get('serviceId') ? Number(params.get('serviceId')) : undefined}/>}
    {dialog && ['cancel','IN_PROGRESS','COMPLETED','NO_SHOW'].includes(dialog.mode) &&
      <ConfirmAction title={actionNames[dialog.mode]} close={close} completed={finish}
        submit={() => api('/appointments/'+dialog.row.id+'/status',{
          method:'PATCH',body:{status:dialog.mode === 'cancel' ? 'CANCELLED' : dialog.mode}
        })}/>}
  </Layout>;
}
