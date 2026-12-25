import { useState } from 'react';
import { Alert, Avatar, Box, Button, IconButton, Menu, MenuItem, Paper, Stack, Typography } from '@mui/material';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import RestartAltOutlined from '@mui/icons-material/RestartAltOutlined';
import MoreHoriz from '@mui/icons-material/MoreHoriz';
import { Field, Resource } from '../../components/Common.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useChoices } from '../../hooks/useResource.js';
import { clinicDate } from '../../i18n/format.js';
import { appointmentActions } from '../../routes/permissions.js';
import { appointmentStatuses } from '../../components/formFields.js';
import { isUpcoming, PatientIcon, PatientStatus, VisitDate, patientCard, visitService } from './PatientUI.jsx';
import { patientDoctorPhoto } from './PatientCatalog.jsx';

const defaults={status:'',range:'',service:''};
const dateRanges=[['','All Dates'],['future','Upcoming'],['past','Past appointments'],['month','This Month']];
export function PatientAppointments({revision,onAction}) {
  const {t,preferences,user,online}=useApp();
  const [filters,setFilters]=useState(defaults);
  const [menu,setMenu]=useState(null);
  const appointments=useChoices('/appointments',{},revision);
  const today=clinicDate();
  const language=preferences.language;
  const set=(key,value)=>setFilters((old)=>({...old,[key]:value}));
  const field=(name,label,choices)=> <Field field={{name,label,options:choices,emptyLabel:choices[0][1],sx:{flex:'1 1 175px'}}}
    value={filters[name]} set={(value)=>set(name,value)}/>;
  const permitted=(row)=>online ? appointmentActions(user.role,row.status,row.startAt,row.endAt) : [];
  return <Stack gap={2.05}>
    {revision > 0 && <Alert severity="success">{t('Saved successfully')}</Alert>}
    <Resource resource={appointments}>{(records)=>{
      const services=[...new Map(records.map((row)=>[row.serviceId,visitService(row,language)]))];
      const rows=records.filter((row)=>(!filters.status || row.status===filters.status) && (!filters.service || row.serviceId===filters.service) &&
        (!filters.range || filters.range==='future' && isUpcoming(row) || filters.range==='past' && !isUpcoming(row) ||
          filters.range==='month' && clinicDate(row.startAt).slice(0,7)===today.slice(0,7)));
      const groups=[
        ['Upcoming Appointments',CalendarTodayOutlined,rows.filter(isUpcoming).sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt)),true],
        ['Past Appointments',HistoryOutlined,rows.filter((row)=>!isUpcoming(row)).sort((a,b)=>Date.parse(b.startAt)-Date.parse(a.startAt)),false],
      ];
      return <>
        <Paper variant="outlined" sx={patientCard}><Stack direction="row" alignItems="center" gap={1.7} flexWrap="wrap">
          {field('status','Status',[['','All Appointments'],...appointmentStatuses.map((status)=>[status,status])])}
          {field('range','Date Range',dateRanges)}
          {field('service','Service',[['','All Services'],...services])}
          <Button startIcon={<RestartAltOutlined/>} variant="outlined" onClick={()=>setFilters(defaults)}>{t('Reset filters')}</Button>
        </Stack></Paper>
        {groups.map(([label,Icon,items,upcoming])=><Stack key={label} gap={1.3}>
          <Stack direction="row" gap={1} alignItems="center"><Icon color="primary"/><Typography component="h2" variant="h6">{t(label)}</Typography>
            <Box className="patient-status">{items.length}</Box></Stack>
          {items.length ? <Paper variant="outlined" sx={{...patientCard,p:0,overflow:'hidden'}}>
            {items.map((row)=><Box key={row.id} sx={{display:'grid',gridTemplateColumns:{xs:'minmax(0,1fr) minmax(0,1fr)',lg:upcoming ? '1.15fr 1.2fr auto auto auto auto' : '1.6fr 1fr 1fr 1fr auto'},
              gap:{xs:1.15,md:1.65},alignItems:'center',p:{xs:1.45,md:1.75},'&:not(:last-child)':{borderBottom:'1px solid',borderColor:'divider'}}}>
              {upcoming && <Stack direction="row" alignItems="center" gap={1}>
                <Avatar variant="rounded" src={patientDoctorPhoto(row.doctorId,row.doctorAvatarUrl)} sx={{width:48,height:48}}>{row.doctorName?.slice(0,1)}</Avatar>
                <Typography variant="body2" fontWeight={750}>{row.doctorName}</Typography>
              </Stack>}
              <Stack direction="row" alignItems="center" gap={1}><PatientIcon/><Box>
                <Typography variant="body2" fontWeight={750}>{visitService(row,language)}</Typography>
                {!upcoming && <Typography variant="caption" color="text.secondary">{row.doctorName}</Typography>}
              </Box></Stack>
              <VisitDate value={row.startAt}/><VisitDate value={row.startAt} time/>
              <Box><PatientStatus value={row.status} scheduled={upcoming}/></Box>
              <Stack direction="row" flexWrap="wrap" alignItems="center" gap={.55}>
                {upcoming && permitted(row).map((mode)=><Button key={mode} size="small" variant="outlined" color={mode==='cancel' ? 'error' : 'primary'}
                  onClick={()=>onAction(mode,row)}>{t(mode==='cancel' ? 'Cancel' : 'Reschedule')}</Button>)}
                {upcoming ? <IconButton size="small" aria-label={t('More actions')} onClick={(event)=>setMenu({anchor:event.currentTarget,row})}><MoreHoriz/></IconButton> :
                  <Button size="small" variant="outlined" onClick={()=>onAction('view',row)}>{t('View Details')}</Button>}
              </Stack>
            </Box>)}
          </Paper> : <Alert severity="info">{t('No results')}</Alert>}
        </Stack>)}
      </>;
    }}</Resource>
    <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={()=>setMenu(null)}><MenuItem onClick={()=>{onAction('view',menu.row);setMenu(null);}}>{t('View Details')}</MenuItem></Menu>
  </Stack>;
}
