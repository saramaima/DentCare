import { useState } from 'react';
import { Avatar, Box, Button, Chip, Paper, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import PeopleAltOutlined from '@mui/icons-material/PeopleAltOutlined';
import MedicalServicesOutlined from '@mui/icons-material/MedicalServicesOutlined';
import PaidOutlined from '@mui/icons-material/PaidOutlined';
import EqualizerOutlined from '@mui/icons-material/EqualizerOutlined';
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined';
import { Field, Resource, Status } from '../components/Common.jsx';
import { dates } from '../components/formFields.js';
import { useApp } from '../context/AppContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { clinicDate, displayTime, money } from '../i18n/format.js';

function monthRange(today) {
  const [year,month] = today.split('-').map(Number);
  const last = new Date(Date.UTC(year,month,0)).getUTCDate();
  return {fromDate:today.slice(0,7)+'-01',toDate:today.slice(0,7)+'-'+last};
}

function Panel({title,icon:Icon,action,children}) {
  const {t} = useApp();
  return <Paper variant="outlined" sx={{p:{xs:1.5,sm:2.25},minWidth:0,height:'100%'}}>
    <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={.65} mb={1.45}>
      <Stack direction="row" alignItems="center" gap={1}>
        <Icon sx={{color:'primary.main',fontSize:25}}/>
        <Typography component="h2" variant="h6" sx={{fontSize:'1.1rem'}}>{t(title)}</Typography>
      </Stack>
      {action}
    </Stack>
    {children}
  </Paper>;
}

function OverviewChart({points:series}) {
  const {preferences,t} = useApp();
  const points = [...series].sort((a,b) => a.date.localeCompare(b.date));
  if (!points.length) return <Typography color="text.secondary" sx={{py:3}}>{t('No results')}</Typography>;
  const rtl = preferences.language === 'ar';
  const yMax = Math.max(4,Math.ceil(Math.max(...points.map((p) => p.count))/4)*4);
  const left = 32, right = 588, top = 15, bottom = 153;
  const stamps = points.map((point) => Date.parse(point.date+'T00:00:00Z'));
  const first = stamps[0], last = stamps.at(-1);
  const x = (stamp) => first === last ? (left+right)/2 : (rtl ? right : left) +
    (rtl ? -1 : 1)*(stamp-first)*(right-left)/(last-first);
  const y = (n) => bottom - n/yMax*(bottom-top);
  const coordinates = points.map((p,i) => [x(stamps[i]),y(p.count)]);
  const line = coordinates.map(([a,b]) => a+','+b).join(' ');
  const days = Math.round((last-first)/86400000);
  const labels = Math.min(days+1,8);
  const ticks = Array.from({length:labels},(_,i) => first + (labels === 1 ? 0 : Math.round(i*days/(labels-1)))*86400000);
  const date = new Intl.DateTimeFormat(preferences.language,{month:'short',day:'numeric',timeZone:'UTC'});
  const count = new Intl.NumberFormat(preferences.language);
  return <Box component="figure" sx={{m:0,overflow:'hidden'}}>
    <Box component="svg" viewBox="0 0 612 182" role="img" aria-label={t('Appointments overview')}
      sx={{display:'block',width:'100%',minHeight:145,color:'primary.main',overflow:'visible'}}>
      <title>{t('Appointments overview')}</title>
      <desc>{points.map((point) => point.date+' '+point.count).join(', ')}</desc>
      <defs><linearGradient id="dentcare-trend" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0%" stopColor="currentColor" stopOpacity=".38"/><stop offset="100%" stopColor="currentColor" stopOpacity=".05"/>
      </linearGradient></defs>
      {[0,.25,.5,.75,1].map((tick) => <g key={tick}>
        <line x1={left} x2={right} y1={y(tick*yMax)} y2={y(tick*yMax)} stroke="currentColor" opacity=".13"/>
        <text x={left-10} y={y(tick*yMax)+4} textAnchor="end" fontSize="11" fill="currentColor" opacity=".84">{count.format(tick*yMax)}</text>
      </g>)}
      <line x1={left} x2={left} y1={top} y2={bottom} stroke="currentColor" opacity=".13"/>
      <polygon points={x(first)+','+bottom+' '+line+' '+x(last)+','+bottom} fill="url(#dentcare-trend)"/>
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round"/>
      {coordinates.map(([a,b],i) => <circle key={points[i].date} cx={a} cy={b} r="3.3" fill="white" stroke="currentColor" strokeWidth="1.65"><title>{points[i].date+' · '+points[i].count}</title></circle>)}
      {ticks.map((tick) => <text key={tick} x={x(tick)} y="174" textAnchor="middle" fontSize="10.5" fill="currentColor">{date.format(tick)}</text>)}
    </Box>
  </Box>;
}

export function AdminDashboard() {
  const {t,preferences} = useApp();
  const [period,setPeriod] = useState('month');
  const [custom,setCustom] = useState({});
  const [expanded,setExpanded] = useState(false);
  const today = clinicDate();
  const month = monthRange(today);
  const lastWeek = {fromDate:clinicDate(Date.now()-6*86400000),toDate:today};
  const overviewQuery = period === 'month' ? month : period === 'week' ? lastWeek : custom;
  const totals = useResource('/dashboard');
  const report = __DENTCARE_MOCK__ ? '/dashboard' : '/dashboard/reports';
  const monthData = useResource(report,month);
  const todayData = totals;
  const extra = useResource(period === 'month' ? null : report,overviewQuery);
  const overview = period === 'month' ? monthData : extra;
  const activity = useResource('/notifications',{page:1,limit:expanded ? 12 : 3});
  const lang = preferences.language;
  const count = new Intl.NumberFormat(lang);
  const value = (number) => number == null ? '—' : count.format(number);
  const tones = ['#eaf8fb','#ebfaf6','#edf0fb','#e9f8f6'];
  const tiles = [
    ['Total Patients',totals,value(totals.data?.metrics?.patients),PeopleAltOutlined],
    ["Today's Appointments",todayData,value(todayData.data?.metrics?.appointments),CalendarTodayOutlined],
    ['Total Doctors',totals,value(totals.data?.metrics?.doctors),MedicalServicesOutlined],
    ['Monthly Revenue',monthData,money(monthData.data?.metrics?.paidRevenue,lang),PaidOutlined],
  ];
  return <Stack spacing={2.15}>
    <Box sx={{position:'relative',overflow:'hidden',borderRadius:1.8, minHeight:{xs:112,md:141},px:{xs:2,md:2.8},py:{xs:2,md:2.3},display:'grid',alignContent:'center',
      backgroundImage:'linear-gradient(90deg,#f5fbfc 36%,#eff9fae8 60%,#d0edef60 100%),url(/dentcare-clinic.webp)',backgroundPosition:'center, center 47%',backgroundSize:'cover',color:'#172536'}}>
      <Typography variant="h4" component="h1" sx={{fontSize:{xs:'1.6rem',md:'2.05rem'}}}>
        {t('Welcome back')}, <Box component="span" sx={{color:'#007b7d'}}>{t('Admin')}</Box>
      </Typography>
      <Typography variant="body2" color="#374e5c" sx={{mt:.55,fontSize:'1rem'}}>{t("Here's what's happening at DentCare today.")}</Typography>
      <Box aria-hidden="true" sx={{width:50,height:4,borderRadius:8,bgcolor:'#007b7d',mt:1.3}}/>
    </Box>
    <Box sx={{display:'grid',gridTemplateColumns:{xs:'repeat(2,minmax(0,1fr))',md:'repeat(4,minmax(0,1fr))'},gap:{xs:1,md:1.55}}}>
      {tiles.map(([label,source,amount,Icon],index) => <Paper key={label} variant="outlined" sx={{px:{xs:1.05,md:1.8},py:{xs:1.25,md:1.85},minWidth:0,
        bgcolor:(theme) => theme.palette.mode === 'dark' ? 'background.paper' : tones[index]}}>
        <Stack direction="row" alignItems="center" gap={{xs:.8,md:1.45}}>
          <Icon color="primary" sx={{fontSize:{xs:25,md:35},flexShrink:0}}/>
          <Box sx={{minWidth:0}}>
            <Typography variant="body2" fontWeight={690}>{t(label)}</Typography>
            <Typography sx={{fontSize:{xs:'1.3rem',md:'1.6rem'},fontWeight:800,mt:.45,lineHeight:1.08}} aria-busy={source.loading || undefined}>{amount}</Typography>
          </Box>
        </Stack>
      </Paper>)}
    </Box>
    <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',lg:'minmax(0,1.39fr) minmax(0,1fr)'},gap:1.7}}>
      <Panel title="Appointments Overview" icon={EqualizerOutlined}
        action={<Field field={{name:'period',label:'Period',options:[['month','This Month'],['week','Last 7 days'],['custom','Custom range']]}}
          value={period} set={setPeriod}/>}>
        {period === 'custom' && <Stack direction="row" gap={1} flexWrap="wrap" mb={1}>
          {dates.map((field) => <Field key={field.name} field={field} value={custom[field.name]} set={(next) => setCustom((old) => ({...old,[field.name]:next}))}/>)}
        </Stack>}
        <Resource resource={overview}>{(data) => <OverviewChart points={data.trend || []}/>}</Resource>
      </Panel>
      <Panel title="Upcoming Appointments" icon={CalendarTodayOutlined} action={<Button component={Link} to="/appointments" size="small">{t('View All')}</Button>}>
        <Resource resource={totals}>{(data) => data.upcoming?.length ?
          <Stack divider={<Box sx={{borderTop:1,borderColor:'divider'}}/>} spacing={.65}>
            {data.upcoming.slice(0,3).map((row) => <Stack component={Link} to={'/appointments?view='+row.id} direction="row"
              key={row.id} alignItems="center" gap={1.2} sx={{textDecoration:'none',color:'inherit',px:.35,py:.8}}>
              <Avatar variant="rounded" sx={{width:37,height:38,bgcolor:'primary.light',color:'primary.dark'}}>
                <PeopleAltOutlined sx={{fontSize:20}}/>
              </Avatar>
              <Box sx={{flex:1,minWidth:0}}>
                <Typography variant="body2" fontWeight={800} sx={{overflowWrap:'anywhere'}}>{row.patientName || row.doctorName}</Typography>
                <Typography variant="caption" color="text.secondary">{lang === 'ar' ? row.serviceNameAr : row.serviceNameEn}</Typography>
              </Box>
              <Chip icon={<ScheduleOutlined fontSize="small"/>} size="small" label={displayTime(row.startAt,lang,false)} sx={{bgcolor:'primary.light',color:'primary.dark',fontWeight:700}}/>
            </Stack>)}
          </Stack> : <Typography variant="body2" color="text.secondary">{t('No results')}</Typography>}
        </Resource>
      </Panel>
    </Box>
    <Panel title="Recent notifications" icon={ScheduleOutlined}
      action={<Button size="small" onClick={() => setExpanded(!expanded)}>{t(expanded ? 'Show less' : 'View All')}</Button>}>
      <Resource resource={activity} empty>{(rows) => <Stack divider={<Box sx={{borderTop:1,borderColor:'divider',ml:2}}/>} sx={{pl:.5}}>
        {rows.map((item) => <Stack key={item.id} direction="row" alignItems="center" gap={1.4} sx={{py:.8}}>
          <Box sx={{borderRadius:'50%',width:8,height:8,bgcolor:'primary.main',flexShrink:0}}/>
          <Typography variant="body2" sx={{flex:1}}>{t(item.title)}</Typography>
          <Typography variant="caption" color="text.secondary">{displayTime(item.createdAt,lang,false)}</Typography>
        </Stack>)}
      </Stack>}</Resource>
    </Panel>
    <Panel title="Status breakdown" icon={EqualizerOutlined}>
      <Resource resource={overview}>{(data) => <Stack direction="row" flexWrap="wrap" gap={1}>
        {(data.statusBreakdown || []).map((item) => <Stack key={item.status} direction="row" alignItems="center" gap={.5}><Status value={item.status}/><Typography variant="body2">{item.count}</Typography></Stack>)}
        {!data.statusBreakdown?.length && <Typography variant="body2" color="text.secondary">{t('No results')}</Typography>}
      </Stack>}</Resource>
    </Panel>
  </Stack>;
}
