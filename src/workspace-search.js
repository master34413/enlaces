import { tr } from './i18n.js';
import { foldSearch, searchEntries, searchLinks } from './search-index.js';

export const searchTypes = { all: tr("Todo"), link: tr("Enlaces"), tag: tr("Etiquetas"), collection: tr("Colecciones"), space: tr("Espacios"), organization: tr("Organizaciones") };

// Search a snapshot in small batches. Callers abort obsolete queries before
// replacing results; no second persistent copy of the library is created.
export async function searchWorkspace(workspace, query, { scope = 'all', signal, activeId } = {}) {
  const terms = foldSearch(query.trim()).split(/\s+/).filter(Boolean);
  const results = [];
  const check = () => { if (signal?.aborted) throw new DOMException('Aborted', 'AbortError'); };
  const score = (name,type) => {
    const value=foldSearch(name);
    const words=type==='tag'?terms.map(t=>t.replace(/^#/,'')):terms;
    const needle=words.join(' ');
    if(type==='tag'&&terms[0]?.startsWith('#')&&value===needle)return -1;
    return value===needle?0:value.startsWith(needle)?1:words.every(w=>value.includes(w))?2:3;
  };
  const matches = (name) => terms.every((term) => foldSearch(name).includes(term));
  for (const org of workspace.organizations) {
    check();
    if (scope !== 'all' && org.id !== scope) continue;
    const push = (type, id, name, path, extra = {}) => results.push({ type, id, name, path, orgId: org.id, score: score(name,type), ...extra });
    if (matches(org.name)) push('organization', org.id, org.name, `${org.spaces.length} ${org.spaces.length===1?tr("espacio"):tr("espacios")}`);
    for (const space of org.spaces) {
      if (matches(space.name)) push('space', space.id, space.name, `${org.name} / ${space.collections.length} ${space.collections.length===1?tr("colección"):tr("colecciones")}`);
      for (const collection of space.collections) {
        if (matches(collection.name)) push('collection', collection.id, collection.name, `${org.name} / ${space.name} · ${collection.links.length} ${collection.links.length===1?tr("enlace"):tr("enlaces")}`);
      }
    }
    const links = searchEntries(org);
    const tagCounts = new Map();
    for (const { link } of links) for (const id of new Set(link.tagIds || [])) tagCounts.set(id, (tagCounts.get(id) || 0) + 1);
    const tagTerms = terms.map(term => term.replace(/^#/, ''));
    for (const tag of org.tags || []) {
      if (tagTerms.every(term => foldSearch(tag.name).includes(term))) push('tag', tag.id, tag.name, `${org.name} · ${tagCounts.get(tag.id) || 0} ${tagCounts.get(tag.id)===1?tr("enlace"):tr("enlaces")}`, { color: tag.color });
    }
    for (let offset = 0; offset < links.length; offset += 400) {
      check();
      for (const { link, space, collection } of searchLinks(org, query.replace(/(^|\s)#(?=\S)/g, '$1'), links.slice(offset, offset + 400))) {
        push('link', link.id, link.title, `${org.name} / ${space.name} / ${collection.name}`, { url: link.url });
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  check();
  return results.sort((a, b) => a.score - b.score || Number(b.orgId===activeId)-Number(a.orgId===activeId) || a.name.localeCompare(b.name, 'es') || a.type.localeCompare(b.type) || String(a.id).localeCompare(String(b.id)));
}
