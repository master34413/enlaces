import {readFileSync} from 'node:fs';

const report = JSON.parse(readFileSync('web-ext-firefox.log', 'utf8'));
console.log('Mozilla web-ext:', report.summary);
const counts = new Map();
for (const finding of report.warnings) {
  counts.set(finding.code, (counts.get(finding.code) || 0) + 1);
}
for (const [code, count] of counts) console.warn(code, count);
if (report.errors.length || report.warnings.some(({code}) =>
  !['KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION','UNSAFE_VAR_ASSIGNMENT'].includes(code))) {
  throw new Error('Check web-ext-firefox.log before packaging.');
}
console.log('Full review required before signing: web-ext-firefox.log');
