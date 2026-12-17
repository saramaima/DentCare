import { useEffect, useState } from 'react';
import { Alert, AppBar, Box, Button, Divider, Drawer, List as NavList, ListItemButton,
  ListItemText, Toolbar, Typography } from '@mui/material';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { navigation } from '../routes/permissions.js';
import { Notifications } from '../pages/Notifications.jsx';

export function AppLayout() {
  const { user,t,online,signOut } = useApp();
  const [menu,setMenu] = useState(false);
  const [install,setInstall] = useState(null);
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
  const nav = <><Typography component={Link} to="/dashboard" variant="h6" color="primary" sx={{ px:2, py:2, display:'block', textDecoration:'none' }}>DentCare</Typography>
    <Divider/><NavList sx={{ p:1.1 }}>{(navigation[user.role] || []).map((module) =>
      <ListItemButton component={NavLink} to={'/'+module} key={module} onClick={() => setMenu(false)}
        sx={{ borderRadius:1, mb:.45, '&.active':{ bgcolor:'action.selected', color:'primary.main' } }}>
        <ListItemText primary={t(module[0].toUpperCase()+module.slice(1))}/></ListItemButton>)}</NavList></>;
  return <Box sx={{ minHeight:'100dvh' }}>
    <Box component="aside" sx={{ width:218, position:'fixed', insetInlineStart:0, top:0, bottom:0,
      bgcolor:'background.paper', borderInlineEnd:1, borderColor:'divider', display:{ xs:'none', lg:'block' } }}>{nav}</Box>
    <Drawer open={menu} onClose={() => setMenu(false)} anchor={document.documentElement.dir === 'rtl' ? 'right' : 'left'}
      slotProps={{ paper:{ sx:{ width:238 } } }}>{nav}</Drawer>
    <Box sx={{ marginInlineStart:{ lg:'218px' } }}>
      <AppBar position="sticky" color="inherit" elevation={0} sx={{ borderBottom:1, borderColor:'divider' }}>
        <Toolbar sx={{ gap:1, flexWrap:'wrap', py:.4 }}>
          <Button aria-label={t('Open navigation')} onClick={() => setMenu(true)} sx={{ display:{ lg:'none' } }}>DentCare</Button>
          <Typography variant="body2" sx={{ flex:1, minWidth:90, overflowWrap:'anywhere' }}>{user.fullName}</Typography>
          {install && <Button onClick={async () => { await install.prompt(); setInstall(null); }}>{t('Install app')}</Button>}
          <Notifications/>
          <Button size="small" onClick={signOut}>{t('Sign out')}</Button>
        </Toolbar>
      </AppBar>
      <Box component="main" sx={{ mx:'auto', px:{ xs:1.5, sm:3.5 }, py:{ xs:2, md:4 }, maxWidth:1450 }}>
        {!online && <Alert severity="warning" sx={{ mb:2 }}>{t('You are offline. Connect to continue.')}</Alert>}
        <Outlet/>
      </Box>
    </Box>
  </Box>;
}
