import { useState } from 'react';
import { Alert, Avatar, Box, Button, Chip, Divider, InputAdornment, Paper, Stack, TextField, Typography } from '@mui/material';
import SearchOutlined from '@mui/icons-material/SearchOutlined';
import PersonOutline from '@mui/icons-material/PersonOutline';
import Star from '@mui/icons-material/Star';
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import PaidOutlined from '@mui/icons-material/PaidOutlined';
import { Link } from 'react-router-dom';
import { Field, Resource } from '../../components/Common.jsx';
import { portalIcons } from '../../components/PortalIcons.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useChoices } from '../../hooks/useResource.js';
import { clinicDate, serviceName } from '../../i18n/format.js';
import { PatientBook, PatientHeader, PatientIcon, patientCard, patientGrid, patientPrice } from './PatientUI.jsx';

const mockPhotos={1:'/admin/doctor-1.webp',2:'/admin/doctor-2.webp',3:'/admin/doctor-3.webp',4:'/admin/doctor-4.webp'};
export function patientDoctorPhoto(id,photo) {
  return photo || (__DENTCARE_MOCK__ ? mockPhotos[id] : undefined);
}
const categories=['General Dentistry','Preventive Care','Restorative','Cosmetic','Orthodontics','Oral Surgery'];
const mockCategories={1:'General Dentistry',2:'Preventive Care',3:'General Dentistry',4:'Restorative',5:'Restorative',6:'Oral Surgery',7:'Orthodontics'};
const dateOffset=(days)=>clinicDate(Date.now()+days*86400000);
function availability(row) {
  const date=row.nextAvailableDate;
  if (!date || date<clinicDate()) return '';
  if (date===clinicDate()) return 'Available Today';
  if (date===dateOffset(1)) return 'Available Tomorrow';
  return date<=dateOffset(7) ? 'Available This Week' : '';
}
export function PatientCatalog({kind,search}) {
  const {t,preferences}=useApp();
  const doctors=kind==='doctors';
  const language=preferences.language;
  const [term,setTerm]=useState(search || '');
  const [facet,setFacet]=useState('');
  const [sort,setSort]=useState('');
  const resource=useChoices('/'+kind);
  const name=(row)=>doctors ? row.fullName : serviceName(row,language) || row.nameEn || row.nameAr;
  const group=(row)=>doctors ? row.specialization : row.category || (__DENTCARE_MOCK__ ? mockCategories[row.id] : undefined);
  return <Stack gap={2.25}>
    <PatientHeader title={doctors ? 'Doctors' : 'Services'} icon={portalIcons[kind]} hero description={doctors ?
      'Meet our qualified dentists and book your appointment easily.' :
      'Explore our dental services, prices, and estimated duration, and book your appointment easily.'}/>
    <Resource resource={resource}>{(all)=>{
      const groups=[...new Set(all.map(group).filter(Boolean))];
      const available=all.filter((row)=>row.isActive !== false);
      const filtered=available.filter((row)=>(!facet || group(row)===facet) &&
        [name(row),row.nameEn,row.nameAr].some((value)=>String(value || '').toLocaleLowerCase().includes(term.trim().toLocaleLowerCase())));
      const rows=sort ? [...filtered].sort((a,b)=>sort==='name' ? name(a).localeCompare(name(b),language) : Number(a[sort])-Number(b[sort])) : filtered;
      return <>
        {doctors ? <Stack direction="row" alignItems="center" gap={2} flexWrap="wrap">
          <TextField size="small" type="search" placeholder={t('Search by doctor name…')} value={term} onChange={(e)=>setTerm(e.target.value)} sx={{flex:'1 1 240px',maxWidth:475}}
            slotProps={{htmlInput:{'aria-label':t('Search by doctor name…')},input:{startAdornment:<InputAdornment position="start"><SearchOutlined/></InputAdornment>}}}/>
          <Field field={{name:'specialty',label:'Specialty',emptyLabel:'All Specialties',sx:{width:{xs:'100%',sm:280}},options:[['','All Specialties'],...groups.sort().map((item)=>[item,item])]}}
            value={facet} set={setFacet}/>
        </Stack> : <>
          <Stack direction="row" flexWrap="wrap" gap={1.05}>
            {['',...new Set([...(__DENTCARE_MOCK__ ? categories : []),...groups])].map((item)=><Button key={item} size="small" sx={{minHeight:43,px:1.7,'& .patient-icon':{width:24,height:24,bgcolor:'transparent',color:'inherit'},'& .patient-icon svg':{fontSize:20}}}
              startIcon={<PatientIcon/>} variant={facet===item ? 'contained' : 'outlined'} aria-pressed={facet===item} onClick={()=>setFacet(item)}>{t(item || 'All Services')}</Button>)}
          </Stack>
          <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} flexWrap="wrap">
            <Typography component="h2" variant="h6">{t(facet || 'All Services')}</Typography>
            {term && <Chip label={term} onDelete={()=>setTerm('')}/>}
            <Field field={{name:'sort',label:'Sort',options:[['','Default order'],['name','Name'],['price','Price'],['durationMinutes','Duration']],emptyLabel:'Default order'}} value={sort} set={setSort}/>
          </Stack>
        </>}
        {rows.length ? <Box sx={patientGrid}>{rows.map((row)=><Paper key={row.id} variant="outlined" sx={{...patientCard,p:{xs:1.5,md:1.65},display:'flex',flexDirection:'column',gap:1.35}}>
          <Stack direction="row" gap={1.35} alignItems={doctors ? 'stretch' : 'flex-start'} sx={{flex:1}}>
            {doctors ? <Avatar variant="rounded" src={patientDoctorPhoto(row.id,row.avatarUrl)} sx={{width:{xs:79,md:'35%'},height:{xs:116,md:139},borderRadius:2.6,bgcolor:'primary.light',color:'primary.dark',fontSize:'2rem'}}>
              {row.fullName?.replace(/^Dr\.\s*/i,'').split(/\s+/).slice(0,2).map((part)=>part[0]).join('')}
            </Avatar> : <PatientIcon large/>}
            <Stack minWidth={0} gap={.65} py={.4} justifyContent="center">
              <Typography component="h2" variant="h6" sx={{lineHeight:1.17,overflowWrap:'anywhere'}}>{name(row)}</Typography>
              {doctors ? <>
                <Typography variant="body2">{row.specialization}</Typography>
                {row.rating != null && <Stack direction="row" alignItems="center" gap={.55}><Star sx={{color:'#f0ad22',fontSize:20}}/>
                  <Typography variant="body2"><strong>{row.rating}</strong>{row.reviewCount != null && ' · '+row.reviewCount+' '+t('reviews')}</Typography></Stack>}
                {availability(row) && <Stack direction="row" gap={.5} alignItems="center"><CalendarTodayOutlined color="primary" sx={{fontSize:17}}/>
                  <Box className="patient-status green">{t(availability(row))}</Box></Stack>}
              </> : <Typography variant="body2" color="text.secondary">{row.description || (row.id===1 && __DENTCARE_MOCK__ ? t('A complete checkup of your teeth and gums.') : row.id===2 && __DENTCARE_MOCK__ ? t('Removes plaque and tartar to keep teeth and gums healthy.') : '')}</Typography>}
            </Stack>
          </Stack>
          {!doctors && <Divider/>}
          <Stack direction="row" gap={.8} alignItems="center" flexWrap="wrap" justifyContent="space-between">
            {doctors ? <Button component={Link} variant="outlined" size="small" to={'/doctors/'+row.id} startIcon={<PersonOutline/>}>{t('View Profile')}</Button> :
              <Stack direction="row" gap={.9} alignItems="center" flexWrap="wrap">
                <PaidOutlined color="primary" sx={{fontSize:18}}/><Typography variant="body2" fontWeight={800}>{patientPrice(row.price,language,row.currency || (__DENTCARE_MOCK__ ? 'USD' : ''))}</Typography>
                <ScheduleOutlined sx={{fontSize:17}}/><Typography variant="body2">{row.durationMinutes} {t('min')}</Typography>
              </Stack>}
            <PatientBook doctorId={doctors ? row.id : undefined} serviceId={doctors ? undefined : row.id}/>
          </Stack>
        </Paper>)}</Box> : <Alert severity="info">{t('No results')}</Alert>}
      </>;
    }}</Resource>
  </Stack>;
}
