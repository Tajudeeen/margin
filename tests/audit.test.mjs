import test from 'node:test';
import assert from 'node:assert/strict';
import {empty,day,cash,appendEntries,recordClose,correctRecord,forecast,decision,reconcile,readiness,profit} from '../public/modules/engine.js';
import {applyDraft} from '../public/modules/assistant.js';
const ready=()=>{const s=empty();Object.assign(s.business,{openingDate:day(-7),openingCash:100000,reserve:20000,dailyReceipts:10000,dailyStock:5000,dailyExpenses:1000,obligationsComplete:true,balanceCheckedOn:day()});return s;};
const entry=(kind,date=day(),id='entry',amount=10000)=>({id,date,kind,amount,note:'Audit fixture'});
test('backdated cash activity invalidates a previously reconciled balance',()=>{const s=ready();const next=appendEntries(s,[entry('expense',day(-1))]);assert.equal(cash(next),90000);assert.equal(next.business.balanceCheckedOn,day());assert.equal(next.business.balanceReviewRequired,true);assert.equal(decision(next),null);assert(readiness(next).some(i=>i.code==='review_balance'));assert(decision(reconcile(next,100000,'reconcile','Historical expense was already included in counted cash')));assert.equal(cash(s),100000);});
test('new same-day transactions and old non-cash sales do not invalidate balance date',()=>{const s=ready();const n=appendEntries(s,[entry('sale'),entry('creditSale',day(-1),'credit')],s.closes,true);assert.equal(n.business.balanceCheckedOn,day());assert(decision(n));});
test('loan receipts require review of future commitments before allocating surplus',()=>{const s=appendEntries(ready(),[entry('loan')]);assert.equal(cash(s),110000);assert.equal(profit(s).revenue,0);assert.equal(s.business.obligationsComplete,false);assert.equal(decision(s),null);assert(readiness(s).some(i=>i.code==='commitments'));});
test('editing a loan into or out of the ledger invalidates commitments',()=>{const s=ready();s.entries=[entry('loan')];const n=correctRecord(s,'entry',null,'Incorrect financing record');assert.equal(n.business.obligationsComplete,false);assert.equal(decision(n),null);});
test('daily close and assistant use the same historical and financing guards',()=>{const s=ready();const n=recordClose(s,{id:'close',date:day(-1),cashSales:500,creditSales:0,stock:0,expenses:0,withdrawal:0,cost:300});assert.equal(decision(n),null);const a=applyDraft(s,{rows:[{kind:'loan',amount:1000,note:'Loan'}],issues:[]},day(),'loan');assert.equal(a.business.obligationsComplete,false);const b=applyDraft(s,{rows:[{kind:'expense',amount:1000,note:'Historical cost'}],issues:[]},day(-1),'expense');assert.equal(decision(b),null);});
test('zero-activity daily close is a known recorded zero rather than missing records',()=>{const s=recordClose(ready(),{id:'zero',date:day(),cashSales:0,creditSales:0,stock:0,expenses:0,withdrawal:0,cost:0});assert.equal(profit(s).profit,0);assert.equal(profit(s).hasRecords,true);assert.equal(profit(ready()).hasRecords,false);});
test('daily minima expose intraday reserve breaches even when closing balance recovers',()=>{const s=ready();Object.assign(s.business,{openingCash:25000,dailyStock:10000,dailyExpenses:0,dailyReceipts:20000});const f=forecast(s,{horizon:1});assert.equal(f.points[1].minimum,15000);assert.equal(f.points[1].balance,35000);assert.equal(f.firstBreach,1);assert.equal(f.minimum,Math.min(...f.points.map(p=>p.minimum)));});
test('today minimum includes proposed spending and scheduled same-day payment',()=>{const s=ready();s.obligations=[{id:'due',date:day(),amount:20000,note:'Supplier'}];const f=forecast(s,{purchase:15000,horizon:1});assert.equal(f.points[0].minimum,65000);assert.equal(f.points[0].balance,65000);assert.equal(f.minimum,Math.min(...f.points.map(p=>p.minimum)));});
test('same-day aggregate after a real balance confirmation requires fresh reconciliation',()=>{const s=ready();const n=recordClose(s,{id:'same-day',date:day(),cashSales:10000,creditSales:0,stock:0,expenses:0,withdrawal:0,cost:6000});assert.equal(decision(n),null);assert(readiness(n).some(i=>i.code==='review_balance'));assert(decision(reconcile(n,cash(n),'fresh','Counted after closing')));});
test('90-day exploratory forecast includes obligations beyond the 30-day policy',()=>{const s=ready();s.obligations=[{id:'future-rent',date:day(60),amount:10000000,note:'Rent'}];assert.equal(forecast(s,{horizon:30}).firstShortage,null);const f=forecast(s,{horizon:90});assert.equal(f.points.length,91);assert.equal(f.firstShortage,60);assert(decision(s).affordable);});
test('correcting a cash payment requires a new commitments review, not just balance confirmation',()=>{const s=ready();s.entries=[entry('expense')];const n=correctRecord(s,'entry',null,'Supplier payment was recorded by mistake');const r=reconcile(n,cash(n),'count','Cash verified');assert.equal(r.business.obligationsComplete,false);assert.equal(decision(r),null);assert(readiness(r).some(i=>i.code==='commitments'));});


