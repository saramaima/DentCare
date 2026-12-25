export const clinicTimeZone = 'Asia/Gaza';
export function clinicDate(value = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: clinicTimeZone, year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(new Date(value));
  const get = (type) => parts.find((part) => part.type === type)?.value;
  return get('year') + '-' + get('month') + '-' + get('day');
}
export const displayTime = (value, language, date = true) => value ? new Intl.DateTimeFormat(language, {
  timeZone: clinicTimeZone, ...(date ? { dateStyle:'medium' } : {}), timeStyle:'short',
}).format(new Date(value)) : '—';
export const money = (value, language) => value == null ? '—' : new Intl.NumberFormat(language, {
  minimumFractionDigits:2, maximumFractionDigits:2,
}).format(value);
export const serviceName = (service, language) => {
  const preferred = language === 'ar' ? service?.nameAr : service?.nameEn;
  return preferred || service?.name || service?.nameEn || service?.nameAr || '';
};
