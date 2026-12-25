import { useState } from 'react';
import { Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControlLabel, InputAdornment, MenuItem, Paper, Stack, Switch, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Typography, Pagination } from '@mui/material';
import { useApp } from '../context/AppContext.jsx';
import { errorLabel } from '../i18n/index.js';
import { useResource } from '../hooks/useResource.js';
import SearchOutlined from '@mui/icons-material/SearchOutlined';
import RestartAltOutlined from '@mui/icons-material/RestartAltOutlined';
import { portalIcons } from './PortalIcons.jsx';

export function Page({ title, description, action, module, illustrated = false, adminReference = false, children }) {
  const { t } = useApp();
  const Icon = portalIcons[module || title.toLowerCase()];
  return <Stack spacing={adminReference ? 2.65 : 2.05}>
    <Stack direction={{ xs:'column', sm:'row' }} justifyContent="space-between" alignItems={{ sm:'center' }} gap={1.5}
      sx={{py:illustrated ? 2.5 : adminReference ? 1.1 : .6,px:illustrated ? 2 : 0,borderRadius:2,overflow:'hidden',
        ...(illustrated && {backgroundImage:'linear-gradient(90deg,rgba(232,248,249,1) 38%,rgba(215,242,243,.9) 62%,rgba(96,164,173,.20)),url(/dentcare-clinic.webp)', backgroundPosition:'center, right 56%',backgroundSize:'cover',color:'#152b3d'})}}>
      <Stack direction="row" alignItems="center" gap={1.4} sx={{minWidth:0}}>
        {Icon && <Box sx={{display:'grid',placeItems:'center',width:adminReference ? 61 : 52,height:adminReference ? 61 : 52,flexShrink:0,borderRadius:2.4,bgcolor:'primary.light',color:'primary.dark'}}><Icon sx={{fontSize:29}}/></Box>}
        <Box sx={{minWidth:0}}><Typography variant="h4" component="h1">{t(title)}</Typography>
          {description && <Typography variant="body2" color={illustrated ? '#35535b' : 'text.secondary'} sx={{ mt:.3 }}>{t(description)}</Typography>}</Box>
      </Stack>
      {action}
    </Stack>
    {children}
  </Stack>;
}

export function ErrorNotice({ error, retry }) {
  const { t } = useApp();
  return error && <Alert severity="error" action={retry && <Button color="inherit" onClick={retry}>{t('Try again')}</Button>}>{t(errorLabel(error))}</Alert>;
}
export function Resource({ resource, children, empty }) {
  const { t } = useApp();
  if (resource.loading) return <Box role="status" sx={{ p:4, textAlign:'center' }}><CircularProgress size={24} aria-label={t('Loading')}/></Box>;
  if (resource.error) return <ErrorNotice error={resource.error} retry={resource.refresh}/>;
  if (resource.data == null || (empty && resource.data.length === 0)) return <Alert severity="info">{t('No results')}</Alert>;
  return children(resource.data, resource.meta);
}

export function Status({ value }) {
  const { t } = useApp();
  return <Chip size="small" sx={{fontWeight:700, fontSize:'.72rem'}} label={t(value)} color={
    ['COMPLETED','PAID','Active'].includes(value) ? 'success' : value === 'CONFIRMED' ? 'info' : value === 'CANCELLED' ? 'error' :
      ['IN_PROGRESS','UNPAID'].includes(value) ? 'warning' : 'default'
  }/>;
}
export function DataTable({ rows, columns, actions }) {
  const { t } = useApp();
  function render(row, column) { return column.render ? column.render(row) : row[column.key] ?? '—'; }
  return <>
    <TableContainer component={Paper} variant="outlined" sx={{ display:{ xs:'none', md:'block' } }}>
      <Table size="small">
        <TableHead><TableRow>{columns.map((c) => <TableCell scope="col" key={c.key}>{c.header ? c.header() : t(c.label)}</TableCell>)}
          {actions && <TableCell scope="col">{t('Actions')}</TableCell>}</TableRow></TableHead>
        <TableBody>{rows.map((r) => <TableRow hover key={r.id}>{columns.map((c) => <TableCell key={c.key}>{render(r,c)}</TableCell>)}
          {actions && <TableCell><Stack direction="row" flexWrap="wrap" gap={.35}>{actions(r)}</Stack></TableCell>}</TableRow>)}</TableBody>
      </Table>
    </TableContainer>
    <Stack gap={1.2} sx={{ display:{ xs:'flex', md:'none' } }}>
      {rows.map((r) => <Paper variant="outlined" component="article" key={r.id} sx={{ p:1.7 }}>
        <Box component="dl" sx={{ m:0, display:'grid', gridTemplateColumns:'minmax(0,1fr) minmax(0,1.35fr)', columnGap:1.2, rowGap:.75 }}>
          {columns.map((c) => <Box key={c.key} sx={{ display:'contents' }}><Typography component="dt" variant="body2" color="text.secondary">{t(c.label)}</Typography>
            <Box component="dd" sx={{ m:0, overflowWrap:'anywhere', fontSize:'.9rem' }}>{render(r,c)}</Box></Box>)}
        </Box>
        {actions && <Stack direction="row" flexWrap="wrap" gap={.4} mt={1}>{actions(r)}</Stack>}
      </Paper>)}
    </Stack>
  </>;
}

