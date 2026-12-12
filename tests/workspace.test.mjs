import test from 'node:test';
import assert from 'node:assert/strict';
import {WorkspaceStore,isProtected} from '../public/modules/workspace.js';
import {assertRawCurrent,WorkspaceConflict} from '../public/modules/storage.js';
import {sample,validateState} from '../public/modules/engine.js';
const password='test-only workspace passphrase';
function memory(initial){
 let data=structuredClone(initial),failure=false;
 const adapter={read:async()=>structuredClone(data),write:async(next,expected)=>{assertRawCurrent(data,expected);if(failure)throw Error('write failed');data=structuredClone(next)}};
 return {adapter,get data(){return data},fail:()=>failure=true};
}
test('legacy state opens; encrypted migration is atomic and survives a restart',async()=>{
 const s=sample(),db=memory(s),w=new WorkspaceStore(db.adapter);await w.open();assert.deepEqual(w.state,s);
 await w.protect(password);assert(isProtected(db.data));assert(!JSON.stringify(db.data).includes(s.business.name));assert(!JSON.stringify(db.data).includes('openingCash'));assert(w.protected);
 const reopened=new WorkspaceStore(db.adapter);await reopened.open();assert.equal(reopened.phase,'locked');assert.equal(reopened.state,null);await assert.rejects(reopened.commit(s),/not ready/);
 await assert.rejects(reopened.unlock('wrong password 123'),/Incorrect/);assert.equal(reopened.phase,'locked');assert.equal(reopened.state,null);
 await reopened.unlock(password);assert.deepEqual(reopened.state,s);const next=structuredClone(s);next.business.reserve++;await reopened.commit(next);
 assert(isProtected(db.data));reopened.lock();assert.equal(reopened.state,null);assert.equal(reopened.phase,'locked');await reopened.unlock(password);assert.deepEqual(reopened.state,next);
});
test('failed encryption and failed writes leave legacy data untouched',async()=>{
 const s=sample(),db=memory(s),w=new WorkspaceStore(db.adapter);await w.open();await assert.rejects(w.protect('short'),/passphrase/);assert.deepEqual(db.data,s);assert(!w.protected);
 db.fail();await assert.rejects(w.protect(password),/write failed/);assert.deepEqual(db.data,s);assert.deepEqual(w.state,s);assert.equal(w.phase,'ready');
});
test('plaintext and encrypted stale tabs cannot overwrite a newer protected snapshot',async()=>{
 const s=sample(),db=memory(s),a=new WorkspaceStore(db.adapter),b=new WorkspaceStore(db.adapter);await a.open();await b.open();await a.protect(password);
 await assert.rejects(b.commit(s),WorkspaceConflict);assert.equal(b.phase,'blocked');assert(isProtected(db.data));
 const c=new WorkspaceStore(db.adapter);await c.open();await c.unlock(password);const next=structuredClone(s);next.business.reserve++;await a.commit(next);
 await assert.rejects(c.commit(s),WorkspaceConflict);assert.equal(c.phase,'blocked');const fresh=new WorkspaceStore(db.adapter);await fresh.open();await fresh.unlock(password);assert.deepEqual(fresh.state,next);
});
test('passphrase change is atomic and rejects the old passphrase after reload',async()=>{
 const s=sample(),db=memory(s),w=new WorkspaceStore(db.adapter);await w.open();await w.protect(password);await w.changePassphrase('replacement password 123');w.lock();await assert.rejects(w.unlock(password),/Incorrect/);await w.unlock('replacement password 123');assert.deepEqual(w.state,s);
});
test('unknown formats and plaintext disguised as encryption fail closed',async()=>{
 for(const raw of [{format:'future-format',payload:'{}'},{format:'margin-workspace-v1',payload:JSON.stringify(sample())}]){
  const db=memory(raw),w=new WorkspaceStore(db.adapter);await assert.rejects(w.open(),/format|Damaged/);assert.equal(w.phase,'blocked');await assert.rejects(w.commit(sample()),/not ready/);assert.deepEqual(db.data,raw);
 }
});
test('concurrent write attempts do not race in one workspace',async()=>{
 const s=sample(),db=memory(s),w=new WorkspaceStore(db.adapter);await w.open();const pending=w.protect(password);await assert.rejects(w.commit(s),/not ready/);await pending;assert(isProtected(db.data));
});


test('a blocked protected session can still clear decrypted data by locking',async()=>{
 const db=memory(sample()),a=new WorkspaceStore(db.adapter),b=new WorkspaceStore(db.adapter);await a.open();await a.protect(password);await b.open();await b.unlock(password);const changed=structuredClone(sample());changed.business.reserve++;await a.commit(changed);await assert.rejects(b.commit(sample()),WorkspaceConflict);assert.equal(b.phase,'blocked');b.lock();assert.equal(b.state,null);assert.equal(b.phase,'locked');await b.unlock(password);assert.deepEqual(b.state,changed);
});


test('locked export returns only current ciphertext and never unlocks or mutates the stored workspace',async()=>{
 const s=sample(),db=memory(s),w=new WorkspaceStore(db.adapter);await w.open();await assert.rejects(w.exportLockedBackup(),/Lock the protected/);await w.protect(password);w.lock();const before=structuredClone(db.data),payload=await w.exportLockedBackup();assert.equal(payload,before.payload);assert.deepEqual(db.data,before);assert.equal(w.phase,'locked');assert.equal(w.state,null);assert.equal(JSON.parse(payload).format,'margin-encrypted-v1');const {decodeBackupFile}=await import('../public/modules/backup.js');assert.deepEqual(await decodeBackupFile(payload,password),s);
});

test('a second tab detects newer records before making recommendations',async()=>{
 const db=memory(sample()),a=new WorkspaceStore(db.adapter),b=new WorkspaceStore(db.adapter);
 await a.open();await b.open();
 assert.equal(await b.isCurrent(),true);
 const changed=sample();changed.business.reserve=20000000;
 await a.commit(changed);
 assert.equal(await b.isCurrent(),false);
 assert.equal(await a.isCurrent(),true);
 await assert.rejects(b.commit(sample()),WorkspaceConflict);
});
