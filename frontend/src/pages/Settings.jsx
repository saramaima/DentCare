import { DoctorSettings } from './doctor/DoctorSettings.jsx';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@mui/material';
import { PatientSettings } from './patient/PatientSettings.jsx';
import { useState } from 'react';
import { Alert, Avatar, Box, Paper, Stack, Typography } from '@mui/material';
import LockOutlined from '@mui/icons-material/LockOutlined';
import PersonOutline from '@mui/icons-material/PersonOutline';
import { Form, Page } from '../components/Common.jsx';
import { name, phone, email } from '../components/formFields.js';
import { useApp } from '../context/AppContext.jsx';
import { changePassword, updateProfile } from '../api/account.js';
import { AdminSettings } from './admin/AdminSettings.jsx';

function SettingsHeading({ icon:Icon, text }) {
  return <Stack direction="row" alignItems="center" gap={1}><Icon color="primary"/><Typography variant="h6" component="h2">{text}</Typography></Stack>;
}
export function Settings() {
  const { user,setUser,t,signOut } = useApp();
  const [done,setDone] = useState(false);
  const [params]=useSearchParams();
  const admin = user.role === 'ADMIN';
  const patient = user.role === 'PATIENT';
  const finish = () => setDone(true);
  const profile = <Paper variant="outlined" sx={{p:{xs:1.7,sm:2.1}}}><Stack gap={1.6}>
    <SettingsHeading icon={PersonOutline} text={t('Account information')}/>
    <Stack direction="row" alignItems="center" gap={1}>
      <Avatar sx={{width:38,height:38,bgcolor:'primary.light',color:'primary.dark',fontWeight:800}}>{user.fullName?.[0]}</Avatar>
      <Typography variant="body2" fontWeight={750}>{user.fullName}</Typography>
    </Stack>
    <Form fields={[{...name,min:3},{...phone,required:true},{...email,required:false,readOnly:true}]} initial={user} completed={finish}
      submit={async (body) => {
        const data = await updateProfile(body);
        setUser((previous) => previous && (data.id == null || String(previous.id) === String(data.id)) ? {...previous,...data} : previous);
      }}/>
  </Stack></Paper>;
  const security = <Paper variant="outlined" sx={{p:{xs:1.7,sm:2.1}}}><Stack gap={1.6}>
    <SettingsHeading icon={LockOutlined} text={t('Change password')}/>
    <Form fields={[
      {name:'currentPassword',label:'Current password',type:'password',required:true},
      {name:'newPassword',label:'New password',type:'password',required:true,min:8},
      {name:'confirmPassword',label:'Confirm new password',type:'password',required:true,min:8},
    ]} submit={async (body) => {await changePassword(body); signOut();}}/>
  </Stack></Paper>;
  if (admin) return <AdminSettings/>;
  if (patient && params.get('account')!=='1') return <PatientSettings/>;
  if (patient) return <Page title="Account information" action={<Button component={Link} to="/settings">{t('Settings')}</Button>}>
    {done && <Alert severity="success">{t('Saved successfully')}</Alert>}
    <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',lg:'1fr 1fr'},gap:1.5}}>{profile}{security}</Box>
  </Page>;
  return <DoctorSettings/>;
}
