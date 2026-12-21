import { tr } from './i18n.js';
import { JSONParser } from '@streamparser/json';
import { parseDocument } from './imports.js';

export async function readBackup(file, progress=()=>{}) {
  let root, seen=false, offset=0;
  const parser=new JSONParser({paths:['$'],stringBufferSize:65536});
  parser.onValue=({value})=>{root=value;seen=true;};
  const decoder=new TextDecoder('utf-8',{fatal:true});
  try {
    while(offset<file.size){
      const bytes=await file.slice(offset,offset+262144).arrayBuffer();
      offset+=bytes.byteLength;
      const chunk=decoder.decode(bytes,{stream:offset<file.size});
      if(!parser.isEnded || chunk.trim()) parser.write(chunk);
      progress(offset,file.size);
    }
    if(!parser.isEnded)parser.end();
    if(!seen)throw new Error();
  } catch {
    throw new Error(tr("No se puede leer este JSON. Comprueba que el archivo esté completo y en UTF-8."));
  }
  return parseDocument(root);
}

// Bound intermediate strings to one link or one container header at a time.
export function serializeBackup(data) {
  const parts=[];
  let buffer='';
  function emit(s) {
    buffer+=s;
    if(buffer.length>=262144){parts.push(new Blob([buffer]));buffer='';}
  }
  function write(obj,depth){
    const field=['organizations','spaces','collections','links'][depth];
    if(!field){emit(JSON.stringify(obj));return;}
    const {[field]:children,...header}=obj;
    const json=JSON.stringify(header);
    emit(json.slice(0,-1)+(json==='{}'?'':',')+'"'+field+'":[');
    children.forEach((c,i)=>{if(i)emit(',');write(c,depth+1);});
    emit(']}');
  }
  write(data,0);
  return new Blob([...parts,buffer],{type:'application/json'});
}
