export const dateOnly = (value, language) => value ? new Intl.DateTimeFormat(language,{
  dateStyle:'medium',timeZone:'Asia/Gaza',
}).format(new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value+'T12:00:00Z' : value)) : '—';

export function visitStatus(status) {
  return {
    CONFIRMED:['info','Scheduled'],COMPLETED:['good','Completed'],IN_PROGRESS:['warning','In Progress'],
    CANCELLED:['bad','Cancelled'],NO_SHOW:['off','No show'],RESCHEDULED:['accent','Rescheduled'],
  }[status] || ['off',status];
}

export function invoiceDueDate(row) {
  if (row.dueAt || row.dueDate) return row.dueAt || row.dueDate;
  if (__DENTCARE_MOCK__ && row.createdAt) {
    return new Date(Date.parse(row.createdAt)+7*86400000).toISOString();
  }
}
export function invoiceStatus(row, now = Date.now()) {
  if (row.paymentStatus === 'PAID') return ['good','Paid'];
  const dueDate = invoiceDueDate(row);
  return dueDate && Date.parse(dueDate) < now ? ['bad','Overdue'] : ['warning','Pending'];
}

export function serviceCategory(row) {
  if (typeof row.category === 'string') return row.category;
  if (__DENTCARE_MOCK__) return {1:'General',2:'Preventive',3:'General',4:'Restorative',5:'Restorative',6:'Surgical',7:'Orthodontic'}[row.id];
}

export function adminServiceDescription(row, language) {
  if (row.description) return row.description;
  if (!__DENTCARE_MOCK__) return '—';
  const samples = {
    1:['Check the condition of your teeth and gums.','فحص حالة الأسنان واللثة.'],
    2:['Professional cleaning to remove plaque and tartar.','تنظيف احترافي لإزالة البلاك والجير.'],
    3:['Discuss treatment options with a dentist.','مناقشة خيارات العلاج مع الطبيب.'],
  };
  return samples[row.id]?.[language === 'ar' ? 1 : 0] || '—';
}

export function adminDoctorPhoto(id, avatarUrl) {
  return avatarUrl || (__DENTCARE_MOCK__ && id >= 1 && id <= 4 ? '/admin/doctor-'+id+'.webp' : undefined);
}
