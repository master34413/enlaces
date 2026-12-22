import {uiFragment} from './ui-fragment.js';
import { tr, locale } from './i18n.js';
import { dashboardData, activityBuckets, localDay } from './dashboard-data.js';
import { organizationRoute } from './organizations.js';
import { html, heading, action, quantity, siteIcon, iconButton } from './views.js';
import { icon } from './icons.js';
import { domain } from './library.js';
import { isLater } from './organize-later.js';

const number=new Intl.NumberFormat(locale);
const date=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short'});
const fullDate=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric'});
const states=new Map();
const state=id=>{if(!states.has(id))states.set(id,{range:'30',group:'day'});return states.get(id);};
const label=b=>b.start===b.end?date.format(localDay(b.start)):`${date.format(localDay(b.start))} – ${date.format(localDay(b.end))}`;
const link=(org,kind,id)=>organizationRoute(org.id,kind,id);

function recentRows(org,rows){return rows.map(({link:entry,space,collection})=>`<li class="dash-recent-row"><a class="dash-recent-link" href="${html(entry.url)}" target="_blank" rel="noopener noreferrer">${siteIcon(entry)}<span><strong>${html(entry.title)}</strong><small>${html(domain(entry.url))} · ${html(space.name)} / ${html(collection.name)}</small></span></a><div class="row-actions">${iconButton(tr("Copiar enlace: {0}", entry.title),'copy-link',entry.id,'copy',`data-collection="${html(collection.id)}"`)}${iconButton(tr("Acciones de {0}", entry.title),'link-menu',entry.id,'more',`data-collection="${html(collection.id)}"`)}</div></li>`).join('');}

