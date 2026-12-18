import { useState } from 'react';
import { Alert, Box, Button, IconButton, ListItemButton, ListItemIcon, ListItemText, Paper, Stack, Typography } from '@mui/material';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import PeopleOutline from '@mui/icons-material/PeopleOutline';
import NotificationsNoneOutlined from '@mui/icons-material/NotificationsNoneOutlined';
import MailOutline from '@mui/icons-material/MailOutline';
import ShieldOutlined from '@mui/icons-material/ShieldOutlined';
import PaletteOutlined from '@mui/icons-material/PaletteOutlined';
import LanguageOutlined from '@mui/icons-material/LanguageOutlined';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import BusinessOutlined from '@mui/icons-material/BusinessOutlined';
import TuneOutlined from '@mui/icons-material/TuneOutlined';
import BoltOutlined from '@mui/icons-material/BoltOutlined';
import CheckOutlined from '@mui/icons-material/CheckOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import LocalPhoneOutlined from '@mui/icons-material/LocalPhoneOutlined';
import FmdGoodOutlined from '@mui/icons-material/FmdGoodOutlined';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import { Link } from 'react-router-dom';
import { Field, Form, Page } from '../../components/Common.jsx';
import { Brand } from '../../components/Brand.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { api } from '../../api/client.js';

const tabs = [
  ['General',SettingsOutlined],['Users & Roles',PeopleOutline],['Notifications',NotificationsNoneOutlined],
  ['Email (Brevo)',MailOutline],['Security',ShieldOutlined],['Appearance',PaletteOutlined],['Language',LanguageOutlined],['About',InfoOutlined],
];
const defaultClinic = {
  clinicName:'DentCare Dental Clinic',phone:'+970 59 000 0000',email:'info@dentcare.test',address:'Nablus, Palestine',
  duration:'30',currency:'USD',dateFormat:'mdy',timeFormat:'12',emailNotifications:true,appointmentReminders:true,onlineBooking:false,
};
const preferences = [
  {name:'duration',label:'Default Appointment Duration',options:[['15','15 minutes'],['30','30 minutes'],['45','45 minutes'],['60','60 minutes']]},
  {name:'currency',label:'Currency',options:[['USD','USD ($)'],['ILS','ILS (₪)'],['JOD','JOD']]},
  {name:'dateFormat',label:'Date Format',options:[['mdy','Dec 18, 2026'],['dmy','18 Dec 2026'],['iso','2026-12-18']]},
  {name:'timeFormat',label:'Time Format',options:[['12','12-hour (AM/PM)'],['24','24-hour']]},
];
const quick = [
  ['emailNotifications','Enable Email Notifications','Send appointment confirmations and reminders.',MailOutline],
  ['appointmentReminders','Enable Appointment Reminders','Automatically remind patients before their appointment.',CalendarTodayOutlined],
  ['onlineBooking','Allow Online Booking','Let patients book appointments through the website.',LanguageOutlined],
];

function SectionTitle({icon:Icon,children}) {
  return <Stack direction="row" gap={.9} alignItems="center" sx={{color:'primary.dark'}}><Icon fontSize="small"/>
    <Typography variant="h6" component="h3" color="text.primary">{children}</Typography>
  </Stack>;
}

