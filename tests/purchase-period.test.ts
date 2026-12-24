// إسطبلي (الجولة ٢٥): الشهر «مقفل» لا «مغلق» حسب القاموس.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {purchasePeriod} from '../functions/src/dates';
import {applyCommand,emptyState,type State} from '../functions/src/domain';
import {expensePaid,financialSummary} from '../functions/src/finance';
import {monthlyOverview} from '../functions/src/monthly-overview';
const actor={uid:'admin',role:'admin' as const,displayName:'مدير'};
function seed(){const s=emptyState();s.mealTypes=[{id:'feed',name:'رودس',unit:'ربطة',currentStock:0,pricePerUnit:20}];return s;}
function buy(s:State,paidAt:string,costPeriod?:string){return applyCommand(s,actor,{action:'stock.purchase',id:'feed',requestId:'purchase_one',data:{amount:10,total:200,paidAt,costPeriod,method:'cash'}},'2026-10-28T10:00:00Z');}
// إسطبلي: كانت الفترة من يوم 28 إلى يوم 27؛ الآن اليوم يتبع شهره الميلادي دائمًا.
test('purchase period is the calendar month of the date, including month ends, leap February and December',()=>{
 assert.equal(purchasePeriod('2026-10-27'),'2026-10');assert.equal(purchasePeriod('2026-10-28'),'2026-10');assert.equal(purchasePeriod('2026-10-31'),'2026-10');assert.equal(purchasePeriod('2026-11-01'),'2026-11');
 assert.equal(purchasePeriod('2026-11-30'),'2026-11');assert.equal(purchasePeriod('2026-12-28'),'2026-12');assert.equal(purchasePeriod('2026-12-31'),'2026-12');assert.equal(purchasePeriod('2027-01-01'),'2027-01');
 assert.equal(purchasePeriod('2026-02-28'),'2026-02');assert.equal(purchasePeriod('2028-02-28'),'2028-02');assert.equal(purchasePeriod('2028-02-29'),'2028-02');assert.equal(purchasePeriod('2028-03-01'),'2028-03');
 for(let d=28;d<=31;d++)assert.equal(purchasePeriod(`2026-01-${d}`),'2026-01');
 assert.equal(purchasePeriod(''),'');assert.equal(purchasePeriod('not-a-date'),'');
});
test('timestamps take their period from the Riyadh business day at month boundaries',()=>{
 assert.equal(purchasePeriod('2026-10-31T20:59:59Z'),'2026-10');assert.equal(purchasePeriod('2026-10-31T21:00:00Z'),'2026-11');
 assert.equal(purchasePeriod('2026-10-27T21:00:00Z'),'2026-10');assert.equal(purchasePeriod('2028-02-29T20:59:59Z'),'2028-02');assert.equal(purchasePeriod('2026-12-31T21:00:00Z'),'2027-01');
});
// إسطبلي (D-134، الحكم 5، وD-014): كانت «الفترة» المرسلة تنقل تكلفة الشراء إلى شهر غير شهر سداده؛ الآن الشهر شهر التاريخ، وما ترسله نسخة أقدم لا يُقرأ.
test('purchase paid October 27 with a November period sent by an older app stays one October cost and October cash movement',()=>{
 const s=buy(seed(),'2026-10-27','2026-11');assert.equal(s.mealTypes[0].currentStock,10);assert.equal(s.expenses.length,1);assert.equal(s.expensePayments.length,1);
 assert.equal(financialSummary(s,'2026-10').purchases,200);assert.equal(financialSummary(s,'2026-10').inventoryPaid,200);
 assert.equal(financialSummary(s,'2026-11').purchases,0);assert.equal(financialSummary(s,'2026-11').inventoryPaid,0);
 assert.equal(expensePaid(s,s.expenses[0].id,'2026-10'),200);assert.equal(monthlyOverview(s,'2026-10','2026-10-28').unpaid,0);
});
// إسطبلي: شراء يوم 28 كان يُنسب تلقائيًا إلى الشهر التالي؛ الآن يبقى في شهره.
test('October 28 purchase defaults to October like the 27th; the cost month matches the cash month',()=>{
 const s=buy(seed(),'2026-10-28');assert.equal(s.expenses[0].costPeriod,'2026-10');assert.equal(s.expensePayments[0].period,'2026-10');
 assert.equal(financialSummary(s,'2026-10').purchases,200);assert.equal(financialSummary(s,'2026-10').inventoryPaid,200);assert.equal(financialSummary(s,'2026-11').purchases,0);
 assert.equal(buy(seed(),'2026-10-27').expenses[0].costPeriod,'2026-10');
});
test('a purchase stored under the old 28-to-27 rule counts in the month of its date and stays correctable',()=>{
 // سجل قديم: دُفع 28 أكتوبر وحُفظت فترته نوفمبر حسب القاعدة السابقة. إسطبلي (D-134، الحكم 5): يُعرض ويُحسب بتاريخه، وسجله المحفوظ كما هو.
 let s=buy(seed(),'2026-10-28');s.expenses[0].costPeriod=s.expensePayments[0].period=s.inventoryTransactions[0].costPeriod='2026-11';
 assert.equal(financialSummary(s,'2026-10').purchases,200);assert.equal(financialSummary(s,'2026-11').purchases,0);assert.equal(expensePaid(s,s.expenses[0].id,'2026-10'),200);
 s=applyCommand(s,actor,{action:'stock.purchase.correct',id:'purchase_one',requestId:'correction_old',data:{amount:12,total:240,reason:'فاتورة مصححة',expectedCorrectionId:'purchase_one'}},'2026-10-28T10:00:00Z');
 assert.equal(financialSummary(s,'2026-10').purchases,240);assert.equal(s.inventoryTransactions.at(-1)!.settlementPeriod,'2026-10');assert.equal(s.expensePayments[0].period,'2026-11');
});
test('correction of a live purchase preserves invoice cash date and single payment',()=>{
 let s=buy(seed(),'2026-10-27','2026-11');s=applyCommand(s,actor,{action:'stock.purchase.correct',id:'purchase_one',requestId:'correction',data:{amount:12,total:240,reason:'فاتورة مصححة',expectedCorrectionId:'purchase_one'}},'2026-10-28T10:00:00Z');
 assert.equal(financialSummary(s,'2026-10').purchases,240);assert.equal(financialSummary(s,'2026-10').inventoryPaid,240);assert.equal(s.expensePayments.length,1);assert.equal(s.expensePayments[0].paidAt,'2026-10-27');assert.equal(s.expensePayments[0].period,'2026-10');
});
test('closed month of the purchase date is rejected without changing stock or cash',()=>{const s=seed();s.financialPeriods=[{id:'2026-10',closed:true}];const old=structuredClone(s);assert.throws(()=>buy(s,'2026-10-27','2026-11'),/مقفل/);assert.deepEqual(s,old);assert.equal(buy(seed(),'2026-10-27','2026-13').expenses[0].costPeriod,'2026-10');});
test('legacy invoices retain their original calendar month without reinterpretation',()=>{const s=seed();s.expenses=[{id:'legacy',cost:200,frequency:'once',incurredAt:'2026-09-28',expenseKind:'feed_purchase'}];assert.equal(financialSummary(s,'2026-09').purchases,200);assert.equal(financialSummary(s,'2026-10').purchases,0);});

