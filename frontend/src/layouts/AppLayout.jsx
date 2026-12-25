import { doctorAvatar } from '../pages/doctor/DoctorUI.jsx';
import { useDoctorUpdates } from '../pages/doctor/updatePreferences.js';
import { useEffect, useState } from 'react';
import { Alert, AppBar, Avatar, Box, Button, Divider, Drawer, InputAdornment, List as NavList, ListItemButton, MenuItem, TextField,
  ListItemIcon, ListItemText, Stack, ToggleButton, ToggleButtonGroup, Toolbar, Typography } from '@mui/material';
import LogoutOutlined from '@mui/icons-material/LogoutOutlined';
import MenuOutlined from '@mui/icons-material/MenuOutlined';
import ExpandMoreOutlined from '@mui/icons-material/ExpandMoreOutlined';
import LanguageOutlined from '@mui/icons-material/LanguageOutlined';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { navigation } from '../routes/permissions.js';
import { Notifications } from '../pages/Notifications.jsx';
import { Brand, ToothIcon } from '../components/Brand.jsx';
import { portalIcons } from '../components/PortalIcons.jsx';
import { PortalSearch } from './PortalSearch.jsx';
import { errorLabel } from '../i18n/index.js';

const width = 220;
export function AppLayout() {
  const { user,t,online,signOut,preferences,savePreferences } = useApp();
  const {pathname} = useLocation();
  const [menu,setMenu] = useState(false);
  const [collapsed,setCollapsed] = useState(false);
  const adminReference = user.role === 'ADMIN' && ['/dashboard','/appointments','/doctors','/patients','/services','/invoices','/settings'].includes(pathname);
  const compactHeader = adminReference && ['/appointments','/doctors'].includes(pathname);
  const hideSidebar = compactHeader && collapsed;
  const [install,setInstall] = useState(null);
  const [error,setError] = useState(null);
  const [saving,setSaving] = useState(false);
  const patient = user.role === 'PATIENT';
  const doctor = user.role === 'DOCTOR';
  const showDoctorUpdates = useDoctorUpdates(doctor ? user.id : null);
  const doctorLocalSection = doctor && ['/appointments','/patients','/services'].includes(pathname);
  const patientLightNav = patient && ['/doctors','/services'].includes(pathname) && preferences.theme !== 'dark';
  const darkNav = user.role !== 'ADMIN' && !patientLightNav;
  const desktopWidth = doctor ? 'clamp(218px, 16.7vw, 276px)' : darkNav && !patient ? width+'px' : 'clamp(218px, 17.7vw, 286px)';
  const role = {ADMIN:'Admin',DOCTOR:'Doctor',PATIENT:'Patient'}[user.role];
  const initial = user.fullName?.split(/\s+/).slice(0,2).map((name) => name[0]).join('').toUpperCase();
  const label = (module) => user.role === 'PATIENT' && ['appointments','invoices'].includes(module)
    ? 'My '+module : module[0].toUpperCase()+module.slice(1);
  useEffect(() => {
    const ready = (event) => { event.preventDefault(); setInstall(event); };
    const installed = () => setInstall(null);
    window.addEventListener('beforeinstallprompt',ready);
    window.addEventListener('appinstalled',installed);
    return () => {
      window.removeEventListener('beforeinstallprompt',ready);
      window.removeEventListener('appinstalled',installed);
    };
  }, []);
  async function selectLanguage(language) {
    if (!language || language === preferences.language) return;
    setSaving(true); setError(null);
    try { await savePreferences({...preferences,language}); }
    catch (e) { setError(e); }
    finally { setSaving(false); }
  }
  const nav = <Stack sx={{
    minHeight:'100%', color:darkNav ? '#e4fbfa' : 'text.primary', position:'relative', overflow:'hidden',
    bgcolor:darkNav ? '#064453' : 'background.paper',
    backgroundImage:darkNav ? 'linear-gradient(157deg,#073e50 5%,#005366 64%,#007584 100%)' : 'linear-gradient(180deg,transparent 18%,rgba(149,222,224,.15) 100%)',
    '&:after':{content:'""',position:'absolute',zIndex:0,width:'155%',height:100,bottom:-56,insetInlineStart:-45,borderRadius:'53% 65% 0 0',background:darkNav ? '#8de8e326' : '#29b8b01b',transform:'rotate(-16deg)'},
  }}>
    <Box component={Link} className={patient ? 'patient-brand' : doctor ? 'doctor-brand' : undefined} to="/dashboard" onClick={() => setMenu(false)} sx={{ px:adminReference || patient || doctor ? 3 : 2, py:adminReference || patient || doctor ? 2.95 : 2.5, color:darkNav ? '#e8fffe' : 'primary.main', textDecoration:'none' }}><Brand large={adminReference || patient || doctor}/></Box>
    {patient && ['/appointments','/doctors'].includes(pathname) && <Box sx={{alignSelf:'start',mx:2.6,mb:1.55,px:1.45,py:.6,borderRadius:12,
      bgcolor:patientLightNav ? '#d7f3f2' : '#abede327',fontWeight:720,fontSize:'.82rem'}}>{t('Patient Portal')}</Box>}
    <Divider sx={{opacity:darkNav ? .35 : .8}}/>
    <NavList component="nav" aria-label={t('Open navigation')} sx={{ p:1.25, pt:adminReference || patient || doctor ? 2.5 : 1.6, position:'relative', zIndex:1 }}>
      {(navigation[user.role] || []).map((module) => {
        const Icon = portalIcons[module];
        return <ListItemButton component={NavLink} to={'/'+module} key={module} onClick={() => setMenu(false)}
          sx={{ borderRadius:1.75, mb:adminReference || patient || doctor ? .45 : .35, minHeight:adminReference || patient || doctor ? 55 : 46, '&.active':{ bgcolor:(doctorLocalSection || patient && ['/appointments','/settings','/doctors'].includes(pathname)) ? '#beeeee' : darkNav ? '#12a199' : adminReference && pathname !== '/dashboard' ? '#d1f0ef' : '#008486', color:(doctorLocalSection || patient && ['/appointments','/settings','/doctors'].includes(pathname) || adminReference && pathname !== '/dashboard') ? '#07565f' : '#fff' } }}>
          <ListItemIcon sx={{ color:'inherit', minWidth:adminReference || patient || doctor ? 45 : 35 }}><Icon fontSize="small"/></ListItemIcon>
          <ListItemText primary={t(label(module))} slotProps={{primary:{fontSize:adminReference || patient || doctor ? '.99rem' : '.89rem',fontWeight:650}}}/>
        </ListItemButton>;
      })}
    </NavList>
    <ToothIcon aria-hidden="true" sx={{position:'absolute',bottom:51,insetInlineEnd:8,fontSize:patient || doctor ? 143 : 108,color:darkNav?'#8be1db25':'#27afa71a',transform:'rotate(14deg)'}}/>
    <Box sx={{mt:'auto',p:1.75,pb:3,zIndex:1}}>
      <Button fullWidth startIcon={<LogoutOutlined fontSize="small"/>} variant={darkNav ? 'outlined' : 'text'} onClick={signOut}
        sx={{justifyContent:'flex-start',color:'inherit',borderColor:darkNav?'#8be1db80':undefined}}>{t(patient || doctor ? 'Log out' : 'Sign out')}</Button>
    </Box>
  </Stack>;
  return <Box sx={{ minHeight:'100dvh' }}>
    <Box component="aside" sx={{ width:desktopWidth, position:'fixed', insetInlineStart:0, top:0, bottom:0,
      borderInlineEnd:1, borderColor:'divider', display:{ xs:'none', lg:hideSidebar ? 'none' : 'block' } }}>{nav}</Box>
    <Drawer open={menu} onClose={() => setMenu(false)} anchor="left" slotProps={{paper:{sx:{width:width+10}}}}>{nav}</Drawer>
    <Box sx={{ marginInlineStart:{ lg:hideSidebar ? 0 : desktopWidth }, ...((adminReference || patient || doctor) && {minHeight:'100dvh',bgcolor:(theme) => theme.palette.mode === 'dark' ? 'background.default' : '#f8fafc'}) }}>
      <AppBar position="sticky" color="inherit" elevation={0} sx={{ borderBottom:1, borderColor:'divider', bgcolor:'background.paper' }}>
        <Toolbar sx={{ gap:1.1, py:.75, minHeight:adminReference || patient || doctor ? {md:'80px !important'} : undefined, justifyContent:'space-between',flexWrap:{xs:'wrap',md:'nowrap'} }}>
          <Button size="small" startIcon={<MenuOutlined/>} aria-label={t('Open navigation')} onClick={() => setMenu(true)} sx={{display:{lg:'none'}}}>DentCare</Button>
          {patient && pathname === '/dashboard' && <Typography variant="h6" sx={{display:{xs:'none',lg:'block'}}}>{t('Patient Portal')}</Typography>}
          {compactHeader ? <Button aria-label={t('Toggle sidebar')} onClick={() => setCollapsed(!collapsed)} sx={{display:{xs:'none',lg:'inline-flex'},minWidth:28}}>
            <MenuOutlined/>
          </Button> : <Box sx={{order:{xs:2,md:0}, flex:{xs:'1 1 100%',md:'0 1 auto'}}}><PortalSearch adminPresentation={adminReference || patient || doctor} searchPlaceholder={doctor ? 'Search patients, appointments, or services…' : patient ? 'Search doctors, services, or appointments…' : adminReference && pathname === '/patients' ? 'Search in DentCare' : undefined}/></Box>}
          <Stack direction="row" alignItems="center" gap={{xs:.7,sm:1.5}} sx={{ml:'auto'}}>
            {install && <Button size="small" onClick={async () => {await install.prompt(); setInstall(null);}}>{t('Install app')}</Button>}
            {adminReference ? <TextField select size="small" value={preferences.language} disabled={!online || saving}
              onChange={(event) => selectLanguage(event.target.value)} sx={{minWidth:89,'& .MuiOutlinedInput-root':{borderRadius:12}}}
              slotProps={{select:{inputProps:{'aria-label':t('Language')}},input:{startAdornment:<InputAdornment position="start"><LanguageOutlined fontSize="small"/></InputAdornment>}}}>
              <MenuItem value="en">EN</MenuItem><MenuItem value="ar">عربي</MenuItem>
            </TextField> :
              <ToggleButtonGroup exclusive size="small" disabled={!online || saving} value={preferences.language} aria-label={t('Language')}
                onChange={(_,language) => selectLanguage(language)} sx={{'& .MuiToggleButton-root':{px:patient ? 1.65 : 1,py:patient ? .65 : .4,fontSize:'.72rem'}, '& .Mui-selected':{fontWeight:800,...(patient && {bgcolor:'primary.main',color:'primary.contrastText'})}}}>
                <ToggleButton value="en" aria-label={t('English')}>EN</ToggleButton>
                <ToggleButton value="ar" aria-label={t('Arabic')}>{patient ? 'عربي' : 'ع'}</ToggleButton>
              </ToggleButtonGroup>}
            <Notifications hideIndicator={doctor && !showDoctorUpdates} indicatorColor={doctor ? 'error' : 'primary'}/>
            <Stack component={Link} to={patient ? '/settings?account=1' : '/settings'} direction="row" alignItems="center" gap={.8} sx={{textDecoration:'none',color:'inherit',minWidth:0}}>
              <Avatar src={doctor ? doctorAvatar(user) : undefined} sx={{width:doctor ? 42 : 34,height:doctor ? 42 : 34, bgcolor:'primary.main',color:'primary.contrastText',fontSize:'.78rem',fontWeight:700}}>{initial}</Avatar>
              <Box sx={{display:{xs:'none',sm:'block'}}}><Typography variant="body2" fontWeight={700}>{adminReference ? t('Admin') : user.fullName}</Typography><Typography variant="caption" color="text.secondary">{t(adminReference ? 'System Administrator' : role)}</Typography></Box>
              {(adminReference || patient || doctor) && <ExpandMoreOutlined sx={{fontSize:17,display:{xs:'none',sm:'block'}}}/>}
            </Stack>
          </Stack>
        </Toolbar>
      </AppBar>
      <Box component="main" sx={{ mx:'auto', px:{ xs:1.5, sm:3.25 }, py:{ xs:2, md:adminReference ? pathname === '/dashboard' ? 0 : 3.3 : 2.8 }, maxWidth:1530 }}>
        {!online && <Alert severity="warning" sx={{ mb:2 }}>{t('You are offline. Connect to continue.')}</Alert>}
        {error && <Alert severity="error" sx={{mb:2}} onClose={() => setError(null)}>{t(errorLabel(error))}</Alert>}
        <Outlet/>
      </Box>
    </Box>
  </Box>;
}
