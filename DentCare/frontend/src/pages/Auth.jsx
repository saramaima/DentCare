import { Box, Paper, Stack, Typography } from '@mui/material';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Form, Resource } from '../components/Common.jsx';
import { email, password, patientFields } from '../components/formFields.js';
import { useApp } from '../context/AppContext.jsx';
import { clinicDate } from '../i18n/format.js';

export const validateDob = (body) => body.dateOfBirth && body.dateOfBirth > clinicDate() ?
  { dateOfBirth:'Date cannot be in the future' } : {};
export function Auth({ register = false }) {
  const { user,ready,t,authenticate } = useApp();
  const navigate = useNavigate();
  if (user) return <Navigate to="/dashboard" replace/>;
  if (!ready) return <Resource resource={{loading:true}}/>;
  return <Box sx={{ minHeight:'100dvh', display:'grid', placeItems:'center', px:2, py:3 }}>
    <Paper variant="outlined" sx={{ p:{ xs:2.5, sm:4 }, width:'100%', maxWidth:490, borderTop:5, borderTopColor:'primary.main' }}>
      <Stack spacing={2}>
        <Box><Typography variant="h6" color="primary.main">DentCare</Typography>
          <Typography variant="body2" color="text.secondary">{t('Clinic appointment management')}</Typography></Box>
        <Typography variant="h4" component="h1">{t(register ? 'Create a patient account' : 'Sign in')}</Typography>
        <Form key={String(register)} fields={register ? patientFields : [email,{...password,min:0}]}
          validate={register ? validateDob : undefined} submitLabel={register ? 'Register' : 'Sign in'}
          submit={(body) => authenticate(register ? 'register' : 'login', body)} completed={() => navigate('/dashboard',{replace:true})}/>
        <Typography component={Link} to={register ? '/login' : '/register'} color="primary.main">{t(register ? 'Sign in' : 'Register')}</Typography>
      </Stack>
    </Paper>
  </Box>;
}
