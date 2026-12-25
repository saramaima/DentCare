import { useState } from 'react';
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone';
import { Badge, Button, Divider, IconButton, Stack, Typography } from '@mui/material';
import { Modal, ErrorNotice, Field, Resource } from '../components/Common.jsx';
import { api } from '../api/client.js';
import { useResource } from '../hooks/useResource.js';
import { useApp } from '../context/AppContext.jsx';
import { displayTime } from '../i18n/format.js';

export function Notifications({hideIndicator=false,indicatorColor='primary'} = {}) {
  const { t,online,preferences } = useApp();
  const [open,setOpen] = useState(false);
  const [unreadOnly,setUnread] = useState(false);
  const [page,setPage] = useState(1);
  const [pending,setPending] = useState(false);
  const [error,setError] = useState(null);
  const resource = useResource('/notifications',{ page,limit:10,isRead:unreadOnly ? 'false' : undefined });
  async function mark(path) {
    setPending(true); setError(null);
    try { await api(path,{method:'PATCH'}); resource.refresh(); }
    catch (e) { setError(e); }
    finally { setPending(false); }
  }
  return <>
    <IconButton aria-label={t('Notifications')} onClick={() => { setOpen(true); resource.refresh(); }}>
      <Badge badgeContent={resource.meta?.unreadCount} invisible={hideIndicator} color={indicatorColor}><NotificationsNoneIcon/></Badge>
    </IconButton>
    {open && <Modal title="Notifications" close={() => setOpen(false)}><Stack spacing={1.5}>
      <Stack direction="row" justifyContent="space-between" flexWrap="wrap">
        <Field field={{label:'Unread only',type:'boolean'}} value={unreadOnly} set={(v) => {setUnread(v); setPage(1);}}/>
        <Button disabled={!online || pending || !resource.meta?.unreadCount} onClick={() => mark('/notifications/read-all')}>{t('Mark all read')}</Button>
      </Stack>
      <ErrorNotice error={error}/>
      <Resource resource={resource}>{(rows,meta) => <>
        {!rows.length && <Typography>{t('No notifications')}</Typography>}
        {rows.map((notification) => <Stack key={notification.id} spacing={.5}>
          <Divider/><Typography fontWeight={650}>{t(notification.title)}</Typography>
          <Typography>{t(notification.message)}</Typography>
          <Typography variant="caption">{displayTime(notification.createdAt,preferences.language)}</Typography>
          {!notification.isRead && <Button sx={{alignSelf:'start'}} size="small" disabled={!online || pending} onClick={() => mark('/notifications/'+notification.id+'/read')}>{t('Mark read')}</Button>}
        </Stack>)}
        {meta?.totalPages > 1 || page > 1 ? <Stack direction="row" justifyContent="space-between">
          <Button disabled={page < 2} onClick={() => setPage(page-1)}>{t('Previous page')}</Button>
          <Button disabled={page >= meta?.totalPages} onClick={() => setPage(page+1)}>{t('Next page')}</Button>
        </Stack> : null}
      </>}</Resource>
    </Stack></Modal>}
  </>;
}
