import { useEffect, useState } from 'react';
import { Stack, Tooltip, Typography } from '@mui/material';
import MailOutline from '@mui/icons-material/MailOutline';
import LocalPhoneOutlined from '@mui/icons-material/LocalPhoneOutlined';
import { api } from '../../api/client.js';
import { DataTable } from '../../components/Common.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { AdminAction, AdminList, AdminStatus, RecordName } from './AdminList.jsx';
import { dateOnly } from './adminDisplay.js';

const genderLabels = new Map([['m','Male'],['male','Male'],['f','Female'],['female','Female'],['other','Other']]);

function patientGender(row) {
  const value = String(row.gender || '').trim();
  return genderLabels.get(value.toLowerCase()) || value;
}

function PatientRows({rows,actions,from}) {
  const {t,preferences} = useApp();
  const [visits,setVisits] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    const pending = rows.filter((row) => row.lastVisitAt === undefined);
    setVisits({});
    if (pending.length) {
      Promise.all(pending.map(async ({id}) => {
        try {
          const {data} = await api('/appointments',{query:{patientId:id,status:'COMPLETED',sortBy:'startAt',sortOrder:'desc',page:1,limit:1},signal:controller.signal});
          return [id,{date:data[0]?.startAt || null}];
        } catch {
          return [id,{failed:true}];
        }
      })).then((entries) => {
        if (!controller.signal.aborted) setVisits(Object.fromEntries(entries));
      });
    }
    return () => controller.abort();
  },[rows]);
  const columns = [
    {key:'number',label:'#',render:(row) => from+rows.indexOf(row)},
    {key:'fullName',label:'Patient Name',render:(row) => <RecordName text={row.fullName}/>},
    {key:'phone',label:'Phone',render:(row) => row.phone ? <Stack direction="row" alignItems="center" gap={.65}><LocalPhoneOutlined fontSize="small"/>
      <Typography variant="body2" dir="ltr" sx={{overflowWrap:'anywhere'}}>{row.phone}</Typography></Stack> : '—'},
    {key:'email',label:'Email',render:(row) => row.email ? <Stack direction="row" alignItems="center" gap={.65}><MailOutline fontSize="small"/>
      <Typography variant="body2" sx={{overflowWrap:'anywhere'}}>{row.email}</Typography></Stack> : '—'},
    {key:'dateOfBirth',label:'Date of Birth',render:(row) => dateOnly(row.dateOfBirth,preferences.language)},
    {key:'lastVisitAt',label:'Last Visit',render:(row) => {
      const value = row.lastVisitAt === undefined ? visits[row.id] : {date:row.lastVisitAt};
      if (!value) return <Typography component="span" variant="caption" role="status">{t('Loading')}</Typography>;
      if (value.failed) return <Tooltip title={t('Last visit is unavailable.')}><span>—</span></Tooltip>;
      return dateOnly(value.date,preferences.language);
    }},
    {key:'isActive',label:'Status',render:(row) => <AdminStatus state={row.isActive ? 'good' : 'off'} text={row.isActive ? 'Active' : 'Inactive'}/>},
  ];
  return <DataTable rows={rows} columns={columns} actions={actions}/>;
}

export function AdminPatients({search,revision,onEdit,onDeactivate}) {
  return <AdminList key={search} path="/patients" initialSearch={search} pageSize={5} refreshKey={revision} reset iconReset facetsFirst
    searchLabel="Search by name, phone or email…" searchWidth={560} columns={[]} filterPadding={{xs:1.5,lg:2.75}}
    sectionSpacing={{xs:2.35,lg:3.5}} tableCellPadding={1.9}
    filters={[{name:'isActive',label:'Status',emptyLabel:'All Status',sx:{minWidth:{xs:160,xl:250}},
      options:[['','All Status'],['true','Active'],['false','Inactive']]}]}
    facets={[{name:'gender',label:'Gender',all:'All Genders',value:patientGender,sx:{minWidth:{xs:160,xl:250}}}]}
    renderTable={(rows,actions,from) => <PatientRows rows={rows} actions={actions} from={from}/>}
    actions={(row) => <>
      <AdminAction kind="view" label="View" to={'/patients/'+row.id}/>
      <AdminAction kind="edit" label="Edit" onClick={() => onEdit(row)}/>
      <AdminAction kind={row.isActive?'remove':'edit'} label={row.isActive?'Deactivate':'Activate'} onClick={() => onDeactivate(row)}/>
    </>}/>;
}
