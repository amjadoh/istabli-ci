import type {State} from './domain';
import {money,nextMonth} from './domain';
import {accountingStart,accountingView} from './accounting-boundary';
import {financialSummary,expensePlan,expensePaid,monthEnd,cashCategory} from './finance';
import {monthState,savedMonth} from './month-state';
import {monthlyExpense,isFeedPurchase} from './estimates';
import {horseAccount, ownerViews} from './accounts';
import {businessDay} from './dates';
import {activeReceipt} from './receipt-cash';
import {isPrivateHorse} from './services';

export function monthlyOverview(input:State,month:string,today:string){
 const s=accountingView(input),f=financialSummary(s,month),end=monthEnd(month),asOf=[end,today].sort()[0];
 let oldOwner=0,currentOwner=0,oldUnpaid=0,currentUnpaid=0;
 const owners=s.horses.filter(h=>!isPrivateHorse(h)).map(h=>{
  let old=0,current=0;
  // إسطبلي (D-021): خيل انتقلت ملكيته: المتبقي على المالك الحالي وعلى كل مالك سابق (مثل لوحة مستحقات الملاك في الرئيسية).
  for(const view of ownerViews(s,h))for(const item of horseAccount(s,h,asOf,end,view.key).items){const m=item.dueDate.slice(0,7);if(m<month)old+=item.remaining;else if(m===month)current+=item.remaining;}
  oldOwner+=old;currentOwner+=current;return {horse:h,old:money(old),current:money(current),remaining:money(old+current)};
 });
 const payables:Array<{expenseId:string;name:string;period:string;remaining:number}>=[];
 // Removing a recurring definition must not erase unpaid liabilities in frozen months.
 const definitions=new Map(s.expenses.map(e=>[e.id,e]));
 for(const p of s.financialPeriods.filter(p=>savedMonth(p)&&p.id<=month).sort((a,b)=>a.id.localeCompare(b.id)))
  for(const e of p.basis?.expenses||[])if(!definitions.has(e.id))definitions.set(e.id,e);
 for(const e of definitions.values()){
  const first=accountingStart(s).slice(0,7)||e.startMonth||businessDay(e.incurredAt||e.createdAt).slice(0,7)||month;
  let cursor=first,count=0;
  while(cursor<=month&&count++<120){const remaining=money(Math.max(0,expensePlan(s,e,cursor)-expensePaid(s,e.id,cursor)));if(remaining>0){payables.push({expenseId:e.id,name:e.name,period:cursor,remaining});if(cursor<month)oldUnpaid+=remaining;else currentUnpaid+=remaining;}cursor=nextMonth(cursor+'-01').slice(0,7);}
 }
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