export function List({ path, columns, filters = [], sorts = [], extraQuery = {}, actions, refreshKey, initial = {}, done, renderRows, searchLabel = 'Search' }) {
  const { t } = useApp();
  const defaultQuery = {page:1,limit:10,search:'',sortBy:'',sortOrder:'asc',...initial};
  const [query,setQuery] = useState(defaultQuery);
  const resource = useResource(path, { ...query, ...extraQuery }, refreshKey);
  const set = (name,value) => setQuery((old) => ({ ...old, [name]:value, ...(name === 'page' ? {} : {page:1}) }));
  return <Stack spacing={1.6}>
    <Paper variant="outlined" sx={{ p:1.5 }}><Stack direction="row" flexWrap="wrap" gap={1.3}>
      <TextField size="small" type="search" label={t(searchLabel)} slotProps={{input:{startAdornment:<InputAdornment position="start"><SearchOutlined fontSize="small"/></InputAdornment>}}} value={query.search} onChange={(e) => set('search',e.target.value)} sx={{ flex:'1 0 160px' }}/>
      {filters.map((field) => <Field key={field.name} field={field} value={query[field.name]} set={(value) => set(field.name,value)}/>)}
      {!!sorts.length && <Field field={{ name:'sortBy',label:'Sort', options:[['','Choose an option'],...sorts] }} value={query.sortBy} set={(value) => set('sortBy',value)}/>}
      {!!query.sortBy && <Field field={{ name:'sortOrder',label:'Order',options:[['asc','Ascending'],['desc','Descending']] }} value={query.sortOrder} set={(value) => set('sortOrder',value)}/>}
      <Button startIcon={<RestartAltOutlined fontSize="small"/>} onClick={() => setQuery(defaultQuery)}>{t('Reset filters')}</Button>
    </Stack></Paper>
    {done && <Alert severity="success">{t('Saved successfully')}</Alert>}
    <Resource resource={resource} empty>{(rows, meta) => <>
      {renderRows ? renderRows(rows,actions) : <DataTable rows={rows} columns={columns} actions={actions}/>}
      {meta && <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
        <Field field={{ name:'limit',label:'Rows per page',options:[10,25,50,100].map((n) => [n,String(n)]) }} value={query.limit} set={(value) => set('limit',Number(value))}/>
        <Pagination size="small" color="primary" shape="rounded" count={meta.totalPages || 1}
          page={meta.page} onChange={(_,page) => set('page',page)}
          getItemAriaLabel={(type,page) => type === 'next' ? t('Next page') : type === 'previous' ? t('Previous page') : t('Page')+' '+page}/>
      </Stack>}
    </>}</Resource>
    {!resource.loading && !resource.error && resource.data?.length === 0 && query.page > 1 &&
      <Button onClick={() => set('page',query.page - 1)}>{t('Previous page')}</Button>}
  </Stack>;
}

export function Field({ field, value, set, error }) {
  const { t } = useApp();
  if (field.type === 'boolean') return <FormControlLabel label={t(field.label)} control={<Switch disabled={field.disabled} slotProps={{input:{'aria-label':field.ariaLabel ? t(field.ariaLabel) : undefined}}} checked={!!value} onChange={(e) => set(e.target.checked)}/>}/>;
  if (field.type === 'multiple') return <Box component="fieldset" disabled={field.disabled} sx={{ border:1, borderColor:'divider', borderRadius:1, m:0 }}>
    <Box component="legend">{t(field.label)}</Box>
    {field.options.map(([id, label]) => <FormControlLabel key={id} label={t(label)}
      control={<Checkbox disabled={field.disabled} checked={(value || []).includes(id)} onChange={(_, checked) => set(checked ? [...(value || []),id] : value.filter((item) => item !== id))}/>}/>)}
    {error && <Typography color="error" variant="body2">{t(error)}</Typography>}
  </Box>;
  return <TextField size="small" autoComplete={field.autoComplete} label={t(field.label)} value={value ?? ''} onChange={(e) => set(e.target.value)}
    select={Boolean(field.options)} type={field.inputType || field.type || 'text'} multiline={field.multiline}
    required={field.required} disabled={field.disabled} error={!!error} helperText={error ? t(error) : undefined}
    sx={{ minWidth:field.options ? 145 : undefined, ...field.sx }}
    slotProps={{ input:{ startAdornment:field.icon && <InputAdornment position="start">{field.icon}</InputAdornment>,
      endAdornment:field.endIcon && <InputAdornment position="end">{field.endIcon}</InputAdornment> }, select:field.emptyLabel ? {displayEmpty:true,renderValue:(selected) =>
      t(field.options.find(([value]) => value === selected)?.[1] || field.emptyLabel)} : undefined,
      inputLabel:field.emptyLabel || ['date','time','datetime-local'].includes(field.type) ? { shrink:true } : undefined,
      htmlInput:{ maxLength:field.max, min:field.minValue, max:field.maxValue, step:field.step, readOnly:field.readOnly } }}>
    {field.options?.map(([id,label]) => <MenuItem key={id} value={id}>{t(label)}</MenuItem>)}
  </TextField>;
}

