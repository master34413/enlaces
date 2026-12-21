import { tr } from './i18n.js';
export const tagColors = { neutral: tr("Gris"), violeta: tr("Violeta"), azul: tr("Azul"), turquesa: tr("Turquesa"), verde: tr("Verde"), ambar: tr("Ámbar"), naranja: tr("Naranja"), rosa: tr("Rosa") };
export function tagColor(tag) {
  if (Object.hasOwn(tagColors, tag?.color)) return tag.color;
  const hash = Array.from(tag?.name || '').reduce((sum, char) => (sum * 31 + char.codePointAt(0)) >>> 0, 0);
  return Object.keys(tagColors).slice(1)[hash % 7];
}
