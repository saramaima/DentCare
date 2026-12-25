import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined';
import { Link } from 'react-router-dom';
import { ToothIcon } from '../../components/Brand.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { clinicTimeZone, displayTime } from '../../i18n/format.js';
import './patient.css';

export const patientCard = {borderRadius:2.7,boxShadow:'0 6px 15px #12384b0b',p:{xs:1.6,md:2.4}};
export const patientGrid = {display:'grid',gridTemplateColumns:{xs:'1fr',sm:'repeat(2,minmax(0,1fr))',xl:'repeat(3,minmax(0,1fr))'},gap:2};
export function PatientIcon({icon:Icon=ToothIcon,large=false}) {
  return <Box className="patient-icon" sx={{width:large ? {xs:57,md:76} : 43,height:large ? {xs:57,md:76} : 43}}>
    <Icon sx={{fontSize:large ? {xs:34,md:45} : 24}}/>
  </Box>;
}
export function PatientHeader({icon,title,description,action,hero=false}) {
  const {t}=useApp();
  return <Stack className={hero ? 'patient-hero' : 'patient-heading'} direction={{xs:'column',sm:'row'}} alignItems={{sm:'center'}} justifyContent="space-between" gap={1.4}>
    <Stack direction="row" alignItems="center" gap={1.9}><PatientIcon icon={icon} large/>
      <Box><Typography component="h1" variant="h4">{t(title)}</Typography>
        <Typography color="text.secondary" sx={{mt:.35}}>{t(description)}</Typography></Box>
    </Stack>
    {action}
  </Stack>;
}
export function PatientBlock({icon:Icon,title,action,children,sx}) {
  const {t}=useApp();
  return <Paper variant="outlined" sx={{...patientCard,...sx}}>
    <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} mb={1.7}>
      <Stack direction="row" alignItems="center" gap={1.1}><Icon color="primary"/><Typography component="h2" variant="h6">{t(title)}</Typography></Stack>{action}
    </Stack>
    {children}
  </Paper>;
}
export function PatientMetrics({items}) {
  const {t}=useApp();
  return <Box sx={{display:'grid',gridTemplateColumns:{xs:'repeat(2,minmax(0,1fr))',md:'repeat(4,minmax(0,1fr))'},gap:1.5}}>
    {items.map(([label,value,Icon,tone])=><Paper variant="outlined" key={label} className={'patient-metric '+(tone || '')}>
      <PatientIcon icon={Icon}/><Box><Typography variant="body2" fontWeight={700}>{t(label)}</Typography><Typography component="strong" fontSize={{xs:'1.25rem',md:'1.65rem'}}>{value}</Typography></Box>
    </Paper>)}
  </Box>;
}
export function PatientBook({doctorId,serviceId,label='Book Appointment',fullWidth=false}) {
  const {t,online}=useApp();
  const query=new URLSearchParams({book:'1'});
  if (doctorId != null) query.set('doctorId',doctorId);
  if (serviceId != null) query.set('serviceId',serviceId);
  return <Button component={online ? Link : 'button'} to={online ? '/appointments?'+query : undefined} disabled={!online} fullWidth={fullWidth}
    variant="contained" startIcon={<CalendarTodayOutlined/>}>{t(label)}</Button>;
}
const tones={CONFIRMED:'green',COMPLETED:'blue',CANCELLED:'red',NO_SHOW:'red',IN_PROGRESS:'amber',PAID:'green',UNPAID:'amber'};
const labels={CONFIRMED:'Confirmed',COMPLETED:'Completed',CANCELLED:'Canceled',NO_SHOW:'No show',IN_PROGRESS:'In Progress',PAID:'Paid',UNPAID:'Pending'};
export function PatientStatus({value,scheduled=false}) {
  const {t}=useApp();
  return <Box component="span" className={'patient-status '+(tones[value] || '')}>{t(scheduled && value === 'CONFIRMED' ? 'Scheduled' : labels[value] || value || '—')}</Box>;
}
export function patientDate(value,language,weekday=false) {
  if (!value) return '—';
  const date=new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value+'T12:00:00Z' : value);
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat(language,{timeZone:clinicTimeZone,day:'numeric',month:'short',year:'numeric',...(weekday && {weekday:'short'})}).format(date);
}
export function VisitDate({value,time=false,weekday=true}) {
  const {preferences}=useApp();
  const Icon=time ? ScheduleOutlined : CalendarTodayOutlined;
  return <Stack direction="row" gap={.75} alignItems="center"><Icon sx={{fontSize:18}}/>
    <Typography variant="body2">{time ? displayTime(value,preferences.language,false) : patientDate(value,preferences.language,weekday)}</Typography></Stack>;
}
export function visitService(row,language) {
  return (language === 'ar' ? row.serviceNameAr || row.serviceNameEn : row.serviceNameEn || row.serviceNameAr) || row.serviceName || '—';
}
export function isUpcoming(row) {
  return row.status === 'IN_PROGRESS' || row.status === 'CONFIRMED' && Date.parse(row.startAt) > Date.now();
}
export function patientPrice(amount,language,currency) {
  if (amount == null || amount === '') return '—';
  if (!Number.isFinite(Number(amount))) return '—';
  return new Intl.NumberFormat(language,{minimumFractionDigits:2,maximumFractionDigits:2,
    ...(/^[A-Z]{3}$/.test(currency || '') && {style:'currency',currency})}).format(Number(amount));
}
