import { PatientInvoices } from './patient/PatientInvoices.jsx';
import { useState } from 'react';
import { Button, Stack, Typography } from '@mui/material';
import AddOutlined from '@mui/icons-material/AddOutlined';
import { api } from '../api/client.js';
import { ConfirmAction, Form, Modal, Page, Resource, Status } from '../components/Common.jsx';
import { useApp } from '../context/AppContext.jsx';
import { useChoices, useResource } from '../hooks/useResource.js';
import { displayTime, money } from '../i18n/format.js';
import { AdminAction, AdminList, AdminMenu, AdminStatus, RecordName } from './admin/AdminList.jsx';
import { dateOnly, invoiceDueDate, invoiceStatus } from './admin/adminDisplay.js';

export function Invoices() {
  const { user,t,preferences } = useApp();
  const admin = user.role === 'ADMIN';
  const l = preferences.language;
  const [dialog,setDialog] = useState(null);
  const [revision,setRevision] = useState(0);
  const appointmentChoices = useChoices(dialog?.mode === 'create' ? '/appointments' : null,{status:'COMPLETED'});
  const record = useResource(dialog?.mode === 'view' ? '/invoices/'+dialog.row.id : null);
  const close = () => setDialog(null);
  const finish = () => { close(); setRevision((v) => v+1); };
  const columns = [
    {key:'id',label:'ID'},{key:'appointmentId',label:'Appointment'},{key:'patientName',label:'Patient'},
    ...[['subtotal','Subtotal'],['discount','Discount'],['total','Total']].map(([key,label]) => ({key,label,render:(r) => money(r[key],l)})),
    {key:'paymentStatus',label:'Payment status',render:(r) => <Status value={r.paymentStatus}/>},
    {key:'createdAt',label:'Date',render:(r) => displayTime(r.createdAt,l)},
  ];
  const adminColumns = [
    {key:'id',label:'Invoice #',render:(row) => row.invoiceNumber || 'INV-'+row.id},
    {key:'patientName',label:'Patient',render:(row) => <RecordName text={row.patientName}/>},
    {key:'createdAt',label:'Issue Date',render:(row) => dateOnly(row.createdAt,l)},
    {key:'dueAt',label:'Due Date',render:(row) => dateOnly(invoiceDueDate(row),l)},
    {key:'total',label:'Amount',render:(row) => <Typography fontWeight={740}>{money(row.total,l)}</Typography>},
    {key:'paymentStatus',label:'Payment status',render:(row) => {
      const [state,text] = invoiceStatus(row);
      return <AdminStatus state={state} text={text}/>;
    }},
  ];
  const create = <Button variant="contained" startIcon={<AddOutlined/>} onClick={() => setDialog({mode:'create'})}>{t('Create Invoice')}</Button>;
  const Layout=admin ? Page : Stack;
  const layout=admin ? {adminReference:true,title:'Invoices',module:'invoices',description:'View and manage all patient invoices and payments.'} : {};
  return <Layout {...layout}>
    {admin ? <AdminList path="/invoices" columns={adminColumns} pageSize={5} refreshKey={revision}
      searchLabel="Search by invoice number or patient name…" action={create}
      filters={[{name:'paymentStatus',label:'Payment status',emptyLabel:'All',options:[['','All'],['PAID','Paid'],['UNPAID','Pending']]}]}
      actions={(row) => <>
        <AdminAction kind="view" label="View" onClick={() => setDialog({mode:'view',row})}/>
        <AdminMenu items={[
          {label:'Invoice details',run:() => setDialog({mode:'view',row})},
          ...(row.paymentStatus === 'UNPAID' ? [{label:'Mark paid',run:() => setDialog({mode:'pay',row})}] : []),
        ]}/>
      </>}/> : <PatientInvoices onView={(row)=>setDialog({mode:'view',row})}/>}
    {dialog?.mode === 'create' && <Modal title="Create invoice" close={close}><Resource resource={appointmentChoices} empty>{(rows) =>
      <Form fields={[{name:'appointmentId',label:'Appointment',options:rows.map((r) => [r.id,r.id+' · '+r.patientName+' · '+money(r.bookedPrice,l)]),required:true,number:true},
        {name:'discount',label:'Discount',type:'number',minValue:0,required:true}]}
        initial={{discount:'0.00'}} validate={({appointmentId,discount}) => Number(discount) > Number(rows.find((r) => r.id === appointmentId)?.bookedPrice) ? {discount:'Invalid value'} : {}}
        submit={(body) => api('/invoices',{method:'POST',body})} completed={finish}/>}</Resource></Modal>}
    {dialog?.mode === 'pay' && <ConfirmAction title="Mark paid" close={close}
      submit={() => api('/invoices/'+dialog.row.id+'/payment',{method:'PATCH',body:{paymentStatus:'PAID'}})} completed={finish}/>}
    {dialog?.mode === 'view' && <Modal title="Invoice details" close={close}><Resource resource={record}>{(row) =>
      <Stack gap={1}>{columns.map((c) => <Stack key={c.key} direction="row" gap={1}><Typography fontWeight={650}>{t(c.label)}</Typography>{c.render ? c.render(row) : row[c.key]}</Stack>)}
        {row.paidAt && <Typography>{t('Paid at')} · {displayTime(row.paidAt,l)}</Typography>}</Stack>}</Resource></Modal>}
  </Layout>;
}
