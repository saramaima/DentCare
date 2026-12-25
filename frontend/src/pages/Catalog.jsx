import { DoctorPatients } from './doctor/DoctorPatients.jsx';
import { DoctorServices } from './doctor/DoctorServices.jsx';
import { PatientCatalog } from './patient/PatientCatalog.jsx';
import { useState } from 'react';
import { Avatar, Box, Button, Paper, Stack, Typography } from '@mui/material';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { ConfirmAction, Form, List, Modal, Page, Resource, Status } from '../components/Common.jsx';
import { activeFilter, doctorFields, patientFields, serviceFields } from '../components/formFields.js';
import { useApp } from '../context/AppContext.jsx';
import { useChoices, useResource } from '../hooks/useResource.js';
import { displayTime, money, serviceName } from '../i18n/format.js';
import { validateDob } from './Auth.jsx';
import AddOutlined from '@mui/icons-material/AddOutlined';
import MailOutline from '@mui/icons-material/MailOutline';
import LocalPhoneOutlined from '@mui/icons-material/LocalPhoneOutlined';
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined';
import { AdminAction, AdminList, AdminMenu, AdminStatus, RecordName } from './admin/AdminList.jsx';
import { AdminPatients } from './admin/AdminPatients.jsx';
import { adminDoctorPhoto, adminServiceDescription, serviceCategory } from './admin/adminDisplay.js';
import { ToothIcon } from '../components/Brand.jsx';
import { Schedules } from './Schedules.jsx';

function AssignedDoctors({row,finish,close}) {
  const {t}=useApp();
  const path='/services/'+row.id+'/doctors';
  const assigned=useResource(path);
  const doctors=useChoices('/doctors');
  return <Modal title="Assign doctors" close={close}>
    <Typography sx={{mb:1}}>{row.name || row.nameEn}</Typography>
    <Resource resource={assigned}>{links=><Resource resource={doctors}>{staff=>{
      const ids=links.map(person=>person.doctor_id);
      const options=staff.filter(d=>d.isActive!==false || ids.includes(d.id))
        .map(d=>[d.id,d.fullName+(d.isActive===false ? ' · '+t('Inactive') : '')]);
      return <Form fields={[{name:'doctorIds',type:'multiple',label:'Doctors',options}]}
        initial={{doctorIds:ids}} completed={finish}
        submit={({doctorIds})=>api(path,{method:'PUT',body:{doctorIds}})}/>;
    }}</Resource>}</Resource>
  </Modal>;
}

const config = {
  doctors:{ title:'Doctors', fields:doctorFields, sorts:[['fullName','Name'],['specialization','Specialization'],['experienceYears','Experience (years)']] },
  patients:{ title:'Patients', fields:patientFields, sorts:[['fullName','Name'],['email','Email']] },
  services:{ title:'Services', fields:serviceFields, sorts:[['nameEn','English name'],['price','Price'],['durationMinutes','Duration']] },
};


