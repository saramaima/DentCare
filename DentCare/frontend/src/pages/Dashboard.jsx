import { useState } from 'react';
import { Box, Button, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { DataTable, Field, Page, Resource } from '../components/Common.jsx';
import { dates } from '../components/formFields.js';
import { useApp } from '../context/AppContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { displayTime, money } from '../i18n/format.js';

const metricNames = { appointments:'Appointments', patients:'Patients', doctors:'Doctors', paidRevenue:'Paid revenue',
  assignedAppointments:'Assigned appointments', completedAppointments:'Completed appointments',
  upcomingCount:'Upcoming appointments', completedCount:'Completed appointments', unpaidBalance:'Unpaid balance' };

export function Dashboard() {
  const { user,t,preferences } = useApp();
  const [query, setQuery] = useState({});
  const resource = useResource('/dashboard',query);
  const language = preferences.language;
  return <Page title="Dashboard" description={{ADMIN:'Clinic overview',DOCTOR:'My schedule overview',PATIENT:'My appointment overview'}[user.role]}
    action={user.role !== 'DOCTOR' && <Button variant="contained" component={Link} to="/appointments?book=1">{t('Book appointment')}</Button>}>
    <Stack direction="row" gap={1.2} flexWrap="wrap">
      {dates.map((field) => <Field key={field.name} field={field} value={query[field.name]} set={(value) => setQuery((q) => ({...q,[field.name]:value}))}/>)}
    </Stack>
    <Resource resource={resource}>{(data) => {
      const trend = data.trend || [];
      const maximum = Math.max(1,...trend.map((p) => p.count));
      return <Stack gap={2}>
        <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr 1fr',md:'repeat(4,minmax(0,1fr))'},gap:1.5}}>
          {Object.entries(data.metrics || {}).filter(([key]) => metricNames[key]).map(([key,value]) => <Paper key={key} variant="outlined" sx={{ p:2 }}>
            <Typography variant="body2" color="text.secondary">{t(metricNames[key])}</Typography>
            <Typography variant="h4" component="p" sx={{mt:.6}}>{['paidRevenue','unpaidBalance'].includes(key) ? money(value,language) : new Intl.NumberFormat(language).format(value)}</Typography>
          </Paper>)}
        </Box>
        <Paper variant="outlined" sx={{p:2.1}}><Typography variant="h6" component="h2">{t('Appointment trend')}</Typography>
          {!trend.length && <Typography color="text.secondary">{t('No results')}</Typography>}
          <Stack spacing={1} marginTop={1.4}>{trend.map((point) => <Stack key={point.date} direction="row" alignItems="center" spacing={1.4}>
            <Typography variant="caption" sx={{minWidth:82}}>{point.date}</Typography>
            <LinearProgress variant="determinate" aria-label={point.date+' '+point.count} value={point.count/maximum*100} sx={{flex:1,height:8,borderRadius:1}}/>
            <Typography variant="body2">{point.count}</Typography>
          </Stack>)}</Stack>
        </Paper>
        {user.role === 'ADMIN' && <Paper variant="outlined" sx={{p:2.1}}><Typography variant="h6" component="h2">{t('Status breakdown')}</Typography>
          <Stack direction="row" flexWrap="wrap" gap={2} mt={1}>{(data.statusBreakdown || []).map((item) =>
            <Typography key={item.status} variant="body2">{t(item.status)} {item.count}</Typography>)}
            {!data.statusBreakdown?.length && <Typography variant="body2">{t('No results')}</Typography>}</Stack>
        </Paper>}
        <Typography variant="h6" component="h2">{t('Upcoming appointments')}</Typography>
        {data.upcoming?.length ? <DataTable rows={data.upcoming} columns={[
          {key:'doctorName',label:'Doctor'},{key:'startAt',label:'Start',render:(r) => displayTime(r.startAt,language)},
        ]} actions={(r) => <Button size="small" component={Link} to={'/appointments?view='+r.id}>{t('View')}</Button>}/> :
          <Typography color="text.secondary">{t('No results')}</Typography>}
      </Stack>;
    }}</Resource>
  </Page>;
}
