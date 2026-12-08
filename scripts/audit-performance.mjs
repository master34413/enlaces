// Local-only audit: the input library is never copied into the report or sent anywhere.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const [bundle, input, output] = process.argv.slice(2);
if (!bundle || !input || !output) throw new Error('Usage: node scripts/audit-performance.mjs <SSR bundle> <local backup> <report.json>');
const source = readFileSync(input, 'utf8');
const root = JSON.parse(source);
const org = root.organizations.reduce((largest, item) =>
  item.spaces.reduce((n, space) => n + space.collections.reduce((n, col) => n + col.links.length, 0), 0) >
  largest.spaces.reduce((n, space) => n + space.collections.reduce((n, col) => n + col.links.length, 0), 0) ? item : largest);
const views = await import(pathToFileURL(resolve(bundle)).href);
const space = org.spaces.reduce((a, b) => a.collections.length > b.collections.length ? a : b);
const cold = [];
const coldSearch = [];
for (let i = 0; i < 7; i++) {
  const fresh = structuredClone(org), start = performance.now();
  views.spacePage(fresh.spaces.find((item) => item.id === space.id), new Set(), fresh.id, 60, fresh);
  cold.push(performance.now() - start);
  const coldQuery = structuredClone(org), searchStart = performance.now();
  views.listPage(coldQuery, { kind: 'all' }, 'youtube', 60);
  coldSearch.push(performance.now() - searchStart);
}
const summarize = (samples) => {
  const sorted = [...samples].sort((a, b) => a - b);
  return { medianMs: sorted[Math.floor(sorted.length / 2)], minMs: sorted[0], maxMs: sorted.at(-1), samplesMs: samples };
};
const run = (callback) => {
  for (let i = 0; i < 3; i++) callback();
  const samples = [];
  let html;
  for (let i = 0; i < 11; i++) { const start = performance.now(); html = callback(); samples.push(performance.now() - start); }
  return { ...summarize(samples), htmlBytes: Buffer.byteLength(html), elements: (html.match(/<[a-z][^>]*>/g) || []).length, htmlHash: createHash('sha256').update(html).digest('hex') };
};
const results = {
  coldSpace60: summarize(cold),
  coldSearch: summarize(coldSearch),
  space60: run(() => views.spacePage(space, new Set(), org.id, 60, org)),
  all60: run(() => views.listPage(org, { kind: 'all' }, '', 60)),
  searchYoutube: run(() => views.listPage(org, { kind: 'all' }, 'youtube', 60)),
  searchMulti: run(() => views.listPage(org, { kind: 'all' }, 'diseño interfaces', 60)),
  searchNone: run(() => views.listPage(org, { kind: 'all' }, '__audit_no_result_72931__', 60)),
};
const largest = org.spaces.flatMap((item) => item.collections).reduce((a, b) => a.links.length > b.links.length ? a : b);
largest.sortMode = 'title';
results.largestTitle = run(() => views.listPage(org, { kind: 'collection', id: largest.id }, '', 60));
largest.sortMode = 'domain';
results.largestDomain = run(() => views.listPage(org, { kind: 'collection', id: largest.id }, '', 60));
const report = {
  measuredAt: new Date().toISOString(), node: process.version,
  dataHash: createHash('sha256').update(source).digest('hex'),
  counts: { organizations: root.organizations.length, collections: org.spaces.reduce((n, s) => n + s.collections.length, 0), links: org.spaces.reduce((n, s) => n + s.collections.reduce((n, c) => n + c.links.length, 0), 0), largestCollection: largest.links.length },
  scope: 'Node SSR markup generation only; excludes IndexedDB, browser layout, paint and network. Warm operations have 3 warmups and 11 samples; cold operation has 7 fresh object graphs. No private titles or URLs in report.',
  results,
};
mkdirSync(resolve(output, '..'), { recursive: true });
writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ counts: report.counts, results: Object.fromEntries(Object.entries(results).map(([name, result]) => [name, { medianMs: +result.medianMs.toFixed(2), minMs: +result.minMs.toFixed(2), maxMs: +result.maxMs.toFixed(2), elements: result.elements }])) }, null, 2));
