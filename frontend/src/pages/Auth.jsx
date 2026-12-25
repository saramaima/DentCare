import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Checkbox, TextField, FormControlLabel, IconButton, Paper, Stack, Tooltip, Typography } from '@mui/material';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import LoginOutlinedIcon from '@mui/icons-material/LoginOutlined';
import MailOutlineIcon from '@mui/icons-material/MailOutline';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Brand, ToothIcon } from '../components/Brand.jsx';
import { ErrorNotice, Form, Resource } from '../components/Common.jsx';
import { email, password, patientFields } from '../components/formFields.js';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../api/client.js';
import { Modal } from '../components/Common.jsx';
import { digits } from '../api/account.js';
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

const registrationFields = patientFields.map(field => {
  switch (field.name) {
    case 'gender': return {...field,required:true,options:[['MALE','Male'],['FEMALE','Female']]};
    case 'dateOfBirth': return {...field,required:true,minValue:'1900-01-01',maxValue:clinicDate()};
    case 'fullName': return {...field,min:3};
    case 'phone': return {...field,max:16};
    default: return field;
  }
});

function validateRegistration(body) {
  const errors = validateDob(body);
  if (body.dateOfBirth && body.dateOfBirth < '1900-01-01') errors.dateOfBirth = 'Invalid value';
  if (body.phone && !/^\+?[0-9]{8,15}$/.test(body.phone)) errors.phone = 'Enter 8 to 15 digits.';
  const p = body.password;
  if (p && (!/[A-Z]/.test(p) || !/[a-z]/.test(p) || !/[0-9]/.test(p) ||
    new TextEncoder().encode(p).length > 72)) {
    errors.password = 'Use upper and lower case letters and a number, up to 72 bytes.';
  }
  return errors;
}

function Recover({close,complete}) {
  const {t}=useApp();
  const [receipt,setReceipt]=useState('');
  return <Modal title="Reset password" close={close}>
    {!receipt ? <Form key="request" fields={[email]} submitLabel="Send reset code"
      submit={async body=>(await api('/auth/forgot-password',{method:'POST',body})).data.challengeId}
      completed={setReceipt}/> : <Stack gap={2}>
      <Alert severity="info">{t('If the address is registered, check your email for a reset code. It expires in 5 minutes.')}</Alert>
      <Form key="reset" fields={[
        {name:'otp',label:'Reset code',required:true,max:6},
        {...password,name:'newPassword',label:'New password'},
        {...password,name:'confirmPassword',label:'Confirm new password'}
      ]} submitLabel="Reset password" validate={body=>{
        const errors={};
        if (digits(body.otp || '').length!==6) errors.otp='Invalid value';
        if (body.newPassword!==body.confirmPassword) errors.confirmPassword='Passwords do not match.';
        const issue=validateRegistration({password:body.newPassword}).password;
        if (issue) errors.newPassword=issue;
        return errors;
      }} submit={body=>api('/auth/reset-password',{method:'POST',body:{...body,otp:digits(body.otp),challengeId:receipt}})}
        completed={complete}/>
    </Stack>}
  </Modal>;
}

function VerifyEmail({challenge,back,submit}) {
  const {t,online} = useApp();
  const [otp,setOtp] = useState('');
  const [error,setError] = useState(null);
  const [pending,setPending] = useState(false);
  const [now,setNow] = useState(Date.now);
  const remaining = Math.max(0,Math.ceil((Date.parse(challenge.expiresAt)-now)/1000));
  const expired = remaining === 0;
  useEffect(() => {
    if (expired || !Number.isFinite(remaining)) return;
    const timer = setInterval(() => setNow(Date.now()),1000);
    return () => clearInterval(timer);
  }, [expired,challenge.expiresAt]);
  async function verify(event) {
    event.preventDefault();
    if (pending || expired || !online || otp.length !== 6) return;
    setPending(true);
    setError(null);
    try { await submit('verify-otp',{challengeId:challenge.challengeId,otp},challenge.remember); }
    catch (failure) {
      if (failure.name !== 'AbortError') {setError(failure); setOtp('');}
    } finally {setPending(false);}
  }
  return <Stack component="form" spacing={2} onSubmit={verify}>
    <Typography textAlign="center" color="text.secondary" sx={{overflowWrap:'anywhere'}}>
      {t('Enter the six-digit code sent to')} <bdi>{challenge.email}</bdi>
    </Typography>
    {expired ? <Alert severity="warning">{t('Code expired. Sign in again for a new code.')}</Alert>
      : <ErrorNotice error={error}/>}
    <TextField autoFocus required fullWidth label={t('Verification code')} autoComplete="one-time-code"
      value={otp} disabled={pending || expired}
      onChange={event => setOtp(digits(event.target.value).replace(/[^0-9]/g,'').slice(0,6))}
      slotProps={{htmlInput:{inputMode:'numeric',pattern:'[0-9]{6}',dir:'ltr',
        style:{textAlign:'center',fontSize:'1.5rem',fontWeight:700,letterSpacing:'.35em'}}}}/>
    {Number.isFinite(remaining) && !expired && <Typography textAlign="center" variant="body2" color="text.secondary">
      {t('Code expires in')} <bdi>{Math.floor(remaining/60)}:{String(remaining%60).padStart(2,'0')}</bdi>
    </Typography>}
    {!online && <Alert severity="info">{t('You are offline. Connect to continue.')}</Alert>}
    <Button variant="contained" type="submit" size="large" startIcon={<LoginOutlinedIcon/>}
      disabled={!online || pending || expired || otp.length !== 6}>{t(pending ? 'Loading' : 'Verify and sign in')}</Button>
    <Button type="button" disabled={pending} onClick={back}>{t('Back to login')}</Button>
  </Stack>;
}

