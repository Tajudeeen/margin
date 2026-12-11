import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,readiness,forecast,decision,validateState} from '../public/modules/engine.js';

test('new workspace with unreviewed emergency money cannot show affordability estimates',()=>{
 const s=sample();s.demo=false;s.business.balanceCheckedOn=s.business.openingDate;s.business.reserve=0;s.business.reserveReviewed=false;
 // Even a complete set of other inputs cannot bypass the explicit reserve choice.
 assert(readiness(s).some(i=>i.code==='reserve'));assert.equal(forecast(s),null);assert.equal(decision(s),null);
 s.business.reserveReviewed=true;assert(!readiness(s).some(i=>i.code==='reserve'));
});
test('legacy records preserve their explicit reserve and invalid flags fail closed',()=>{
 const s=sample();assert.equal(s.business.reserveReviewed,undefined);assert(decision(s));
 s.business.reserveReviewed='false';assert.throws(()=>validateState(s),/Invalid business backup/);
});
