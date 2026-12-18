import { useState } from 'react';
import { Box, Button, Checkbox, Divider, FormControlLabel, IconButton, Paper, Stack, Tooltip, Typography } from '@mui/material';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import LoginOutlinedIcon from '@mui/icons-material/LoginOutlined';
import MailOutlineIcon from '@mui/icons-material/MailOutline';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Brand, ToothIcon } from '../components/Brand.jsx';
import { Form, Resource } from '../components/Common.jsx';
import { email, password, patientFields } from '../components/formFields.js';
import { useApp } from '../context/AppContext.jsx';
import { clinicDate } from '../i18n/format.js';

export const validateDob = (body) => body.dateOfBirth && body.dateOfBirth > clinicDate() ?
  { dateOfBirth:'Date cannot be in the future' } : {};

function ClinicHero() {
  const { t } = useApp();
  const highlights = [[CalendarTodayOutlinedIcon,'Manage Appointments'],[GroupsOutlinedIcon,'Patient Records'],[ToothIcon,'Clinic Services']];
  return <Box component="aside" sx={{
    position:'absolute', inset:0, minHeight:'100%', overflow:'hidden', color:'#fff',
    bgcolor:'#d9eef1', backgroundImage:'linear-gradient(90deg,rgba(1,66,79,.90) 0%,rgba(3,82,92,.76) 25%,rgba(4,87,95,.09) 59%,rgba(236,250,249,.9) 100%),url(/dentcare-clinic.webp)',
    backgroundPosition:'center, left -13vw center', backgroundRepeat:'no-repeat', backgroundSize:'cover, auto 100%', display:{xs:'none',md:'block'},
    '&:after':{content:'""',position:'absolute',width:'79%',height:'35%',left:'-20%',bottom:'-27%',background:'linear-gradient(130deg,#12a8a1,#006c78)',borderRadius:'50% 90% 20% 0',boxShadow:'0 -11px 0 rgba(128,230,220,.7)',transform:'rotate(12deg)'},
  }}>
    <Stack sx={{position:'relative',zIndex:1,ml:'clamp(38px,5.2vw,100px)',pt:'clamp(30px,6.5vh,86px)',maxWidth:'36vw'}} gap={4}>
      <Brand large/>
      <Box sx={{width:180,height:1,bgcolor:'#8bb9bf',opacity:.5}}/>
      <Typography component="p" sx={{fontSize:'clamp(1.9rem,3.7vw,4rem)',lineHeight:1.14,fontWeight:580,fontStyle:'italic',textShadow:'0 2px 12px #104655'}}>
        {t('Smart Dental')}<br/>{t('Clinic Management')}
      </Typography>
      <Stack gap={2.4} sx={{pt:1}}>
        {highlights.map(([Icon,label]) => <Stack key={label} direction="row" gap={2} alignItems="center">
          <Icon sx={{fontSize:30}}/><Typography sx={{fontWeight:600,fontSize:'clamp(.95rem,1.25vw,1.28rem)'}}>{t(label)}</Typography>
        </Stack>)}
      </Stack>
    </Stack>
  </Box>;
}

export function Auth({ register = false }) {
  const { user,ready,t,authenticate } = useApp();
  const navigate = useNavigate();
  const [visible,setVisible] = useState(false);
  const [remember,setRemember] = useState(false);
  if (user) return <Navigate to="/dashboard" replace/>;
  if (!ready) return <Resource resource={{loading:true}}/>;
  const fields = register ? patientFields : [
    {...email, icon:<MailOutlineIcon fontSize="small"/>},
    {...password,min:0,inputType:visible ? 'text' : 'password', icon:<LockOutlinedIcon fontSize="small"/>,
      endIcon:<IconButton size="small" aria-label={t(visible ? 'Hide password' : 'Show password')} onClick={() => setVisible(!visible)}>
        {visible ? <VisibilityOffOutlinedIcon fontSize="small"/> : <VisibilityOutlinedIcon fontSize="small"/>}
      </IconButton>},
  ];
  return <Box sx={{ minHeight:'100dvh', position:'relative', display:'grid', gridTemplateColumns:{xs:'1fr',md:'59% 41%'}, alignItems:'center',
    bgcolor:'#e8f4f6', backgroundImage:{xs:'linear-gradient(150deg,#ccece9,#f6fbfb 65%)',md:'none'} }}>
    <ClinicHero/>
    <Paper elevation={0} component="main" sx={{position:'relative',gridColumn:{md:2},justifySelf:'center', m:{xs:1.5,md:3},
      width:{xs:'calc(100% - 24px)',md:'calc(100% - 48px)'},maxWidth:604, borderRadius:4,
      p:{xs:2.75,sm:4.5,lg:5.25}, py:{lg:'clamp(30px,5vh,64px)'}, boxShadow:'0 16px 50px rgba(4,74,87,.18)',overflow:'hidden'}}>
      <Stack spacing={2.5} sx={{position:'relative',zIndex:1}}>
        <Box sx={{color:'primary.main'}}><Brand vertical large/></Box>
        <Box sx={{textAlign:'center',pt:.5}}>
          <Typography variant="h4" component="h1" sx={{fontSize:{xs:'1.65rem',sm:'2rem'}}}>{t(register ? 'Create a patient account' : 'Login to Your Account')}</Typography>
          {!register && <Typography color="text.secondary" sx={{mt:.85}}>{t('Access the clinic system and manage your work.')}</Typography>}
        </Box>
        <Form key={String(register)} fields={fields} validate={register ? validateDob : undefined}
          submitLabel={register ? 'Register' : 'Login'} submitIcon={!register && <LoginOutlinedIcon/>}
          submit={(body) => authenticate(register ? 'register' : 'login', body, !register && remember)}
          completed={() => navigate('/dashboard',{replace:true})}>
          {!register ? () => <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap">
            <FormControlLabel control={<Checkbox size="small" checked={remember} onChange={(e) => setRemember(e.target.checked)}/>} label={t('Remember me')}/>
            <Tooltip title={t('Requires a backend endpoint')}><span><Button disabled>{t('Forgot password?')}</Button></span></Tooltip>
          </Stack> : undefined}
        </Form>
        {!register && <>
          <Divider>{t('or')}</Divider>
          <Tooltip title={t('Requires a backend endpoint')}><span><Button disabled fullWidth size="large" variant="outlined" startIcon={<MailOutlineIcon/>}
            sx={{'&.Mui-disabled':{color:'text.secondary',borderColor:'divider'}}}>{t('Login with Email OTP')}</Button></span></Tooltip>
        </>}
        <Typography component={Link} to={register ? '/login' : '/register'} color="primary.main" variant="body2" sx={{alignSelf:'center',fontWeight:650}}>
          {t(register ? 'Sign in' : 'Register')}
        </Typography>
      </Stack>
      <ToothIcon aria-hidden="true" sx={{position:'absolute',bottom:-42,insetInlineEnd:-12,fontSize:156,color:'primary.main',opacity:.065,pointerEvents:'none'}}/>
    </Paper>
  </Box>;
}
