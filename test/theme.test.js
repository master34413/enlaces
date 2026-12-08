import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
const declarations = (block) => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((match) => [match[1], match[2].trim()]));
const light = declarations(css.match(/:root\s*\{([^}]+)\}/)[1]);
const dark = { ...light, ...declarations(css.match(/:root\[data-theme="dark"\]\s*\{([^}]+)\}/)[1]) };
const resolve = (theme, token) => theme[token].startsWith('var(') ? resolve(theme, theme[token].slice(4, -1)) : theme[token];
function luminance(hex) {
  const digits = hex.slice(1).length === 3 ? [...hex.slice(1)].map((x) => x + x).join('') : hex.slice(1);
  const rgb = digits.match(/../g).slice(0, 3).map((x) => parseInt(x, 16) / 255)
    .map((x) => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
}
for (const [name, theme] of [['light', light], ['dark', dark]]) {
  test(`${name} theme maintains readable text and identifiable controls`, () => {
    for (const [foreground, background, required] of [
      ['--ink', '--canvas', 4.5], ['--muted', '--canvas', 4.5], ['--muted', '--subtle', 4.5],
      ['--sidebar-muted', '--sidebar-bg', 4.5], ['--sidebar-text', '--sidebar-selected', 4.5],
      ['--on-primary', '--primary', 4.5], ['--red', '--red-bg', 4.5], ['--on-danger', '--red', 4.5],
      ['--amber', '--amber-bg', 4.5], ['--control', '--canvas', 3],
    ]) {
      const a = luminance(resolve(theme, foreground));
      const b = luminance(resolve(theme, background));
      const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      assert.ok(ratio >= required, `${foreground}/${background}: ${ratio.toFixed(2)} < ${required}`);
    }
  });
}
