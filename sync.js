// Sync with a private Google Sheet through an Apps Script web app (see apps-script/Code.gs).
// URL + token live ONLY in this device's localStorage. Token goes in the POST body, never in a URL.
import {dump,merge} from './db.js';
const KEY='pocket-sync';
export const getCfg=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'null')}catch{return null}};
export const setCfg=c=>c?localStorage.setItem(KEY,JSON.stringify(c)):localStorage.removeItem(KEY);
async function call(action,extra={}){
  const c=getCfg(); if(!c||!c.url||!c.token) return null;
  try{
    const r=await fetch(c.url,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({token:c.token,action,...extra})});
    const j=await r.json(); return j.ok?j:null;
  }catch{return null}
}
export async function syncNow(){
  if(!getCfg()) return {ok:false,msg:'Sync is not set up'};
  const got=await call('get_all');
  if(!got) return {ok:false,msg:'Could not reach the sheet (offline or wrong token)'};
  const merged=got.data?await merge(JSON.parse(got.data)):0;
  const sent=await call('put_all',{data:JSON.stringify(await dump())});
  return sent?{ok:true,msg:`Synced. ${merged} updated from the sheet.`}:{ok:false,msg:'Pulled, but could not push'};
}

// Library page images: fetched on demand from the private sheet, then cached on the device.
import {getBlob,putBlob} from './db.js';
export async function pageImage(key){
  const hit=await getBlob(key); if(hit) return hit.data;
  const r=await call('lib_get',{key}); if(!r||!r.data) return null;
  const url='data:image/jpeg;base64,'+r.data; await putBlob(key,url); return url;
}
