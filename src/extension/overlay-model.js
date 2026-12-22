// Project only destination details and tag choices. Never send other saved URLs to the capture UI.
export function captureCatalog(workspace) {
  return {organizations:workspace.organizations.map(org=>({id:org.id,name:org.name,tags:(org.tags||[]).map(({id,name})=>({id,name})),spaces:org.spaces.map(space=>({
    id:space.id,name:space.name,folderColor:space.folderColor,collections:space.collections.map(collection=>({
      id:collection.id,name:collection.name,color:collection.color,sourceKey:collection.sourceKey,links:{length:collection.links.length},
    })),
  }))}))};
}
export function authorizedOverlay(session,sender,baseURL) {
  if(!session || Date.now()-session.createdAt>15*60*1000 || !sender.tab || !Number.isInteger(sender.frameId))return false;
  if(sender.url?.split(/[?#]/)[0]!==baseURL)return false;
  if(!['overlay','fallback'].includes(session.mode)||!!sender.tab.incognito!==!!session.source.incognito)return false;
  if(session.mode==='overlay' && (sender.tab.id!==session.source.id || sender.frameId===0))return false;
  if(session.mode==='fallback' && (sender.tab.id!==session.fallbackTabId||sender.frameId!==0))return false;
  return !session.frame || session.frame.tabId===sender.tab.id && session.frame.frameId===sender.frameId && (!session.frame.documentId || session.frame.documentId===sender.documentId);
}
