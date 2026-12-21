import { webUrl } from './library.js';

const packaged = new Map([
  ['google.com','google.ico'], ['google.com.mx','google.ico'],
  ['amazon.com.mx','amazon.ico'], ['amazon.com','amazon.ico'], ['amazon.es','amazon.ico'],
  ['mail.google.com','gmail.png'], ['drive.google.com','drive.png'],
  ...['github','figma','youtube','chatgpt','perplexity','notion','vercel'].map(
    name => [name+'.com',name+'.png']),
  ['chat.openai.com','chatgpt.png'], ['notion.so','notion.png'], ['perplexity.ai','perplexity.png']
]);

export function bundledIcon(url) {
  if (!webUrl(url)) return '';
  const file = packaged.get(new URL(url).hostname.replace(/^www\./,''));
  return file ? '/site-icons/'+file : '';
}

// Accept only inline raster bytes. Never resolve a tab-provided URL.
export function inlineIcon(value) {
  return typeof value === 'string' && value.length <= 262144 &&
    /^data:image\/(?:png|jpeg|webp|gif|x-icon|ico|avif|vnd\.microsoft\.icon);base64,[a-z0-9+/]+={0,2}$/i.test(value)
    ? value : '';
}

let opening;
function database() {
  return opening ??= new Promise((resolve,reject) => {
    const request = indexedDB.open('organum-site-icons',1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('icons').createIndex('saved','saved');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function rememberIcons(tabs, api) {
  try {
    const entries = new Map();
    // Zen can populate favIconUrl after the popup first reads the tab.
    const missing = tabs.filter(t => !t.incognito && Number.isInteger(t.id) && !bundledIcon(t.url) && !inlineIcon(t.favIconUrl));
    if (api && missing.length) {
      try {
        const fresh = missing.length === 1 ? [await api.tabs.get(missing[0].id)] : await api.tabs.query({windowId:missing[0].windowId});
        const requested = new Map(missing.map(t=>[t.id,t.url]));
        tabs = tabs.concat(fresh.filter(t=>requested.get(t.id) === t.url && !t.incognito));
      } catch { /* Permissions may have expired. Keep the original values. */ }
    }
    for (const tab of tabs) {
      if (!webUrl(tab.url) || bundledIcon(tab.url) || tab.incognito) continue;
      const data = inlineIcon(tab.favIconUrl);
      if (data) entries.set(new URL(tab.url).origin,data);
    }
    if (!entries.size) return;
    const db = await database();
    await new Promise(resolve => {
      const tx = db.transaction('icons','readwrite');
      tx.oncomplete = tx.onabort = resolve;
      const store = tx.objectStore('icons');
      for (const [key,data] of [...entries].slice(-512)) store.put({data,saved:Date.now()},key);
      store.count().onsuccess = ({target}) => {
        const excess = target.result - 512;
        if (excess > 0) store.index('saved').getAllKeys(null,excess).onsuccess = event => {
          for (const key of event.target.result) store.delete(key);
        };
      };
    });
    const changes = new BroadcastChannel('organum-site-icons');
    changes.postMessage([...entries.keys()]);
    changes.close();
  } catch { /* Icon storage is optional and independent of library writes. */ }
}

export function setupLocalIcons() {
  const visible = new IntersectionObserver(items => {
    for (const {target,isIntersecting} of items) {
      if (!isIntersecting) continue;
      visible.unobserve(target);
      const show = cached => {
        const data = inlineIcon(cached) || target.dataset.fallback;
        if (!data || !target.isConnected || target.querySelector('img')?.src === data) return;
        target.querySelector('img')?.remove();
        const image = new Image(16,16);
        image.alt = '';
        image.className = 'site-favicon';
        image.referrerPolicy = 'no-referrer';
        target.append(image);
        image.src = data;
      };
      database().then(db => {
        const read = db.transaction('icons').objectStore('icons').get(target.dataset.origin);
        read.onsuccess = () => show(read.result?.data);
        read.onerror = () => show();
      }).catch(() => show());
    }
  });
  const changes = new BroadcastChannel('organum-site-icons');
  changes.onmessage = ({data}) => {
    const origins = new Set(data);
    for (const item of document.querySelectorAll('local-site-icon')) {
      if (origins.has(item.dataset.origin)) visible.observe(item);
    }
  };
  customElements.define('local-site-icon',class extends HTMLElement {
    connectedCallback() { visible.observe(this); }
    disconnectedCallback() { visible.unobserve(this); }
  });
}
