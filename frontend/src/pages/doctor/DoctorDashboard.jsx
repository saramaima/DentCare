import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import EventAvailableOutlined from '@mui/icons-material/EventAvailableOutlined';
import PeopleOutline from '@mui/icons-material/PeopleOutline';
import TimelineOutlined from '@mui/icons-material/TimelineOutlined';
import ArrowForward from '@mui/icons-material/ArrowForward';
import PersonOutline from '@mui/icons-material/PersonOutline';
import { Link } from 'react-router-dom';
import { ToothIcon } from '../../components/Brand.jsx';
import { DataTable, Resource } from '../../components/Common.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useChoices, useResource } from '../../hooks/useResource.js';
import { clinicDate, displayTime } from '../../i18n/format.js';
import { compareVisit, doctorDate, DoctorHeading, DoctorIcon, DoctorMetrics, DoctorPanel, doctorService, doctorSplit, DoctorStatus, doctorTable, doctorToday, doctorUpcoming } from './DoctorUI.jsx';

const chartStates=[['COMPLETED','Completed','#3ba276'],['IN_PROGRESS','In Progress','#287bd5'],['CONFIRMED','Scheduled','#89cdef'],['CANCELLED','Cancelled','#e69192'],['NO_SHOW','No show','#e0b467']];
function Overview({rows}) {
  const {t}=useApp();
  const entries=chartStates.map(([status,label,color])=>[label,color,rows.filter((row)=>row.status===status).length]).filter((entry,index)=>index<3 || entry[2]);
  let angle=0;
  const stops=entries.filter((entry)=>entry[2]).map(([,color,count])=>{
    const start=angle;
    angle+=count/rows.length*100;
    return color+' '+start+'% '+Math.min(100,angle)+'%';
  });
  return <Stack direction={{xs:'column',sm:'row'}} gap={2.2} alignItems="center">
    <Box aria-hidden="true" sx={{mx:'auto',width:143,height:143,borderRadius:'50%',display:'grid',placeItems:'center',
      background:stops.length ? 'conic-gradient('+stops.join(',')+')' : 'conic-gradient(#d8edf1 0% 100%)'}}>
      <Stack sx={{width:108,height:108,bgcolor:'background.paper',borderRadius:'50%',alignItems:'center',justifyContent:'center'}}>
        <Typography fontSize="1.65rem" fontWeight={850}>{rows.length}</Typography><Typography variant="caption">{t('Today')}</Typography>
      </Stack>
    </Box>
    <Stack gap={1.15} flex={1} width="100%">{entries.map(([label,color,count])=><Stack key={label} direction="row" alignItems="center" gap={.75}>
      <Box aria-hidden="true" sx={{width:9,height:9,bgcolor:color,borderRadius:'50%',flexShrink:0}}/>
      <Typography variant="body2" flex={1}>{t(label)}</Typography><Typography variant="body2" fontWeight={750}>{count}</Typography>
    </Stack>)}</Stack>
  </Stack>;
}
export function DoctorDashboard() {
  const {t,user,preferences}=useApp();
  const visits=useChoices('/appointments');
  const patients=useResource('/patients',{page:1,limit:1});
  const services=useResource('/services',{page:1,limit:1});
  const activity=useResource('/notifications',{page:1,limit:4});
  const language=preferences.language;
  const today=clinicDate();
  const labelDate=doctorDate(today,language,true);
  const columns=[
    {key:'startAt',label:'Time',render:(row)=>displayTime(row.startAt,language,false)},
    {key:'patientName',label:'Patient'},
    {key:'service',label:'Service',render:(row)=>doctorService(row,language)},
    {key:'status',label:'Status',render:(row)=><DoctorStatus value={row.status}/>},
  ];
  return <Stack gap={2.05}>
    <DoctorHeading title="Dashboard" titleText={t('Welcome')+', '+user.fullName} description="Here is your clinic overview for today."
      action={<Button variant="outlined" component={Link} to={'/appointments?date='+today} startIcon={<CalendarTodayOutlined/>}>{labelDate}</Button>}/>
    <Resource resource={visits}>{(rows)=>{
      const daily=doctorToday(rows,today).sort(compareVisit);
      const upcoming=rows.filter(doctorUpcoming).sort(compareVisit);
      const next=upcoming[0];
      return <>
        <DoctorMetrics items={[
          ["Today's Appointments",daily.length,CalendarTodayOutlined,'teal','/appointments?date='+today],
          ['Total Patients',patients.meta?.total ?? patients.data?.length ?? '—',PeopleOutline,'','/patients'],
          ['Services',services.meta?.total ?? services.data?.length ?? '—',ToothIcon,'','/services'],
          ['Upcoming Appointments',upcoming.length,EventAvailableOutlined,'green','/appointments?status=upcoming'],
        ]}/>
        <Box sx={doctorSplit}>
          <Stack gap={2}>
            <DoctorPanel title="Today's Appointments" icon={CalendarTodayOutlined} action={<Button component={Link} to={'/appointments?date='+today} size="small">{t('View All')}</Button>}>
              {daily.length ? <Box sx={doctorTable}><DataTable rows={daily.slice(0,5)} columns={columns}/></Box> : <Alert severity="info">{t('No appointments today')}</Alert>}
            </DoctorPanel>
            <DoctorPanel title="Next Appointment" icon={CalendarTodayOutlined}>
              {next ? <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1.4} sx={{p:1.25,bgcolor:'action.selected',borderRadius:2}}>
                <DoctorIcon icon={PersonOutline} round/>
                <Box flex={1}><Typography fontWeight={800}>{next.patientName}</Typography><Typography variant="body2">{doctorService(next,language)}</Typography></Box>
                <Stack direction="row" alignItems="center" gap={.8}><CalendarTodayOutlined color="primary" fontSize="small"/><Box>
                  <Typography fontWeight={730}>{displayTime(next.startAt,language,false)}</Typography>
                  <Typography variant="caption">{doctorDate(next.startAt,language)}</Typography>
                </Box></Stack>
                <Button variant="contained" component={Link} to={'/appointments?view='+next.id} endIcon={<ArrowForward/>}>{t('View Details')}</Button>
              </Stack> : <Alert severity="info">{t('No upcoming appointments')}</Alert>}
            </DoctorPanel>
          </Stack>
          <Stack gap={2}>
            <DoctorPanel title="Appointments Overview" icon={EventAvailableOutlined}><Overview rows={daily}/></DoctorPanel>
            <DoctorPanel title="Recent Activity" icon={TimelineOutlined}>
              <Resource resource={activity}>{(notes)=>notes.length ? <Stack gap={1}>{notes.map((item)=><Stack direction="row" key={item.id} gap={1} alignItems="start" sx={{py:.75,borderBottom:1,borderColor:'divider'}}>
                <Box aria-hidden="true" sx={{width:8,height:8,borderRadius:'50%',bgcolor:'primary.main',mt:.65,flexShrink:0}}/>
                <Box flex={1}><Typography variant="body2" fontWeight={750}>{t(item.title)}</Typography><Typography variant="caption" color="text.secondary">{t(item.message)}</Typography></Box>
                <Typography variant="caption">{displayTime(item.createdAt,language,false)}</Typography>
              </Stack>)}</Stack> : <Alert severity="info">{t('No notifications')}</Alert>}</Resource>
            </DoctorPanel>
          </Stack>
        </Box>
      </>;
    }}</Resource>
  </Stack>;
}
