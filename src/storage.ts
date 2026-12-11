import {validateState, type State} from './engine.js';
// Compare the entire previously loaded snapshot inside the same read/write transaction.
// IndexedDB serializes these transactions across tabs, so a stale tab cannot silently overwrite newer records.
export class WorkspaceConflict extends Error {constructor(){super('This workspace changed in another tab. Reload before saving again.');this.name='WorkspaceConflict';}}
export function assertCurrent(current:unknown,expected:State|null){
  const actual=current===undefined?null:validateState(current);
  if(JSON.stringify(actual)!==JSON.stringify(expected))throw new WorkspaceConflict();
}
const open=()=>new Promise<IDBDatabase>((resolve,reject)=>{
  const r=indexedDB.open('margin-local',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('state');
  r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();resolve(db)};
  r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Close other Margin tabs and reload.'));
});
export async function load(){const db=await open();try{return await new Promise<State|null>((resolve,reject)=>{const r=db.transaction('state').objectStore('state').get('business');r.onsuccess=()=>{try{resolve(r.result===undefined?null:validateState(r.result))}catch(e){reject(e)}};r.onerror=()=>reject(r.error)})}finally{db.close()}}
export async function save(s:State,expected:State|null){
 validateState(s);const db=await open();try{await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('state','readwrite'),store=tx.objectStore('state'),r=store.get('business');let failure:unknown;
  r.onsuccess=()=>{try{assertCurrent(r.result,expected);store.put(s,'business')}catch(e){failure=e;tx.abort()}};
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(failure??tx.error??Error('Saving aborted.'));tx.onerror=()=>reject(tx.error??Error('Saving failed.'));
 })}finally{db.close()}
}
