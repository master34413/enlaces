import {extension as api} from './platform.js';
import {publicPreviewUrl} from '../preview-metadata.js';
import {savePreview,readPreview} from '../preview-cache.js';

export async function snapshot(tab) {
  if (!tab?.id || tab.incognito || !publicPreviewUrl(tab.url) ||
      /accounts?|login|inbox|mail\.|bank|checkout|password|billing|payment|auth|secure|dashboard|[?#]/i.test(tab.url)) return;
  if (!(await api.storage.local.get('localShots')).localShots) return;
  const matches=async()=>{
    const [current]=await api.tabs.query({windowId:tab.windowId,active:true});
    return current?.id===tab.id && !current.incognito && current.url===tab.url && current.status==='complete';
  };
  if(!await matches())return;
  const data=await api.tabs.captureVisibleTab(tab.windowId,{format:'jpeg',quality:80});
  if(!await matches())return;
  const bitmap=await createImageBitmap(await (await fetch(data)).blob());
  try{
    const scale=Math.min(1,640/bitmap.width);
    const canvas=new OffscreenCanvas(Math.round(bitmap.width*scale),Math.max(1,Math.round(bitmap.height*scale)));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    return await canvas.convertToBlob({type:'image/webp',quality:0.8});
  }finally{bitmap.close()}
}
export async function storeShot(url,blob){
  if(!blob || !(await api.storage.local.get('localShots')).localShots)return;
  const row=await readPreview(url);
  if(row?.blob)return;
  await savePreview({...row,url,blob});
  const channel=new BroadcastChannel('enlaces-previews');
  channel.postMessage({url});channel.close();
}
