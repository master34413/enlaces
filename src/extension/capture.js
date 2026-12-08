import { quickLink } from '../collection-actions.js';
import { findOrganization } from '../organizations.js';
import { findCollection, webUrl } from '../library.js';

export function capturePage(workspace, { organizationId, collectionId, url, title, tagNames = [] }) {
  const organization = findOrganization(workspace, organizationId);
  if (!organization || !findCollection(organization, collectionId)) {
    throw Object.assign(new Error('El destino ya no existe. Elige otra organización o colección.'), { display: true });
  }
  if (!webUrl(url)) throw Object.assign(new Error('Solo se pueden guardar páginas y enlaces http o https.'), { display: true });
  return quickLink(organization, collectionId, { url, title, tagNames });
}