export function Form({ fields, initial = {}, submit, submitLabel = 'Save', submitIcon, validate, completed, children, disabled, renderFields }) {
  const { t, online } = useApp();
  const [values,setValues] = useState(initial);
  const [errors,setErrors] = useState({});
  const [error,setError] = useState(null);
  const [pending,setPending] = useState(false);
  const set = (key,value) => {
    setValues((old) => ({...old,[key]:value}));
    setErrors((old) => ({...old,[key]:undefined}));
  };
  async function save(event) {
    event.preventDefault();
    if (!online || pending || disabled) return;
    const issues = {};
    const body = {};
    for (const f of fields) {
      if (f.readOnly || f.disabled) continue;
      const value = values[f.name];
      const text = typeof value === 'string' ? (f.type === 'password' ? value : value.trim()) : value;
      if (f.required && (text == null || text === '' || Array.isArray(text) && !text.length)) issues[f.name] = 'Required field';
      if (text != null && text !== '') {
        if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) issues[f.name] = 'Invalid email';
        if (f.min && typeof text === 'string' && text.length < f.min) issues[f.name] = f.type === 'password' ? 'Use at least 8 characters' : 'Invalid value';
        if (f.max && text.length > f.max) issues[f.name] = 'Invalid value';
        if (f.type === 'number' && (!Number.isFinite(Number(text)) || Number(text) < f.minValue || Number(text) > f.maxValue || f.step && Number(text) % f.step)) issues[f.name] = 'Invalid value';
        body[f.name] = f.number ? Number(text) : text;
      } else if (!f.required && value !== undefined && f.type !== 'date') body[f.name] = '';
    }
    Object.assign(issues, validate?.(body));
    setErrors(issues);
    setError(null);
    if (Object.keys(issues).length) return;
    setPending(true);
    try { const result = await submit(body); completed?.(result); }
    catch (failure) {
      setError(failure);
      setErrors(Object.fromEntries(Object.entries(failure.fields || {}).map(([key, value]) => [key,
        ['Required field','Invalid email','Use at least 8 characters','Date cannot be in the future'].includes(value) ? value :
        failure.code === 'DUPLICATE_EMAIL' ? 'This email is already in use.' : 'Invalid value'])));
    } finally { setPending(false); }
  }
  const nodes = fields.map((field) => <Field key={field.name} field={{...field,disabled:field.disabled || pending}}
    value={values[field.name]} set={(v) => set(field.name,v)} error={errors[field.name]}/>);
  return <Stack component="form" noValidate spacing={1.6} onSubmit={save}>
    <ErrorNotice error={error}/>
    {renderFields ? renderFields(nodes) : nodes}
    {children?.(values,set)}
    <Button type="submit" variant="contained" startIcon={submitIcon} disabled={disabled || pending || !online}>{pending ? t('Loading') : t(submitLabel)}</Button>
  </Stack>;
}

export function Modal({ title, close, children, primaryAction }) {
  const { t } = useApp();
  return <Dialog open onClose={close} fullWidth maxWidth="sm" aria-labelledby="dentcare-modal-title">
    <DialogTitle id="dentcare-modal-title">{t(title)}</DialogTitle>
    <DialogContent dividers>{children}</DialogContent>
    <DialogActions><Button onClick={close}>{t('Close')}</Button>{primaryAction}</DialogActions>
  </Dialog>;
}
export function ConfirmAction({ title, close, submit, completed, fields = [] }) {
  const { t } = useApp();
  return <Modal title={title} close={close}><Typography sx={{ mb:2 }}>{t('Are you sure?')}</Typography>
    <Form fields={fields} submit={submit} completed={completed} submitLabel="Confirm"/></Modal>;
}