export function dashboardPage(org,revision=0){
  const data=dashboardData(org,{revision}),settings=state(org.id),activity=activityBuckets(data,settings.range,settings.group);
  const cards=[[tr("Enlaces"),data.total,tr("Todos tus enlaces guardados"),'link','all'],[tr("Colecciones"),data.collections,tr("Sin contenedores del sistema"),'collection','collections'],[tr("Espacios"),data.spaces.length,tr("En esta organización"),'folder','spaces'],[tr("Por organizar"),data.pending,data.pending?tr("Elige una colección para ellos"):tr("Todo está en su sitio"),'inbox','later']];
  const metrics=cards.map(([title,value,sub,ic,kind])=>`<a class="dash-metric" href="${link(org,kind)}"><span>${icon(ic)}${title}</span><strong>${number.format(value)}</strong><small>${sub}</small></a>`).join('');
  const max=Math.max(1,...activity.buckets.map(b=>b.count));
  const bars=activity.buckets.map((b,i)=>`<a tabindex="${i===0?0:-1}" href="${link(org,'activity',`${b.start}~${b.end}`)}" class="dash-bar" aria-label="${tr("{0}: {1}. Ver enlaces", html(label(b)), quantity(b.count,tr("enlace")))}" style="--bar-height:${b.count/max*100}%"><span class="dash-column${b.count?'':' is-zero'}"></span><span class="dash-tooltip">${html(label(b))}<br><strong>${quantity(b.count,tr("enlace"))}</strong><br>${tr("Ver enlaces →")}</span></a>`).join('');
  const ranking=data.spaces.slice(0,5).map(s=>`<li><a href="${link(org,'space',s.id)}"><span>${html(s.name)}</span><small>${number.format(s.count)} · ${data.total?Math.round(s.count/data.total*100):0}%</small><span class="dash-track"><span style="width:${s.count/Math.max(1,data.spaces[0].count)*100}%"></span></span></a></li>`).join('');
  const others=data.spaces.slice(5).reduce((n,s)=>n+s.count,0);
  const empty=`<section class="dash-panel dash-empty"><span class="dash-empty-icon">${icon('collection')}</span><h2>${tr("Tu biblioteca empieza con un enlace")}</h2><p>${tr("Guarda una página o importa tus enlaces. Aquí verás cómo se organiza tu biblioteca.")}</p><div>${action(tr("Añadir mi primer enlace"),'add-link',{image:'plus',style:'primary'})}<a class="button" href="${link(org,'import')}">${tr("Importar enlaces")}</a></div><small>${tr("Las estadísticas aparecerán cuando tengas enlaces guardados.")}</small></section>`;
  return `<div class="dashboard" data-dashboard-org="${html(org.id)}" data-dashboard-revision="${revision}">${heading(tr("Resumen"),tr("Tu biblioteca, de un vistazo."),action(tr("Añadir enlace"),'add-link',{image:'plus',style:'primary'}))}<p class="dash-overline">${tr("Biblioteca actual")}</p><div class="dash-metrics">${metrics}</div>${!data.total?empty:`<div class="dash-grid"><section class="dash-panel dash-activity" aria-labelledby="dash-chart-title"><h2 id="dash-chart-title">${tr("Cuándo guardaste tus enlaces")}</h2><p>${tr("Enlaces actuales según su fecha de guardado")}</p><div class="dash-chart-controls"><label><span class="sr-only">${tr("Período del gráfico")}</span><select data-dashboard-range>${[['7',tr("Últimos 7 días")],['30',tr("Últimos 30 días")],['90',tr("Últimos 90 días")],['12m',tr("Últimos 12 meses")]].map(([v,s])=>`<option value="${v}" ${v===settings.range?'selected':''}>${s}</option>`).join('')}</select></label><fieldset class="dash-segments"><legend class="sr-only">${tr("Agrupar guardados")}</legend>${[['day',tr("Día")],['week',tr("Semana")],['month',tr("Mes")]].map(([v,s])=>`<label><input type="radio" name="dashboard-group" data-dashboard-group value="${v}" ${v===settings.group?'checked':''}><span>${s}</span></label>`).join('')}</fieldset></div><div class="dash-period-total" role="status">${tr("{0} en este período", quantity(activity.total,tr("enlace")))} <small>${fullDate.format(localDay(activity.start))} – ${fullDate.format(localDay(activity.end))}</small></div><div class="dash-plot" aria-label="${tr("Guardados por intervalo")}"><div class="dash-axis" aria-hidden="true"><span>${number.format(max)}</span><span>${number.format(Math.floor(max/2))}</span><span>0</span></div><div class="dash-bars">${bars}</div></div><div class="dash-axis-dates" aria-hidden="true"><span>${date.format(localDay(activity.start))}</span><span>${date.format(localDay(activity.end))}</span></div><div class="dash-calendar">${[[tr("Hoy"),data.today],[tr("Esta semana"),data.thisWeek],[tr("Este mes"),data.thisMonth]].map(([s,n])=>`<div><small>${s}</small><strong>${number.format(n)}</strong></div>`).join('')}</div><details class="dash-data"><summary>${tr("Ver datos del gráfico")}</summary><p>${tr("Semanas de lunes a domingo. Los intervalos de los extremos pueden ser parciales. Se muestran enlaces que siguen en esta biblioteca.")}</p><table><caption class="sr-only">${tr("Enlaces por intervalo de fecha de guardado")}</caption><thead><tr><th scope="col">${tr("Intervalo")}</th><th scope="col">${tr("Enlaces")}</th></tr></thead><tbody>${activity.buckets.map(b=>`<tr><th scope="row"><a href="${link(org,'activity',`${b.start}~${b.end}`)}">${html(label(b))}</a></th><td>${number.format(b.count)}</td></tr>`).join('')}</tbody></table></details></section><section class="dash-panel dash-ranking"><h2>${tr("Espacios con más enlaces")}</h2><p>${tr("Distribución actual · {0}", quantity(data.total,tr("enlace")))}</p><ol>${ranking}</ol>${data.spaces.length>5?`<p>${tr("Otros espacios · {0}", quantity(others,tr("enlace")))}</p>`:''}<a class="dash-text-link" href="${link(org,'spaces')}">${tr("Ver todos los espacios →")}</a></section><section class="dash-panel dash-recent"><div class="dash-section-heading"><h2>${tr("Guardados recientemente")}</h2><a class="dash-text-link" href="${link(org,'activity')}">${tr("Ver todos →")}</a></div>${data.recent.length?`<ul>${recentRows(org,data.recent)}</ul>`:`<p>${tr("Aún no hay enlaces con fecha de guardado utilizable.")}</p>`}</section><section class="dash-panel dash-pending"><span class="dash-pending-icon">${icon('inbox')}</span><h2>${data.pending?tr("Un lugar para cada enlace"):tr("Todo está en su sitio")}</h2><strong>${data.pending?quantity(data.pending,tr("enlace"))+` ${tr("por organizar")}`:tr("Sin pendientes")}</strong><p>${data.pending?tr("Lo guardaste para después. Ahora puedes elegir dónde va."):tr("No tienes enlaces por organizar.")}</p><a class="button ${data.pending?'primary':''}" href="${link(org,'later')}">${data.pending?tr("Organizar enlaces"):tr("Abrir organizador")} →</a><small>${tr("Incluidos en tus {0}", quantity(data.total,tr("enlace")))}</small></section></div>`}${data.unknown||data.legacy?`<aside class="dash-date-notice" aria-label="${tr("Acerca de las fechas")}">${data.unknown?`<p><strong>${tr("{0} sin fecha original utilizable.", quantity(data.unknown,tr("enlace")))}</strong> ${tr("No se incluyen en el gráfico.")} <a href="${link(org,'activity','unknown')}">${tr("Ver enlaces sin fecha →")}</a></p>`:''}${data.legacy?`<p>${tr("Las fechas de registros antiguos pueden proceder de una importación y afectar al gráfico. No es posible reconstruir su fecha original con certeza.")}</p>`:''}</aside>`:''}<p class="dash-local-note">${tr("{0} Solo en este dispositivo · Estadísticas de {1}", icon('disk'), html(org.name))}</p></div>`;
}

