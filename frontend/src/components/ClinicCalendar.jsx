import {useState} from 'react';
import {Box, Button, IconButton, Paper, Stack, Typography} from '@mui/material';
import ChevronLeftOutlined from '@mui/icons-material/ChevronLeftOutlined';
import ChevronRightOutlined from '@mui/icons-material/ChevronRightOutlined';
import {useApp} from '../context/AppContext.jsx';
import {clinicDate} from '../i18n/format.js';

const makeDate = (year,month,day) => new Date(Date.UTC(year,month,day));
export function ClinicCalendar({selected,onSelect}) {
  const {t,preferences} = useApp();
  const today = clinicDate();
  const [month,setMonth] = useState(() => new Date((/^\d{4}-\d{2}-\d{2}$/.test(selected) ? selected : today)+'T00:00:00Z'));
  const year = month.getUTCFullYear(), monthIndex = month.getUTCMonth();
  const firstDay = makeDate(year,monthIndex,1).getUTCDay();
  const count = makeDate(year,monthIndex+1,0).getUTCDate();
  const locale = preferences.language;
  const monthFormat = new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'});
  const weekdayFormat = new Intl.DateTimeFormat(locale,{weekday:'short',timeZone:'UTC'});
  const dayFormat = new Intl.DateTimeFormat(locale,{dateStyle:'full',timeZone:'UTC'});
  const marks = Array.from({length:7},(_,index) => weekdayFormat.format(makeDate(2024,0,7+index)));
  return <Paper variant="outlined" sx={{p:1.35}}>
    <Stack direction="row" alignItems="center" justifyContent="space-between" gap={.5} sx={{mb:.9}}>
      <IconButton size="small" aria-label={t('Previous month')} onClick={() => setMonth(makeDate(year,monthIndex-1,1))}><ChevronLeftOutlined/></IconButton>
      <Typography variant="body2" fontWeight={780}>{monthFormat.format(month)}</Typography>
      <IconButton size="small" aria-label={t('Next month')} onClick={() => setMonth(makeDate(year,monthIndex+1,1))}><ChevronRightOutlined/></IconButton>
    </Stack>
    <Box sx={{display:'grid',gridTemplateColumns:'repeat(7,minmax(0,1fr))',gap:.22,textAlign:'center'}}>
      {marks.map((day,index) => <Typography key={index} variant="caption" color="text.secondary">{day}</Typography>)}
      {Array.from({length:firstDay},(_,index) => <Box key={'empty'+index}/>)}
      {Array.from({length:count},(_,index) => {
        const date = makeDate(year,monthIndex,index+1), value = date.toISOString().slice(0,10);
        return <Button key={value} size="small" variant={value === selected ? 'contained' : 'text'} aria-label={dayFormat.format(date)}
          aria-current={value === today ? 'date' : undefined} aria-pressed={value === selected} onClick={() => onSelect(value === selected ? '' : value)}
          sx={{minWidth:0,minHeight:32,p:.2,borderRadius:12,...(!selected && value === today && {bgcolor:'primary.light',color:'primary.dark'})}}>{new Intl.NumberFormat(locale).format(index+1)}</Button>;
      })}
    </Box>
  </Paper>;
}
