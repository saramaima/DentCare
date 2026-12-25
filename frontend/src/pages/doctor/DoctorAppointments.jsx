import { useState } from 'react';
import { Alert, Box, Button, IconButton, Pagination, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import ChevronRight from '@mui/icons-material/ChevronRight';
import PersonOutline from '@mui/icons-material/PersonOutline';
import { useSearchParams } from 'react-router-dom';
import { ClinicCalendar } from '../../components/ClinicCalendar.jsx';
import { DataTable, Resource } from '../../components/Common.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useChoices, useResource } from '../../hooks/useResource.js';
import { clinicDate, displayTime } from '../../i18n/format.js';
import { Schedules } from '../Schedules.jsx';
import { compareVisit, DoctorHeading, DoctorIcon, DoctorPanel, doctorService, doctorSplit, DoctorStatus, doctorTable, doctorUpcoming } from './DoctorUI.jsx';

const filters=[
  ['all','All',()=>true],
  ['upcoming','Upcoming',doctorUpcoming],
  ['completed','Completed',(row)=>row.status==='COMPLETED'],
  ['cancelled','Cancelled',(row)=>row.status==='CANCELLED'],
  ['progress','In Progress',(row)=>row.status==='IN_PROGRESS'],
];
function AppointmentPanel({record,actions}) {
  const {t,preferences}=useApp();
  const patient=useResource(record.data?.patientId ? '/patients/'+record.data.patientId : null);
  return <DoctorPanel title="Appointment Details" icon={CalendarTodayOutlined}>
    <Resource resource={record}>{(row)=><Stack gap={1.45}>
      <Stack direction="row" alignItems="center" gap={1.2} sx={{p:1.2,bgcolor:'action.hover',borderRadius:2}}>
        <DoctorIcon icon={PersonOutline} round/><Box><Typography fontWeight={800}>{row.patientName}</Typography>
          {patient.data?.phone && <Typography variant="body2" dir="ltr">{patient.data.phone}</Typography>}</Box>
      </Stack>
      {[
        ['Service',doctorService(row,preferences.language)],
        ['Date & Time',displayTime(row.startAt,preferences.language)],
        ['End',displayTime(row.endAt,preferences.language,false)],
        ['Status',<DoctorStatus value={row.status} upcoming={doctorUpcoming(row)} ended={Date.parse(row.endAt)<=Date.now()}/>],
      ].map(([label,value])=><Stack key={label} direction="row" justifyContent="space-between" alignItems="center" gap={1.1} sx={{pb:1,borderBottom:1,borderColor:'divider'}}>
        <Typography variant="body2" color="text.secondary">{t(label)}</Typography><Typography component="div" variant="body2" fontWeight={720}>{value}</Typography>
      </Stack>)}
      <Stack direction="row" flexWrap="wrap" gap={.7}>{actions(row)}</Stack>
    </Stack>}</Resource>
  </DoctorPanel>;
}
export function DoctorAppointments({revision,actions}) {
  const {t,preferences,user}=useApp();
  const [params,setParams]=useSearchParams();
  const [tab,setTab]=useState('visits');
  const [page,setPage]=useState(1);
  const dateParam=params.get('date') || '';
  const day=/^\d{4}-\d{2}-\d{2}$/.test(dateParam) && Number.isFinite(Date.parse(dateParam)) ? dateParam : '';
  const patientId=params.get('patientId') || '';
  const status=params.get('status') || 'all';
  const query=patientId ? {patientId} : {};
  const appointments=useChoices('/appointments',query,revision);
  const today=clinicDate();
  const dateRows=(appointments.data || []).filter((row)=>!day || clinicDate(row.startAt)===day);
  const rule=filters.find(([id])=>id===status) || filters[0];
  const filtered=dateRows.filter(rule[2]).sort((a,b)=>
    Number(clinicDate(b.startAt)===today)-Number(clinicDate(a.startAt)===today) || compareVisit(a,b));
  const view=params.get('view') || (filtered.length ? String(filtered[0].id) : '');
  const record=useResource(view && tab==='visits' ? '/appointments/'+view : null,{},revision);
  const update=(key,value)=>{
    setParams((old)=>{
      const next=new URLSearchParams(old);
      if (value) next.set(key,value); else next.delete(key);
      if (key==='date' || key==='status') next.delete('view');
      return next;
    },{replace:key!=='view'});
    if (key!=='view') setPage(1);
  };
  const columns=[
    {key:'startAt',label:'Time',render:(row)=>displayTime(row.startAt,preferences.language,!day)},
    {key:'patientName',label:'Patient',render:(row)=><Stack direction="row" gap={.8} alignItems="center"><DoctorIcon icon={PersonOutline} round size={31}/>{row.patientName}</Stack>},
    {key:'service',label:'Service',render:(row)=><Stack direction="row" gap={.8} alignItems="center"><DoctorIcon round size={31}/>{doctorService(row,preferences.language)}</Stack>},
    {key:'status',label:'Status',render:(row)=><DoctorStatus value={row.status} upcoming={doctorUpcoming(row)} ended={Date.parse(row.endAt)<=Date.now()}/>},
  ];
  return <Stack gap={1.75}>
    <DoctorHeading title="Appointments" description="View and manage your scheduled appointments." icon={CalendarTodayOutlined}/>
    <Tabs value={tab} onChange={(_,value)=>setTab(value)} aria-label={t('Appointments')} sx={{minHeight:39,'& .MuiTab-root':{minHeight:39,py:.5}}}>
      <Tab value="visits" label={t('Appointments')}/><Tab value="schedule" label={t('Schedule')}/>
    </Tabs>
    {revision > 0 && <Alert severity="success">{t('Saved successfully')}</Alert>}
    {tab==='schedule' ? <Schedules/> :
      <Box sx={doctorSplit}>
        <DoctorPanel><Resource resource={appointments}>{()=>{
          const current=Math.min(page,Math.max(1,Math.ceil(filtered.length/6)));
          const first=(current-1)*6;
          const rows=filtered.slice(first,first+6);
          return <Stack gap={1.55}>
            <Stack direction="row" alignItems="center" gap={.8} flexWrap="wrap">
              {filters.filter(([id,,test])=>id!=='progress' || status===id || dateRows.some(test)).map(([id,label,test])=><Button key={id}
                size="small" variant={rule[0]===id ? 'contained' : 'outlined'} aria-pressed={rule[0]===id}
                onClick={()=>update('status',id==='all' ? '' : id)} sx={{borderRadius:12}}>{t(label)} ({dateRows.filter(test).length})</Button>)}
              <TextField type="date" size="small" label={t('Date')} value={day} onChange={(event)=>update('date',event.target.value)}
                slotProps={{inputLabel:{shrink:true}}} sx={{marginInlineStart:'auto',minWidth:145}}/>
              {day && <Button size="small" onClick={()=>update('date','')}>{t('Clear')}</Button>}
              {patientId && <Button size="small" onClick={()=>update('patientId','')}>{t('All Patients')}</Button>}
            </Stack>
            {rows.length ? <Box sx={doctorTable}><DataTable rows={rows} columns={columns} actions={(row)=>
              <IconButton size="small" aria-pressed={String(row.id)===view} aria-label={t('View Details')+' · '+row.patientName}
                onClick={()=>update('view',String(row.id))}><ChevronRight/></IconButton>}/></Box> : <Alert severity="info">{t('No results')}</Alert>}
            <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} flexWrap="wrap">
              <Typography variant="body2" color="text.secondary">{t('Showing')} {rows.length ? first+1 : 0}–{first+rows.length} {t('of')} {filtered.length}</Typography>
              <Pagination page={current} count={Math.max(1,Math.ceil(filtered.length/6))} onChange={(_,value)=>setPage(value)} color="primary" shape="rounded"/>
            </Stack>
          </Stack>;
        }}</Resource></DoctorPanel>
        <Stack gap={1.7}>
          <ClinicCalendar key={day || 'all'} selected={day} onSelect={(value)=>update('date',value)}/>
          {view ? <AppointmentPanel record={record} actions={actions}/> : <DoctorPanel title="Appointment Details" icon={CalendarTodayOutlined}>
            <Typography color="text.secondary" variant="body2">{t('Select an appointment to view its details.')}</Typography>
          </DoctorPanel>}
        </Stack>
      </Box>}
  </Stack>;
}
