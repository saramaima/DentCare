import { createRoot } from 'react-dom/client';
import { Button } from '@mui/material';
import { BrowserRouter, Navigate, Route, Routes, Link } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext.jsx';
import { DentTheme } from './theme/DentTheme.jsx';
import { Page, Resource } from './components/Common.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';
import { canAccess } from './routes/permissions.js';
import { Auth } from './pages/Auth.jsx';
import { Dashboard } from './pages/Dashboard.jsx';
import { Appointments } from './pages/Appointments.jsx';
import { Catalog, CatalogDetails } from './pages/Catalog.jsx';
import { Invoices } from './pages/Invoices.jsx';
import { SchedulePage } from './pages/Schedules.jsx';
import { Settings } from './pages/Settings.jsx';

function RequireSession() {
  const { ready,user } = useApp();
  if (!ready) return <Resource resource={{loading:true}}/>;
  return user ? <AppLayout/> : <Navigate to="/login" replace/>;
}
function Scope({ module, children }) {
  const { user } = useApp();
  return canAccess(user.role,module) ? children : <Navigate to="/dashboard" replace/>;
}
function NotFound() {
  const { t } = useApp();
  return <Page title="Not found"><Button component={Link} to="/dashboard">{t('Back to dashboard')}</Button></Page>;
}

createRoot(document.getElementById('root')).render(<AppProvider><DentTheme><BrowserRouter><Routes>
  <Route path="/login" element={<Auth/>}/>
  <Route path="/register" element={<Auth key="register" register/>}/>
  <Route element={<RequireSession/>}>
    <Route index element={<Navigate to="/dashboard" replace/>}/>
    <Route path="/dashboard" element={<Dashboard/>}/>
    <Route path="/appointments" element={<Appointments/>}/>
    <Route path="/schedules" element={<Scope module="schedules"><SchedulePage/></Scope>}/>
    <Route path="/settings" element={<Settings/>}/>
    {['doctors','patients','services'].map((module) => <Route key={module} path={'/'+module} element={<Scope module={module}><Catalog key={module} kind={module}/></Scope>}/>)}
    {['doctors','patients'].map((module) => <Route key={module} path={'/'+module+'/:id'} element={<Scope module={module}><CatalogDetails key={module} kind={module}/></Scope>}/>)}
    <Route path="/invoices" element={<Scope module="invoices"><Invoices/></Scope>}/>
    <Route path="*" element={<NotFound/>}/>
  </Route>
</Routes></BrowserRouter></DentTheme></AppProvider>);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load',() => navigator.serviceWorker.register('/sw.js').catch(console.error));
}
