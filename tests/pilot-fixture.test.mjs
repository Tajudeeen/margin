import test from 'node:test';import assert from 'node:assert/strict';
import {sample,day,appendEntries,cash,profit,decision,recordClose} from '../public/modules/engine.js';
test('pilot sample tasks have deterministic expected answers and no duplicate summary',()=>{
 const initial=sample();assert.equal(cash(initial),26000000);
 const s=appendEntries(initial,[{id:'pilot-sale',kind:'sale',amount:200000,cost:120000,date:day(),note:'Fictional sale'},{id:'pilot-expense',kind:'expense',amount:50000,date:day(),note:'Fictional transport'}]);
 assert.equal(cash(s),26150000);assert.equal(profit(s).profit,2530000);
 assert.equal(decision(s,5000000).affordable,true);assert.equal(decision(s,20000000).affordable,false);assert.equal(cash(s),26150000);
 assert.throws(()=>recordClose(s,{id:'pilot-close',date:day(),cashSales:200000,creditSales:0,stock:0,expenses:50000,withdrawal:0,cost:120000}),/individual records/);
});
