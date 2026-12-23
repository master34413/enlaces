import {domain,findCollection,findSpace,matches} from './library.js';
import {tr,locale} from './i18n.js';
import {html,siteIcon,action,outbound,heading,quantity} from './views.js';
import {icon} from './icons.js';
export function archivePage(org,state,limit){
  const {type,search,space,oldest,restore}=state;
  const rows=org.archive||[];
  const since=new Date();
  since.setHours(0,0,0,0);
  since.setDate(since.getDate()-Number(state.days||1)+1);
  const filtered=rows.filter(e=>(!state.days||new Date(e.at)>=since)&&e.type===type&&(!space||space===e.spaceName)&&matches(search,e.item.title||e.item.name,e.item.url?domain(e.item.url):'',e.collectionName,e.spaceName))
    .sort((a,b)=>(oldest?1:-1)*(Date.parse(a.at)-Date.parse(b.at)));
  const tabs=['link','collection'].map((kind,i)=>`<button class="button small" data-action="archive-tab" data-id="${kind}" aria-pressed="${type===kind}">${i?tr('Colecciones'):tr('Enlaces')} · ${rows.filter(e=>e.type===kind).length}</button>`).join('');
  const target=rows.find(e=>e.key===restore);
  const options=org.spaces.flatMap(s=>target?.type==='link'?s.collections.map(c=>[c.id,s.name+' / '+c.name]):[[s.id,s.name]]);
  return heading(tr('Archivados'),tr('Restaura los elementos en su ubicación original.'))+`
  <div class="archive-tools"><input type="search" id="archive-search" value="${html(search)}" placeholder="${tr('Buscar en archivados')}" aria-label="${tr('Buscar en archivados')}">
  <select id="archive-days" aria-label="${tr('Fecha')}"><option value="">${tr('Fecha')}</option>${[['1',tr('Hoy')],['7',tr('Últimos 7 días')],['30',tr('Últimos 30 días')]].map(([v,label])=>`<option value="${v}" ${state.days===v?'selected':''}>${label}</option>`).join('')}</select>
  <select id="archive-space" aria-label="${tr('Espacio')}"><option value="">${tr('Todos los espacios')}</option>${[...new Set(rows.map(e=>e.spaceName))].map(n=>`<option ${space===n?'selected':''}>${html(n)}</option>`).join('')}</select>
  ${action(oldest?tr('Más antiguos primero'):tr('Más recientes primero'),'archive-order',{image:'sort'})}</div>
  <div class="tag-toolbar">${tabs}</div>
  ${target?`<section class="restore-box"><h2>${tr('Elige dónde restaurar {0}',html(target.item.title||target.item.name))}</h2>
    <select id="restore-target" aria-label="${tr('Destino')}">${options.map(([id,label])=>`<option value="${html(id)}">${html(label)}</option>`).join('')}</select>
    ${action(tr('Cancelar'),'restore-cancel')}${action(tr('Restaurar'),'restore-confirm',{id:target.key,style:'primary'})}</section>`:''}
  ${filtered.length?`<div class="archive-tools"><label><input type="checkbox" id="archive-all"> ${tr('Seleccionar esta página')}</label>${action(tr('Restaurar selección'),'restore-selected',{small:true})}</div>`:''}
  ${filtered.slice(0,limit).map(e=>{
    const link=e.type==='link',item=e.item;
    const missing=link?!findCollection(org,e.collectionId):!findSpace(org,e.spaceId);
    return `<div class="directory-item archived"><input type="checkbox" data-archived="${html(e.key)}" aria-label="${html(item.title||item.name)}">
    ${link?siteIcon(item):icon('folder')}<div>${link?outbound(item,'','tag-result-title')+html(item.title)+'</a>':html(item.name)}
    <small>${link?html(domain(item.url)):quantity(item.links.length,tr('enlace'))}</small></div>
    <div>${html(link?e.collectionName:e.item.name)}<small>${missing?tr('Ubicación eliminada'):html(e.spaceName)}</small></div>
    <time>${new Intl.DateTimeFormat(locale,{dateStyle:'medium'}).format(new Date(e.at))}</time>
    ${action(missing?tr('Restaurar…'):tr('Restaurar'),'restore-item',{id:e.key,small:true})}</div>`;
  }).join('')}
  ${filtered.length>limit?action(tr('Mostrar más'),'more-links'):''}
  ${!filtered.length?(search||space||state.days?action(tr('Limpiar filtros'),'archive-reset'):'<p>'+tr('Archiva un enlace o una colección desde su menú de opciones.')+'</p>'):''}`;
}
