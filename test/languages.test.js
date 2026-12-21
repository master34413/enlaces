import test from 'node:test';
import assert from 'node:assert/strict';
import english from '../src/english.js';
import { resolveLanguage, setBackgroundLanguage, tr } from '../src/i18n.js';
import { backupFormat } from '../src/library.js';

test('Manual language takes priority and unsupported locales use English',()=>{
  assert.equal(resolveLanguage('auto','es-MX'),'es');
  assert.equal(resolveLanguage('auto','es'),'es');
  assert.equal(resolveLanguage('auto','de-DE'),'en');
  assert.equal(resolveLanguage('en','es-ES'),'en');
  assert.equal(resolveLanguage('es','en-US'),'es');
});
test('Every English message preserves its placeholders',()=>{
  const fields=s=>(s.match(/\{\d+\}/g)||[]).sort();
  for (const [source,translation] of Object.entries(english)) {
    assert.ok(translation.trim(),source);
    assert.deepEqual(fields(translation),fields(source),source);
  }
});
test('Do not translate interpolated titles, names or backup identifiers',()=>{
  setBackgroundLanguage('en');
  assert.equal(tr('Mover {0}','Etiquetas {0} $&'),'Move Etiquetas {0} $&');
  assert.equal(backupFormat,'enlaces');
  setBackgroundLanguage('es');
  assert.equal(tr('Mover {0}','Tags'),'Mover Tags');
});
