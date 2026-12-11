// Shared financial predicates used by both fast-check and the offline seeded runner.
import assert from 'node:assert/strict';
import {empty,day,forecast,decision,cash,profit,recordClose,debts,commitments,createGoal,allocate,earmarked,operatingCash,validateState} from '../public/modules/engine.js';
import {report} from '../public/modules/reports.js';
const ready=()=>{const s=empty();s.demo=true;Object.assign(s.business,{openingDate:day(-7),openingCash:1000000,reserve:100000,dailyReceipts:10000,dailyStock:5000,dailyExpenses:1000,obligationsComplete:true});return s};
const entry=(id,kind,amount,extra={})=>({id,kind,amount,date:day(),note:'Property fixture',...extra});
// Every vector contains twelve bounded integers; each predicate scales to valid domain inputs.
export const properties={
 'forecast matches an independent cash-flow oracle':v=>{
  const s=ready(), [opening,reserve,receipts,stock,expenses,obligation,purchase,withdraw,dd,rr,hh,when]=v;
  const horizon=1+hh%90,drop=dd%101,rise=rr%101,due=when%(horizon+1);
  Object.assign(s.business,{openingCash:opening,reserve,dailyReceipts:receipts,dailyStock:stock,dailyExpenses:expenses});
  if(obligation)s.obligations=[{id:'due',date:day(due),amount:obligation,note:'Due'}];
  const f=forecast(s,{horizon,drop,rise,purchase,withdraw});
  // Integer oracle uses BigInt to independently check rounding and payment ordering.
  const r=Number(BigInt(receipts)*BigInt(100-drop)/100n),c=Number((BigInt(stock)*BigInt(100+rise)+99n)/100n);
  let prev=opening-purchase-withdraw;const lows=[];
  for(let i=0;i<=horizon;i++){const low=prev-(i===0?0:c+expenses)-(i===due?obligation:0);prev=low+(i===0?0:r);lows.push(low);assert.equal(f.points[i].minimum,low);assert.equal(f.points[i].balance,prev)}
  assert.equal(f.minimum,Math.min(...lows));assert.equal(f.closing,prev);assert.equal(f.surplus,Math.max(0,Math.min(...lows)-reserve));
  for(const [key,limit] of [['firstShortage',0],['firstBreach',reserve]]){const idx=lows.findIndex(n=>n<limit);assert.equal(f[key],idx===-1?null:idx)}
 },
 'stress and longer horizons cannot increase protected surplus':v=>{
  const s=ready();Object.assign(s.business,{openingCash:v[0],reserve:v[1],dailyReceipts:v[2],dailyStock:v[3],dailyExpenses:v[4]});
  if(v[5])s.obligations=[{id:'late',date:day(v[6]%91),amount:v[5],note:'Later bill'}];
  const a=forecast(s,{horizon:7}),b=forecast(s,{horizon:30}),c=forecast(s,{horizon:90}),d=forecast(s,{horizon:90,drop:v[7]%101,rise:v[8]%101,purchase:v[9],withdraw:v[10]});
  assert.deepEqual(a.points,b.points.slice(0,8));assert.deepEqual(b.points,c.points.slice(0,31));assert(b.surplus<=a.surplus);assert(c.surplus<=b.surplus);assert(d.surplus<=c.surplus);assert(d.minimum<=c.minimum);
 },
 'daily close preserves cash and total cost, including fractional cost splits':v=>{
  const s=ready(),[cashSales,creditSales,stock,expenses,withdrawal,cost]=v;
  const total=cashSales+creditSales, actualCost=total?cost:0;
  const n=recordClose(s,{id:'close',date:day(),cashSales,creditSales,stock,expenses,withdrawal,cost:actualCost});
  assert.equal(cash(n),cash(s)+cashSales-stock-expenses-withdrawal);assert.equal(profit(n).profit,total-actualCost-expenses);assert.equal(profit(n).cogs,actualCost);assert.deepEqual(validateState(JSON.parse(JSON.stringify(n))),n);
 },
 'debt settlement changes cash and unpaid liability, never revenue twice':v=>{
  const s=ready(),sale=v[0]+1,stock=v[1]+1,received=v[2]%(sale+1),paid=v[3]%(stock+1),cost=v[4];
  s.entries=[entry('credit','creditSale',sale,{cost}),entry('supplier','creditStock',stock,{dueDate:day(2)})];
  if(received)s.entries.push(entry('received','collection',received,{linkId:'credit'}));if(paid)s.entries.push(entry('paid','supplierPayment',paid,{linkId:'supplier'}));validateState(s);
  assert.equal(cash(s),s.business.openingCash+received-paid);assert.equal(profit(s).revenue,sale);assert.equal(profit(s).profit,sale-cost);assert.equal(debts(s).find(x=>x.id==='credit').remaining,sale-received);assert.equal(commitments(s).reduce((a,x)=>a+x.amount,0),stock-paid);
  const bad=structuredClone(s);bad.entries.push(entry('overpay','collection',sale-received+1,{linkId:'credit'}));assert.throws(()=>validateState(bad),/exceeds/);
 },
 'earmarks conserve cash and profit and cannot overallocate':v=>{
  const s=createGoal(ready(),{id:'goal',name:'Expansion',target:2000000,created:day()});const limit=decision(s).surplus;assert(limit>0);
  const amount=1+v[0]%limit,release=v[1]%(amount+1);const n=allocate(s,'goal',amount,'a');
  assert.equal(cash(n),cash(s));assert.deepEqual(profit(n),profit(s));assert.equal(operatingCash(n),cash(s)-amount);assert.equal(decision(n).surplus,limit-amount);assert.throws(()=>allocate(n,'goal',limit-amount+1,'bad'),/surplus/);
  const t=release?allocate(n,'goal',-release,'r'):n;assert.equal(earmarked(t),amount-release);assert.equal(decision(t).surplus,limit-amount+release);
 },
 'report opening plus net cash equals closing; financing is not profit':v=>{
  const s=ready();const [sales,credit,cost,stock,expense,loan,principal,owner]=v.map(n=>n+1);
  s.entries=[entry('sale','sale',sales,{cost}),entry('credit','creditSale',credit,{cost:0}),entry('stock','stock',stock),entry('expense','expense',expense),entry('loan','loan',loan),entry('principal','principal',principal),entry('owner','withdrawal',owner)];validateState(s);
  const r=report(s,day(),day());assert.equal(r.opening+r.net,r.closing);assert.equal(r.net,sales-stock-expense+loan-principal-owner);assert.equal(r.profit,sales+credit-cost-expense);
 }
};
