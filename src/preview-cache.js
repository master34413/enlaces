let connection;
const maxBytes = 150 * 1024 * 1024;
const maxItems = 3000;
function connect() {
  return connection ||= new Promise((resolve, reject) => {
    const request = indexedDB.open('enlaces-previews', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('images', { keyPath: 'url' }).createIndex('updatedAt', 'updatedAt');
    request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); connection = undefined; }; resolve(request.result); };
    request.onerror = () => { connection = undefined; reject(request.error); };
  });
}
export async function readPreview(url) {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const request = db.transaction('images').objectStore('images').get(url);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function previewCatalog() {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const rows = [];
    const request = db.transaction('images').objectStore('images').openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return resolve(rows);
      const { url, updatedAt, description, size, title } = cursor.value;
      rows.push({ url, updatedAt, description, title, hasImage: size > 0 }); cursor.continue();
    };
    request.onerror = () => reject(request.error);
  });
}
export async function savePreview(record) {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('images', 'readwrite'), store = tx.objectStore('images');
    store.put({ ...record, updatedAt: Date.now(), size: record.blob?.size || 0 });
    const rows = [], request = store.index('updatedAt').openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) { rows.push({ url: cursor.value.url, size: cursor.value.size }); cursor.continue(); return; }
      let bytes = rows.reduce((total, row) => total + row.size, 0), count = rows.length;
      for (const row of rows) {
        if (bytes <= maxBytes && count <= maxItems) break;
        store.delete(row.url); bytes -= row.size; count--;
      }
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

export async function clearPreviews(){
  const db=await connect();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction('images','readwrite');
    tx.objectStore('images').clear();
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(tx.error);
  });
  const channel=new BroadcastChannel('enlaces-previews');
  channel.postMessage({clear:true});channel.close();
}
