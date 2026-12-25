import { useState } from 'react';
import { Alert, Box, IconButton, InputAdornment, Pagination, Stack, TextField, Typography } from '@mui/material';
import LayersOutlined from '@mui/icons-material/LayersOutlined';
import EventAvailableOutlined from '@mui/icons-material/EventAvailableOutlined';
import CancelOutlined from '@mui/icons-material/CancelOutlined';
import SearchOutlined from '@mui/icons-material/SearchOutlined';
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined';
import SellOutlined from '@mui/icons-material/SellOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import { DataTable, Field, Modal, Resource } from '../../components/Common.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useChoices, useResource } from '../../hooks/useResource.js';
import { money, serviceName } from '../../i18n/format.js';
import { DoctorHeading, DoctorIcon, DoctorMetrics, DoctorPanel, doctorTable } from './DoctorUI.jsx';

export function DoctorServices({initialSearch=''}) {
  const {t,preferences}=useApp();
  const language=preferences.language;
  const [query,setQuery]=useState(initialSearch);
  const [status,setStatus]=useState('');
  const [sort,setSort]=useState('name');
  const [page,setPage]=useState(1);
  const [selected,setSelected]=useState(null);
  const services=useChoices('/services');
  const service=useResource(selected ? '/services/'+selected : null);
  const title=(row)=>serviceName(row,language) || row.nameEn || row.nameAr || '—';
  const price=(row)=>money(row.price,language)+(row.currency ? ' '+row.currency : '');
  const availability=(row)=><Box component="span" className={'doctor-status '+(row.isActive===false ? 'red' : 'green')}>
    {t(row.isActive===false ? 'Unavailable' : 'Available')}
  </Box>;
  return <Stack gap={2}>
    <DoctorHeading title="Services" description="View dental services, availability, and prices." hero/>
    <Resource resource={services}>{(all)=>{
      const available=all.filter((row)=>row.isActive!==false).length;
      const term=query.trim().toLocaleLowerCase();
      const matches=all.filter((row)=>(!term || [row.nameEn,row.nameAr,row.description].some((value)=>String(value || '').toLocaleLowerCase().includes(term))) &&
        (!status || (row.isActive!==false)===(status==='available')))
        .sort((a,b)=>sort==='name' ? title(a).localeCompare(title(b),language) : Number(a[sort])-Number(b[sort]));
      const current=Math.min(page,Math.max(1,Math.ceil(matches.length/6)));
      const first=(current-1)*6;
      const rows=matches.slice(first,first+6);
      const columns=[
        {key:'position',label:'#',render:(row)=>first+rows.indexOf(row)+1},
        {key:'service',label:'Service Name',render:(row)=><Stack direction="row" alignItems="center" gap={1}><DoctorIcon size={37}/><strong>{title(row)}</strong></Stack>},
        {key:'duration',label:'Duration',render:(row)=><Stack direction="row" alignItems="center" gap={.8}><ScheduleOutlined fontSize="small"/>{row.durationMinutes} {t('minutes')}</Stack>},
        {key:'price',label:'Price',render:(row)=><Stack direction="row" alignItems="center" gap={.8}><SellOutlined fontSize="small"/><strong>{price(row)}</strong></Stack>},
        {key:'availability',label:'Availability',render:availability},
      ];
      return <>
        <DoctorMetrics items={[
          ['Total services',all.length,LayersOutlined,'teal'],['Available services',available,EventAvailableOutlined],
          ['Unavailable services',all.length-available,CancelOutlined,'rose'],
        ]}/>
        <DoctorPanel><Stack gap={1.7}>
          <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1.35}>
            <TextField size="small" type="search" sx={{flex:'1 1 245px'}} value={query} placeholder={t('Search for a service…')}
              onChange={(event)=>{setQuery(event.target.value);setPage(1);}} slotProps={{htmlInput:{'aria-label':t('Search for a service…')},
                input:{startAdornment:<InputAdornment position="start"><SearchOutlined/></InputAdornment>}}}/>
            <Field field={{name:'status',label:'Status',emptyLabel:'All',options:[['','All'],['available','Available'],['unavailable','Unavailable']]}}
              value={status} set={(value)=>{setStatus(value);setPage(1);}}/>
            <Field field={{name:'sort',label:'Sort by',options:[['name','Service Name'],['durationMinutes','Duration'],['price','Price']]}}
              value={sort} set={(value)=>{setSort(value);setPage(1);}}/>
          </Stack>
          {rows.length ? <Box sx={doctorTable}><DataTable rows={rows} columns={columns} actions={(row)=>
            <IconButton size="small" aria-label={t('View Details')+' · '+title(row)} onClick={()=>setSelected(row.id)}><VisibilityOutlined fontSize="small"/></IconButton>}/></Box> :
            <Alert severity="info">{t('No results')}</Alert>}
          {matches.length>6 && <Pagination shape="rounded" color="primary" count={Math.ceil(matches.length/6)} page={current} onChange={(_,value)=>setPage(value)}/>}
        </Stack></DoctorPanel>
      </>;
    }}</Resource>
    {selected && <Modal title="Service Details" close={()=>setSelected(null)}><Resource resource={service}>{(row)=>
      <Stack gap={1.2}><Typography variant="h6">{title(row)}</Typography><Typography>{row.description || '—'}</Typography>
        <Typography>{t('Duration')} · {row.durationMinutes} {t('minutes')}</Typography><Typography>{t('Price')} · {price(row)}</Typography><Box>{availability(row)}</Box>
      </Stack>}</Resource></Modal>}
  </Stack>;
}
