import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';

// ZIP with stored entries: portable, deterministic, and no packaging dependency.
import { extensionManifest } from './extension-manifest.mjs';
import { deepStrictEqual } from 'node:assert';
const target = process.argv[2] || 'extension';
const expected = extensionManifest(target);
const firefox = target === 'firefox';
const root = resolve(firefox ? 'dist-extension-firefox' : 'dist-extension');
const version = JSON.parse(readFileSync('package.json','utf8')).version;
const table = Array.from({length:256},(_,n)=>{ for(let i=0;i<8;i++) n=(n&1)?0xedb88320^(n>>>1):n>>>1; return n>>>0; });
const crc = data => {let n=0xffffffff;for(const byte of data)n=table[(n^byte)&255]^(n>>>8);return (n^0xffffffff)>>>0;};
const local=[],central=[];
let offset=0;
const files=readdirSync(root,{recursive:true,withFileTypes:true}).filter(entry=>entry.isFile()).map(entry=>resolve(entry.parentPath,entry.name)).sort();
if(!files.some(file=>relative(root,file)==='manifest.json')) throw new Error('Compile the extension first.');
deepStrictEqual(JSON.parse(readFileSync(resolve(root,'manifest.json'))),expected);
for (const asset of [expected.chrome_url_overrides.newtab, expected.action.default_popup, 'capture-overlay.html', 'background.js',
  ...Object.values(expected.icons), '_locales/en/messages.json', '_locales/es/messages.json', 'PRIVACY.md','LICENSE','LUCIDE-LICENSE','STREAM-PARSER-LICENSE.txt','DOMPURIFY-LICENSE.txt']) {
  if (!files.includes(resolve(root, asset))) throw new Error(`Missing: ${asset}`);
}
for(const file of files) {
  if (/(?:^|[\\/])(?:\.env.*|sw\.js|.*\.(?:map|log))$/.test(file)) throw new Error(`Unexpected file: ${file}`);
  const name=Buffer.from(relative(root,file).replaceAll('\\','/'));
  const data=readFileSync(file),checksum=crc(data);
  const header=Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);header.writeUInt16LE(0x800,6);header.writeUInt16LE(33,12);
  header.writeUInt32LE(checksum,14);header.writeUInt32LE(data.length,18);header.writeUInt32LE(data.length,22);header.writeUInt16LE(name.length,26);
  local.push(header,name,data);
  const entry=Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50);entry.writeUInt16LE(20,4);entry.writeUInt16LE(20,6);entry.writeUInt16LE(0x800,8);entry.writeUInt16LE(33,14);
  entry.writeUInt32LE(checksum,16);entry.writeUInt32LE(data.length,20);entry.writeUInt32LE(data.length,24);entry.writeUInt16LE(name.length,28);entry.writeUInt32LE(offset,42);
  central.push(entry,name);offset+=header.length+name.length+data.length;
}
const directory=Buffer.concat(central),end=Buffer.alloc(22);
end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
mkdirSync('release',{recursive:true});
const output=firefox ? `release/organum-firefox-${version}-unsigned.zip` : `release/organum-extension-${version}.zip`;
writeFileSync(output,Buffer.concat([...local,directory,end]));
console.log(`${output} (${files.length} files)`);
