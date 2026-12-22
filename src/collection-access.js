import { extension } from './extension/platform.js';
import { findCollection } from './library.js';
import { foldSearch } from './search-index.js';

export const recentKey = 'organum:recent-collections';
export function collectionCatalog(workspace, scope, query = '') {
  const terms = foldSearch(query.trim()).split(/\s+/).filter(Boolean);
  return workspace.organizations.filter(org => scope === 'all' || org.id === scope).flatMap(org =>
    org.spaces.flatMap(space => space.collections.map(collection => ({
      orgId: org.id, id: collection.id, name: collection.name, spaceId:space.id, space: space.name,
      org: org.name, count: collection.links.length,
    })))) .filter(row => terms.every(term => foldSearch(`${row.name} ${row.space}`).includes(term)));
}
export function mergeRecent(records, orgId, id, now = Date.now()) {
  return [{orgId, id, at: now}, ...(Array.isArray(records) ? records : [])
    .filter(row => row && typeof row.orgId === 'string' && typeof row.id === 'string' && Number.isFinite(row.at) && !(row.orgId === orgId && row.id === id))]
    .sort((a,b) => b.at-a.at).slice(0,20);
}
export async function readRecents() {
  try {
    const value = extension ? (await extension.storage.local.get(recentKey))[recentKey] : JSON.parse(localStorage.getItem(recentKey) || '[]');
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}
let recording = Promise.resolve();
export function recordCollection(orgId, id, {privateContext = false, saved = true} = {}) {
  if (privateContext) return Promise.resolve();
  recording = recording.catch(()=>{}).then(async () => {
    if (extension) {
      const tab = await extension.tabs.getCurrent().catch(()=>null);
      if (tab?.incognito || extension.extension?.inIncognitoContext) return;
    }
    const records = mergeRecent(await readRecents(), orgId, id);
    if (extension) {
      const key='organum:recent-saves';
      const saves=saved?mergeRecent((await extension.storage.local.get(key))[key],orgId,id):null;
      await extension.storage.local.set({[recentKey]:records,...(saves?{[key]:saves}:{})});
    }
    else localStorage.setItem(recentKey,JSON.stringify(records));
  }).catch(()=>{});
  return recording;
}
export function recentCollections(catalog, records, limit = 6) {
  const byId = new Map(catalog.map(row => [`${row.orgId}/${row.id}`,row]));
  const seen = new Set();
  return records.flatMap(record => {
    if (!record) return [];
    const key = `${record.orgId}/${record.id}`, row = byId.get(key);
    if (!row || seen.has(key)) return [];
    seen.add(key); return [row];
  }).slice(0,limit);
}
export function collectionExists(workspace, orgId, id) {
  return findCollection(workspace.organizations.find(org => org.id === orgId) || {spaces:[]}, id);
}
