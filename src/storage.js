import { migrateWorkspace } from './organizations.js';

const database = 'enlaces-local';
const store = 'library';
const key = 'main';
let connection;

function connect() {
  if (connection) return connection;
  connection = new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(store);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        connection = undefined;
      };
      resolve(request.result);
    };
  }).catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export async function readLibrary() {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, 'readwrite');
    const objectStore = transaction.objectStore(store);
    const request = objectStore.get(key);
    let workspace;
    let failure;
    request.onsuccess = () => {
      try {
        const stored = request.result;
        workspace = migrateWorkspace(stored);
        if (stored && workspace !== stored) objectStore.put(workspace, key);
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(workspace);
    transaction.onabort = () => reject(failure || transaction.error);
  });
}

export async function writeLibrary(change) {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, 'readwrite');
    const objectStore = transaction.objectStore(store);
    const request = objectStore.get(key);
    let next;
    let failure;
    request.onsuccess = () => {
      try {
        const current = migrateWorkspace(request.result);
        next = change(current) || current;
        next.revision = current.revision + 1;
        objectStore.put(next, key);
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(next);
    transaction.onabort = () => reject(failure || transaction.error || new Error('La escritura no se completó.'));
  });
}
