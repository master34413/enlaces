import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const before = JSON.parse(readFileSync('out/layout-shift/before/report.json'));
const after = JSON.parse(readFileSync('out/layout-shift/after/report.json'));
assert.equal(before.length, 22);
assert.equal(after.length, before.length);
for (const current of after) {
  assert.equal(current.error, null, `${current.name} ${current.width}`);
  const original = before.find(row => row.name === current.name && row.width === current.width);
  assert.ok(original && !original.error, 'A valid baseline is required');
  assert.ok(current.cls <= original.cls && current.cls <= 0.01, `Load CLS regression: ${current.name}`);
  if (current.name === 'validation-centered' || current.name === 'quick-capture-and-menu') {
    assert.equal(current.shifts.filter(s => s.phase === 'flow').length, 0, `Unexpected flow shift: ${current.name}`);
  }
  for (const sample of current.samples) {
    assert.ok(sample.before && sample.after);
    for (const axis of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(sample.before[axis] - sample.after[axis]) < 1, `${sample.name}: ${axis} changed`);
  }
}
console.log('22 valid scenarios; no load CLS regression, no validation/capture shifts, control geometry stable.');
