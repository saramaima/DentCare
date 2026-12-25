import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Avatar, Box, Button, Chip, IconButton, InputAdornment, Menu, MenuItem, Pagination,
  Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import SearchOutlined from '@mui/icons-material/SearchOutlined';
import RestartAltOutlined from '@mui/icons-material/RestartAltOutlined';
import MoreHoriz from '@mui/icons-material/MoreHoriz';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import { DataTable, Field, Resource } from '../../components/Common.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useChoices, useResource } from '../../hooks/useResource.js';

const baseline = {page:1,limit:10,search:''};
const icons = {view:VisibilityOutlined,edit:EditOutlined,remove:DeleteOutline};

export function AdminAction({ kind,label,onClick,to }) {
  const { t } = useApp();
  const Icon = icons[kind];
  return <Tooltip title={t(label)}><IconButton size="small" aria-label={t(label)} onClick={onClick}
    {...(to && {component:Link,to})}
    sx={{border:1,borderColor:kind === 'remove' ? '#f8dedf' : 'divider', borderRadius:1.25, color:kind === 'remove' ? 'error.main' : 'text.primary',
      bgcolor:kind === 'remove' ? (theme) => theme.palette.mode === 'light' ? '#fff4f4' : 'background.paper' : 'action.hover'}}>
    <Icon fontSize="small"/></IconButton></Tooltip>;
}
export function AdminMenu({ items }) {
  const [anchor,setAnchor] = useState(null);
  const {t} = useApp();
  if (!items.length) return null;
  return <>
    <Tooltip title={t('More actions')}><IconButton size="small" aria-label={t('More actions')} onClick={(e) => setAnchor(e.currentTarget)}><MoreHoriz fontSize="small"/></IconButton></Tooltip>
    <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
      {items.map(({label,run}) => <MenuItem key={label} onClick={() => {setAnchor(null);run();}}>{t(label)}</MenuItem>)}
    </Menu>
  </>;
}
export function RecordName({ text,sub,photo,rounded = false, large = false }) {
  const initials = text?.trim().split(/\s+/).slice(0,2).map((part) => part[0]).join('').toUpperCase();
  return <Stack direction="row" alignItems="center" gap={1.05}>
    <Avatar src={photo || undefined} variant={rounded ? 'rounded' : 'circular'}
      sx={{width:large ? 59 : rounded ? 39 : 34,height:large ? 59 : rounded ? 39 : 34,bgcolor:'primary.light',color:'primary.dark',fontSize:'.74rem',fontWeight:800}}>{initials || '—'}</Avatar>
    <Box sx={{minWidth:0,overflowWrap:'anywhere'}}>
      <Typography variant="body2" fontWeight={700}>{text || '—'}</Typography>
      {sub && <Typography variant="caption" color="text.secondary">{sub}</Typography>}
    </Box>
  </Stack>;
}
export function AdminStatus({ state, text }) {
  const {t} = useApp();
  const options = {
    good:['#dff4e7','#175c41'], warning:['#fff2d8','#805400'], bad:['#fde9e9','#922e35'],
    info:['#e1effa','#165687'], off:['#edf0f3','#405361'], accent:['#ede7fd','#573a97'],
  };
  const [background,color] = options[state] || options.off;
  return <Chip size="small" label={t(text)} sx={{fontWeight:720,fontSize:'.73rem',height:25,bgcolor:(theme) => theme.palette.mode === 'dark' ? 'action.selected' : background,
    color:(theme) => theme.palette.mode === 'dark' ? 'text.primary' : color}}/>;
}

