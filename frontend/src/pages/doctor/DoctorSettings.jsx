import { useState } from 'react';
import { Alert, Avatar, Box, Button, Stack, Switch, Typography } from '@mui/material';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import PersonOutline from '@mui/icons-material/PersonOutline';
import TuneOutlined from '@mui/icons-material/TuneOutlined';
import MailOutline from '@mui/icons-material/MailOutline';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import NotificationsNone from '@mui/icons-material/NotificationsNone';
import LanguageOutlined from '@mui/icons-material/LanguageOutlined';
import NightsStayOutlined from '@mui/icons-material/NightsStayOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import { changePassword, updateProfile } from '../../api/account.js';
import { ErrorNotice, Field, Form, Modal } from '../../components/Common.jsx';
import { email, name, phone } from '../../components/formFields.js';
import { useApp } from '../../context/AppContext.jsx';
import { doctorAvatar, DoctorHeading, DoctorPanel } from './DoctorUI.jsx';
import { saveDoctorUpdates, useDoctorUpdates } from './updatePreferences.js';

export function DoctorSettings() {
  const {user,t,online,preferences,savePreferences,setUser,signOut}=useApp();
  const updates=useDoctorUpdates(user.id);
  const [edit,setEdit]=useState('');
  const [saving,setSaving]=useState(false);
  const [done,setDone]=useState(false);
  const [error,setError]=useState(null);
  const finish=()=>{setDone(true);setEdit('');};
  async function apply(key,value) {
    setError(null);setDone(false);setSaving(true);
    try {await savePreferences({...preferences,[key]:value});setDone(true);}
    catch (failure) {setError(failure);}
    finally {setSaving(false);}
  }
  const notification=(label,description,Icon,checked,change,disabled=false)=><Stack direction="row" alignItems="center" gap={1.5}
    sx={{p:{xs:1,md:1.75},borderTop:1,borderColor:'divider'}}>
    <Icon color="primary" sx={{fontSize:29,flexShrink:0}}/><Box flex={1}><Typography fontWeight={800}>{t(label)}</Typography>
      <Typography variant="body2" color="text.secondary">{t(description)}</Typography></Box>
    <Switch checked={checked} onChange={(_,value)=>change(value)} disabled={disabled} slotProps={{input:{'aria-label':t(label)}}}/>
  </Stack>;
  return <Stack gap={2}>
    <DoctorHeading title="Settings" description="Manage your account and application preferences." icon={SettingsOutlined}/>
    <ErrorNotice error={error}/>
    {done && <Alert severity="success">{t('Saved successfully')}</Alert>}
    <Box sx={{display:'grid',gridTemplateColumns:{xs:'minmax(0,1fr)',lg:'repeat(2,minmax(0,1fr))'},gap:2}}>
      <DoctorPanel title="Account information" icon={PersonOutline}>
        <Stack direction="row" flexWrap="wrap" alignItems="center" gap={{xs:1.4,md:2.8}} py={1.1}>
          <Avatar src={doctorAvatar(user)} sx={{width:{xs:80,md:144},height:{xs:80,md:144},bgcolor:'primary.light',color:'primary.dark'}}><PersonOutline/></Avatar>
          <Stack gap={.8} alignItems="start"><Typography component="h3" variant="h6">{user.fullName}</Typography>
            <Typography color="text.secondary">{t('Doctor')}</Typography>
            <Button variant="outlined" startIcon={<EditOutlined/>} disabled={!online} onClick={()=>setEdit('profile')}>{t('Edit Profile')}</Button>
          </Stack>
        </Stack>
      </DoctorPanel>
      <DoctorPanel title="Application settings" icon={TuneOutlined}>
        {[
          ['language','Language',LanguageOutlined,[['en','English'],['ar','Arabic']]],
          ['theme','Appearance',NightsStayOutlined,[['light','Light Mode'],['dark','Dark Mode']]],
        ].map(([key,label,Icon,options])=><Stack key={key} direction="row" alignItems="center" gap={1.45}
          sx={{p:{xs:1,md:1.8},borderTop:1,borderColor:'divider'}}>
          <Icon color="primary" sx={{fontSize:27}}/><Typography fontWeight={740} flex={1}>{t(label)}</Typography>
          <Field field={{name:key,label,options,disabled:!online || saving,sx:{width:{xs:'50%',md:'53%'}}}}
            value={preferences[key]} set={(value)=>apply(key,value)}/>
        </Stack>)}
      </DoctorPanel>
    </Box>
    <DoctorPanel title="Notification Settings" icon={NotificationsNone}>
      {notification('Appointment Updates','Show the appointment update indicator in this browser.',CalendarTodayOutlined,updates,(value)=>{
        try {saveDoctorUpdates(user.id,value);setError(null);}
        catch (failure) {setError(failure);}
      })}
      {notification('Email Reminders','Receive important updates by email.',MailOutline,preferences.emailReminders,(value)=>apply('emailReminders',value),!online || saving)}
    </DoctorPanel>
    {edit==='profile' && <Modal title="Edit Profile" close={()=>setEdit('')}>
      <Form fields={[{...name,min:3},{...phone,required:true},{...email,required:false,readOnly:true}]} initial={user} completed={finish}
        submit={async (body)=>{
          const data = await updateProfile(body);
          setUser((previous)=>previous && (data.id == null || String(previous.id) === String(data.id)) ? {...previous,...data} : previous);
        }}/>
      <Button sx={{mt:1.25}} onClick={()=>setEdit('password')}>{t('Change password')}</Button>
    </Modal>}
    {edit==='password' && <Modal title="Change password" close={()=>setEdit('')}>
      <Form fields={[
        {name:'currentPassword',label:'Current password',type:'password',required:true},
        {name:'newPassword',label:'New password',type:'password',min:8,required:true},
        {name:'confirmPassword',label:'Confirm new password',type:'password',required:true,min:8},
      ]} submit={async (body)=>{await changePassword(body);signOut();}}/>
    </Modal>}
  </Stack>;
}
