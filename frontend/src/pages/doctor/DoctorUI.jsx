import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import ChevronRight from '@mui/icons-material/ChevronRight';
import { ToothIcon } from '../../components/Brand.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { clinicDate, clinicTimeZone } from '../../i18n/format.js';
import './doctor.css';

export const doctorSurface={p:{xs:1.5,md:2.25},borderRadius:2.4,boxShadow:'0 5px 14px rgba(21,67,84,.07)'};
export const doctorSplit={display:'grid',gridTemplateColumns:{xs:'minmax(0,1fr)',lg:'minmax(0,1.9fr) minmax(0,1fr)'},gap:2};
export const doctorTable={'& th':{py:1.25},'& td':{py:1.15},'& tr:has([aria-pressed="true"])':{bgcolor:'action.selected'}};

export function DoctorIcon({icon:Icon=ToothIcon,size=46,round=false}) {
  return <Box className="doctor-icon" sx={{width:size,height:size,borderRadius:round ? '50%' : '20%'}}><Icon sx={{fontSize:Math.round(size*.55)}}/></Box>;
}
export function DoctorHeading({title,description,icon,action,hero=false,titleText}) {
  const {t}=useApp();
  return <Stack className={hero ? 'doctor-hero' : undefined} direction={{xs:'column',sm:'row'}} gap={1.5} alignItems={{sm:'center'}} justifyContent="space-between" sx={{py:.35}}>
    <Stack direction="row" gap={1.75} alignItems="center">
      <DoctorIcon icon={icon} size={64}/>
      <Box><Typography component="h1" variant="h4">{titleText ?? t(title)}</Typography>
        <Typography color="text.secondary" sx={{mt:.35}}>{t(description)}</Typography></Box>
    </Stack>{action}
  </Stack>;
}
export function DoctorPanel({title,icon:Icon,action,children,sx}) {
  const {t}=useApp();
  return <Paper variant="outlined" sx={{...doctorSurface,...sx}}>
    {title && <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} mb={1.55}>
      <Stack direction="row" alignItems="center" gap={1.25}>{Icon && <Icon color="primary" sx={{fontSize:28}}/>}
        <Typography component="h2" variant="h6">{t(title)}</Typography></Stack>
      {action}
    </Stack>}
    {children}
  </Paper>;
}
export function DoctorMetrics({items}) {
  const {t}=useApp();
  return <Box sx={{display:'grid',gridTemplateColumns:{xs:'repeat(2,minmax(0,1fr))',lg:'repeat('+items.length+',minmax(0,1fr))'},gap:1.55}}>
    {items.map(([label,count,Icon,tone,to])=>{
      const body=<><DoctorIcon icon={Icon} size={53}/><Box sx={{flex:1,minWidth:0}}>
        <Typography variant="body2" fontWeight={720}>{t(label)}</Typography><Typography component="strong" fontSize="1.6rem" fontWeight={850}>{count}</Typography>
      </Box>{to && <ChevronRight fontSize="small"/>}</>;
      return <Paper key={label} variant="outlined" className={'doctor-metric '+(tone || '')}>
        {to ? <Button component={Link} to={to} color="inherit" sx={{textAlign:'start',width:'100%',justifyContent:'start'}}>{body}</Button> : <Stack direction="row" gap={1.25} alignItems="center">{body}</Stack>}
      </Paper>;
    })}
  </Box>;
}
export const doctorStates = {
  CONFIRMED:['Scheduled','blue'], IN_PROGRESS:['In Progress','blue'], COMPLETED:['Completed','green'],
  CANCELLED:['Cancelled','red'], NO_SHOW:['No show','amber'],
};
export function DoctorStatus({value,upcoming=false,ended=false}) {
  const {t}=useApp();
  const [label,tone]=doctorStates[value] || [value || '—',''];
  return <Box component="span" className={'doctor-status '+tone}>{t(value==='CONFIRMED' && ended ? 'Awaiting update' : upcoming && value==='CONFIRMED' ? 'Upcoming' : label)}</Box>;
}
export function doctorDate(value,language,full=false) {
  if (!value) return '—';
  const date=new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value+'T12:00:00Z' : value);
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat(language,{timeZone:clinicTimeZone,day:'numeric',month:'short',year:'numeric',...(full && {weekday:'short'})}).format(date);
}
export const doctorService=(row,language)=>(language==='ar' ? row.serviceNameAr || row.serviceNameEn : row.serviceNameEn || row.serviceNameAr) || '—';
export const doctorUpcoming=(row)=>row.status==='CONFIRMED' && Date.parse(row.startAt)>Date.now();
export const doctorToday=(rows,day=clinicDate())=>rows.filter((row)=>row.startAt && clinicDate(row.startAt)===day);
export const compareVisit=(a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt);
export function doctorAvatar(user) {
  return user.avatarUrl || (__DENTCARE_MOCK__ && user.doctorId>=1 && user.doctorId<=4 ? '/admin/doctor-'+user.doctorId+'.webp' : undefined);
}
