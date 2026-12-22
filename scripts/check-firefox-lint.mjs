import {readFileSync} from 'node:fs';

const report = JSON.parse(readFileSync('web-ext-firefox.log', 'utf8'));
console.log('Mozilla web-ext:', report.summary);
const counts = new Map();
for (const finding of report.warnings) {
  counts.set(finding.code, (counts.get(finding.code) || 0) + 1);
}
for (const [code, count] of counts) console.warn(code, count);
// DOMPurify uses a detached template when DOMParser cannot create a document.
// Check the actual reported location, not a count or the bundler's chunk name.
let fallback = 0;
let android = 0;
const unexpected = report.warnings.filter(({code, file, message, description, line, column}) => {
  if (code === 'KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION') {
    return file !== 'manifest.json' || !description.includes('gecko.data_collection_permissions') || ++android > 1;
  }
  if (code !== 'UNSAFE_VAR_ASSIGNMENT' || message !== 'Unsafe assignment to innerHTML'
      || !/^assets\/[\w-]+\.js$/.test(file) || ++fallback > 1) return true;
  const source = readFileSync('dist-extension-firefox/' + file, 'utf8').split('\n')[line - 1];
  const context = source.slice(Math.max(0, column - 140), column + 65);
  return !/\.parseFromString\(.+\.createDocument\(\w+,[`"']template[`"'],null\);try\{\w+\.documentElement\.innerHTML=\w+\}catch/.test(context);
});
if (report.errors.length || unexpected.length) {
  console.error(unexpected);
  throw new Error('Check web-ext-firefox.log before packaging.');
}
console.log('Full review required before signing: web-ext-firefox.log');
