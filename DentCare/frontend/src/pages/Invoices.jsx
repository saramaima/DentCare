import { useState } from 'react';
import { Button, Stack, Typography } from '@mui/material';
import { api } from '../api/client.js';
import { ConfirmAction, Form, List, Modal, Page, Resource, Status } from '../components/Common.jsx';
import { dates } from '../components/formFields.js';
import { useApp } from '../context/AppContext.jsx';
import { useChoices, useResource } from '../hooks/useResource.js';
import { displayTime, money } from '../i18n/format.js';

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
  return <Page title="Invoices" action={admin && <Button variant="contained" onClick={() => setDialog({mode:'create'})}>{t('Create invoice')}</Button>}>
    <List path="/invoices" columns={columns} filters={[...dates,{name:'paymentStatus',label:'Payment status',options:[['','All'],['PAID','PAID'],['UNPAID','UNPAID']]}]}
      sorts={[['createdAt','Date'],['total','Total'],['paymentStatus','Payment status']]} refreshKey={revision} done={revision > 0}
      actions={(row) => <><Button size="small" onClick={() => setDialog({mode:'view',row})}>{t('View')}</Button>
        {admin && row.paymentStatus === 'UNPAID' && <Button size="small" onClick={() => setDialog({mode:'pay',row})}>{t('Mark paid')}</Button>}</>}/>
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
  </Page>;
}
