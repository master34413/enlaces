import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { themes, themePreference, resolvedTheme } from '../src/themes.js';
const init=readFileSync(new URL('../public/theme-init.js',import.meta.url),'utf8');
test('all eight preferences survive first paint and resolve their appearance',()=>{
  assert.equal(themes.length,8);
  for(const theme of themes)for(const dark of [true,false]){
    const context={document:{documentElement:{dataset:{}}},localStorage:{getItem:()=>theme.id},matchMedia:()=>({matches:dark})};
    vm.runInNewContext(init,context);
    assert.equal(context.document.documentElement.dataset.theme,theme.id);
    assert.equal(context.document.documentElement.dataset.appearance,theme.dark?'dark':'light');
    assert.equal(resolvedTheme(theme.id,dark).id,theme.id);
  }
});
test('automatic follows system; missing, unknown and unavailable storage are safe',()=>{
  for(const p of ['system',undefined,'old-unknown']){assert.equal(themePreference(p),'system');assert.equal(resolvedTheme(p,true).id,'dark');assert.equal(resolvedTheme(p,false).id,'light');}
  const context={document:{documentElement:{dataset:{}}},localStorage:{getItem:()=>{throw Error('unavailable')}},matchMedia:()=>({matches:true})};
  vm.runInNewContext(init,context);assert.equal(context.document.documentElement.dataset.appearance,'dark');
});
function luminance(hex){return hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);}
test('secondary counts remain readable on sidebar and selected rows in all themes',()=>{
  for(const t of themes)for(const bg of [t.canvas,t.rail,t.surface,t.subtle]){const [a,b]=[luminance(t.muted),luminance(bg)].sort((a,b)=>a-b);assert.ok((b+.05)/(a+.05)>=4.5,`${t.id} count contrast on ${bg}`);}
});
test('theme text, primary action and focus meet declared contrast requirements',()=>{
  for(const t of themes)for(const [fg,bg,min] of [[t.ink,t.canvas,4.5],[t.muted,t.surface,4.5],[t.muted,t.subtle,4.5],[t.onPrimary,t.primary,4.5],[t.focus||t.primary,t.surface,3]]){
    const [a,b]=[luminance(fg),luminance(bg)].sort((a,b)=>a-b);assert.ok((b+.05)/(a+.05)>=min,`${t.id}: ${fg} on ${bg}`);
  }
});

test('Cheddar migrates to Slate while Dark stays neutral',()=>{
  assert.equal(themePreference('cheddar'),'slate');
  assert.equal(resolvedTheme('cheddar',false).dark,true);
  const {canvas,rail,subtle,surface}=resolvedTheme('dark',true);
  for(const color of [canvas,rail,subtle,surface])assert.equal(new Set(color.slice(1).match(/../g)).size,1);
});
