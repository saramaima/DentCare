import { useState } from 'react';
import { Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControlLabel, MenuItem, Paper, Stack, Switch, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Typography } from '@mui/material';
import { useApp } from '../context/AppContext.jsx';
import { errorLabel } from '../i18n/index.js';
import { useResource } from '../hooks/useResource.js';

export function Page({ title, description, action, children }) {
  const { t } = useApp();
  return <Stack spacing={2.5}>
    <Stack direction={{ xs:'column', sm:'row' }} justifyContent="space-between" alignItems={{ sm:'center' }} gap={1.5}>
      <Box><Typography variant="h4" component="h1">{t(title)}</Typography>
        {description && <Typography color="text.secondary" sx={{ mt:.6 }}>{t(description)}</Typography>}</Box>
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
  return <Chip size="small" variant="outlined" label={t(value)} color={
    ['CONFIRMED','COMPLETED','PAID','Active'].includes(value) ? 'success' :
      ['IN_PROGRESS','UNPAID'].includes(value) ? 'warning' : 'default'
  }/>;
}
export function DataTable({ rows, columns, actions }) {
  const { t } = useApp();
  function render(row, column) { return column.render ? column.render(row) : row[column.key] ?? '—'; }
  return <>
    <TableContainer component={Paper} variant="outlined" sx={{ display:{ xs:'none', md:'block' } }}>
      <Table size="small">
        <TableHead><TableRow>{columns.map((c) => <TableCell scope="col" key={c.key}>{t(c.label)}</TableCell>)}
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

export function List({ path, columns, filters = [], sorts = [], extraQuery = {}, actions, refreshKey, initial = {}, done }) {
  const { t } = useApp();
  const [query,setQuery] = useState({ page:1, limit:10, search:'', sortBy:'', sortOrder:'asc', ...initial });
  const resource = useResource(path, { ...query, ...extraQuery }, refreshKey);
  const set = (name,value) => setQuery((old) => ({ ...old, [name]:value, ...(name === 'page' ? {} : {page:1}) }));
  return <Stack spacing={1.6}>
    <Paper variant="outlined" sx={{ p:1.5 }}><Stack direction="row" flexWrap="wrap" gap={1.3}>
      <TextField size="small" type="search" label={t('Search')} value={query.search} onChange={(e) => set('search',e.target.value)} sx={{ flex:'1 0 160px' }}/>
      {filters.map((field) => <Field key={field.name} field={field} value={query[field.name]} set={(value) => set(field.name,value)}/>)}
      {!!sorts.length && <Field field={{ name:'sortBy',label:'Sort', options:[['','Choose an option'],...sorts] }} value={query.sortBy} set={(value) => set('sortBy',value)}/>}
      {!!query.sortBy && <Field field={{ name:'sortOrder',label:'Order',options:[['asc','Ascending'],['desc','Descending']] }} value={query.sortOrder} set={(value) => set('sortOrder',value)}/>}
    </Stack></Paper>
    {done && <Alert severity="success">{t('Saved successfully')}</Alert>}
    <Resource resource={resource} empty>{(rows, meta) => <>
      <DataTable rows={rows} columns={columns} actions={actions}/>
      {meta && <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
        <Field field={{ name:'limit',label:'Rows per page',options:[10,25,50,100].map((n) => [n,String(n)]) }} value={query.limit} set={(value) => set('limit',Number(value))}/>
        <Stack direction="row" alignItems="center" gap={1}><Button disabled={meta.page <= 1} onClick={() => set('page',meta.page-1)}>{t('Previous page')}</Button>
          <Typography component="span" variant="body2">{meta.page} / {meta.totalPages || 1}</Typography>
          <Button disabled={meta.page >= meta.totalPages} onClick={() => set('page',meta.page+1)}>{t('Next page')}</Button></Stack>
      </Stack>}
    </>}</Resource>
    {!resource.loading && !resource.error && resource.data?.length === 0 && query.page > 1 &&
      <Button onClick={() => set('page',query.page - 1)}>{t('Previous page')}</Button>}
  </Stack>;
}

export function Field({ field, value, set, error }) {
  const { t } = useApp();
  if (field.type === 'boolean') return <FormControlLabel label={t(field.label)} control={<Switch checked={!!value} onChange={(e) => set(e.target.checked)}/>}/>;
  if (field.type === 'multiple') return <Box component="fieldset" sx={{ border:1, borderColor:'divider', borderRadius:1, m:0 }}>
    <Box component="legend">{t(field.label)}</Box>
    {field.options.map(([id, label]) => <FormControlLabel key={id} label={t(label)}
      control={<Checkbox checked={(value || []).includes(id)} onChange={(_, checked) => set(checked ? [...(value || []),id] : value.filter((item) => item !== id))}/>}/>)}
    {error && <Typography color="error" variant="body2">{t(error)}</Typography>}
  </Box>;
  return <TextField size="small" label={t(field.label)} value={value ?? ''} onChange={(e) => set(e.target.value)}
    select={Boolean(field.options)} type={field.type || 'text'} multiline={field.multiline}
    required={field.required} disabled={field.disabled} error={!!error} helperText={error ? t(error) : undefined}
    sx={{ minWidth:field.options ? 145 : undefined, ...field.sx }}
    slotProps={{ inputLabel:['date','time'].includes(field.type) ? { shrink:true } : undefined,
      htmlInput:{ maxLength:field.max, min:field.minValue, step:field.step, readOnly:field.readOnly } }}>
    {field.options?.map(([id,label]) => <MenuItem key={id} value={id}>{t(label)}</MenuItem>)}
  </TextField>;
}

export function Form({ fields, initial = {}, submit, submitLabel = 'Save', validate, completed, children, disabled }) {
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
  return <Stack component="form" noValidate spacing={1.6} onSubmit={save}>
    <ErrorNotice error={error}/>
    {fields.map((field) => <Field key={field.name} field={field} value={values[field.name]} set={(v) => set(field.name,v)} error={errors[field.name]}/>)}
    {children?.(values,set)}
    <Button type="submit" variant="contained" disabled={disabled || pending || !online}>{pending ? t('Loading') : t(submitLabel)}</Button>
  </Stack>;
}

export function Modal({ title, close, children }) {
  const { t } = useApp();
  return <Dialog open onClose={close} fullWidth maxWidth="sm" aria-labelledby="dentcare-modal-title">
    <DialogTitle id="dentcare-modal-title">{t(title)}</DialogTitle>
    <DialogContent dividers>{children}</DialogContent>
    <DialogActions><Button onClick={close}>{t('Close')}</Button></DialogActions>
  </Dialog>;
}
export function ConfirmAction({ title, close, submit, completed, fields = [] }) {
  const { t } = useApp();
  return <Modal title={title} close={close}><Typography sx={{ mb:2 }}>{t('Are you sure?')}</Typography>
    <Form fields={fields} submit={submit} completed={completed} submitLabel="Confirm"/></Modal>;
}
