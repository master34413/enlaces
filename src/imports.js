import {
  PERSONAL, backupFormat, domain, inboxId, makeSpace, nameKey, newId, text, webUrl,
} from './library.js';
import { findOrganization, makeOrganization, validOrganizationId } from './organizations.js';
import { assignTagNames, checkedTagName, ensureTag, readableTagNames, tagKey } from './tags.js';
import { colors, sortModes } from './collection-actions.js';

const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
export const maxImportBytes = 20 * 1024 * 1024;
const sourceId = (value) => Number.isSafeInteger(value) ? String(value) : text(value);
const first = (item, keys) => keys.map((key) => text(item?.[key])).find(Boolean) || '';
const name = (item, fallback) => first(item, ['name', 'title', 'label']) || fallback;
const array = (item, keys) => keys.map((key) => item?.[key]).find(Array.isArray);
const linkKeys = ['resources', 'cards', 'links', 'tabs', 'bookmarks'];
const collectionKeys = ['collections', 'lists'];
const urlKeys = ['url', 'link', 'resourceUrl', 'href', 'uri'];
const spaceKeys = ['spaces'];
const metadataKeys = ['note', 'notes', 'tags', 'tagIds', 'tag_ids', 'description'];

function metadata(item, typedTags = false) {
  const direct = (key) => Object.hasOwn(item, key) && !(typedTags && key === 'tagIds');
  const pairs = metadataKeys
    .filter((key) => direct(key) || (object(item.meta) && Object.hasOwn(item.meta, key)))
    .map((key) => [key, direct(key) ? item[key] : item.meta[key]]);
  return pairs.length ? Object.fromEntries(pairs) : undefined;
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (!object(value)) return JSON.stringify(value);
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`;
}

function identity(link) {
  return stableJson([link.url, link.title, link.meta ?? null]);
}

function availableName(items, value) {
  const names = new Set(items.map((item) => nameKey(item.name)));
  let free = value;
  for (let number = 2; names.has(nameKey(free)); number++) free = `${value} (${number})`;
  return free;
}

function identifyFormat(root) {
  if (object(root) && root.format === backupFormat) {
    if (root.version !== 1 || !Array.isArray(root.spaces)) {
      throw new Error('Esta versión del respaldo no es compatible. Selecciona un respaldo de Enlaces v1 a v4.');
    }
    return { own: true, spaces: root.spaces };
  }
  const envelopes = [root, root?.data, root?.workspace, root?.organization, root?.data?.workspace, root?.data?.organization];
  for (const envelope of envelopes) {
    if (array(envelope, spaceKeys)) return { own: false, spaces: envelope.spaces };
    const collections = array(envelope, collectionKeys);
    if (collections) return { own: false, spaces: [{ id: PERSONAL, name: 'Personal', collections }] };
    if (array(envelope, linkKeys)) return { own: false, spaces: [{ id: PERSONAL, name: 'Personal', collections: [envelope] }] };
  }
  if (Array.isArray(root) && root.length && root.every((item) => object(item) && array(item, linkKeys))) {
    return { own: false, spaces: [{ id: PERSONAL, name: 'Personal', collections: root }] };
  }
  throw new Error('Formato no reconocido. Selecciona un JSON exportado desde Toby o Enlaces.');
}

export function parseImport(source) {
  if (typeof source !== 'string') throw new Error('Selecciona un archivo JSON de texto.');
  if (source.length > maxImportBytes) throw new Error('El archivo supera el límite de 20 MB. Divide la exportación y vuelve a intentarlo.');
  let root;
  try {
    root = JSON.parse(source.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('No se puede leer este JSON. Comprueba que el archivo esté completo o selecciona otro.');
  }
  if (root?.format === backupFormat && [2, 3, 4].includes(root.version)) {
    const found = new Set();
    if (!Array.isArray(root.organizations) || !root.organizations.length) {
      throw new Error('El respaldo no contiene organizaciones. Selecciona otro archivo.');
    }
    const organizations = root.organizations.map((entry) => {
      if (!validOrganizationId(entry?.id) || !text(entry.name) || !Array.isArray(entry.spaces) || found.has(entry.id)) {
        throw new Error('El respaldo contiene una organización no válida. Selecciona otro archivo.');
      }
      found.add(entry.id);
      const catalog = root.version >= 3 ? entry.tags : undefined;
      if (root.version >= 3 && (!Array.isArray(catalog) || catalog.some((tag) =>
        !validOrganizationId(tag?.id) || !tagKey(tag?.name) || Array.from(tag.name).length > 64) ||
        new Set(catalog.map((tag) => tag.id)).size !== catalog.length ||
        new Set(catalog.map((tag) => tagKey(tag.name))).size !== catalog.length)) {
        throw new Error('El respaldo contiene un catálogo de etiquetas no válido.');
      }
      return { id: entry.id, name: text(entry.name), contents: parseSpaces(entry.spaces, true, catalog) };
    });
    return { kind: 'Enlaces', organizations };
  }
  const { own, spaces } = identifyFormat(root);
  return parseSpaces(spaces, own);
}

function parseSpaces(spaces, own, catalog) {
  const omitted = [];
  const warnings = [];
  const tagsById = new Map((catalog || []).map((tag) => [tag.id, checkedTagName(tag.name)]));
  const skip = (reason, label) => omitted.push({ reason, label });
  const parsed = [];
  for (const [spaceIndex, entry] of spaces.entries()) {
    const collections = array(entry, collectionKeys);
    if (!object(entry) || !collections) {
      skip('Espacio sin una lista de colecciones compatible', `Espacio ${spaceIndex + 1}`);
      continue;
    }
    const space = { id: sourceId(entry.id), name: name(entry, `Espacio ${spaceIndex + 1}`), collections: [], meta: metadata(entry) };
    space.sourceKey = own ? text(entry.sourceKey) : stableJson([space.id || space.name]);
    parsed.push(space);
    for (const [collectionIndex, group] of collections.entries()) {
      const items = array(group, linkKeys);
      const groupName = name(group, `Colección ${collectionIndex + 1}`);
      if (!object(group) || !items) {
        skip('Colección sin una lista de enlaces compatible', `${space.name} / ${groupName}`);
        continue;
      }
      const collection = { id: sourceId(group.id), name: groupName, links: [], meta: metadata(group) };
      if (own) {
        if (group.color !== undefined) {
          if (!Object.hasOwn(colors, group.color)) throw new Error('Color de colección no válido.');
          collection.color = group.color;
        }
        if (group.sortMode !== undefined) {
          if (!Object.hasOwn(sortModes, group.sortMode)) throw new Error('Orden de colección no válido.');
          collection.sortMode = group.sortMode;
        }
        if (group.convertedFrom !== undefined) {
          const previous = group.convertedFrom;
          if (!object(previous) || !sourceId(previous.id) || typeof previous.sourceKey !== 'string' || !sourceId(previous.spaceId)) throw new Error('Conversión de colección no válida.');
          collection.convertedFrom = { id: sourceId(previous.id), sourceKey: previous.sourceKey, spaceId: sourceId(previous.spaceId) };
        }
      }
      collection.sourceKey = own ? text(group.sourceKey) : stableJson([space.sourceKey, collection.id || groupName]);
      space.collections.push(collection);
      for (const item of items) {
        const title = first(item, ['customTitle', 'title', 'name', 'label']);
        const raw = typeof item === 'string' ? text(item) : first(item, urlKeys);
        const url = webUrl(raw);
        if (!url) {
          skip(raw ? 'URL no válida' : 'Tarjeta sin URL', title || `${space.name} / ${groupName}`);
          continue;
        }
        const link = { id: sourceId(item?.id), url, title: title || domain(url), createdAt: text(item?.createdAt), meta: object(item) ? metadata(item, Boolean(catalog)) : undefined };
        link.tagNames = readableTagNames(link.meta?.tags);
        if (catalog) {
          if (item.tagIds !== undefined && (!Array.isArray(item.tagIds) || item.tagIds.some((id) => !tagsById.has(id)))) {
            throw new Error('El respaldo contiene un enlace con etiquetas que no pertenecen a su organización.');
          }
          link.tagNames.push(...(item.tagIds || []).map((id) => tagsById.get(id)));
        }
        if (link.meta?.tagIds?.length || link.meta?.tag_ids?.length) {
          warnings.push({ label: link.title, reason: 'Se conservan IDs de etiquetas del origen sin un catálogo que permita resolverlos.' });
        }
        if (own) link.origin = text(item?.origin);
        else link.origin = stableJson([
          space.id || space.name, collection.id || collection.name, link.id || identity(link),
        ]);
        collection.links.push(link);
      }
    }
  }
  return { kind: own ? 'Enlaces' : 'Toby', own, spaces: parsed, omitted, warnings, tags: catalog || [] };
}

export function planImport(library, imported) {
  const next = structuredClone(library);
  next.tags ||= [];
  const omit = [...imported.omitted];
  const total = { spaces: 0, collections: 0, links: 0, duplicates: 0, metadata: 0, tags: 0, tagAssignments: 0 };
  const mergeTags = (link, names) => {
    const before = link.tagIds?.length || 0;
    const catalogSize = next.tags.length;
    if (names.length) assignTagNames(next, link, names, { merge: true });
    const added = (link.tagIds?.length || 0) - before;
    total.tags += next.tags.length - catalogSize;
    total.tagAssignments += added;
    if (added || next.tags.length !== catalogSize) total.metadata++;
  };
  for (const tag of imported.tags || []) {
    const before = next.tags.length;
    ensureTag(next, tag.name, tag.id);
    if (next.tags.length !== before) { total.tags++; total.metadata++; }
  }
  const ids = new Set();
  const storedLinks = new Map();
  const origins = new Map();
  const remember = (index, key, signature, link) => {
    if (!key) return;
    if (!index.has(key)) index.set(key, new Map());
    index.get(key).set(signature, link);
  };
  for (const space of next.spaces) {
    ids.add(space.id);
    for (const collection of space.collections) {
      ids.add(collection.id);
      for (const link of collection.links) {
        ids.add(link.id);
        const signature = identity(link);
        remember(storedLinks, link.id, signature, link);
        remember(origins, link.origin, signature, link);
      }
    }
  }
  const allocate = (id) => {
    const valid = imported.own && /^[\w-]{1,120}$/.test(id) && !ids.has(id) && !ids.has(inboxId(id));
    const allocated = valid ? id : newId();
    ids.add(allocated);
    return allocated;
  };
  const mergeMeta = (target, input) => {
    if (!input.meta) return;
    const previous = target.meta || {};
    const merged = { ...input.meta, ...previous };
    if (Object.keys(merged).length > Object.keys(previous).length) {
      target.meta = merged;
      total.metadata++;
    }
  };
  const bySource = (items, input) =>
    (imported.own && items.find((item) => item.id === input.id)) ||
    (input.sourceKey && items.find((item) => input.sourceKey === item.sourceKey)) ||
    items.find((item) => nameKey(item.name) === nameKey(input.name) && (!input.sourceKey || !item.sourceKey));

  const preview = [];
  for (const input of imported.spaces) {
    let space = input.id === PERSONAL ? next.spaces.find(({ id }) => id === PERSONAL) : null;
    space ||= bySource(next.spaces, input);
    if (!space) {
      space = makeSpace(availableName(next.spaces, input.name), allocate(input.id));
      ids.add(inboxId(space.id));
      next.spaces.push(space);
      total.spaces++;
    }
    if (input.sourceKey && !space.sourceKey && space.id !== PERSONAL) space.sourceKey = input.sourceKey;
    mergeMeta(space, input);
    const summary = { name: space.name, collections: [] };
    preview.push(summary);
    for (const group of input.collections) {
      const inbox = space.collections.find((item) => item.id === inboxId(space.id));
      // A reserved inbox is identified by its backup ID, never by a display name.
      let collection = imported.own && group.id === inboxId(input.id)
        ? inbox : bySource(space.collections.filter((item) => item !== inbox), group);
      collection ||= next.spaces.flatMap((entry) => entry.collections).find((item) =>
        (imported.own && item.id === group.id) || (group.sourceKey && item.sourceKey === group.sourceKey) ||
        (item.convertedFrom && ((imported.own && item.convertedFrom.id === group.id) || (group.sourceKey && item.convertedFrom.sourceKey === group.sourceKey))));
      if (!collection) {
        collection = { id: allocate(group.id), name: availableName(space.collections, group.name), links: [] };
        space.collections.push(collection);
        total.collections++;
      }
      for (const field of ['color', 'sortMode', 'convertedFrom']) {
        if (group[field] !== undefined && collection[field] === undefined) { collection[field] = structuredClone(group[field]); total.metadata++; }
      }
      if (group.sourceKey && !collection.sourceKey && collection !== inbox) collection.sourceKey = group.sourceKey;
      mergeMeta(collection, group);
      const row = { name: collection.name, links: 0, entries: [] };
      summary.collections.push(row);
      const signatures = new Map(collection.links.map((link) => [identity(link), link]));
      for (const link of group.links) {
        const signature = identity(link);
        const duplicate = signatures.get(signature) || origins.get(link.origin)?.get(signature) ||
          (imported.own && storedLinks.get(link.id)?.get(signature));
        if (duplicate) {
          mergeTags(duplicate, link.tagNames || []);
          total.duplicates++;
          continue;
        }
        const { tagNames = [], ...record } = link;
        const added = { ...record, id: allocate(link.id), createdAt: link.createdAt || new Date().toISOString() };
        mergeTags(added, tagNames);
        collection.links.push(added);
        if (imported.own) remember(storedLinks, link.id, signature, added);
        remember(origins, link.origin, signature, added);
        signatures.set(signature, added);
        total.links++;
        row.links++;
        row.entries.push({ title: link.title, url: link.url });
      }
    }
  }
  return { next, total, preview, omitted: omit, warnings: imported.warnings || [], revision: library.revision };
}

export function planWorkspaceImport(workspace, imported, targetId) {
  const next = { ...workspace, organizations: [...workspace.organizations] };
  const bulk = Boolean(imported.organizations);
  const target = !bulk && findOrganization(workspace, targetId);
  if (!bulk && !target) throw new Error('Selecciona una organización de destino.');
  const sources = bulk ? imported.organizations : [{ id: target.id, name: target.name, contents: imported }];
  const total = { organizations: 0, spaces: 0, collections: 0, links: 0, duplicates: 0, metadata: 0, tags: 0, tagAssignments: 0 };
  const preview = [];
  const omitted = [];
  const warnings = [];
  const destinations = [];
  for (const { id, name, contents } of sources) {
    const existing = findOrganization(next, id);
    const organization = existing || makeOrganization(availableName(next.organizations, name), id);
    const plan = planImport(organization, contents);
    const index = next.organizations.indexOf(organization);
    if (existing) next.organizations[index] = plan.next;
    else {
      next.organizations.push(plan.next);
      total.organizations++;
    }
    for (const key of Object.keys(plan.total)) total[key] += plan.total[key];
    destinations.push(organization.name);
    warnings.push(...plan.warnings);
    preview.push(...plan.preview.map((space) => ({ ...space, organization: organization.name })));
    omitted.push(...plan.omitted.map((item) => ({
      ...item, label: bulk ? `${organization.name} / ${item.label}` : item.label,
    })));
  }
  return { next, total, preview, omitted, warnings, destinations, revision: workspace.revision };
}