export function Auth({ register = false }) {
  const { user,ready,t,authenticate } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [recovery,setRecovery]=useState('');
  const [challenge,setChallenge] = useState(null);
  const [emailValue,setEmailValue] = useState('');
  const activeRequest = useRef(null);
  useEffect(() => () => activeRequest.current?.abort(), [register]);
  async function submit(mode,body,rememberChoice) {
    if (activeRequest.current) return;
    const request = new AbortController();
    activeRequest.current = request;
    try {
      const result = await authenticate(mode,body,rememberChoice,request.signal);
      if (request.signal.aborted) return;
      if (result.registered) navigate('/login',{replace:true,state:{registered:true}});
      if (result.challengeId) {
        setVisible(false);
        setEmailValue(result.email);
        setChallenge(result);
      }
    } finally { activeRequest.current = null; }
  }
  const [visible,setVisible] = useState(false);
  const [remember,setRemember] = useState(false);
  if (user) return <Navigate to="/dashboard" replace/>;
  if (!ready) return <Resource resource={{loading:true}}/>;
  const fields = register ? registrationFields : [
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
          <Typography variant="h4" component="h1" sx={{fontSize:{xs:'1.65rem',sm:'2rem'}}}>{t(register ? 'Create a patient account' : challenge ? 'Check your email' : 'Login to Your Account')}</Typography>
          {!register && !challenge && <Typography color="text.secondary" sx={{mt:.85}}>{t('Access the clinic system and manage your work.')}</Typography>}
        </Box>
        {challenge && !register ? <VerifyEmail challenge={challenge} submit={submit} back={() => setChallenge(null)}/> : <>
        {!register && location.state?.registered && <Alert severity="success">{t('Account created. Sign in to continue.')}</Alert>}
        {recovery==='open' && <Recover close={()=>setRecovery('')} complete={()=>setRecovery('done')}/>}
        {recovery==='done' && <Alert severity="success">{t('Password changed. Sign in with the new password.')}</Alert>}
        <Form key={String(register)+recovery} fields={fields} initial={emailValue && !register ? {email:emailValue} : {}}
          validate={register ? validateRegistration : undefined}
          submitLabel={register ? 'Register' : 'Login'} submitIcon={!register && <LoginOutlinedIcon/>}
          submit={body => submit(register ? 'register' : 'login',body,!register && remember)}>
          {!register ? () => <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap">
            <FormControlLabel control={<Checkbox size="small" checked={remember} onChange={(e) => setRemember(e.target.checked)}/>} label={t('Remember me')}/>
            {!__DENTCARE_MOCK__ && <Button type="button" onClick={()=>setRecovery('open')}>{t('Forgot password?')}</Button>}

          </Stack> : undefined}
        </Form>
        {!register && !__DENTCARE_MOCK__ && <Stack direction="row" gap={1} alignItems="center" justifyContent="center" color="text.secondary">
          <MailOutlineIcon fontSize="small"/>
          <Typography variant="body2">{t('After login, check your email for a verification code.')}</Typography>
        </Stack>}
        <Typography component={Link} to={register ? '/login' : '/register'} color="primary.main" variant="body2" sx={{alignSelf:'center',fontWeight:650}}>
          {t(register ? 'Sign in' : 'Register')}
        </Typography>
        </>}
      </Stack>
      <ToothIcon aria-hidden="true" sx={{position:'absolute',bottom:-42,insetInlineEnd:-12,fontSize:156,color:'primary.main',opacity:.065,pointerEvents:'none'}}/>
    </Paper>
  </Box>;
}
