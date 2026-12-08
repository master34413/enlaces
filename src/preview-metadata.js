import { webUrl } from './library.js';
export function publicPreviewUrl(value, base) {
  try {
    const url = new URL(value, base);
    if (!webUrl(url.href) || url.href.length > 4096) return '';
    const host = url.hostname.toLowerCase();
    if (/^(localhost$|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) || /\.(localhost|local|internal)$/.test(host)) return '';
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(host) || /^\[(::|::1|f[cd]|fe[89ab])/i.test(host)) return '';
    return url.href;
  } catch { return ''; }
}
function decode(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const n = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    }
    return { amp:'&', quot:'"', apos:"'", lt:'<', gt:'>', nbsp:' ' }[entity.toLowerCase()] || match;
  });
}
export function previewMetadata(html, pageUrl) {
  const source = html.slice(0, 1024 * 1024).replace(/<!--[\s\S]*?-->|<(script|style|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  const meta = new Map();
  for (const tag of source.match(/<meta\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi) || []) {
    const attrs = new Map();
    for (const attr of tag.slice(5, -1).matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) attrs.set(attr[1].toLowerCase(), decode(attr[2] ?? attr[3] ?? attr[4] ?? ''));
    const key = (attrs.get('property') || attrs.get('name') || '').toLowerCase();
    if (!meta.has(key) && attrs.get('content')) meta.set(key, attrs.get('content'));
  }
  const candidates = ['og:image:secure_url','og:image','twitter:image','twitter:image:src'];
  const image = candidates.map(key => publicPreviewUrl(meta.get(key) || '', pageUrl)).find((url, i) => meta.has(candidates[i]) && url) || '';
  return { image, description: (meta.get('og:description') || meta.get('description') || '').trim().slice(0, 280) };
}
