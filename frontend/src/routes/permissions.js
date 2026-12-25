export const navigation = {
  ADMIN: ['dashboard', 'appointments', 'schedules', 'doctors', 'patients', 'services', 'invoices', 'settings'],
  DOCTOR: ['dashboard', 'appointments', 'patients', 'services', 'settings'],
  PATIENT: ['dashboard', 'appointments', 'doctors', 'services', 'invoices', 'settings'],
};

export function canAccess(role, module) {
  return navigation[role]?.includes(module) ?? false;
}

export function appointmentActions(role,status,startAt,endAt,now = Date.now()) {
  const start = Date.parse(startAt), end = Date.parse(endAt);
  if (status === 'IN_PROGRESS' && role === 'DOCTOR') return ['COMPLETED'];
  if (status !== 'CONFIRMED') return [];
  if (start > now && ['ADMIN','PATIENT'].includes(role)) return ['reschedule','cancel'];
  if (start <= now && now < end && role === 'DOCTOR') return ['IN_PROGRESS'];
  if (end <= now && ['ADMIN','DOCTOR'].includes(role)) return ['NO_SHOW'];
  return [];
}
