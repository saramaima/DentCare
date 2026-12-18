import { Alert, Box, Paper, Stack, Typography } from '@mui/material';
import { useState } from 'react';
import { Form, Page } from '../components/Common.jsx';
import { name, phone, email } from '../components/formFields.js';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../api/client.js';

export function Settings() {
  const { user,setUser,t,preferences,savePreferences,signOut } = useApp();
  const [done,setDone] = useState(false);
  const sections = [
    { title:'Profile', fields:[name,phone,{...email,required:false,readOnly:true}], initial:user,
      submit:async (body) => setUser((await api('/me',{method:'PATCH',body})).data) },
    { title:'Change password', fields:[{name:'currentPassword',label:'Current password',type:'password',required:true},
      {name:'newPassword',label:'New password',type:'password',required:true,min:8}],
      submit:async (body) => { await api('/me/password',{method:'PATCH',body}); signOut(); } },
    { title:'Preferences', fields:[
      {name:'language',label:'Language',options:[['en','English'],['ar','Arabic']],required:true},
      {name:'theme',label:'Theme',options:[['light','Light'],['dark','Dark']],required:true},
      {name:'emailReminders',label:'Email reminders',type:'boolean'}], initial:preferences, submit:savePreferences },
  ];
  return <Page title="Settings">{done && <Alert severity="success">{t('Saved successfully')}</Alert>}
    <Box sx={{ display:'grid', gridTemplateColumns:{ xs:'1fr', md:'repeat(2,minmax(0,1fr))'}, gap:2 }}>
      {sections.map((section) => <Paper key={section.title} variant="outlined" sx={{p:2.2}}>
        <Typography variant="h6" component="h2" mb={1.5}>{t(section.title)}</Typography>
        <Form {...section} completed={() => setDone(true)}/>
      </Paper>)}
    </Box></Page>;
}
