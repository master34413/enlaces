import { tr } from './i18n.js';
import { backupFormat, emptyLibrary, findCollection, findSpace, newId, PERSONAL } from './library.js';
import { findTag, upgradeOrganizationTags } from './tags.js';

export const DEFAULT_ORGANIZATION = 'biblioteca-personal';
export const validOrganizationId = (id) => typeof id === 'string' && /^[\w-]{1,120}$/.test(id);

export function makeOrganization(name, id = newId()) {
  return { id, name, tags: [], spaces: emptyLibrary().spaces };
}

export const emptyWorkspace = () => ({
  schemaVersion: 4, revision: 0, organizations: [makeOrganization(tr("Biblioteca personal"), DEFAULT_ORGANIZATION)],
});

export function migrateWorkspace(value) {
  if (value === undefined) return emptyWorkspace();
  if (value?.schemaVersion === 4 && Array.isArray(value.organizations) && value.organizations.length) return value;
  if ([2, 3].includes(value?.schemaVersion) && Array.isArray(value.organizations) && value.organizations.length) {
    const next = structuredClone(value);
    next.schemaVersion = 4;
    if (value.schemaVersion === 2) next.organizations.forEach(upgradeOrganizationTags);
    return next;
  }
  if (!Array.isArray(value?.spaces) || (value.schemaVersion !== undefined && value.schemaVersion !== 1)) {
    throw new Error(tr("La versión de la biblioteca no es compatible."));
  }
  const next = emptyWorkspace();
  next.revision = value.revision ?? 0;
  next.organizations[0].spaces = structuredClone(value.spaces);
  upgradeOrganizationTags(next.organizations[0]);
  return next;
}

export const findOrganization = (workspace, id) => workspace.organizations.find((organization) => organization.id === id);

export function organizationRoute(orgId, kind = 'all', id) {
  return `#org/${encodeURIComponent(orgId)}/${kind}${id ? `/${encodeURIComponent(id)}` : ''}`;
}

export function readOrganizationRoute(hash, workspace, preferredId) {
  const parts = hash.replace(/^#/, '').split('/');
  let requested;
  let id;
  let kind;
  try {
    if (parts[0] === 'org') {
      requested = decodeURIComponent(parts[1] || '');
      kind = parts[2];
      id = decodeURIComponent(parts[3] || '');
    } else {
      [kind] = parts;
      id = decodeURIComponent(parts[1] || '');
    }
  } catch {
    kind = 'all';
  }
  const ownsView = (organization) => (kind === 'space' && findSpace(organization, id)) ||
    (kind === 'collection' && findCollection(organization, id)) || (kind === 'tag' && findTag(organization, id));
  const preferred = findOrganization(workspace, preferredId) || workspace.organizations[0];
  const original = findOrganization(workspace, DEFAULT_ORGANIZATION);
  // Unprefixed links from V1 resolve to their original organization if possible.
  const legacyOwner = original && ownsView(original) ? original : workspace.organizations.find(ownsView);
  const organization = requested !== undefined
    ? findOrganization(workspace, requested) || preferred
    : legacyOwner || preferred;
  if(kind==='collection'&&(!requested||requested===organization.id)){
    const found=findCollection(organization,id);
    if(found?.collection.sourceKey==='organum:organize-later')return {orgId:organization.id,kind:'later'};
  }
  if (kind === 'collection' && (!requested || requested === organization.id) && !findCollection(organization, id)) {
    const converted = organization.spaces.find((space) => space.collections.some((collection) => collection.convertedFrom?.id === id));
    if (converted) return { orgId: organization.id, kind: 'space', id: converted.id };
  }
  const valid = (!requested || requested === organization.id) && ownsView(organization);
  return valid ? { orgId: organization.id, kind, id } :
    { orgId: organization.id, ...(kind === 'activity' ? {id: /^[0-9]{4}-[0-9]{2}-[0-9]{2}~[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(id) || id === 'unknown' ? id : ''} : {}), kind: ['archive','import', 'tags', 'untagged', 'later', 'dashboard', 'spaces', 'collections', 'activity'].includes(kind) ? kind : 'all' };
}

export function exportWorkspace(workspace) {
  return {
    format: backupFormat, version: workspace.organizations.some(o=>o.pinnedItems?.length) ? 6 : 5, exportedAt: new Date().toISOString(), organizations: workspace.organizations,
  };
}

export const firstOrganizationRoute = (id) => organizationRoute(id, 'space', PERSONAL);
