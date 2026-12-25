import { Box, Stack, SvgIcon, Typography } from '@mui/material';
import { useApp } from '../context/AppContext.jsx';

export function ToothIcon(props) {
  return <SvgIcon viewBox="0 0 48 48" {...props}>
    <path d="M24 9c-3.2 0-6.6-3-11.4-2.6C6.4 6.9 3.8 12.4 5 18.8c1.3 6.4 4.3 8.3 5.4 15.9.7 5 2.2 7.5 5 7.5 3 0 4.2-5.3 5.4-9.5.8-2.8 1.9-4.4 3.2-4.4s2.4 1.6 3.2 4.4c1.2 4.2 2.4 9.5 5.4 9.5 2.8 0 4.3-2.5 5-7.5 1.1-7.6 4.1-9.5 5.4-15.9 1.2-6.4-1.4-11.9-7.6-12.4C30.6 6 27.2 9 24 9Z" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinejoin="round"/>
    <path d="M21 9c3.3 1.3 6.1 2.4 10.6.6" stroke="currentColor" fill="none" strokeWidth="1.9" strokeLinecap="round"/>
  </SvgIcon>;
}

export function Brand({ vertical = false, large = false }) {
  const { t } = useApp();
  return <Stack direction={vertical ? 'column' : 'row'} alignItems="center" justifyContent={vertical ? 'center' : 'flex-start'} spacing={vertical ? .15 : 1}>
    <ToothIcon sx={{ fontSize:large ? (vertical ? 78 : 52) : 36, color:'inherit' }}/>
    <Box sx={{ textAlign:vertical ? 'center' : 'start' }}>
      <Typography component="span" sx={{ display:'block', fontWeight:850, letterSpacing:'-.045em', lineHeight:1, fontSize:large ? (vertical ? '2.75rem' : '2.1rem') : '1.34rem' }}>DentCare</Typography>
      <Typography component="span" sx={{ display:'block', mt:.45, fontSize:large ? '.96rem' : '.60rem', fontWeight:550 }}>{t('Dental Clinic Management')}</Typography>
    </Box>
  </Stack>;
}
