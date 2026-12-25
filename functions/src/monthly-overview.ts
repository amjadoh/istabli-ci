import type {State} from './domain';
import {money,nextMonth} from './domain';
import {accountingStart,accountingView} from './accounting-boundary';
import {financialSummary,expensePlan,expensePaid,isSupplierBill,supplierBill,monthEnd,cashCategory} from './finance';
import {monthState,savedMonth} from './month-state';
import {monthlyExpense,isFeedPurchase} from './estimates';
import {horseAccount, ownerViews} from './accounts';
import {businessDay} from './dates';
import {activeReceipt} from './receipt-cash';
import {isPrivateHorse} from './services';

export type UnpaidExpense={expenseId:string;name:string;period:string;planned:number;paid:number;remaining:number};
/** ما على الإسطبل سداده من كل شهر منذ بداية المصروف حتى `month`: قاعدة واحدة لحسابات الشهر ولصفحة «لم تُسدَّد»، وهي ما يقبل الخادم سداده (expense.pay). */
function unpaidRows(s:State,month:string){
 const payables:UnpaidExpense[]=[];
 // Removing a recurring definition must not erase unpaid liabilities in frozen months. ولا تأخير بدايته بعد إقفالها: البداية أبكر ما ورد في أي شهر محفوظ.
 const definitions=new Map<string,{e:State["expenses"][number];from:string}>(),books=accountingStart(s).slice(0,7);
 let floor=month;for(let i=1;i<120;i++)floor=new Date(Date.parse(floor+'-01T12:00:00Z')-864e5).toISOString().slice(0,7);
 const add=(e:State["expenses"][number],seen=month)=>{
  // متكرر بلا بداية يُحتسب من بداية الحسابات، كما يقبل الخادم سداده.
  const from=[String(e.startMonth||(e.frequency!=='once'&&books)||businessDay(e.incurredAt||e.createdAt).slice(0,7)||month),seen].sort()[0],was=definitions.get(e.id);
  if(!was)definitions.set(e.id,{e,from});else if(from<was.from)was.from=from;
 };
 for(const e of s.expenses)add(e);
 for(const p of s.financialPeriods.filter(p=>savedMonth(p)&&p.id<=month))for(const e of p.basis?.expenses||[])add(e,p.id);
 for(const {e,from} of definitions.values()){
  if(e.payLater){ // شراء آجل: فاتورة واحدة بإجماليها الصحيح في شهرها، وتسوية تصحيحها داخلها.
   if(isSupplierBill(e)){const x=supplierBill(s,e);if(x.remaining>0&&x.period<=month&&(!books||x.period>=books))payables.push({expenseId:e.id,name:e.name,period:x.period,planned:x.total,paid:x.paid,remaining:x.remaining});}
   continue;
  }
  for(let cursor=[from,books,floor].sort().at(-1)!;cursor<=month;cursor=nextMonth(cursor+'-01').slice(0,7)){
   const planned=expensePlan(s,e,cursor),paid=expensePaid(s,e.id,cursor),remaining=money(Math.max(0,planned-paid));
   if(remaining>0)payables.push({expenseId:e.id,name:e.name,period:cursor,planned,paid,remaining});
  }
 }
 return payables;
}
/** بنود «رواتب ومصروفات لم تُسدَّد» الأقدم أولًا. خطة شراء الأعلاف ليست فاتورة: مشترياتها وسدادها من المخزون. */
export function unpaidExpenses(input:State,month:string){
 const s=accountingView(input),plans=new Set(s.expenses.filter(e=>e.frequency!=='once'&&isFeedPurchase(s,e)).map(e=>e.id));
 return unpaidRows(s,month).filter(x=>!plans.has(x.expenseId)).sort((a,b)=>a.period.localeCompare(b.period));
}
export function monthlyOverview(input:State,month:string,today:string){
 const s=accountingView(input),f=financialSummary(s,month),end=monthEnd(month),asOf=[end,today].sort()[0];
 let oldOwner=0,currentOwner=0;
 const owners=s.horses.filter(h=>!isPrivateHorse(h)).map(h=>{
  let old=0,current=0;
  // إسطبلي (D-021): خيل انتقلت ملكيته: المتبقي على المالك الحالي وعلى كل مالك سابق (مثل لوحة مستحقات الملاك في الرئيسية).
  for(const view of ownerViews(s,h))for(const item of horseAccount(s,h,asOf,end,view.key).items){const m=item.dueDate.slice(0,7);if(m<month)old+=item.remaining;else if(m===month)current+=item.remaining;}
  oldOwner+=old;currentOwner+=current;return {horse:h,old:money(old),current:money(current),remaining:money(old+current)};
 });
 const payables=unpaidRows(s,month),oldUnpaid=payables.filter(x=>x.period<month).reduce((n,x)=>n+x.remaining,0),currentUnpaid=payables.filter(x=>x.period===month).reduce((n,x)=>n+x.remaining,0);
 // Part of this month's cash that settled earlier months, so the dashboard can show it apart.
 let collectedArrears=0;
 for(const r of s.income.filter(r=>activeReceipt(r)&&businessDay(r.collectedAt).slice(0,7)===month)){
  if(r.accountVersion)for(const x of r.allocations||[]){if(String(x.dueDate||'').slice(0,7)<month)collectedArrears+=Number(x.amount||0);}
  else if(businessDay(r.dueDate).slice(0,7)<month)collectedArrears+=Number(r.amount||0);
 }
 collectedArrears=money(Math.min(Math.max(0,collectedArrears),f.collected));
 const basis=monthState(s,month),salaryPlan=money(basis.expenses.filter(e=>!isFeedPurchase(basis,e)&&cashCategory(e)==='salary').reduce((n,e)=>n+monthlyExpense(e,month),0));
 return {...f,collectedArrears,collectedCurrent:money(f.collected-collectedArrears),salaryPlan,otherPlan:money(f.other-salaryPlan),cost:money(f.plannedPayments),coverageDifference:money(f.collected-f.plannedPayments),oldOwner:money(oldOwner),currentOwner:money(currentOwner),ownerBalance:money(oldOwner+currentOwner),oldUnpaid:money(oldUnpaid),currentUnpaid:money(currentUnpaid),unpaid:money(oldUnpaid+currentUnpaid),owners,payables};
}
