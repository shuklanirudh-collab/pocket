// IndexedDB layer. One generic store per table, key = id. Every record carries `updated` (ms) for sync.
export const TABLES = ['categories','subjects','books','chapters','cards','questions','notes','facts','attempts','docs'];
let _db;
export function open(name='pocket'){
  return _db ||= new Promise((res,rej)=>{
    const r=indexedDB.open(name,2);
    r.onupgradeneeded=()=>{const d=r.result;for(const t of [...TABLES,'blobs']) if(!d.objectStoreNames.contains(t)) d.createObjectStore(t,{keyPath:'id'})};
    r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error);
  });
}
const tx=async(t,mode,fn)=>{const db=await open();return new Promise((res,rej)=>{const s=db.transaction(t,mode).objectStore(t);const q=fn(s);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})};
export const all=t=>tx(t,'readonly',s=>s.getAll());
export const get=(t,id)=>tx(t,'readonly',s=>s.get(id));
export async function put(t,rec,{touch=true}={}){if(touch) rec.updated=Date.now();await tx(t,'readwrite',s=>s.put(rec));return rec}
export const del=(t,id)=>tx(t,'readwrite',s=>s.delete(id));
export async function dump(){const o={};for(const t of TABLES) o[t]=await all(t);return o}
// merge a dump from another device: newer `updated` wins
export async function merge(o){let n=0;for(const t of TABLES){for(const r of (o[t]||[])){const cur=await get(t,r.id);if(!cur||(r.updated||0)>(cur.updated||0)){await put(t,r,{touch:false});n++}}}return n}
export async function wipe(){for(const t of TABLES){const db=await open();await new Promise(r=>{const q=db.transaction(t,'readwrite').objectStore(t).clear();q.onsuccess=r})}}
export const getBlob=id=>get('blobs',id);export const putBlob=(id,data)=>put('blobs',{id,data},{touch:false});
