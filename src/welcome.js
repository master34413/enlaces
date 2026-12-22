import {uiFragment} from './ui-fragment.js';
import { tr, languagePicker } from './i18n.js';
import { icon } from './icons.js';
import './welcome.css';

const row = (label, glyph='link') => `<div class="guide-row">${icon(glyph)}<span>${tr(label)}</span></div>`;
const brand = name => `<img src="/site-icons/${name}.png" alt="" width="22" height="22">`;
function steps() {
  const items = [
    ['Guarda las pestañas abiertas','Elige la pestaña actual o varias de esta ventana. Se guardan sus enlaces y las pestañas siguen abiertas.',
      `<div class="guide-mini-head">${tr('Guardar pestañas')}<small>${tr('2 de 3')}</small></div>
      <div class="guide-selected">${row('Tipografía para interfaces','check')}</div><div class="guide-selected">${row('Biblioteca de iconos','check')}</div>${row('Correo personal','square')}`],
    ['Guarda ahora. Organiza después.','Usa Organizar después cuando tengas prisa. Luego mueve uno o varios enlaces a una colección.',
      `<div class="guide-mini-head">${tr('Organizar después')}</div>${row('Tipografía para interfaces','bookmark')}${row('Biblioteca de iconos','bookmark')}<div class="guide-destination">${icon('down')}${row('Diseño / Referencias','folder')}</div>`],
    ['Una organización por proyecto','Separa trabajo, compras o proyectos. Cada organización tiene sus propios espacios, colecciones y anclados.',
      `<div class="guide-project"><div class="guide-orgs"><span>${tr('BP')}</span><span>${tr('TR')}</span>${icon('plus')}</div><div><div class="guide-mini-head">${tr('Trabajo')}</div><small>${tr('Espacios')}</small>${row('Diseño','folder')}${row('Documentación','folder')}${row('Investigación','folder')}</div></div>`],
    ['Tus favoritos, siempre a mano','Ancla hasta nueve sitios y colecciones por organización. Un sitio abre la web. Una carpeta abre su colección.',
      `<div class="guide-mini-head">${tr('Anclados')}<small>${tr('6 de 9')}</small></div><div class="guide-pins">${['github','gmail','figma'].map(n=>`<span>${brand(n)}</span>`).join('')}${['purple','green','amber'].map(c=>`<span class="guide-folder-${c}">${icon('folder')}</span>`).join('')}</div>`],
    ['Abre una colección completa','Pulsa la flecha de la cabecera o usa el menú. Confirma el número de enlaces para abrirlos en segundo plano.',
      `<div class="guide-mini-head">${tr('Trabajo diario')}${icon('arrow')}</div><div class="guide-sites">${['figma','github','gmail'].map(brand).join('')}</div><div class="guide-confirm"><strong>${tr('¿Abrir 3 enlaces?')}</strong><div><span>${tr('Cancelar')}</span><span>${tr('Abrir 3 enlaces')}</span></div></div>`],
    ['Gratis y de código abierto','Sin cuenta ni suscripción. Tu biblioteca se guarda en este perfil. Exporta un JSON para respaldarla o trasladarla.',
      `<div class="guide-mini-head">${icon('shieldCheck')}${tr('En este navegador')}</div>${row('Sin cuenta ni suscripción','check')}${row('Sin analítica de actividad','check')}${row('Código abierto · licencia MIT','check')}`]
  ];
  return items.map(([title,copy,art],i)=>`<li><div class="guide-art" aria-hidden="true">${art}</div>
    <span class="guide-number" aria-hidden="true">0${i+1}</span><h3>${tr(title)}</h3><p>${tr(copy)}</p></li>`).join('');
}
export function showWelcome(onClose) {
  const guide=document.createElement('dialog');
  guide.className='welcome';
  guide.setAttribute('aria-labelledby','profile-title');
  guide.setAttribute('aria-describedby','profile-location');
  guide.replaceChildren(uiFragment(`<form method="dialog"><header>
    <strong><img src="/icons/icon-192.png" alt="" width="30" height="30">Organum</strong>
    ${languagePicker(true)}<button value="skip">${tr('Omitir guía')}${icon('close')}</button>
    </header><div class="guide-intro">
    <h2 id="profile-title" tabindex="-1" autofocus>${tr('Tu biblioteca empieza aquí.')}</h2>
    <p id="profile-location">${tr('Seis formas de guardar, organizar y retomar tus enlaces.')}</p></div>
    <ol>${steps()}</ol><footer class="guide-footer"><div><strong>${tr('¿Ya tienes enlaces en Organum?')}</strong>
    <p>${tr('Trae tu biblioteca con un respaldo JSON.')}</p></div>
    <div class="guide-actions"><button value="import">${tr('Importar JSON')}</button>
    <button value="start">${tr('Empezar')}</button></div></footer></form>`));
  document.body.append(guide);
  guide.addEventListener('close',()=>{guide.remove();onClose(guide.returnValue);},{once:true});
  guide.showModal();
}
