// Older records without provenance may include dates synthesized by old imports.
export function validLinkDate(value, now = Date.now()) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)) return null;
  const calendar = new Date(`${value.slice(0,10)}T00:00:00Z`);
  if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0,10) !== value.slice(0,10)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) && time <= Number(now) ? time : null;
}
export function importedDates(item, now = new Date().toISOString()) {
  const createdAt = validLinkDate(item.createdAt) === null ? '' : item.createdAt;
  return { createdAt, importedAt: item.importedAt || now,
    dateSource: item.dateSource === 'unknown' || !createdAt ? 'unknown'
      : ['captured', 'original', 'legacy'].includes(item.dateSource) ? item.dateSource : 'legacy' };
}
