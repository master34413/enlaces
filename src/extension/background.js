const menuId = 'enlaces-save';
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: menuId, title: 'Guardar en Enlaces', contexts: ['page', 'link'], documentUrlPatterns: ['http://*/*', 'https://*/*'] });
  });
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== menuId) return;
  void openCapture({ url: info.linkUrl || info.pageUrl || tab?.url || '', title: info.linkUrl ? '' : tab?.title || '' }).catch(() => {
    void chrome.tabs.create({ url: chrome.runtime.getURL('popup.html') });
  });
});
async function openCapture(page) {
  const id = `capture:${crypto.randomUUID()}`;
  const records = await chrome.storage.session.get(null);
  const expired = Object.entries(records).filter(([key, value]) => key.startsWith('capture:') && Date.now() - (value?.createdAt || 0) > 3600000).map(([key]) => key);
  if (expired.length) await chrome.storage.session.remove(expired);
  await chrome.storage.session.set({ [id]: { ...page, createdAt: Date.now() } });
  await chrome.windows.create({ url: chrome.runtime.getURL(`popup.html?capture=${encodeURIComponent(id)}`), type: 'popup', width: 432, height: 680 });
}
import './preview-worker.js';
