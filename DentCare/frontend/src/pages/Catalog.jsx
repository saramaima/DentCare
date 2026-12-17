import { useState } from 'react';
import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { ConfirmAction, Form, List, Modal, Page, Resource, Status } from '../components/Common.jsx';
import { activeFilter, doctorFields, patientFields, serviceFields } from '../components/formFields.js';
import { useApp } from '../context/AppContext.jsx';
import { useChoices, useResource } from '../hooks/useResource.js';
import { displayTime, money, serviceName } from '../i18n/format.js';
import { validateDob } from './Auth.jsx';
import { Schedules } from './Schedules.jsx';

const config = {
  doctors:{ title:'Doctors', fields:doctorFields, sorts:[['fullName','Name'],['specialization','Specialization'],['experienceYears','Experience (years)']] },
  patients:{ title:'Patients', fields:patientFields, sorts:[['fullName','Name'],['email','Email']] },
  services:{ title:'Services', fields:serviceFields, sorts:[['nameEn','English name'],['price','Price'],['durationMinutes','Duration']] },
};

export function Catalog({ kind }) {
  const { t, user,preferences } = useApp();
  const [dialog,setDialog] = useState(null);
  const [revision,setRevision] = useState(0);
  const meta = config[kind];
  const admin = user.role === 'ADMIN';
  const patient = user.role === 'PATIENT';
  const language = preferences.language;
  const availableServices = useChoices(kind === 'doctors' ? '/services' : null);
  const serviceNames = (services) => (services || []).map((service) => serviceName(service,language)).filter(Boolean).join(', ') || '—';
  const columns = kind === 'doctors' ? [
    {key:'fullName',label:'Name'},{key:'specialization',label:'Specialization'},
    {key:'experienceYears',label:'Experience (years)'},{key:'services',label:'Services',render:(row) => serviceNames(row.services)},
  ] : kind === 'patients' ? [
    {key:'fullName',label:'Name'},...(admin ? [{key:'email',label:'Email'},{key:'phone',label:'Phone'}] : []),
  ] : [
    {key:'nameEn',label:'English name'},{key:'nameAr',label:'Arabic name'},{key:'description',label:'Description'},
    {key:'durationMinutes',label:'Duration (minutes)'},{key:'price',label:'Price',render:(row) => money(row.price,language)},
  ];
  if (admin || kind !== 'patients') columns.push({key:'isActive',label:'Status',render:(row) => <Status value={row.isActive === false ? 'Inactive' : 'Active'}/>});
  const close = () => setDialog(null);
  const finish = () => { close(); setRevision((v) => v + 1); };
  const filters = admin ? [activeFilter] : [];
  if (kind === 'doctors') filters.push({name:'serviceId',label:'Service',options:[['','All'],...(availableServices.data || []).map((s) => [s.id,serviceName(s,language)])]});
  return <Page title={meta.title} action={admin && <Button variant="contained" onClick={() => setDialog({ mode:'edit' })}>{t('Add')}</Button>}>
    <List path={'/'+kind} columns={columns} filters={filters} sorts={admin || kind !== 'patients' ? meta.sorts : [['fullName','Name']]}
      refreshKey={revision} done={revision > 0} actions={(row) => <>
        {kind !== 'services' && <Button size="small" component={Link} to={'/'+kind+'/'+row.id}>{t('View')}</Button>}
        {patient && kind !== 'patients' && <Button size="small" component={Link} to={'/appointments?book=1&'+(kind === 'doctors' ? 'doctorId=' : 'serviceId=')+row.id}>{t('Booking')}</Button>}
        {admin && <>
          <Button size="small" onClick={() => setDialog({mode:'edit',row})}>{t('Edit')}</Button>
          <Button size="small" onClick={() => setDialog({mode:'active',row})}>{t(row.isActive ? 'Deactivate' : 'Activate')}</Button>
          {kind === 'doctors' && <Button size="small" onClick={() => setDialog({mode:'assign',row})}>{t('Assign services')}</Button>}
        </>}
      </>}/>
    {dialog?.mode === 'edit' && <Modal title={dialog.row ? 'Edit' : 'Add'} close={close}>
      <Form fields={meta.fields.filter((field) => !dialog.row || field.name !== 'password')}
        initial={dialog.row} validate={kind === 'patients' ? validateDob : undefined}
        submit={(body) => api('/'+kind+(dialog.row ? '/'+dialog.row.id : ''),{method:dialog.row ? 'PATCH' : 'POST',body})} completed={finish}/>
    </Modal>}
    {dialog?.mode === 'active' && <ConfirmAction title={dialog.row.isActive ? 'Deactivate' : 'Activate'} close={close}
      submit={() => api('/'+kind+'/'+dialog.row.id+'/active',{method:'PATCH',body:{isActive:!dialog.row.isActive}})} completed={finish}/>}
    {dialog?.mode === 'assign' && <Modal title="Assign services" close={close}>
      <Resource resource={availableServices}>{(services) => <Form fields={[{name:'serviceIds',label:'Services',type:'multiple',options:services.map((s) => [s.id,serviceName(s,language)])}]}
        initial={{serviceIds:(dialog.row.services || []).map((s) => s.id)}}
        submit={(body) => api('/doctors/'+dialog.row.id+'/services',{method:'PUT',body})} completed={finish}/>}</Resource>
    </Modal>}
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
