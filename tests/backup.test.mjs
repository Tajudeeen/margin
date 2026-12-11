import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeBackup,decodeBackup,backupSummary,prepareRestoredState,BACKUP_LIMIT} from '../public/modules/backup.js';
import {sample,day,decision,readiness,cash} from '../public/modules/engine.js';
test('backup round trip preserves workspace data',()=>{const s=sample();assert.deepEqual(decodeBackup(encodeBackup(s)),s);assert.equal(backupSummary(s).cash,cash(s));assert.equal(backupSummary(s).records,s.entries.length)});
test('malformed JSON and invalid backups fail before replacement',()=>{assert.throws(()=>decodeBackup('{broken'),/not valid JSON/);assert.throws(()=>decodeBackup('{"version":1}'),/Invalid business backup/)});
test('backup size limit matches import and export',()=>{const oversized='x'.repeat(BACKUP_LIMIT+1);assert.throws(()=>decodeBackup(oversized),/exceeds/);const s=sample();s.extra=oversized;assert.throws(()=>encodeBackup(s),/too large/)});
test('restoring a real business requires fresh balance and commitment review',()=>{const s=sample();s.demo=false;s.business.balanceCheckedOn=day();assert(decision(s));const r=prepareRestoredState(s);assert.equal(cash(r),cash(s));assert.deepEqual(r.entries,s.entries);assert.equal(decision(r),null);assert(readiness(r).some(i=>i.code==='review_balance'));assert(readiness(r).some(i=>i.code==='commitments'));assert(decision(s));});
test('restoring a sample preserves its sample designation and decisions',()=>{const s=sample(),r=prepareRestoredState(s);assert.deepEqual(r,s);assert(decision(r));});

test('encrypted backup round trip preserves records, conceals plaintext and randomizes salt and nonce', async()=>{
 const {encodeEncryptedBackup,decodeBackupFile}=await import('../public/modules/backup.js');
 const s=sample(),p='example passphrase for tests';
 const a=await encodeEncryptedBackup(s,p),b=await encodeEncryptedBackup(s,p);
 assert(!a.includes(s.business.name));assert(!a.includes('openingCash'));assert.notEqual(a,b);
 assert.notEqual(JSON.parse(a).salt,JSON.parse(b).salt);assert.notEqual(JSON.parse(a).iv,JSON.parse(b).iv);
 assert.deepEqual(await decodeBackupFile(a,p),s);
});
test('encrypted backup rejects wrong passphrase, modified ciphertext and weak passphrase',async()=>{
 const {encodeEncryptedBackup,decodeBackupFile}=await import('../public/modules/backup.js');
 const s=sample(),p='example passphrase for tests';const a=await encodeEncryptedBackup(s,p);
 await assert.rejects(()=>decodeBackupFile(a,'incorrect passphrase'),/Incorrect backup passphrase or damaged/);
 const envelope=JSON.parse(a);envelope.ciphertext=(envelope.ciphertext[0]==='A'?'B':'A')+envelope.ciphertext.slice(1);
 await assert.rejects(()=>decodeBackupFile(JSON.stringify(envelope),p),/Incorrect backup passphrase or damaged/);
 await assert.rejects(()=>encodeEncryptedBackup(s,'short'),/12 to 1024/);
});
test('backup file decoder supports existing plaintext and rejects invalid or attacker-selected envelope settings',async()=>{
 const {decodeBackupFile}=await import('../public/modules/backup.js');const s=sample();
 assert.deepEqual(await decodeBackupFile(encodeBackup(s)),s);
 await assert.rejects(()=>decodeBackupFile(JSON.stringify({format:'margin-encrypted-v2'})),/Unsupported/);
 await assert.rejects(()=>decodeBackupFile(JSON.stringify({format:'margin-encrypted-v1',salt:'a',iv:'a',ciphertext:'a',iterations:999999999})),/Invalid/);
 await assert.rejects(()=>decodeBackupFile(JSON.stringify({format:'margin-encrypted-v1',salt:'AAAA',iv:'AAAA',ciphertext:'AAAA'})),/Invalid/);
});