export function AdminList({
  path,columns,filters = [],facets = [],searchLabel,initialSearch = '',pageSize = 10,actions,refreshKey,action,reset = false,sortDate = false,
  iconReset = false, facetsFirst = false, searchWidth = 500, renderTable, filterPadding = 1.55, sectionSpacing = 2.35, tableCellPadding = 1.55,
}) {
  const {t,preferences} = useApp();
  const [query,setQuery] = useState({...baseline,limit:pageSize,search:initialSearch});
  const [facetState,setFacetState] = useState({});
  const {page,limit,...serverQuery} = query;
  const hasFacet = facets.some((facet) => facetState[facet.name]);
  const master = useChoices(facets.length ? path : null,{},refreshKey);
  const matched = useChoices(hasFacet ? path : null,serverQuery,refreshKey);
  const result = useResource(!hasFacet ? path : null,query,refreshKey);
  const rows = (matched.data || []).filter((row) => facets.every((facet) => !facetState[facet.name] || facet.value(row) === facetState[facet.name]));
  const pageCount = Math.max(1,Math.ceil(rows.length/limit));
  const localPage = Math.min(page,pageCount);
  const source = hasFacet ? {...matched, data:matched.data && rows.slice((localPage-1)*limit,localPage*limit),
    meta:{page:localPage,limit,total:rows.length,totalPages:pageCount}} : result;
  const change = (name,value) => setQuery((old) => ({...old,[name]:value,...(name === 'page' ? {} : {page:1})}));
  const resetQuery = () => {setQuery({...baseline,limit:pageSize,search:initialSearch});setFacetState({});};
  const sortedColumns = sortDate ? columns.map((c) => c.key !== 'date' ? c : {...c,header:() => <Button size="small"
    aria-label={t('Sort by date')} onClick={() => setQuery((old) => ({...old,page:1,sortBy:'startAt',sortOrder:old.sortOrder === 'asc' ? 'desc' : 'asc'}))}
    sx={{color:'inherit',minWidth:0,p:0}}>{t('Date')} {query.sortOrder === 'desc' ? '↓' : '↕'}</Button>}) : columns;
  const serverFields = filters.map((field) => <Field key={field.name} field={field}
    value={query[field.name] ?? ''} set={(value) => change(field.name,value)}/>);
  const facetFields = facets.map((facet) => {
    const values = [...new Set((master.data || []).map(facet.value).filter(Boolean))].sort();
    return <Field key={facet.name} field={{name:facet.name,label:facet.label,emptyLabel:facet.all,sx:facet.sx,
      options:[['',facet.all],...values.map((value) => [value,value])],disabled:master.loading || Boolean(master.error) || !values.length}}
      value={facetState[facet.name] || ''} set={(value) => {setFacetState((old) => ({...old,[facet.name]:value}));change('page',1);}}/>;
  });
  return <Stack spacing={sectionSpacing}>
    <Paper variant="outlined" sx={{p:filterPadding,boxShadow:'none',bgcolor:'background.paper'}}>
      <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1.3}>
        <TextField size="small" type="search" value={query.search} onChange={(e) => change('search',e.target.value)}
          placeholder={t(searchLabel)} sx={{flex:'1 1 245px',maxWidth:searchWidth}}
          slotProps={{htmlInput:{'aria-label':t(searchLabel)},input:{startAdornment:<InputAdornment position="start"><SearchOutlined fontSize="small"/></InputAdornment>}}}/>
        {facetsFirst ? <>{facetFields}{serverFields}</> : <>{serverFields}{facetFields}</>}
        {reset && (iconReset ?
          <Tooltip title={t('Reset')}><IconButton aria-label={t('Reset')} onClick={resetQuery}><RestartAltOutlined/></IconButton></Tooltip> :
          <Button variant="outlined" startIcon={<RestartAltOutlined/>} onClick={resetQuery}
            sx={{borderColor:'divider',color:'text.primary'}}>{t('Reset')}</Button>)}
        {action && <Box sx={{marginInlineStart:'auto'}}>{action}</Box>}
      </Stack>
      {facets.length > 0 && master.error && <Alert severity="warning" sx={{mt:1}}>{t('Filter options are unavailable.')}</Alert>}
    </Paper>
    {refreshKey > 0 && <Alert severity="success">{t('Saved successfully')}</Alert>}
    <Resource resource={source}>{(records,meta) => {
      const total = meta?.total ?? records.length;
      const current = meta?.page ?? page;
      const from = total && records.length ? (current-1)*limit+1 : 0;
      const to = from ? from+records.length-1 : 0;
      const format = new Intl.NumberFormat(preferences.language);
      return <Stack gap={1.3}>
        {records.length ? <Box sx={{'& th':{fontSize:'.84rem',py:1.65},'& td':{py:tableCellPadding},'& tr:last-of-type td':{borderBottom:0}}}>
          {renderTable ? renderTable(records,actions,from) : <DataTable rows={records} columns={sortedColumns} actions={actions}/>}
        </Box> : <Alert severity="info">{t('No results')}</Alert>}
        <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1} sx={{px:.5}}>
          <Typography variant="body2" color="text.secondary">{t('Showing')} {format.format(from)}–{format.format(to)} {t('of')} {format.format(total)}</Typography>
          {meta && <Pagination size="small" color="primary" shape="rounded" count={Math.max(current,meta.totalPages || 1)}
            page={current} onChange={(_,value) => change('page',value)}/>}
        </Stack>
      </Stack>;
    }}</Resource>
  </Stack>;
}
