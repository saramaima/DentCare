import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import CancelOutlined from '@mui/icons-material/CancelOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import BoltOutlined from '@mui/icons-material/BoltOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined';
import ArrowForward from '@mui/icons-material/ArrowForward';
import { Link } from 'react-router-dom';
import { DataTable, Resource } from '../../components/Common.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useChoices } from '../../hooks/useResource.js';
import { displayTime } from '../../i18n/format.js';
import { isUpcoming, PatientBlock, PatientBook, PatientIcon, PatientMetrics, PatientStatus, VisitDate, patientCard, visitService } from './PatientUI.jsx';

export function PatientDashboard() {
  const {user,t,preferences}=useApp();
  const rows=useChoices('/appointments');
  const language=preferences.language;
  const columns=[
    {key:'service',label:'Service',render:(row)=><Stack direction="row" alignItems="center" gap={1}><PatientIcon/>{visitService(row,language)}</Stack>},
    {key:'doctorName',label:'Doctor'},
    {key:'startAt',label:'Date & Time',render:(row)=>displayTime(row.startAt,language)},
    {key:'status',label:'Status',render:(row)=><PatientStatus value={row.status}/>},
  ];
  return <Stack gap={2.2}>
    <Box className="patient-hero">
      <Typography component="h1" variant="h4">{t('Welcome back')}, <Box component="span" sx={{color:'#087479'}}>{user.fullName?.trim().split(/\s+/)[0] || t('Patient')}</Box></Typography>
      <Typography sx={{maxWidth:480,mt:.7}}>{t('Manage your appointments, view your invoices, and take care of your dental health with DentCare.')}</Typography>
    </Box>
    <Resource resource={rows}>{(records)=>{
      const upcoming=records.filter(isUpcoming).sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt));
      const next=upcoming[0];
      const recent=[...records].sort((a,b)=>Date.parse(b.startAt)-Date.parse(a.startAt)).slice(0,3);
      return <>
        <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:'1.65fr 1fr'},gap:2}}>
          <PatientBlock title="Upcoming Appointment" icon={CalendarTodayOutlined}>
            {next ? <Paper variant="outlined" sx={{...patientCard,bgcolor:'action.hover',display:'flex',flexWrap:'wrap',alignItems:'center',gap:2}}>
              <PatientIcon large/><Stack gap={.45} sx={{flex:'1 1 140px'}}>
                <Typography fontWeight={800}>{visitService(next,language)}</Typography>
                <Typography variant="body2">{next.doctorName}</Typography>
                <VisitDate value={next.startAt}/><VisitDate value={next.startAt} time/>
              </Stack>
              <Stack gap={1} alignItems="flex-start"><PatientStatus value={next.status}/>
                <Button variant="outlined" size="small" component={Link} to={'/appointments?view='+next.id}>{t('View Details')}</Button></Stack>
            </Paper> : <Alert severity="info">{t('No upcoming appointments')}</Alert>}
          </PatientBlock>
          <PatientBlock title="Quick Actions" icon={BoltOutlined}>
            <Stack gap={1.5} sx={{'& .MuiButton-root':{minHeight:51,justifyContent:'flex-start',px:2.3}}}>
              <PatientBook label="Book an Appointment" fullWidth/>
              <Button component={Link} to="/invoices" variant="outlined" startIcon={<ReceiptLongOutlined/>} endIcon={<ArrowForward/>}>{t('View My Invoices')}</Button>
            </Stack>
          </PatientBlock>
        </Box>
        <Stack gap={1.1}>
          <Typography component="h2" variant="h6">{t('My appointments')}</Typography>
          <PatientMetrics items={[
            ['Total Appointments',records.length,CalendarTodayOutlined,'mint'],
            ['Completed',records.filter((row)=>row.status==='COMPLETED').length,CheckCircleOutline,'mint'],
            ['Upcoming',upcoming.length,ScheduleOutlined],
            ['Canceled',records.filter((row)=>row.status==='CANCELLED').length,CancelOutlined,'red'],
          ]}/>
        </Stack>
        <PatientBlock title="Recent Appointments" icon={HistoryOutlined} action={<Button size="small" component={Link} to="/appointments" endIcon={<ArrowForward/>}>{t('View All Appointments')}</Button>}>
          {recent.length ? <DataTable rows={recent} columns={columns} actions={(row)=><Button size="small" component={Link} to={'/appointments?view='+row.id}>{t('View')}</Button>}/>
            : <Alert severity="info">{t('No results')}</Alert>}
        </PatientBlock>
      </>;
    }}</Resource>
  </Stack>;
}