function GeneralSettings() {
  const {t,user} = useApp();
  const key = 'dentcare.admin.clinic-demo.'+user.id;
  const demo = __DENTCARE_MOCK__;
  const [saved,setSaved] = useState(() => {
    if (!demo) return {};
    try {return {...defaultClinic,...JSON.parse(localStorage.getItem(key) || '{}')};}
    catch {return defaultClinic;}
  });
  const [draft,setDraft] = useState(saved);
  const [message,setMessage] = useState(null);
  const change = (name,value) => {setMessage(null);setDraft((old) => ({...old,[name]:value}));};
  async function save(event) {
    event.preventDefault();
    if (!demo) return;
    try {localStorage.setItem(key,JSON.stringify(draft));setSaved(draft);setMessage({type:'success',text:'Saved locally for this demo.'});}
    catch {setMessage({type:'error',text:'Could not save the local demo settings.'});}
  }
  const editLogo = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 600000) {
      setMessage({type:'error',text:'Choose a PNG, JPEG or WebP image under 600 KB.'});
      return;
    }
    const reader = new FileReader();
    reader.onload = () => change('logo',reader.result);
    reader.readAsDataURL(file);
    event.target.value = '';
  };
  return <Stack component="form" spacing={1.7} onSubmit={save}>
    <Box>
      <Typography variant="h5" component="h2" fontWeight={800}>{t('General Settings')}</Typography>
      <Typography variant="body2" color="text.secondary">{t('Manage basic information about your clinic.')}</Typography>
    </Box>
    {!demo && <Alert severity="info">{t('Clinic-wide settings require a backend endpoint.')}</Alert>}
    {message && <Alert severity={message.type}>{t(message.text)}</Alert>}
    <Paper variant="outlined" sx={{p:1.55,bgcolor:'action.hover'}}>
      <Stack spacing={1.25}><SectionTitle icon={BusinessOutlined}>{t('Clinic Information')}</SectionTitle>
        <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:'134px minmax(0,1fr)'},gap:1.35}}>
          <Box sx={{position:'relative',display:'grid',placeItems:'center',minHeight:115,bgcolor:'background.paper',borderRadius:2,border:1,borderColor:'divider',color:'primary.dark'}}>
            {draft.logo ? <Box component="img" src={draft.logo} alt={t('Clinic logo')} sx={{maxWidth:'100%',maxHeight:110,objectFit:'contain'}}/> : <Brand vertical/>}
            <IconButton component="label" disabled={!demo} aria-label={t('Edit clinic logo')} size="small"
              sx={{position:'absolute',bottom:0,insetInlineEnd:0,m:.5,bgcolor:'primary.main',color:'primary.contrastText','&:hover':{bgcolor:'primary.dark'}}}>
              <EditOutlined fontSize="small"/><input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={editLogo}/>
            </IconButton>
          </Box>
          <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'repeat(2,minmax(0,1fr))'},gap:1.4,alignContent:'center'}}>
            {[
              {name:'clinicName',label:'Clinic Name',required:true},
              {name:'phone',label:'Phone Number',type:'tel',icon:<LocalPhoneOutlined fontSize="small"/>},
              {name:'email',label:'Email',type:'email',icon:<MailOutline fontSize="small"/>},
              {name:'address',label:'Address',icon:<FmdGoodOutlined fontSize="small"/>},
            ].map((field) => <Field key={field.name} field={{...field,disabled:!demo}} value={draft[field.name]} set={(value) => change(field.name,value)}/>)}
          </Box>
        </Box>
      </Stack>
    </Paper>
    <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:'1fr 1.08fr'},gap:1.65,borderBlock:1,borderColor:'divider',py:1.35}}>
      <Stack spacing={1.1}>
        <SectionTitle icon={TuneOutlined}>{t('System Preferences')}</SectionTitle>
        {preferences.map((field) => <Stack key={field.name} direction="row" alignItems="center" justifyContent="space-between" gap={.7}>
          <Typography variant="body2" fontWeight={680}>{t(field.label)}</Typography>
          <Field field={{...field,disabled:!demo,sx:{minWidth:168}}} value={draft[field.name] || ''} set={(value) => change(field.name,value)}/>
        </Stack>)}
      </Stack>
      <Stack spacing={1.2} sx={{borderInlineStart:{md:1},borderColor:'divider',paddingInlineStart:{md:1.75}}}>
        <SectionTitle icon={BoltOutlined}>{t('Quick Settings')}</SectionTitle>
        {quick.map(([name,label,description,Icon]) => <Stack key={name} direction="row" alignItems="center" gap={.9}>
          <Icon color="primary" fontSize="small"/><Box sx={{flex:1,minWidth:0}}><Typography variant="body2" fontWeight={680}>{t(label)}</Typography>
            <Typography variant="caption" color="text.secondary">{t(description)}</Typography></Box>
          <Box sx={{'.MuiFormControlLabel-root':{m:0}}}><Field field={{name,type:'boolean',label:'',disabled:!demo,ariaLabel:label}}
            value={draft[name]} set={(value) => change(name,value)}/></Box>
        </Stack>)}
      </Stack>
    </Box>
    <Stack direction="row" justifyContent="flex-end" gap={1.3}>
      <Button variant="outlined" disabled={!demo} onClick={() => {setDraft(saved);setMessage(null);}}>{t('Discard Changes')}</Button>
      <Button variant="contained" type="submit" startIcon={<CheckOutlined/>} disabled={!demo}>{t('Save Changes')}</Button>
    </Stack>
  </Stack>;
}

