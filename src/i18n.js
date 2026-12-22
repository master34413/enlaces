import english from './english.js';

const key = 'organum-language';
export function resolveLanguage(choice, browserLanguage) {
  if (choice === 'es' || choice === 'en') return choice;
  return /^es(?:-|$)/i.test(browserLanguage) ? 'es' : 'en';
}
const browserLanguage = typeof location === 'undefined' ? 'es' : navigator.language;
let choice = 'auto';
try { choice = globalThis.localStorage?.getItem(key) || 'auto'; } catch {}
export let locale = resolveLanguage(choice, browserLanguage);
export function tr(message, ...args) {
  const text = locale === 'en' && Object.hasOwn(english,message) ? english[message] : message;
  return args.length ? text.replace(/\{(\d+)\}/g, (_, index) => String(args[index])) : text;
}

export function languagePicker(compact = false) {
  const labels = { auto: compact ? tr('Automático') : tr('Automático ({0})', resolveLanguage('auto',browserLanguage)==='es'?'Español':'English'), en:'English', es:'Español' };
  return `<label class="language-picker"><span>${tr('Idioma')}</span><select data-language>${Object.entries(labels).map(([id,label])=>`<option value="${id}"${choice===id?' selected':''}>${label}</option>`).join('')}</select></label>`;
}

// Translate the original HTML shell once, before app modules mount any saved content.
if (typeof document !== 'undefined' && document.body && (document.querySelector('#app') || document.querySelector('#capture-form') || document.querySelector('#launcher-query'))) {
  document.documentElement.lang = locale;
  document.title = tr(document.title);
  const description = document.querySelector('meta[name=description]');
  if (description) description.content = tr(description.content);
  for (const el of document.body.querySelectorAll('*:not(script)')) {
    for (const attr of ['aria-label','placeholder','title','alt']) {
      if (el.hasAttribute(attr)) el.setAttribute(attr,tr(el.getAttribute(attr)));
    }
    for (const node of el.childNodes) {
      if (node.nodeType !== 3) continue;
      const text = node.data.trim();
      if (Object.hasOwn(english,text)) node.data = node.data.replace(text,()=>tr(text));
    }
  }
  document.addEventListener('change',async event=>{
    if (!event.target.matches('select[data-language]')) return;
    const next=event.target.value;
    try {
      localStorage.setItem(key,next);
    } catch {
      event.target.value=choice;
      event.target.setCustomValidity(locale==='es'?'Permite el almacenamiento local y vuelve a intentarlo.':'Allow local storage and try again.');
      event.target.reportValidity();
      return;
    }
    const api=globalThis.browser ?? globalThis.chrome;
    if (api?.runtime?.id) await api.storage.local.set({[key]:next}).catch(()=>{});
    location.reload();
  });
}

export function setBackgroundLanguage(value) {
  locale = resolveLanguage(value,browserLanguage);
}
