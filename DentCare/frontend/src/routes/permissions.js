export const navigation = {
  ADMIN: ['dashboard', 'appointments', 'doctors', 'patients', 'services', 'invoices', 'settings'],
  DOCTOR: ['dashboard', 'appointments', 'patients', 'services', 'settings'],
  PATIENT: ['dashboard', 'appointments', 'doctors', 'services', 'invoices', 'settings'],
};

export function canAccess(role, module) {
  return navigation[role]?.includes(module) ?? false;
}

export function appointmentActions(role, status, startAt, now = Date.now()) {
  const upcoming = Date.parse(startAt) > now;
  const actions = [];
  if (status === 'CONFIRMED') {
    if (upcoming && ['ADMIN', 'PATIENT'].includes(role)) actions.push('reschedule', 'cancel');
    if (['ADMIN', 'DOCTOR'].includes(role)) {
      actions.push('IN_PROGRESS');
      if (Date.parse(startAt) < now) actions.push('NO_SHOW');
    }
  }
  if (status === 'IN_PROGRESS' && ['ADMIN', 'DOCTOR'].includes(role)) actions.push('COMPLETED');
  return actions;
}
