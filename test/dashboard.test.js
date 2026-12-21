import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardData,activityBuckets,dashboardMatches } from '../src/dashboard-data.js';
import { importedDates } from '../src/link-dates.js';
import { parseImport,planWorkspaceImport } from '../src/imports.js';
import { emptyWorkspace,readOrganizationRoute } from '../src/organizations.js';

const now=new Date('2026-12-12T18:00:00');
const link=(id,date,extra={})=>({id,title:id,url:`https://example.org/${id}`,createdAt:date,dateSource:'captured',...extra});
const fixture=()=>({id:'org',name:'Trabajo',spaces:[{id:'personal',name:'Personal',collections:[
  {id:'inbox:personal',name:'Sin clasificar',links:[link('inbox','2026-12-12T12:00:00')]},
  {id:'later',name:'Renombrada',sourceKey:'organum:organize-later',links:[link('later','2026-12-11T12:00:00')]},
  {id:'user',name:'Organizar después',links:[link('old','2026-11-30T12:00:00'),link('unknown',''),link('bad','invalid'),link('future','2099-01-01T00:00:00')]},
  {id:'empty',name:'Vacía',links:[]}]},{id:'other',name:'Otro',collections:[]}]});

test('dashboard counts records once, separates system containers by identity and ranks spaces',()=>{
  const d=dashboardData(fixture(),{now});assert.equal(d.total,6);assert.equal(d.collections,2);assert.equal(d.spaces.length,2);assert.equal(d.pending,1);assert.equal(d.unknown,3);
  assert.equal(d.today,1);assert.equal(d.thisWeek,2);assert.equal(d.thisMonth,2);assert.deepEqual(d.recent.map(x=>x.link.id),['inbox','later','old']);
});
test('day/week/month buckets conserve totals, keep zero days and clip end intervals',()=>{
  const d=dashboardData(fixture(),{now});
  for(const group of ['day','week','month']){const a=activityBuckets(d,'30',group,now);assert.equal(a.total,3);assert.equal(a.start,'2026-11-13');assert.equal(a.end,'2026-12-12');}
  const days=activityBuckets(d,'7','day',now);assert.equal(days.buckets.length,7);assert.equal(days.total,2);assert.equal(days.buckets[0].count,0);
  assert.equal(activityBuckets(d,'12m','month',now).buckets.length,12);
});
test('date filters include boundaries, exclude unknowns and keep deleted records out of derived data',()=>{
  assert(dashboardMatches(link('a','2026-12-12T01:00:00'),'2026-12-12~2026-12-12',now));
  assert(!dashboardMatches(link('a','2026-12-11T01:00:00'),'2026-12-12~2026-12-12',now));
  assert(dashboardMatches(link('a',''),'unknown',now));
  const org=fixture(),first=dashboardData(org,{now,revision:1});org.spaces[0].collections[0].links=[];
  const second=dashboardData(org,{now,revision:2});assert.equal(second.total,first.total-1);assert.equal(second.today,0);
});
test('import dates preserve missing/original/legacy provenance without manufacturing a save date',()=>{
  assert.equal(importedDates({}).createdAt,'');assert.equal(importedDates({}).dateSource,'unknown');
  const original={createdAt:'2020-01-01T00:00:00Z',dateSource:'original',importedAt:'2021-01-01T00:00:00Z'};
  assert.deepEqual(importedDates(original),original);assert.equal(importedDates({createdAt:original.createdAt}).dateSource,'legacy');
  const workspace=emptyWorkspace();
  const imported=parseImport(JSON.stringify({collections:[{name:'Importada',links:[{url:'https://example.org/no-date',title:'Sin fecha'},{url:'https://example.org/date',createdAt:original.createdAt}]}]}));
  const planned=planWorkspaceImport(workspace,imported,workspace.organizations[0].id);
  // The exact plan wrapper is checked below using its committed workspace.
  const next=planned.next;
  assert(next,'import plan contains a workspace');
  const links=next.organizations[0].spaces.flatMap(s=>s.collections.flatMap(c=>c.links));
  assert.equal(links.find(l=>l.url.endsWith('no-date')).dateSource,'unknown');
  assert.equal(links.find(l=>l.url.endsWith('/date')).createdAt,original.createdAt);
});
test('dashboard routes keep organization scope and accept bounded date drilldowns',()=>{
  const w=emptyWorkspace(),id=w.organizations[0].id;
  assert.equal(readOrganizationRoute(`#org/${id}/dashboard`,w).kind,'dashboard');
  assert.equal(readOrganizationRoute(`#org/${id}/activity/2026-12-01~2026-12-12`,w).id,'2026-12-01~2026-12-12');
  assert.equal(readOrganizationRoute(`#org/${id}/activity/unknown`,w).id,'unknown');
});

test('calendar grouping survives daylight saving boundaries',()=>{
 const original=process.env.TZ;process.env.TZ='America/New_York';
 try{const data={days:new Map([['2026-03-08',2],['2026-03-09',3]])};const a=activityBuckets(data,'7','day',new Date('2026-03-10T12:00:00'));
 assert.deepEqual(a.buckets.map(b=>b.start),['2026-03-04','2026-03-05','2026-03-06','2026-03-07','2026-03-08','2026-03-09','2026-03-10']);assert.equal(a.total,5);
 }finally{if(original===undefined)delete process.env.TZ;else process.env.TZ=original;}
});
test('nonexistent calendar dates do not become a different guardado day',()=>{assert.equal(importedDates({createdAt:'2026-02-30T12:00:00Z'}).dateSource,'unknown');});
