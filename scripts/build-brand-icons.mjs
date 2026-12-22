import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// Preserve the Organum clip geometry; use one solid brand accent at every size.
const brandColors = { background: '#8450E5', symbol: '#FFFFFF' };
const source=readFileSync('campaigns/organum/assets/organum-clip.svg','utf8');
const inner=source.replace(/^<svg\b[^>]*>/,'').replace(/<\/svg>\s*$/,'').replace(/fill="#ffffff"/gi,`fill="${brandColors.symbol}"`);
const renderMark = (scale=1.2, radius=28) => `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="${radius}" fill="${brandColors.background}"/><g transform="translate(64 64) rotate(-22) scale(${scale}) translate(-40 -21)">${inner}</g></svg>`;
const mark=renderMark();
mkdirSync('public/brand',{recursive:true});mkdirSync('public/icons',{recursive:true});
writeFileSync('public/brand/organum-mark.svg',mark);
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();
 for(const size of [16,32,48,128,192,512]){
  const png=await page.evaluate(async({svg,size})=>{const image=new Image();image.src='data:image/svg+xml;base64,'+btoa(svg);await image.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=size;canvas.getContext('2d').drawImage(image,0,0,size,size);return canvas.toDataURL('image/png').split(',')[1];},{svg:mark,size});
  writeFileSync(`public/icons/icon-${size}.png`,Buffer.from(png,'base64'));
 }
 // Opaque full bleed background, with the same symbol inside the maskable safe area.
 const mask=renderMark(1,0);
 const png=await page.evaluate(async svg=>{const image=new Image();image.src='data:image/svg+xml;base64,'+btoa(svg);await image.decode();const c=document.createElement('canvas');c.width=c.height=512;c.getContext('2d').drawImage(image,0,0,512,512);return c.toDataURL('image/png').split(',')[1];},mask);
 writeFileSync('public/icons/icon-maskable-512.png',Buffer.from(png,'base64'));
 console.log('Organum: violet clip rendered at 16, 32, 48, 128, 192 and 512 px, plus maskable 512.');
}finally{await browser.close()}