const initials = (text) => text?.trim().split(/\s+/).slice(0,2).map((part) => part[0]).join('').toUpperCase();
export function Catalog({ kind }) {
  const [params] = useSearchParams();
  const { t, user,preferences } = useApp();
  const [dialog,setDialog] = useState(null);
  const [revision,setRevision] = useState(0);
  const [selectedPatient,setSelectedPatient] = useState(null);
  const meta = config[kind];
  const admin = user.role === 'ADMIN';
  const patient = user.role === 'PATIENT';
  const clinician = user.role === 'DOCTOR';
  const patientsPanel = clinician && kind === 'patients';
  const adminPatients = admin && kind === 'patients';
  const patientRecord = useResource(patientsPanel && selectedPatient != null ? '/patients/'+selectedPatient : null);
  const serviceStats = useChoices(clinician && kind === 'services' ? '/services' : null);
  const language = preferences.language;
  const search = params.get('search') || '';
  const cards = patient && ['doctors','services'].includes(kind);
  const adminCatalog = admin && ['doctors','services'].includes(kind);
  const descriptions = {doctors:'Manage clinic doctors, their specialties and availability.',patients:adminPatients ? 'Manage patient records, view details, and keep their information up to date.' : 'Manage patient profiles and appointment history.',services:patient ? 'Explore dental services and book an appointment.' : 'Manage dental services, duration and pricing.'};
  const actionLabel = {doctors:'Add Doctor',patients:'Add Patient',services:'Add Service'}[kind];
  const availableServices = useChoices(kind === 'doctors' ? '/services' : null);
  const serviceNames = (services) => (services || []).map((service) => serviceName(service,language)).filter(Boolean).join(', ') || '—';
  const columns = kind === 'doctors' ? [
    {key:'fullName',label:'Name',render:(row) => <Stack direction="row" gap={.85} alignItems="center"><Avatar sx={{width:31,height:31,bgcolor:'primary.light',color:'primary.dark',fontSize:'.72rem',fontWeight:800}}>{initials(row.fullName)}</Avatar><strong>{row.fullName}</strong></Stack>},{key:'specialization',label:'Specialization'},
    {key:'experienceYears',label:'Experience (years)'},...(admin ? [{key:'email',label:'Email'},{key:'phone',label:'Phone'}] : []),{key:'services',label:'Services',render:(row) => serviceNames(row.services)},
  ] : kind === 'patients' ? [
    {key:'fullName',label:'Name',render:(row) => <Stack direction="row" gap={.85} alignItems="center"><Avatar sx={{width:31,height:31,bgcolor:'primary.light',color:'primary.dark',fontSize:'.72rem',fontWeight:800}}>{initials(row.fullName)}</Avatar><strong>{row.fullName}</strong></Stack>},...(admin ? [{key:'phone',label:'Phone'},{key:'email',label:'Email'},{key:'dateOfBirth',label:'Date of birth'}] : []),
  ] : [
    {key:'nameEn',label:'Service',render:(row) => <Stack direction="row" alignItems="center" gap={.8}><ToothIcon color="primary"/><strong>{serviceName(row,language)}</strong></Stack>},{key:'description',label:'Description'},
    {key:'durationMinutes',label:'Duration (minutes)'},{key:'price',label:'Price',render:(row) => money(row.price,language)},
  ];
  if (admin || kind !== 'patients') columns.push({key:'isActive',label:'Status',render:(row) => <Status value={row.isActive === false ? 'Inactive' : 'Active'}/>});
  const close = () => setDialog(null);
  const finish = () => { close(); setRevision((v) => v + 1); };
  const filters = admin ? [activeFilter] : [];
  if (kind === 'doctors') filters.push({name:'serviceId',label:'Service',options:[['','All'],...(availableServices.data || []).map((s) => [s.id,serviceName(s,language)])]});
  const list = <List key={search} initial={{search}} path={'/'+kind} columns={columns} filters={filters}
      sorts={admin || kind !== 'patients' ? meta.sorts : [['fullName','Name']]}
      refreshKey={revision} done={revision > 0} actions={(row) => <>
        {patientsPanel ? <Button size="small" onClick={() => setSelectedPatient(row.id)}>{t('View')}</Button> :
          kind !== 'services' && <Button size="small" component={Link} to={'/'+kind+'/'+row.id}>{t('View')}</Button>}
        {admin && <>
          <Button size="small" onClick={() => setDialog({mode:'edit',row})}>{t('Edit')}</Button>
          {row.isActive && <Button size="small" onClick={() => setDialog({mode:'deactivate',row})}>{t('Deactivate')}</Button>}
          {kind === 'doctors' && <Button size="small" onClick={() => setDialog({mode:'assign',row})}>{t('Assign services')}</Button>}
        </>}
      </>}/>;
  const availability = (row) => row.availabilityStatus || (row.isActive ? (__DENTCARE_MOCK__ ? 'Available' : 'Active') : 'Inactive');
  const adminColumns = kind === 'doctors' ? [
    {key:'fullName',label:'Doctor',render:(row) => <Box component={Link} to={'/doctors/'+row.id} sx={{color:'inherit',textDecoration:'none'}}>
      <RecordName large text={row.fullName} photo={adminDoctorPhoto(row.id,row.avatarUrl)} sub={row.licenseNumber}/>
    </Box>},
    {key:'specialization',label:'Specialty',render:(row) => <AdminStatus state="info" text={row.specialization || '—'}/>},
    {key:'contact',label:'Contact',render:(row) => <Stack gap={.4}>
      {row.email && <Stack direction="row" alignItems="center" gap={.65}><MailOutline fontSize="small"/><Typography variant="body2" sx={{overflowWrap:'anywhere'}}>{row.email}</Typography></Stack>}
      {row.phone && <Stack direction="row" alignItems="center" gap={.65}><LocalPhoneOutlined fontSize="small"/><Typography variant="body2" dir="ltr">{row.phone}</Typography></Stack>}
      {!row.email && !row.phone && '—'}
    </Stack>},
    {key:'availability',label:'Availability',render:(row) => <AdminStatus state={['Available','Active'].includes(availability(row)) ? 'good' : availability(row) === 'Inactive' ? 'off' : 'warning'} text={availability(row)}/>},
  ] : [
    {key:'name',label:'Service',render:(row) => <Stack direction="row" alignItems="center" gap={1.15}>
      <Box sx={{display:'grid',placeItems:'center',width:45,height:45,borderRadius:1.6,bgcolor:'primary.light',color:'primary.dark',flexShrink:0}}><ToothIcon sx={{fontSize:33}}/></Box>
      <Box><Typography variant="body2" fontWeight={770}>{serviceName(row,language)}</Typography>
        {serviceCategory(row) && <AdminStatus state="off" text={serviceCategory(row)}/>}</Box>
    </Stack>},
    {key:'description',label:'Description',render:(row) => adminServiceDescription(row,language)},
    {key:'durationMinutes',label:'Duration',render:(row) => <Stack direction="row" alignItems="center" gap={.65}><ScheduleOutlined fontSize="small"/>{row.durationMinutes} {t('min')}</Stack>},
    {key:'price',label:'Price',render:(row) => <Typography fontWeight={760} color="primary.dark">{money(row.price,language)}</Typography>},
    {key:'isActive',label:'Status',render:(row) => <AdminStatus state={row.isActive ? 'good' : 'off'} text={row.isActive ? 'Active' : 'Inactive'}/>},
  ];
  const adminList = adminCatalog && <AdminList key={search} initialSearch={search} path={'/'+kind} columns={adminColumns} pageSize={kind === 'doctors' ? 4 : 5} refreshKey={revision}
    searchLabel={kind === 'doctors' ? 'Search doctor (name, email, phone)…' : 'Search services…'} reset={kind === 'doctors'}
    facets={kind === 'doctors' ? [{name:'specialty',label:'Specialty',all:'All Specialties',value:(row) => row.specialization},
      {name:'availability',label:'Availability',all:'All Availability',value:availability}] :
      []}
    filters={kind === 'services' ? [{...activeFilter,label:'Status',emptyLabel:'All Status',options:[['','All Status'],['true','Active'],['false','Inactive']]}] : []}
    actions={(row) => <>
      <AdminAction kind="edit" label="Edit" onClick={() => setDialog({mode:'edit',row})}/>
      {row.isActive && <AdminAction kind="remove" label="Deactivate" onClick={() => setDialog({mode:'deactivate',row})}/>}
      {kind === 'doctors' && <AdminAction kind="view" label="Schedule" to={'/doctors/'+row.id}/>}
      <AdminMenu items={[
        ...(kind === 'services' ? [{label:'Assign doctors',run:()=>setDialog({mode:'assign',row})}] : []),
        ...(kind === 'doctors' ? [{label:'Schedule',run:()=>setDialog({mode:'schedule',row})}] : []),
        ...(!row.isActive ? [{label:'Activate',run:()=>setDialog({mode:'activate',row})}] : [])
      ]}/>
    </>}/>;
  if (clinician && kind==='patients') return <DoctorPatients key={search} initialSearch={search}/>;
  if (clinician && kind==='services') return <DoctorServices key={search} initialSearch={search}/>;
  if (cards) return <PatientCatalog key={kind+search} kind={kind} search={search}/>;
  return <Page adminReference={adminCatalog || adminPatients} title={meta.title} description={adminCatalog && kind === 'services' ? "Manage the clinic's dental services, duration, and pricing." : descriptions[kind]} illustrated={kind === 'services' && clinician}
    action={admin && <Button variant="contained" startIcon={<AddOutlined/>} onClick={() => setDialog({mode:'edit'})}>{t(actionLabel)}</Button>}>
    {clinician && kind === 'services' && <Resource resource={serviceStats}>{(rows) =>
      <Box sx={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:1.3}}>
        {[
          ['Total services',rows.length],
          ['Available services',rows.filter((row) => row.isActive).length],
          ['Unavailable services',rows.filter((row) => row.isActive === false).length],
        ].map(([label,value]) => <Paper key={label} variant="outlined" sx={{p:1.45}}>
          <Typography variant="body2" color="text.secondary">{t(label)}</Typography><Typography fontSize="1.4rem" fontWeight={780}>{value}</Typography>
        </Paper>)}
      </Box>
    }</Resource>}
    {adminPatients ? <AdminPatients search={search} revision={revision}
      onEdit={(row) => setDialog({mode:'edit',row})} onDeactivate={(row) => setDialog({mode:row.isActive?'deactivate':'activate',row})}/> :
      adminCatalog ? adminList : patientsPanel && selectedPatient != null ? <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',xl:'minmax(0,1fr) 280px'},gap:1.5,alignItems:'start'}}>
      {list}<Paper variant="outlined" sx={{p:1.6}}>
        <Resource resource={patientRecord}>{(row) => <Stack gap={1.3}>
          <Stack direction="row" gap={1} alignItems="center"><Avatar sx={{bgcolor:'primary.light',color:'primary.dark',fontWeight:800}}>{initials(row.fullName)}</Avatar>
          <Typography variant="h6" component="h2">{row.fullName}</Typography></Stack>
          <Button variant="contained" component={Link} to={'/patients/'+row.id}>{t('Appointment history')}</Button>
          <Button onClick={() => setSelectedPatient(null)}>{t('Close')}</Button>
        </Stack>}</Resource>
      </Paper>
    </Box> : list}
    {dialog?.mode === 'edit' && <Modal title={dialog.row ? 'Edit' : actionLabel} close={close}>
      <Form fields={meta.fields.filter((field) => !dialog.row || !['password','email'].includes(field.name)).map(field =>
        field.name === 'password' ? {...field, autoComplete:'new-password'} :
        field.name === 'email' ? {...field, autoComplete:'off'} : field)}
        initial={dialog.row} validate={body=>{
          const errors = kind === 'patients' ? validateDob(body) : {};
          if (body.password && (!/[a-z]/.test(body.password) || !/[A-Z]/.test(body.password) ||
            !/\d/.test(body.password) || new TextEncoder().encode(body.password).length>72))
            errors.password='Use upper and lower case letters and a number, up to 72 bytes.';
          if (body.phone && !/^\+?[0-9]{8,15}$/.test(body.phone)) errors.phone='Invalid value';
          return errors;
        }}
        submit={(body) => api('/'+kind+(dialog.row ? '/'+dialog.row.id : ''),{method:dialog.row ? 'PATCH' : 'POST',body})} completed={finish}/>
    </Modal>}
    {['deactivate','activate'].includes(dialog?.mode) && <ConfirmAction title={dialog.mode==='activate'?'Activate':'Deactivate'} close={close}
      submit={() => api('/'+kind+'/'+dialog.row.id+'/status',{method:'PATCH',body:{isActive:dialog.mode==='activate'}})} completed={finish}/>}
    {dialog?.mode === 'assign' && <AssignedDoctors row={dialog.row} close={close} finish={finish}/>}
    {dialog?.mode === 'schedule' && <Modal title={dialog.row.fullName} close={close}><Schedules doctorId={dialog.row.id}/></Modal>}
  </Page>;
}
export function CatalogDetails({ kind }) {
  const { id } = useParams();
  const { t,user,preferences } = useApp();
  const resource = useResource('/'+kind+'/'+id);
  const language = preferences.language;
  return <Resource resource={resource}>{(row) =>
    <Page title={row.fullName} action={kind === 'doctors' && user.role === 'PATIENT' && <Button variant="contained" component={Link} to={'/appointments?book=1&doctorId='+id}>{t('Book appointment')}</Button>}>
      <Paper variant="outlined" sx={{ p:2 }}><Stack gap={.8}>
        {[
          ['Specialization',row.specialization],['Experience (years)',row.experienceYears],['Biography',row.bio],
          ['Email',row.email],['Phone',row.phone],['License number',row.licenseNumber],['Date of birth',row.dateOfBirth],['Gender',row.gender],['Address',row.address],
          ['Services',row.services?.map((service) => serviceName(service,language)).join(', ')],
        ].filter(([,value]) => value != null && value !== '').map(([label,value]) => <Typography key={label}>{t(label)} · {value}</Typography>)}
      </Stack></Paper>
      {kind === 'doctors' && user.role === 'ADMIN' && <Schedules doctorId={id}/>}
      {kind === 'patients' && <><Typography variant="h6" component="h2">{t('Appointment history')}</Typography>
        <List path="/appointments" extraQuery={{patientId:id}} columns={[
          {key:'doctorName',label:'Doctor'},{key:'startAt',label:'Start',render:(r) => displayTime(r.startAt,language)},
          {key:'status',label:'Status',render:(r) => <Status value={r.status}/>},
        ]} actions={(r) => <Button component={Link} to={'/appointments?view='+r.id}>{t('View')}</Button>}/></>}
    </Page>
  }</Resource>;
}
