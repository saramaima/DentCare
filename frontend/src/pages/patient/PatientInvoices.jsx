import { useState } from 'react';
import { Alert, Box, Button, InputAdornment, Paper, Stack, TextField, Typography } from '@mui/material';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import PaidOutlined from '@mui/icons-material/PaidOutlined';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined';
import SearchOutlined from '@mui/icons-material/SearchOutlined';
import RestartAltOutlined from '@mui/icons-material/RestartAltOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import DownloadOutlined from '@mui/icons-material/DownloadOutlined';
import { api } from '../../api/client.js';
import { DataTable, ErrorNotice, Field, Resource } from '../../components/Common.jsx';
import { useChoices } from '../../hooks/useResource.js';
import { useApp } from '../../context/AppContext.jsx';
import { clinicDate } from '../../i18n/format.js';
import { PatientHeader, PatientMetrics, PatientStatus, patientCard, patientDate, patientPrice, visitService } from './PatientUI.jsx';

const defaults={text:'',status:'',from:'',to:''};
const number=(row)=>row.invoiceNumber || 'INV-'+row.id;
function saveInvoice(title,fields,language) {
  const printable=document.implementation.createHTMLDocument(title);
  printable.documentElement.lang=language;
  printable.documentElement.dir=language==='ar' ? 'rtl' : 'ltr';
  const style=printable.createElement('style');
  style.textContent='body{font:16px system-ui;margin:3rem auto;max-width:42rem;padding:1rem;color:#123047}h1{border-bottom:3px solid #008486;padding-bottom:.7rem}dt{font-weight:bold;margin-top:1rem}dd{margin:0}';
  printable.head.append(style);
  const heading=printable.createElement('h1');
  heading.textContent=title;
  const list=printable.createElement('dl');
  for(const [name,value] of fields) {
    const term=printable.createElement('dt');
    const description=printable.createElement('dd');
    term.textContent=name;
    description.textContent=value;
    list.append(term,description);
  }
  printable.body.append(heading,list);
  const url=URL.createObjectURL(new Blob(['<!doctype html>',printable.documentElement.outerHTML],{type:'text/html;charset=UTF-8'}));
  const link=document.createElement('a');
  link.href=url;
  link.download=title.replace(/[^\w.-]+/g,'-')+'.html';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function PatientInvoices({onView}) {
  const {t,preferences,online}=useApp();
  const language=preferences.language;
  const [query,setQuery]=useState(defaults);
  const [downloading,setDownloading]=useState(null);
  const [downloadError,setDownloadError]=useState(null);
  const invoices=useChoices('/invoices');
  const visits=useChoices(invoices.data?.some((row)=>!row.serviceNameEn && !row.serviceNameAr && !row.serviceName) ? '/appointments' : null);
  const visitIndex=new Map((visits.data || []).map((row)=>[row.id,row]));
  const treatment=(row)=>visitService({...visitIndex.get(row.appointmentId),...row},language);
  const price=(value,row)=>patientPrice(value,language,row?.currency || (__DENTCARE_MOCK__ ? 'USD' : ''));
  const change=(key,value)=>setQuery((old)=>({...old,[key]:value}));
  async function download(row) {
    setDownloading(row.id);setDownloadError(null);
    try {
      const {data}=await api('/invoices/'+row.id);
      saveInvoice(number(data),[
        [t('Treatment'),treatment({...row,...data})],[t('Date'),patientDate(data.createdAt,language)],
        [t('Subtotal'),price(data.subtotal,data)],[t('Discount'),price(data.discount,data)],
        [t('Amount'),price(data.total,data)],[t('Payment status'),t(data.paymentStatus==='PAID' ? 'Paid' : 'Pending')],
      ],language);
    } catch (failure) {setDownloadError(failure);}
    finally {setDownloading(null);}
  }
  const columns=[
    {key:'invoiceNumber',label:'Invoice No.',render:(row)=><Stack direction="row" alignItems="center" gap={.8}><ReceiptLongOutlined color="primary" fontSize="small"/><strong>{number(row)}</strong></Stack>},
    {key:'createdAt',label:'Date',render:(row)=>patientDate(row.createdAt,language)},
    {key:'treatment',label:'Treatment',render:treatment},
    {key:'total',label:'Amount',render:(row)=><strong>{price(row.total,row)}</strong>},
    {key:'paymentStatus',label:'Payment status',render:(row)=><PatientStatus value={row.paymentStatus}/>},
  ];
  return <Stack gap={2.25}>
    <PatientHeader title="My invoices" icon={ReceiptLongOutlined} description="View and manage your treatment invoices and payments."/>
    <ErrorNotice error={downloadError}/>
    <Resource resource={invoices}>{(records)=>{
      const paid=records.filter((row)=>row.paymentStatus==='PAID').length;
      const total=records.reduce((sum,row)=>sum+Math.round(Number(row.total)*100),0)/100;
      const currencies=new Set(records.map((row)=>row.currency).filter(Boolean));
      const term=query.text.trim().toLocaleLowerCase();
      const rows=records.filter((row)=>(!query.status || row.paymentStatus===query.status) &&
        (!term || [number(row),row.id,treatment(row)].some((value)=>String(value).toLocaleLowerCase().includes(term))) &&
        (!query.from || clinicDate(row.createdAt)>=query.from) && (!query.to || clinicDate(row.createdAt)<=query.to))
        .sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
      return <>
        <PatientMetrics items={[
          ['Total invoices',records.length,ReceiptLongOutlined],['Total amount',currencies.size>1 ? '—' : price(total,records[0]),PaidOutlined,'mint'],
          ['Paid invoices',paid,CheckCircleOutline,'mint'],['Pending Invoices',records.filter((row)=>row.paymentStatus==='UNPAID').length,ScheduleOutlined,'amber'],
        ]}/>
        <Paper variant="outlined" sx={patientCard}><Stack direction="row" alignItems="center" gap={1.35} flexWrap="wrap">
          <TextField size="small" type="search" value={query.text} placeholder={t('Search by invoice number or treatment…')} onChange={(event)=>change('text',event.target.value)}
            sx={{flex:'1 1 260px'}} slotProps={{htmlInput:{'aria-label':t('Search by invoice number or treatment…')},input:{startAdornment:<InputAdornment position="start"><SearchOutlined/></InputAdornment>}}}/>
          <Field field={{name:'status',label:'Status',emptyLabel:'All Statuses',options:[['','All Statuses'],['PAID','Paid'],['UNPAID','Pending']]}} value={query.status} set={(value)=>change('status',value)}/>
          <Field field={{name:'from',label:'From date',type:'date',maxValue:query.to || undefined}} value={query.from} set={(value)=>change('from',value)}/>
          <Field field={{name:'to',label:'To date',type:'date',minValue:query.from || undefined}} value={query.to} set={(value)=>change('to',value)}/>
          <Button variant="contained" startIcon={<RestartAltOutlined/>} onClick={()=>setQuery(defaults)}>{t('Clear')}</Button>
        </Stack></Paper>
        {visits.error && <Alert severity="warning">{t('Treatment information is unavailable.')}</Alert>}
        {rows.length ? <Box sx={{'& th, & td':{py:1.45}}}><DataTable rows={rows} columns={columns} actions={(row)=><>
          <Button size="small" variant="outlined" startIcon={<VisibilityOutlined/>} onClick={()=>onView(row)}>{t('View')}</Button>
          <Button size="small" variant="outlined" startIcon={<DownloadOutlined/>} disabled={!online || downloading!==null}
            onClick={()=>download(row)}>{t('Download')}</Button>
        </>}/></Box> : <Alert severity="info">{t('No results')}</Alert>}
      </>;
    }}</Resource>
  </Stack>;
}
