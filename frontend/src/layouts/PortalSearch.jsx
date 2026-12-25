import { useEffect, useState } from 'react';
import { Autocomplete, InputAdornment, TextField } from '@mui/material';
import SearchOutlined from '@mui/icons-material/SearchOutlined';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { serviceName } from '../i18n/format.js';

export function PortalSearch({adminPresentation = false, searchPlaceholder}) {
  const { user,t,preferences } = useApp();
  const [input,setInput] = useState('');
  const [value,setValue] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {setInput(''); setValue('');},[location.pathname]);
  useEffect(() => {
    const timer = setTimeout(() => setValue(input.trim()),250);
    return () => clearTimeout(timer);
  },[input]);
  const scope = (allowed) => value.length >= 2 && allowed.includes(user.role);
  const query = {search:value,page:1,limit:5};
  const appointments = useResource(scope(['ADMIN','DOCTOR','PATIENT']) ? '/appointments' : null,query);
  const doctors = useResource(scope(['ADMIN','PATIENT']) ? '/doctors' : null,query);
  const patients = useResource(scope(['ADMIN','DOCTOR']) ? '/patients' : null,query);
  const services = useResource(scope(['ADMIN','DOCTOR','PATIENT']) ? '/services' : null,query);
  const options = [
    ...(appointments.data || []).map((row) => ({group:'Appointments',title:(preferences.language === 'ar' ? row.serviceNameAr : row.serviceNameEn) || row.doctorName,href:'/appointments?view='+row.id})),
    ...(doctors.data || []).map((row) => ({group:'Doctors',title:row.fullName,href:'/doctors/'+row.id})),
    ...(patients.data || []).map((row) => ({group:'Patients',title:row.fullName,href:'/patients/'+row.id})),
    ...(services.data || []).map((row) => ({group:'Services',title:serviceName(row,preferences.language),href:'/services?search='+encodeURIComponent(serviceName(row,preferences.language))})),
  ];
  const resources = [appointments,doctors,patients,services];
  const placeholder = searchPlaceholder || (adminPresentation ? 'Search for a patient, doctor, or appointment…' : 'Search in DentCare');
  return <Autocomplete size="small" value={null} inputValue={input} inputMode="search" options={options}
    forcePopupIcon={adminPresentation ? false : undefined} filterOptions={(items) => items} getOptionLabel={(item) => item.title} getOptionKey={(item) => item.href}
    groupBy={(item) => t(item.group)} loading={resources.some((resource) => resource.loading)}
    loadingText={t('Loading')} noOptionsText={t(input.trim().length < 2 ? 'Type at least 2 characters' :
      resources.some((resource) => resource.error) ? 'Something went wrong. Please try again.' : 'No results')}
    onInputChange={(_,text,reason) => {if (reason !== 'reset') setInput(text);}}
    onChange={(_,item) => {if (item) { navigate(item.href); setInput(''); setValue(''); }}}
    sx={{width:{xs:'100%',md:adminPresentation ? 'min(38vw, 590px)' : 410},'& .MuiOutlinedInput-root':{borderRadius:12,bgcolor:'action.hover'}}}
    renderInput={(params) => <TextField {...params} placeholder={t(placeholder)} inputProps={{...params.inputProps,'aria-label':t('Search in DentCare')}}
      InputProps={{...params.InputProps,startAdornment:<InputAdornment position="start"><SearchOutlined fontSize="small"/></InputAdornment>}}/>}
  />;
}