test('unconfirmed same-day cash activity requires a new balance check; explicitly later activity does not',()=>{const s=ready();const counted=reconcile(s,cash(s),'count','Counted actual balance');assert.match(counted.business.balanceCheckedAt,/T/);const unclear=appendEntries(counted,[entry('sale')]);assert.equal(unclear.business.balanceReviewRequired,true);assert.equal(decision(unclear),null);const later=appendEntries(counted,[entry('sale')],counted.closes,true);assert(decision(later));assert.equal(appendEntries(counted,[entry('expense',day(-1))],counted.closes,true).business.balanceReviewRequired,true);});

import {reopenClose, debts} from '../public/modules/engine.js';
import {decisionResults} from '../public/modules/financial-view.js';

test('day 31 rent is visible even on a positive 30-day decision',()=>{
 const s=ready();
 Object.assign(s.business,{openingCash:10000000,dailyExpenses:0,dailyReceipts:0,dailyStock:0,reserve:1000000});
 s.obligations=[{id:'rent',date:day(31),amount:9000000,note:'Rent'}];
 assert.equal(decision(s,5000000).affordable,true);
 assert.match(decisionResults(s,5000000,0,7,0,0).split('<details')[0],/negative on day 31/);
 s.obligations[0].date=day(91);
 assert.match(decision(s).warning,/beyond day 90/);
 s.obligations=[];
 assert.equal(decision(s).warning,'');
});

test('reopening a summary keeps repayment links, editable sales and totals',()=>{
 let s=recordClose(ready(),{id:'close',date:day(),cashSales:1000,creditSales:2000,stock:500,expenses:50,withdrawal:0,cost:1500});
 const sale=debts(s)[0];
 const payment={id:'paid',kind:'collection',amount:1000,linkId:sale.id,date:day(),note:'paid'};
 s=appendEntries(s,[payment]);
 const next=reopenClose(s,'close');
 assert.equal(cash(next),cash(s));
 assert.deepEqual(profit(next),profit(s));
 assert.equal(debts(next)[0].remaining,1000);
 assert.equal(next.closes.length,0);
 assert.equal(s.closes.length,1);
 assert.ok(next.business.balanceReviewRequired);
 const row=next.entries.find(e=>e.id===sale.id);
 const edited=correctRecord(next,row.id,{...row,amount:2500},'Correct total');
 assert.equal(debts(edited)[0].remaining,1500);
 assert.throws(()=>correctRecord(next,payment.id,{...payment,linkId:undefined},'Edit'),/linked/);
});

import {allocate,createGoal} from '../public/modules/engine.js';
import {allocationPreview} from '../public/modules/savings-view.js';
import {spendingReview} from '../public/modules/workflow.js';

test('earlier downside warning precedes expected shortage',()=>{
 const s=ready();
 Object.assign(s.business,{openingCash:10000000,dailyReceipts:100000,dailyExpenses:100000,dailyStock:0,reserve:0});
 s.obligations=[{id:'rent',date:day(31),amount:9500000,note:'rent'},{id:'tax',date:day(60),amount:1000000,note:'tax'}];
 assert.match(decision(s).warning,/day 31 if business slows.*day 60 under expected/);
});

test('preview shows the new risk before saving and separates earmarks from spendable cash',()=>{
 const s=ready();
 Object.assign(s.business,{openingCash:10000000,dailyReceipts:0,dailyExpenses:0,dailyStock:0,reserve:1000000});
 s.obligations=[{id:'rent',date:day(31),amount:9000000,note:'rent'}];
 const original=createGoal(s,{id:'g',name:'Expansion',target:5000000,created:day()});
 const proposed=allocate(original,'g',5000000,'a');
 assert.equal(decision(original).warning,'');
 assert.match(allocationPreview(proposed,5000000),/negative on day 31/);
 const result=spendingReview(proposed,1000000,0,30,20,15);
 assert.equal(result.immediateCash,9000000);
 assert.equal(result.earmarked,5000000);
 assert.equal(result.availableCash,4000000);
});
