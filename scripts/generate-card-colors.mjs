import { readFileSync, writeFileSync } from 'node:fs';
const { palette } = JSON.parse(readFileSync(new URL('../docs/v7-diseno/colores-tarjetas.json', import.meta.url), 'utf8'));
let css = '/* Generated from the approved V7 OKLCH palette. */\n';
for (const format of ['hex', 'oklch']) {
  if (format === 'oklch') css += '@supports (color: oklch(0.5 0 0)) {\n';
  for (const item of palette) for (const mode of ['light', 'dark']) {
    css += `${mode === 'dark' ? ':root[data-theme="dark"] ' : ''}[data-color="${item.name}"] {\n`;
    for (const [role, value] of Object.entries(item[mode])) css += `  --card-${role}: ${value[format]};\n`;
    css += '}\n';
  }
  if (format === 'oklch') css += '}\n';
}
writeFileSync(new URL('../src/collection-colors.css', import.meta.url), css);