export function AdminSettings() {
  const {t,preferences,savePreferences,signOut} = useApp();
  const [tab,setTab] = useState('General');
  const [done,setDone] = useState(false);
  const chosenPreference = {
    Notifications:{name:'emailReminders',label:'Email reminders',type:'boolean'},
    Appearance:{name:'theme',label:'Theme',required:true,options:[['light','Light'],['dark','Dark']]},
    Language:{name:'language',label:'Language',required:true,options:[['en','English'],['ar','Arabic']]},
  }[tab];
  return <Page adminReference title="Settings" description="Manage your clinic preferences, accounts, and system configurations.">
    <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:'clamp(225px,18vw,292px) minmax(0,1fr)'},alignItems:'stretch',gap:1.4}}>
      <Paper variant="outlined" component="nav" aria-label={t('Settings')} sx={{p:1.1,bgcolor:'background.paper'}}>
        {tabs.map(([label,Icon]) => <ListItemButton key={label} selected={tab === label} onClick={() => {setTab(label);setDone(false);}}
          sx={{borderRadius:1.5,mb:.35,'&.Mui-selected':{bgcolor:'primary.light',color:'primary.dark'}}}>
          <ListItemIcon sx={{minWidth:34,color:'inherit'}}><Icon fontSize="small"/></ListItemIcon>
          <ListItemText primary={t(label)} slotProps={{primary:{fontWeight:tab===label?760:550,fontSize:'.9rem'}}}/>
        </ListItemButton>)}
      </Paper>
      <Paper variant="outlined" sx={{p:{xs:1.7,md:2.25},minWidth:0}}>
        {tab === 'General' ? <GeneralSettings/> : <Stack spacing={1.5}>
          <Typography variant="h5" component="h2" fontWeight={800}>{t(tab)}</Typography>
          {done && <Alert severity="success">{t('Saved successfully')}</Alert>}
          {chosenPreference && <Form key={tab} fields={[chosenPreference]} initial={preferences}
            submit={(body) => savePreferences({...preferences,...body})} completed={() => setDone(true)}/>}
          {tab === 'Security' && <Form fields={[
            {name:'currentPassword',label:'Current password',type:'password',required:true},
            {name:'newPassword',label:'New password',type:'password',required:true,min:8},
          ]} submit={async (body) => {await api('/me/password',{method:'PATCH',body});signOut();}}/>}
          {tab === 'Users & Roles' && <Stack direction="row" flexWrap="wrap" gap={1}>
            <Button component={Link} to="/doctors" variant="outlined">{t('Doctors')}</Button>
            <Button component={Link} to="/patients" variant="outlined">{t('Patients')}</Button>
          </Stack>}
          {tab === 'Email (Brevo)' && <Alert severity="info">{t('Email integration is configured on the server.')}</Alert>}
          {tab === 'About' && <Box sx={{color:'primary.dark'}}><Brand/></Box>}
        </Stack>}
      </Paper>
    </Box>
  </Page>;
}
