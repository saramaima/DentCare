import { PatientDashboard } from './patient/PatientDashboard.jsx';
import { DoctorDashboard } from './doctor/DoctorDashboard.jsx';
import { AdminDashboard } from './AdminDashboard.jsx';
import { useApp } from '../context/AppContext.jsx';

export function Dashboard() {
  const {user}=useApp();
  return user.role==='ADMIN' ? <AdminDashboard/> : user.role==='PATIENT' ? <PatientDashboard/> : <DoctorDashboard/>;
}
