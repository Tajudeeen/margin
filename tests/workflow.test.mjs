import test from 'node:test';import assert from 'node:assert/strict';
import {sample,empty,day,cash,decision,reconcile} from '../public/modules/engine.js';
import {spendingReview,recordPayment,paymentTarget,suggestActivity} from '../public/modules/workflow.js';
import {DraftGuard} from '../public/modules/draft-guard.js';
test('custom horizon and stress cannot change authoritative spending verdict',()=>{
 const s=sample();const std=decision(s,20000000);for(const h of [7,30,90])for(const [d,r] of [[0,0],[20,15],[100,100]])assert.deepEqual(spendingReview(s,20000000,0,h,d,r).standard,std);
 assert.equal(std.affordable,false);
});
test('scheduled payment is an atomic pure transition with mandatory category',()=>{
 const s=sample();assert.throws(()=>recordPayment(s,'f','sale','new'),/category/);assert.equal(paymentTarget(s,'f'),'payment-f');const n=recordPayment(s,'f','expense','new');assert.equal(cash(n),cash(s)-4500000);assert.equal(n.obligations.length,s.obligations.length-1);assert.equal(n.entries.at(-1).kind,'expense');assert.throws(()=>recordPayment(n,'f','expense','again'));assert.equal(s.obligations.length,2);
});
test('suggestions never silently assume missing days are zero and do not mutate the ledger',()=>{
 const s=sample();s.business.openingDate=day(-7);const dates=Array.from({length:7},(_,i)=>day(i-7));assert.equal(suggestActivity(s,dates.slice(1)),null);const before=structuredClone(s),r=suggestActivity(s,dates);assert.equal(r.dailyReceipts,Math.floor(9500000/7));assert.deepEqual(s,before);
});
test('draft guard blocks unrelated rerenders without clearing pending forms',()=>{
 const g=new DraftGuard();g.mark('record');g.mark('close');assert.equal(g.allow(()=>false,'record'),false);assert(g.dirty);assert.equal(g.allow(()=>true,'record'),true);assert(g.dirty);g.saved('record');assert.equal(g.dirty,false);
});
