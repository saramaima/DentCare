import { useState } from 'react';
import { Alert, Box, Button, FormControlLabel, Paper, Stack, Switch, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import LanguageOutlined from '@mui/icons-material/LanguageOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import NightlightOutlined from '@mui/icons-material/NightlightOutlined';
import LightModeOutlined from '@mui/icons-material/LightModeOutlined';
import MailOutline from '@mui/icons-material/MailOutline';
import Check from '@mui/icons-material/Check';
import { ErrorNotice } from '../../components/Common.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { PatientHeader, PatientIcon, patientCard } from './PatientUI.jsx';

export function PatientSettings() {
  const {preferences,t}=useApp();
  const [saved,setSaved]=useState(false);
  return <Stack gap={1.3}>
    {saved && <Alert severity="success">{t('Saved successfully')}</Alert>}
    <PreferencesForm key={JSON.stringify(preferences)} initial={preferences} onSave={()=>setSaved(true)}/>
  </Stack>;
}
function PreferencesForm({initial,onSave}) {
  const {t,savePreferences,online}=useApp();
  const [draft,setDraft]=useState(initial);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState(null);
  const change=(name,value)=>setDraft((old)=>({...old,[name]:value}));
  const segment=(name,label,items)=><ToggleButtonGroup aria-label={t(label)} fullWidth exclusive size="small"
    value={draft[name]} onChange={(_,value)=>{if(value) change(name,value);}}
    sx={{bgcolor:'action.hover',p:.4,borderRadius:2.5,'& .MuiToggleButton-root':{flex:1,border:0,borderRadius:'9px !important',minHeight:43,gap:.7},
      '& .MuiToggleButton-root.Mui-selected':{bgcolor:'primary.main',color:'primary.contrastText','&:hover':{bgcolor:'primary.dark'}}}}>
    {items.map(([value,text,Icon])=><ToggleButton key={value} value={value}>{Icon && <Icon fontSize="small"/>}{t(text)}</ToggleButton>)}
  </ToggleButtonGroup>;
  async function submit(event) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {await savePreferences(draft);onSave();} catch (failure) {setError(failure);} finally {setSaving(false);}
  }
  return <Stack className="patient-preferences" component="form" onSubmit={submit} gap={{xs:2,md:2.8}}>
    <PatientHeader icon={SettingsOutlined} title="Settings" description="Manage your account preferences."/>
    <ErrorNotice error={error}/>
    {!online && <Alert severity="info">{t('You are offline. Connect to continue.')}</Alert>}
    {[
      ['Language','Choose your preferred language for the platform.',LanguageOutlined,segment('language','Language',[['ar','العربية'],['en','English']])],
      ['Appearance','Choose the platform appearance.',NightlightOutlined,segment('theme','Appearance',[['light','Light Mode',LightModeOutlined],['dark','Dark Mode',NightlightOutlined]])],
      ['Email Reminders','Receive appointment confirmations and reminders via email.',MailOutline,
        <FormControlLabel sx={{m:0}} control={<Switch checked={draft.emailReminders} onChange={(_,value)=>change('emailReminders',value)}
          slotProps={{input:{'aria-label':t('Email Reminders')}}}/>} label={t(draft.emailReminders ? 'On' : 'Off')}/>],
    ].map(([label,description,Icon,control])=><Paper key={label} variant="outlined" sx={{...patientCard,p:{xs:2,md:3.4},
      display:'grid',gridTemplateColumns:{xs:'1fr',md:'1.45fr 1fr'},alignItems:'center',gap:{xs:1.5,md:3}}}>
      <Stack alignItems="center" direction="row" gap={2}><PatientIcon large icon={Icon}/><Box>
        <Typography component="h2" variant="h6">{t(label)}</Typography><Typography color="text.secondary">{t(description)}</Typography>
      </Box></Stack>
      <Box sx={{paddingInlineStart:{md:3},borderInlineStartWidth:{md:1},borderInlineStartStyle:{md:'solid'},borderInlineStartColor:'divider',textAlign:'center'}}>{control}</Box>
    </Paper>)}
    <Button type="submit" variant="contained" disabled={!online || saving || JSON.stringify(initial)===JSON.stringify(draft)}
      startIcon={<Check/>} sx={{alignSelf:'flex-end',px:3,py:1.2}}>{t('Save Changes')}</Button>
  </Stack>;
}