export function dashboardDirectory(org,kind,limit=60){
  const href=(k,id)=>link(org,k,id),rows=kind==='spaces'?org.spaces.map(s=>({name:s.name,href:href('space',s.id),count:s.collections.reduce((n,c)=>n+c.links.length,0),path:''})):org.spaces.flatMap(s=>s.collections.filter(c=>!isLater(c)&&c.id!==`inbox:${s.id}`).map(c=>({name:c.name,href:href('collection',c.id),count:c.links.length,path:s.name})));
  return `<div class="dashboard">${heading(kind==='spaces'?tr("Espacios"):tr("Colecciones"),quantity(rows.length,kind==='spaces'?tr("espacio"):tr("colección"),kind==='spaces'?tr("espacios"):tr("colecciones")))}<p class="tag-back"><a href="${href('dashboard')}">${tr("← Volver al resumen")}</a></p><ul class="dash-directory">${rows.slice(0,limit).map(r=>`<li><a href="${r.href}">${icon(kind==='spaces'?'folder':'collection')}<span><strong>${html(r.name)}</strong><small>${html(r.path)}</small></span><small>${quantity(r.count,tr("enlace"))}</small>${icon('chevron')}</a></li>`).join('')||`<li>${tr("Todavía no hay colecciones del usuario.")}</li>`}</ul>${rows.length>limit?action(tr("Mostrar más"),'more-links'):''}</div>`;
}

export function setupDashboard(app,render){
  app.addEventListener('keydown',event=>{
    const bar=event.target.closest('.dash-bar');if(!bar||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    const bars=[...bar.parentElement.children],i=bars.indexOf(bar),direction=getComputedStyle(bar).direction==='rtl'?-1:1;
    const next=event.key==='Home'?0:event.key==='End'?bars.length-1:Math.max(0,Math.min(bars.length-1,i+(event.key==='ArrowRight'?direction:-direction)));
    event.preventDefault();bar.tabIndex=-1;bars[next].tabIndex=0;bars[next].focus({preventScroll:true});
  });
  app.addEventListener('change',event=>{
    const root=event.target.closest('[data-dashboard-org]');if(!root)return;
    const s=state(root.dataset.dashboardOrg);
    if(event.target.matches('[data-dashboard-range]')){s.range=event.target.value;s.group=s.range==='12m'?'month':s.range==='90'?'week':'day';}
    else if(event.target.matches('[data-dashboard-group]'))s.group=event.target.value;else return;
    const selector=event.target.matches('[data-dashboard-range]')?'[data-dashboard-range]':`[data-dashboard-group][value="${s.group}"]`;
    render();app.querySelector(selector)?.focus({preventScroll:true});
  });
}

export function renderDashboard(main,org,revision){
  const root=main.querySelector('[data-dashboard-org]');
  const recent=root?.dataset.dashboardOrg===org.id && root.dataset.dashboardRevision===String(revision) ? root.querySelector('.dash-recent') : null;
  const template=document.createElement('template');template.content.replaceChildren(uiFragment(dashboardPage(org,revision)));
  if(recent)template.content.querySelector('.dash-recent')?.replaceWith(recent);
  main.replaceChildren(template.content);
}
