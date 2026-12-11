import test from 'node:test';import assert from 'node:assert/strict';
import {localDraft,parseAmount,validateDraft,applyDraft,draftCashChange,explain} from '../public/modules/assistant.js';
import {sample,empty,day,cash,profit,recordClose,decision} from '../public/modules/engine.js';
test('explicit English and Pidgin clauses produce exact kobo and cash delta',()=>{const d=localDraft('Cash sales 45k, buy market 20k, carry 5k go house');assert.deepEqual(d.issues,[]);assert.deepEqual(d.rows.map(x=>[x.kind,x.amount]),[['sale',4500000],['stock',2000000],['withdrawal',500000]]);assert.equal(draftCashChange(d),2000000)});
test('currency and fractional shorthand use exact arithmetic',()=>{assert.equal(parseAmount('₦1,234.56'),123456);assert.equal(parseAmount('1.25k'),125000);assert.equal(parseAmount('1.5 million'),150000000);for(const x of ['0','-2','1.001','2 USD','1000000000','12,34'])assert.throws(()=>parseAmount(x))});
test('unqualified sales cannot be automatically classified as received cash',()=>{const d=localDraft('I sell 45k today and credit sales 8k');assert(d.issues.length);assert.throws(()=>applyDraft(empty(),d,day(),'batch'))});
test('explicit credit sale remains separate from cash',()=>{const d=localDraft('Cash sales 30k; credit sales 5k');assert.deepEqual(d.issues,[]);assert.equal(draftCashChange(d),3000000);const s=applyDraft(empty(),d,day(),'batch');assert.equal(cash(s),3000000);assert.equal(profit(s).revenue,3500000);assert.equal(profit(s).profit,null)});
test('unrecognized, hypothetical, negative or repayment clauses block entire draft',()=>{for(const t of ['Cash sales 4k; customer paid me 1k','did not sell 4k','cash sales -4k','what if cash sales 4k','cash sales 4k yesterday','cash sales 4k including credit 1k'])assert(localDraft(t).issues.length,t)});
test('validation rejects unsupported kind, malformed amounts, costs, and response fields',()=>{const row={kind:'sale',amount:500,note:'test'};for(const r of [{...row,kind:'collection'},{...row,amount:1.5},{...row,amount:0},{...row,cost:-1},{...row,kind:'stock',cost:10},{...row,note:123}])assert.throws(()=>validateDraft({rows:[r],issues:[]}));assert.throws(()=>validateDraft({rows:[row],issues:[null]}));assert.throws(()=>validateDraft({rows:[row]}))});
test('provider output is sanitized, discarding untrusted extra properties',()=>{assert.deepEqual(validateDraft({rows:[{kind:'sale',amount:500,note:'ok',id:'unsafe',linkId:'unsafe'}],issues:[],balance:100}),{rows:[{kind:'sale',amount:500,note:'ok'}],issues:[]})});
test('draft apply is atomic, does not mutate state, rejects repeated batch and invalid dates',()=>{const s=empty(),d=localDraft('Cash sales 5k; expenses 2k');const t=applyDraft(s,d,day(),'same');assert.equal(s.entries.length,0);assert.equal(t.entries.length,2);assert.equal(cash(t),300000);assert.throws(()=>applyDraft(t,d,day(),'same'));assert.throws(()=>applyDraft(s,d,day(1),'future'))});
test('assistant cannot add duplicate activity to a closed business day',()=>{const s=recordClose(empty(),{id:'close',date:day(),cashSales:10000,creditSales:0,stock:0,expenses:0,withdrawal:0,cost:5000});assert.throws(()=>applyDraft(s,localDraft('Cash sales 2k'),day(),'batch'))});
test('assistant answers use current engine results and reject missing inputs',()=>{const s=sample();assert(explain(s,'surplus')[0].includes(new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'}).format(decision(s).surplus/100)));assert(explain(s,'restock',decision(s).surplus+1)[0].includes('would breach'));assert(explain(empty(),'surplus').some(x=>x.includes('daily cash sales')));assert(explain(empty(),'profit')[0].includes('No records'))});
test('limits and ambiguity do not enable confirmation',()=>{assert(localDraft('a'.repeat(1501)).issues.length);assert(localDraft(Array(21).fill('cash sales 1k').join(';')).issues.length);assert.throws(()=>applyDraft(empty(),{rows:[],issues:[]},day(),'none'))});

test('local question router handles supported business questions and exact proposed amounts',async()=>{
 const {routeQuestion}=await import('../public/modules/assistant.js');
 assert.deepEqual(routeQuestion('Can I restock with 50k?'),{topic:'restock',amount:5000000});
 assert.deepEqual(routeQuestion('I fit carry 3k go house?'),{topic:'withdrawal',amount:300000});
 assert.deepEqual(routeQuestion('How much can I save?'),{topic:'surplus'});
 assert.deepEqual(routeQuestion('Am I making a profit?'),{topic:'profit'});
 assert.equal(routeQuestion('Can I restock with 50k and borrow 20k?'),null);
 assert.equal(routeQuestion('Tell me what stock to buy'),null);
});
