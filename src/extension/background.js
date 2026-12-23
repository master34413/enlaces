import { tr, setBackgroundLanguage } from '../i18n.js';
import { extension as api, gecko } from './platform.js';
import {readLibrary} from '../storage.js';
import {isLater} from '../organize-later.js';
import {webUrl} from '../library.js';
import {openPageCapture} from './overlay-background.js';
api.commands.onCommand.addListener((command,tab)=>{
  if(command==='open-collections')void languageReady.then(()=>openPageCapture(tab)).catch(()=>{});
});
api.runtime.onMessage.addListener((message,sender,respond)=>{
  if(message?.type!=='organum:open-collections')return;
  const page=sender.url?.split(/[?#]/)[0];
  if(sender.id!==api.runtime.id||!['index.html','popup.html'].some(path=>page===api.runtime.getURL(path))){respond({ok:false});return;}
  languageReady.then(async()=>{
    const tab=message.sourceTabId?await api.tabs.get(message.sourceTabId):sender.tab;
    await openPageCapture(tab);
  }).then(()=>respond({ok:true}),()=>respond({ok:false}));return true;
});
const menuId = 'enlaces-save';
const languageKey = 'organum-language';
const languageReady = api.storage.local.get(languageKey).then(data => setBackgroundLanguage(data[languageKey])).catch(()=>{});
const recentKey='organum:recent-saves', activeKey='organum:active-organization';
const contexts=['page','link'], patterns=['http://*/*','https://*/*'];
const destinations=new Map();
let refresh=Promise.resolve(),lastMenu;
function rebuild(){
  refresh=refresh.then(async()=>{
    await languageReady;
    const values=await api.storage.local.get([recentKey,activeKey]);
    const records=values[recentKey]||[];
    const privateEnabled=await api.extension?.isAllowedIncognitoAccess?.().catch(()=>true) ?? true;
    const next=new Map();
    if(!privateEnabled && records.length){
      const workspace=await readLibrary();
      const org=workspace.organizations.find(o=>o.id===values[activeKey])||workspace.organizations[0];
      for(const record of records){
        if(record.orgId!==org?.id)continue;
        const space=org.spaces.find(s=>s.collections.some(c=>c.id===record.id));
        const collection=space?.collections.find(c=>c.id===record.id);
        if(!collection||isLater(collection))continue;
        const id=JSON.stringify([org.id,space.id,collection.id]);
        next.set(id,{title:collection.name+' · '+space.name,orgId:org.id,spaceId:space.id,id:collection.id});
        if(next.size===3)break;
      }
    }
    const signature=JSON.stringify([values[languageKey],...next]);
    if(lastMenu===signature)return;
    if(gecko)await api.contextMenus.removeAll();
    else await new Promise(resolve=>api.contextMenus.removeAll(resolve));
    destinations.clear();
    const add=item=>api.contextMenus.create({contexts,documentUrlPatterns:patterns,parentId:menuId,...item});
    api.contextMenus.create({id:menuId,title:tr('Guardar en Organum'),contexts,documentUrlPatterns:patterns});
    add({id:'later',title:tr('Organizar después')});
    if(next.size)add({id:'recent-start',type:'separator'});
    for(const [id,item] of next){
      destinations.set(id,item);
      add({id,title:item.title.replaceAll('%s','％s')});
    }
    add({id:'more-start',type:'separator'});
    add({id:'choose',title:tr('Elegir otra colección…')});
    lastMenu=signature;
  }).catch(error=>console.warn('Organum menu',error.message));
}
api.storage.onChanged.addListener((changes,area)=>{
  if(area!=='local')return;
  if(changes[languageKey])setBackgroundLanguage(changes[languageKey].newValue);
  if([languageKey,recentKey,activeKey].some(key=>changes[key]))rebuild();
});
api.runtime.onInstalled.addListener(rebuild);
api.runtime.onStartup.addListener(rebuild);
const libraryChanges=new BroadcastChannel('enlaces-library');
libraryChanges.onmessage=rebuild;
rebuild();
api.contextMenus.onClicked.addListener((info,tab)=>{
  const url=info.linkUrl||info.pageUrl||tab?.url;
  if(!tab||!webUrl(url))return;
  void languageReady.then(async()=>{
    const key=info.menuItemId;
    let destination;
    if(key==='later'){
      const active=(await api.storage.local.get(activeKey))[activeKey];
      destination={orgId:active||(await readLibrary()).organizations[0].id,quickSave:true};
    }else if(key!=='choose'&&!tab.incognito){
      await refresh;
      destination=destinations.get(key);
      const active=(await api.storage.local.get(activeKey))[activeKey];
      if(active && active!==destination?.orgId)destination=undefined;
    }
    await openPageCapture(tab,{url,linkUrl:info.linkUrl,destination});
  }).catch(()=>void api.tabs.create({url:api.runtime.getURL('popup.html?capture=expired')}));
});
import {autoPreview} from './preview-worker.js';
import { captureRequest, commitCaptureRequest, cleanCaptureRequests } from '../storage.js';
import { captureBatch, validateBatchCommand } from './batch-capture.js';

async function resumeCaptures() {
  const records = await api.storage.local.get(null);
  for (const [key, value] of Object.entries(records)) {
    if (!key.startsWith('organum:batch:')) continue;
    try {
      if (value?.needsDestination) continue;
      const command = validateBatchCommand(value);
      await captureRequest(command.requestId, command);
      await commitCaptureRequest(command.requestId, captureBatch);
      // Only remove the command that was committed, never a newer draft.
      if ((await api.storage.local.get(key))[key]?.requestId === command.requestId) {
        await api.storage.local.remove(key);
      }
    } catch (error) {
      // Surface invalid destinations without attaching their pages to a
      // different window after restart. Never discard transient IDB failures.
      if (error.display) {
        await api.storage.local.set({ [key]: { ...value, needsDestination: true } });
      }
    }
  }
}
api.runtime.onStartup.addListener(() => { void resumeCaptures().catch(()=>{}); });

api.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== 'organum:capture-batch') return;
  if (sender.id !== api.runtime.id || sender.url?.split(/[?#]/)[0] !== api.runtime.getURL('popup.html')) {
    respond({ ok: false, message: tr("Origen de captura no permitido.") }); return;
  }
  (async () => {
    await languageReady;
    const command = validateBatchCommand(message.command);
    await captureRequest(command.requestId, command);
    const result = await commitCaptureRequest(command.requestId, captureBatch);
    if(!sender.tab?.incognito&&!api.extension?.inIncognitoContext){
      void api.storage.local.get('autoCovers').then(async prefs=>{
        if(!prefs.autoCovers)return;
        const urls=[...new Set(command.pages.map(page=>page.url))];
        for(let i=0;i<urls.length;i+=3)await Promise.allSettled(urls.slice(i,i+3).map(autoPreview));
      }).catch(()=>{});
    }
    const channel = new BroadcastChannel('enlaces-library'); channel.postMessage('updated'); channel.close();
    void api.storage.local.get(null).then(records => cleanCaptureRequests(Object.entries(records)
      .filter(([key])=>key.startsWith('organum:batch:')).map(([,value])=>value.requestId))).catch(() => {});
    return result;
  })().then(result => respond({ ok: true, result }), error => respond({ ok: false,
    invalid: !!error.display, message: error.display ? error.message : tr("No se confirmó el guardado. Reintenta para comprobarlo.") }));
  return true;
});
