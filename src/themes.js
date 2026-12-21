import { tr } from './i18n.js';
// Semantic values from the approved Pencil frames. Category colors are independent.
export const themes = [
  { id:'light', name:tr("Blanco"), dark:false, canvas:'#FFFFFF', rail:'#FAFAFA', surface:'#FFFFFF', subtle:'#F2F2F2', line:'#E6E6E6', control:'#878787', ink:'#171717', muted:'#666666', primary:'#171717', onPrimary:'#FFFFFF' },
  { id:'dark', name:tr("Oscuro"), dark:true, canvas:'#0A0A0A', rail:'#101010', surface:'#161616', subtle:'#252525', line:'#2E2E2E', control:'#878787', ink:'#EDEDED', muted:'#A1A1A1', primary:'#EDEDED', onPrimary:'#0A0A0A' },
  { id:'bruma', name:tr("Bruma"), dark:false, canvas:'#EDF4FD', rail:'#E6ECF5', surface:'#F7FAFF', subtle:'#D6E0ED', line:'#BFC6D1', control:'#686F79', ink:'#1B222B', muted:'#515963', primary:'#315C92', onPrimary:'#FBFCFD' },
  { id:'lino', name:tr("Lino"), dark:false, canvas:'#F8F3E9', rail:'#F0EBE2', surface:'#FCFAF4', subtle:'#E5DECF', line:'#CBC5BA', control:'#746E63', ink:'#262117', muted:'#5D574C', primary:'#624B2C', onPrimary:'#FCFCFA' },
  { id:'grafito', name:tr("Grafito"), dark:true, canvas:'#131818', rail:'#191F1F', surface:'#1E2424', subtle:'#2C3333', line:'#404746', control:'#7C8181', ink:'#E8EAEA', muted:'#ACB0B0', primary:'#98BBE0', onPrimary:'#0F1212' },
  { id:'ciruela', name:tr("Ciruela"), dark:true, canvas:'#1C1322', rail:'#231A29', surface:'#281E2E', subtle:'#372D3F', line:'#4A4052', control:'#847D8A', ink:'#EBE8EE', muted:'#B3ADB7', primary:'#E7A77C', onPrimary:'#141017' },
  { id:'marino', name:tr("Marino"), dark:true, canvas:'#10182E', rail:'#141E34', surface:'#19233B', subtle:'#2D3C59', line:'#354461', control:'#8798B2', ink:'#EFF3FA', muted:'#B2BFD3', primary:'#F99211', onPrimary:'#10182E' },
  { id:'slate', name:tr("Pizarra"), dark:true, canvas:'#111319', rail:'#1B1D23', surface:'#1D2027', subtle:'#2A2D36', line:'#353740', control:'#868F9F', ink:'#F7F8FC', muted:'#AEB6C5', primary:'#A9C5FF', onPrimary:'#111319', focus:'#A9C5FF' },
];
export const themePreference = value => value === 'cheddar' ? 'slate' : value === 'system' || themes.some(t=>t.id===value) ? value : 'system';
export function resolvedTheme(value, systemDark) {
  const mode=themePreference(value);
  return themes.find(t=>t.id===(mode==='system' ? systemDark?'dark':'light' : mode));
}
