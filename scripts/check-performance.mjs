import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const [baselinePath, reportPath] = process.argv.slice(2);
if (!baselinePath || !reportPath) throw new Error('Usage: node scripts/check-performance.mjs <baseline.json> <report.json>');
const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
const report = JSON.parse(readFileSync(reportPath, 'utf8'));
assert.equal(report.dataHash, baseline.dataHash, 'Use the same input backup for comparison');
for (const [name, result] of Object.entries(baseline.results)) {
  if (result.htmlHash) assert.equal(report.results[name].htmlHash, result.htmlHash, `${name}: output changed`);
}
// Synthetic median budgets for this local Node fixture, not browser INP limits.
for (const name of ['searchYoutube', 'searchMulti', 'searchNone']) assert.ok(report.results[name].medianMs < 20, `${name}: exceeds 20 ms`);
for (const name of ['largestTitle', 'largestDomain']) assert.ok(report.results[name].medianMs < 5, `${name}: exceeds 5 ms`);
console.log('Same fixture and markup; warm search <20 ms and sorting <5 ms.');
