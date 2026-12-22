import {uiFragment} from './ui-fragment.js';
import { tr, languagePicker } from './i18n.js';
import { extension } from './extension/platform.js';
import './theme-picker.css';
import { icon } from './icons.js';
import { themes, themePreference, resolvedTheme } from './themes.js';

export function setupTheme(app, preference) {
  let sharedTheme,sharedOrganization;
  const system = matchMedia('(prefers-color-scheme: dark)');
  let mode = themePreference(preference('theme')), trigger;
  const panel = document.createElement('dialog');
  panel.className = 'theme-dialog t-modal';
  panel.setAttribute('aria-labelledby', 'appearance-title');
  document.body.append(panel);
  function sync() {
    if(extension){
      let org;try{org=localStorage.getItem('enlaces:organization');}catch{}
      if(sharedTheme!==mode||sharedOrganization!==org){sharedTheme=mode;sharedOrganization=org;void extension.storage.local.set({'organum:theme':mode,...(org?{'organum:active-organization':org}:{})}).catch(()=>{});}
    }
    const theme = resolvedTheme(mode, system.matches);
    document.documentElement.dataset.theme = theme.id;
    document.documentElement.dataset.appearance = theme.dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.canvas);
    for (const button of app.querySelectorAll('[data-action="cycle-theme"]')) {
      const label = tr("Apariencia: {0}", mode === 'system' ? tr("Automático") : theme.name);
      button.replaceChildren(uiFragment(`${icon(mode === 'system' ? 'monitor' : theme.dark ? 'moon' : 'sun')}<span class="nav-label sr-only">${label}</span>`));
      button.title = label; button.setAttribute('aria-label', label); button.setAttribute('aria-haspopup', 'dialog');
    }
    if (panel.open) updateSelection();
  }
  function updateSelection() {
    panel.querySelectorAll('[data-theme-choice]').forEach(input => { input.checked = mode === input.value; });
    panel.querySelector('#theme-system').checked = mode === 'system';
    panel.querySelector('.theme-system-help').textContent = mode === 'system' ? tr("Ahora usa {0}.", resolvedTheme(mode, system.matches).name) : tr("Alterna Blanco y Oscuro.");
  }
  function choose(value) { mode = themePreference(value); preference('theme', mode); sync(); }
  function open(source = document.activeElement) {
    trigger = source;
    panel.replaceChildren(uiFragment(`<header class="theme-dialog-header"><div><h2 id="appearance-title">${tr("Apariencia")}</h2><p>${tr("Elige el ambiente de tu biblioteca.")}</p></div><button class="icon-button" type="button" data-theme-close aria-label="${tr("Cerrar apariencia")}">${icon('close')}</button></header>
      <fieldset class="theme-options"><legend class="sr-only">${tr("Tema de Organum")}</legend>${themes.map(t => `<label class="theme-choice"><input type="radio" name="appearance" value="${t.id}" data-theme-choice="${t.id}"><span class="theme-preview theme-preview-${t.id}" aria-hidden="true"><span class="theme-mini-nav"><i></i><i></i><i></i></span><span class="theme-mini-content"><i></i><span></span><span></span></span></span><span class="theme-choice-label">${t.name}<span class="theme-check" aria-hidden="true">${icon('check')}</span></span></label>`).join('')}</fieldset>
      <label class="theme-system">${icon('monitor')}<span><strong>${tr("Seguir el sistema")}</strong><small class="theme-system-help"></small></span><input id="theme-system" type="checkbox" role="switch"></label>
      ${location.pathname.endsWith('popup.html')?'':languagePicker()}
      <footer class="theme-dialog-footer"><span>${tr("Se aplica al elegir.")}</span><button class="button primary" type="button" data-theme-close>${tr("Listo")}</button></footer>`));
    if (!panel.open) panel.showModal();
    updateSelection();
    (panel.querySelector('input:checked') || panel.querySelector('input'))?.focus({ preventScroll:true });
  }
  app.addEventListener('click', event => {
    const button = event.target.closest('[data-action="cycle-theme"]');
    if (!button) return;
    event.preventDefault(); event.stopPropagation(); open(button);
  });
  panel.addEventListener('change', event => {
    if (event.target.matches('[data-theme-choice]')) choose(event.target.value);
    if (event.target.id === 'theme-system') choose(event.target.checked ? 'system' : resolvedTheme('system', system.matches).id);
  });
  panel.addEventListener('click', event => {
    if (event.target.closest('[data-theme-close]')) panel.close();
    if (event.target === panel) { const r=panel.getBoundingClientRect(); if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)panel.close(); }
  });
  panel.addEventListener('cancel', event => event.stopPropagation());
  panel.addEventListener('close', () => {
    const fallback = app.querySelector('[data-action="cycle-theme"]');
    (trigger?.isConnected ? trigger : fallback)?.focus({preventScroll:true});
  });
  system.addEventListener('change', () => { if (mode === 'system') sync(); });
  window.addEventListener('storage', event => { if(event.key==='enlaces:theme'||event.key===null){mode=themePreference(preference('theme'));sync();} });
  sync();
  return { sync, open };
}
