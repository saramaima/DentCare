import { useState } from 'react';
import { Alert, Box, Button, IconButton, InputAdornment, Pagination, Stack, TextField, Typography } from '@mui/material';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import EventAvailableOutlined from '@mui/icons-material/EventAvailableOutlined';
import PeopleOutline from '@mui/icons-material/PeopleOutline';
import PersonOutline from '@mui/icons-material/PersonOutline';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import PhoneOutlined from '@mui/icons-material/PhoneOutlined';
import MailOutline from '@mui/icons-material/MailOutline';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import SearchOutlined from '@mui/icons-material/SearchOutlined';
import { Link } from 'react-router-dom';
import { DataTable, Field, Resource } from '../../components/Common.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useChoices, useResource } from '../../hooks/useResource.js';
import { displayTime } from '../../i18n/format.js';
import { compareVisit, doctorDate, DoctorHeading, DoctorIcon, DoctorMetrics, DoctorPanel, doctorSplit, DoctorStatus, doctorTable, doctorToday, doctorUpcoming } from './DoctorUI.jsx';

export function DoctorPatients({initialSearch=''}) {
  const {t,preferences}=useApp();
  const language=preferences.language;
  const collection=useChoices('/patients');
  const appointments=useChoices('/appointments');
  const [search,setSearch]=useState(initialSearch);
  const [filter,setFilter]=useState('');
  const [page,setPage]=useState(1);
  const [selectedId,setSelected]=useState(null);
  const selected=selectedId ?? collection.data?.[0]?.id;
  const patient=useResource(selected ? '/patients/'+selected : null);
  const visits=appointments.data || [];
  const timeline=new Map();
  for (const row of [...visits].sort(compareVisit)) {
    const group=timeline.get(row.patientId) || {all:[]};
    group.all.push(row);
    if (row.status==='COMPLETED') group.last=row;
    if (!group.next && doctorUpcoming(row)) group.next=row;
    timeline.set(row.patientId,group);
  }
  const phone=(value)=>value ? <Stack direction="row" alignItems="center" gap={.6}><PhoneOutlined fontSize="small"/><Box component="span" dir="ltr">{value}</Box></Stack> : '—';
  const columns=[
    {key:'fullName',label:'Patient Name',render:(row)=><Stack direction="row" alignItems="center" gap={.75}><DoctorIcon icon={PersonOutline} round size={32}/><strong>{row.fullName}</strong></Stack>},
    {key:'phone',label:'Phone',render:(row)=>phone(row.phone)},
    {key:'last',label:'Last Visit',render:(row)=>doctorDate(timeline.get(row.id)?.last?.startAt,language)},
    {key:'next',label:'Next Appointment',render:(row)=>displayTime(timeline.get(row.id)?.next?.startAt,language)},
  ];
  return <Stack gap={2}>
    <DoctorHeading title="Patients" description="View your patients and their appointments." icon={PeopleOutline}/>
    <DoctorMetrics items={[
      ['My Patients',collection.data?.length ?? '—',PeopleOutline,'teal'],
      ["Today's Appointments",appointments.data ? doctorToday(visits).length : '—',CalendarTodayOutlined],
      ['Upcoming Appointments',appointments.data ? visits.filter(doctorUpcoming).length : '—',EventAvailableOutlined,'green'],
    ]}/>
    {appointments.error && <Alert severity="warning">{t('Appointment information is unavailable.')}</Alert>}
    <Box sx={doctorSplit}>
      <DoctorPanel><Resource resource={collection}>{(records)=>{
        const term=search.trim().toLocaleLowerCase();
        const found=records.filter((row)=>(!term || [row.fullName,row.phone].some((value)=>String(value || '').toLocaleLowerCase().includes(term))) &&
          (!filter || Boolean(timeline.get(row.id)?.next)===(filter==='upcoming')));
        const current=Math.min(page,Math.max(1,Math.ceil(found.length/5)));
        const first=(current-1)*5;
        const rows=found.slice(first,first+5);
        return <Stack gap={1.55}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1.15}>
            <TextField type="search" size="small" placeholder={t('Search by name or phone…')} value={search} onChange={(event)=>{setSearch(event.target.value);setPage(1);}}
              sx={{flex:'1 1 210px',maxWidth:450}} slotProps={{htmlInput:{'aria-label':t('Search by name or phone…')},input:{startAdornment:<InputAdornment position="start"><SearchOutlined/></InputAdornment>}}}/>
            <Field field={{name:'upcoming',label:'Patients',emptyLabel:'All Patients',options:[['','All Patients'],['upcoming','With upcoming appointments'],['other','Without upcoming appointments']],
              disabled:appointments.loading || Boolean(appointments.error)}} value={filter} set={(value)=>{setFilter(value);setPage(1);}}/>
          </Stack>
          {rows.length ? <Box sx={doctorTable}><DataTable rows={rows} columns={columns} actions={(row)=><>
            <IconButton size="small" aria-pressed={selected===row.id} aria-label={t('View patient')+' · '+row.fullName} onClick={()=>setSelected(row.id)}><VisibilityOutlined fontSize="small"/></IconButton>
            <IconButton size="small" component={Link} aria-label={t('View All Appointments')+' · '+row.fullName} to={'/appointments?patientId='+row.id}><EventAvailableOutlined fontSize="small"/></IconButton>
          </>}/></Box> : <Alert severity="info">{t('No results')}</Alert>}
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={.7}>
            <Typography variant="body2" color="text.secondary">{t('Showing')} {rows.length ? first+1 : 0}–{first+rows.length} {t('of')} {found.length}</Typography>
            <Pagination color="primary" shape="rounded" count={Math.max(1,Math.ceil(found.length/5))} page={current} onChange={(_,next)=>setPage(next)}/>
          </Stack>
        </Stack>;
      }}</Resource></DoctorPanel>
      <DoctorPanel title={selected ? undefined : 'Patient Details'} icon={PersonOutline} sx={{alignSelf:'start'}}>
        {selected ? <Resource resource={patient}>{(row)=><Stack gap={1.3}>
          <Stack direction="row" alignItems="center" gap={1.25} sx={{p:1.35,bgcolor:'action.hover',borderRadius:2}}>
            <DoctorIcon icon={PersonOutline} round size={54}/>
            <Box><Typography component="h2" variant="h6">{row.fullName}</Typography><Typography variant="caption">{t('Patient ID')} · {row.id}</Typography></Box>
          </Stack>
          {[
            [PhoneOutlined,row.phone],[MailOutline,row.email],[PlaceOutlined,row.address],
          ].filter(([,value])=>value).map(([Icon,value])=><Stack key={value} direction="row" alignItems="center" gap={1}><Icon fontSize="small"/><Typography variant="body2" sx={{overflowWrap:'anywhere'}}>{value}</Typography></Stack>)}
          <Typography component="h3" fontWeight={800}>{t('Appointments')}</Typography>
          {timeline.get(row.id)?.all?.slice().reverse().slice(0,4).map((visit)=><Stack key={visit.id} direction="row" justifyContent="space-between" alignItems="center" gap={.7}>
            <Button size="small" component={Link} to={'/appointments?view='+visit.id}>{displayTime(visit.startAt,language)}</Button>
            <DoctorStatus value={visit.status} upcoming={doctorUpcoming(visit)} ended={Date.parse(visit.endAt)<=Date.now()}/>
          </Stack>)}
          <Button variant="contained" component={Link} to={'/appointments?patientId='+row.id} startIcon={<CalendarTodayOutlined/>}>{t('View All Appointments')}</Button>
        </Stack>}</Resource> : <Typography color="text.secondary" variant="body2">{t('Select a patient to view their details.')}</Typography>}
      </DoctorPanel>
    </Box>
  </Stack>;
}
