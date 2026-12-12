import {test} from 'node:test';
import assert from 'node:assert/strict';
import {quickEntry,completedEntries,undoEntries,finishGuide} from '../public/modules/daily.js';
import {sample,empty,day,decision,debts,cash,appendEntries,profit} from '../public/modules/engine.js';

const fields=(values)=>{
 const f=new FormData();
 for(const [key,value] of Object.entries(values))f.set(key,value);
 return f;
};

test('quick sales preserve unknown costs and the last undo is auditable',()=>{
 const s=sample();
 const row=quickEntry(s,'sale',fields({amount:'5000.55'}),'sale1');
 const saved=appendEntries(s,[row]);
 assert.equal(cash(saved)-cash(s),500055);
 assert.equal(profit(saved).profit,null);
 const undone=undoEntries(saved,[row.id]);
 assert.equal(cash(undone),cash(s));
 assert.equal(undone.corrections.at(-1).before.id,row.id);
 assert.throws(()=>quickEntry(s,'sale',fields({amount:0}),'zero'),/greater than zero/);
});

test('quick repayment can only settle a real open customer balance',()=>{
 const s=appendEntries(sample(),[{kind:'creditSale',id:'invoice',note:'Customer',date:day(),amount:450000}]);
 const f=fields({linkId:'invoice',amount:2000});
 const paid=appendEntries(s,[quickEntry(s,'collection',f,'payment')]);
 assert.equal(debts(paid)[0].remaining,250000);
 assert.equal(cash(paid)-cash(s),200000);
 f.set('amount','2500.01');
 assert.throws(()=>quickEntry(paid,'collection',f,'over'));
 assert.equal(debts(undoEntries(paid,['payment']))[0].remaining,450000);
});

test('combined purchase and draw record and undo together',()=>{
 const s=sample();
 let seq=0;
 const rows=completedEntries(520000,230000,()=>String(++seq));
 assert.deepEqual(rows.map(e=>e.kind),['stock','withdrawal']);
 const saved=appendEntries(s,rows);
 assert.equal(cash(saved),cash(s)-750000);
 assert.equal(cash(undoEntries(saved,rows.map(e=>e.id))),cash(s));
 assert.deepEqual(completedEntries(0,0,()=>''),[]);
});

test('forecast guide requires review and includes rent in the first estimate',()=>{
 const s=empty();
 Object.assign(s.business,{openingCash:3000000,balanceCheckedOn:day(),reserveReviewed:false});
 const f=fields({dailyReceipts:2000,dailyStock:500,dailyExpenses:100,reserve:5000,billName:'Rent',billDate:day(),billAmount:1000});
 assert.throws(()=>finishGuide(s,f,()=>'rent'),/Review/);
 f.set('reviewed','on');
 assert.equal(decision(finishGuide(s,f,()=>'rent')).surplus,2332500);
 assert.equal(decision(s),null);
});
