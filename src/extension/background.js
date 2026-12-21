import { tr, setBackgroundLanguage } from '../i18n.js';
import { extension as api, gecko } from './platform.js';
import { inlineIcon } from '../local-icons.js';
const menuId = 'enlaces-save';
const languageKey = 'organum-language';
const languageReady = api.storage.local.get(languageKey).then(data => setBackgroundLanguage(data[languageKey])).catch(()=>{});
api.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[languageKey]) return;
  setBackgroundLanguage(changes[languageKey].newValue);
  api.contextMenus.update(menuId, { title: tr('Guardar en Organum') });
});
api.runtime.onInstalled.addListener(async () => {
  await languageReady;
  if (gecko) await api.contextMenus.removeAll();
  else await new Promise(resolve => api.contextMenus.removeAll(resolve));
  api.contextMenus.create({ id: menuId, title: tr("Guardar en Organum"), contexts: ['page', 'link'], documentUrlPatterns: ['http://*/*', 'https://*/*'] });
});
api.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== menuId) return;
  const url = info.linkUrl || info.pageUrl || tab?.url || '';
  const favIconUrl = gecko && !tab?.incognito && url === tab?.url ? inlineIcon(tab.favIconUrl) : '';
  void openCapture({ url, title: info.linkUrl ? '' : tab?.title || '', windowId: tab?.windowId, favIconUrl }).catch(() => {
    void api.tabs.create({ url: api.runtime.getURL('popup.html?capture=expired') });
  });
});
async function openCapture(page) {
  const id = `capture:${crypto.randomUUID()}`;
  const records = await api.storage.session.get(null);
  const expired = Object.entries(records).filter(([key, value]) => key.startsWith('capture:') && Date.now() - (value?.createdAt || 0) > 3600000).map(([key]) => key);
  if (expired.length) await api.storage.session.remove(expired);
  await api.storage.session.set({ [id]: { ...page, createdAt: Date.now() } });
  const url = api.runtime.getURL(`popup.html?capture=${encodeURIComponent(id)}`);
  try { await api.windows.create({ url, type: 'popup', width: 432, height: 680 }); }
  catch { await api.tabs.create({ url, windowId: page.windowId }); }
}
import './preview-worker.js';
import { captureRequest, commitCaptureRequest, cleanCaptureRequests } from '../storage.js';
import { captureBatch, validateBatchCommand } from './batch-capture.js';

async function resumeCaptures() {
  const records = await api.storage.local.get(null);
  for (const [key, value] of Object.entries(records)) {
    if (!key.startsWith('organum:batch:')) continue;
    try {
      if (value?.needsDestination) continue;
      const command = validateBatchCommand(value);
      await captureRequest(command.requestId, command);
      await commitCaptureRequest(command.requestId, captureBatch);
      // Only remove the command that was committed, never a newer draft.
      if ((await api.storage.local.get(key))[key]?.requestId === command.requestId) {
        await api.storage.local.remove(key);
      }
    } catch (error) {
      // Surface invalid destinations without attaching their pages to a
      // different window after restart. Never discard transient IDB failures.
      if (error.display) {
        await api.storage.local.set({ [key]: { ...value, needsDestination: true } });
      }
    }
  }
}
api.runtime.onStartup.addListener(() => { void resumeCaptures().catch(()=>{}); });

api.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== 'organum:capture-batch') return;
  if (sender.id !== api.runtime.id || sender.url?.split(/[?#]/)[0] !== api.runtime.getURL('popup.html')) {
    respond({ ok: false, message: tr("Origen de captura no permitido.") }); return;
  }
  (async () => {
    await languageReady;
    const command = validateBatchCommand(message.command);
    await captureRequest(command.requestId, command);
    const result = await commitCaptureRequest(command.requestId, captureBatch);
    const channel = new BroadcastChannel('enlaces-library'); channel.postMessage('updated'); channel.close();
    void api.storage.local.get(null).then(records => cleanCaptureRequests(Object.entries(records)
      .filter(([key])=>key.startsWith('organum:batch:')).map(([,value])=>value.requestId))).catch(() => {});
    return result;
  })().then(result => respond({ ok: true, result }), error => respond({ ok: false,
    invalid: !!error.display, message: error.display ? error.message : tr("No se confirmó el guardado. Reintenta para comprobarlo.") }));
  return true;
});
