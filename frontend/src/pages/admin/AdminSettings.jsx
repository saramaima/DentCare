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
import { changePassword, updateProfile } from '../../api/account.js';

const tabs = [
  ['General',SettingsOutlined],['Users & Roles',PeopleOutline],['Notifications',NotificationsNoneOutlined],
  ['Security',ShieldOutlined],['Appearance',PaletteOutlined],['Language',LanguageOutlined],['About',InfoOutlined],
];

export function AdminSettings() {
  const {t,preferences,savePreferences,signOut,user,setUser} = useApp();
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
        {tab === 'General' ? <Stack spacing={2}>
          <Typography variant="h6">{t('Account information')}</Typography>
          {done && <Alert severity="success">{t('Saved successfully')}</Alert>}
          <Form initial={user} fields={[
            {name:'fullName',label:'Full name',required:true,min:3,max:100},
            {name:'phone',label:'Phone',required:true,type:'tel'},
            {name:'email',label:'Email',readOnly:true}
          ]} submit={updateProfile} completed={result=>{
            setUser(previous=>previous?.id===user.id ? {...previous,...result}:previous);setDone(true);
          }}/>
          <Button variant="outlined" component={Link} to="/schedules">{t('Schedules')}</Button>
        </Stack> : <Stack spacing={1.5}>
          <Typography variant="h5" component="h2" fontWeight={800}>{t(tab)}</Typography>
          {done && <Alert severity="success">{t('Saved successfully')}</Alert>}
          {chosenPreference && <Form key={tab} fields={[chosenPreference]} initial={preferences}
            submit={(body) => savePreferences({...preferences,...body})} completed={() => setDone(true)}/>}
          {tab === 'Security' && <Form fields={[
            {name:'currentPassword',label:'Current password',type:'password',required:true},
            {name:'newPassword',label:'New password',type:'password',required:true,min:8},
            {name:'confirmPassword',label:'Confirm new password',type:'password',required:true,min:8},
          ]} submit={async (body) => {await changePassword(body);signOut();}}/>}
          {tab === 'Users & Roles' && <Stack direction="row" flexWrap="wrap" gap={1}>
            <Button component={Link} to="/doctors" variant="outlined">{t('Doctors')}</Button>
            <Button component={Link} to="/patients" variant="outlined">{t('Patients')}</Button>
          </Stack>}
          
          {tab === 'About' && <Box sx={{color:'primary.dark'}}><Brand/></Box>}
        </Stack>}
      </Paper>
    </Box>
  </Page>;
}
