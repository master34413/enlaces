import { inboxId } from './library.js';
import { isLater } from './organize-later.js';
import { validLinkDate } from './link-dates.js';

export const dayKey = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
export const localDay = key => new Date(`${key}T00:00:00`);
const nextDay = date => { const next=new Date(date); next.setDate(next.getDate()+1); return next; };
const cache = new WeakMap();
export function dashboardData(organization, { now = new Date(), revision = 0 } = {}) {
  const key = `${revision}/${dayKey(now)}/${Intl.DateTimeFormat().resolvedOptions().timeZone}`;
  const saved=cache.get(organization);
  if(saved?.key===key)return saved.value;
  const spaces=[], days=new Map(), recent=[];
  let total=0,collections=0,pending=0,unknown=0,legacy=0;
  for(const space of organization.spaces){
    let count=0;
    for(const collection of space.collections){
      if(!isLater(collection)&&collection.id!==inboxId(space.id))collections++;
      if(isLater(collection))pending+=collection.links.length;
      count+=collection.links.length;
      for(const link of collection.links){
        const time=link.dateSource==='unknown'?null:validLinkDate(link.createdAt,now);
        if(time===null){unknown++;continue;}
        if(!link.dateSource||link.dateSource==='legacy')legacy++;
        const date=dayKey(new Date(time));days.set(date,(days.get(date)||0)+1);
        const entry={space,collection,link,time};
        let i=recent.findIndex(item=>item.time<time);if(i<0)i=recent.length;
        if(i<5){recent.splice(i,0,entry);recent.length=Math.min(5,recent.length);}
      }
    }
    total+=count;spaces.push({id:space.id,name:space.name,count});
  }
  spaces.sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'es'));
  const today=dayKey(now), week=new Date(now);week.setDate(week.getDate()-(week.getDay()+6)%7);
  const weekKey=dayKey(week),month=today.slice(0,7);
  let thisWeek=0,thisMonth=0;for(const [day,n]of days){if(day>=weekKey)thisWeek+=n;if(day.startsWith(month))thisMonth+=n;}
  const value={total,collections,spaces,pending,unknown,legacy,days,recent,today:days.get(today)||0,thisWeek,thisMonth};
  cache.set(organization,{key,value});return value;
}

export function activityBuckets(data, range='30', grouping='day', now=new Date()) {
  const end=nextDay(localDay(dayKey(now))),start=localDay(dayKey(now));
  if(range==='12m'){start.setDate(1);start.setMonth(start.getMonth()-11);}
  else start.setDate(start.getDate()-(Number(range)||30)+1);
  const buckets=[];
  for(let day=new Date(start);day<end;day=nextDay(day)){
    const key=dayKey(day),anchor=new Date(day);
    if(grouping==='month')anchor.setDate(1);
    if(grouping==='week')anchor.setDate(anchor.getDate()-(anchor.getDay()+6)%7);
    const group=dayKey(anchor);let bucket=buckets.at(-1);
    if(!bucket||bucket.group!==group){bucket={group,start:key,end:key,count:0};buckets.push(bucket);}
    bucket.end=key;bucket.count+=data.days.get(key)||0;
  }
  return {start:dayKey(start),end:dayKey(new Date(end.getTime()-1)),buckets,total:buckets.reduce((n,b)=>n+b.count,0)};
}
export function dashboardMatches(link, filter, now=new Date()) {
  const time=link.dateSource==='unknown'?null:validLinkDate(link.createdAt,now);
  if(filter==='unknown')return time===null;
  if(!filter)return true;
  const [start,end]=filter.split('~');
  return time!==null && dayKey(new Date(time))>=start && dayKey(new Date(time))<=end;
}
