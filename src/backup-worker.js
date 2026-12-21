import { tr } from './i18n.js';
import {normalizeSpaceOrders} from './space-order.js';
import { readBackup, serializeBackup } from './backup-stream.js';
import { catalog, prepareImport, selectionBackup } from './backup-selection.js';
import { readLibrary, writeLibrary } from './storage.js';

let contents, plan;
self.onmessage=async ({data})=>{
  try {
    if(data.action==='read'){
      contents=await readBackup(data.file,(loaded,size)=>postMessage({loaded,size}));
      postMessage({tree:catalog(contents),bulk:!!contents.organizations,kind:contents.kind});
    } else if(data.action==='save'){
      if(!plan)throw new Error(tr("Vuelve a revisar la importación."));
      await writeLibrary(current=>{
        if(current.revision!==plan.revision)throw new Error(tr("La biblioteca cambió. Vuelve a revisar los cambios."));
        normalizeSpaceOrders(plan.next); return plan.next;
      });
      plan=null;
      postMessage({saved:true});
    } else {
      const current=await readLibrary();
      if(current.revision!==data.revision)throw new Error(tr("La biblioteca cambió. Vuelve a abrir esta vista."));
      if(data.action==='export'){
        postMessage({blob:serializeBackup(selectionBackup(current,data.keys))});
      } else {
        plan=prepareImport(current,contents,data);
        const {total,duplicates,omitted,warnings,destinations,destination,preview}=plan;
        postMessage({total,duplicates,omitted:omitted.slice(0,100),omittedCount:omitted.length,warnings:warnings.slice(0,100),
          destinations,destination,preview:preview.slice(0,100).map(s=>({...s,collections:s.collections.slice(0,100).map(c=>({name:c.name,links:c.links}))}))});
      }
    }
  }catch(error){postMessage({error:error.name==='QuotaExceededError'?tr("Falta espacio en este dispositivo. Libera espacio y vuelve a intentarlo."):error.message});}
};
