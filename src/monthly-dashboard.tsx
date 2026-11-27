import { FINANCE } from "../functions/src/finance-terms";
import {feedCostSummary} from "./feed-cost-summary";
import {useMemo} from 'react';
import type {State,Row} from './service';
import {monthlyOverview} from '../functions/src/monthly-overview';
import {businessDay} from '../functions/src/dates';
const today=()=>businessDay(new Date().toISOString());
import {displayAmount as amount,displayMonth} from './format';

/** Per-horse detail and the month snapshot. The headline numbers live in HomeFinance. */
export function MonthlyReports({state,month,onHorse,onSave,admin}:{state:State;month:string;onHorse:(h:Row)=>void;onSave:()=>void;admin:boolean}){
 const f=useMemo(()=>monthlyOverview(state,month,today()),[state,month]);
 const feed=feedCostSummary(f.horses);
 const saved=state.financialReports.find(report=>report.id===month);
 const open=(id:string)=>{const horse=state.horses.find(x=>x.id===id);if(horse)onHorse(horse);};
 return <div className="monthly-dashboard">
  {state.financialPeriods.some(p=>p.id===month&&p.source==='opening_history')&&<p className="small muted">تقرير افتتاحي مثبت وفق البيانات المسجلة المتاحة وقت التهيئة.</p>}
  <details className="card"><summary>{FINANCE.perHorseDue} في {displayMonth(month)}</summary>{f.horses.filter(h=>!h.privateHorse).map(h=><button className="finance-followup" key={h.id} onClick={()=>open(h.id)}><span>{h.name}</span><b>{amount(h.revenue)} ر.س</b></button>)}</details>
  <details className="card"><summary>استهلاك الخيل وتكلفة الرعاية</summary>{feed.rows.map(row=><p key={row.name}>{row.name} {amount(row.amount)} ر.س</p>)}
    {!feed.rows.length && <p>لا توجد تكلفة علف مسجلة لهذا الشهر.</p>}
    {feed.lastPrice && <p className="small">جزء من العلف المستهلك قُيّم بآخر سعر شراء.</p>}
    {feed.unpriced && <p className="small">توجد كمية مستهلكة بلا سعر.</p>}<p className="small muted">الاستهلاك يخصم الكميات، وقيمة شراء المخزون تدخل في الخرج مرة واحدة عند تسجيل الشراء.</p>{f.horses.map(h=><button className="finance-followup" key={h.id} onClick={()=>open(h.id)}><span>{h.name}</span><b>{amount(h.total)} ر.س</b></button>)}</details>
  <details className="card">
    <summary>تقرير {displayMonth(month)}</summary>
    {saved && <p>إجمالي تكلفة الفترة في التقرير المحفوظ <b>{amount(saved.summary?.plannedPayments)} ر.س</b></p>}
    {state.financialPeriods.some(p=>p.id===month&&p.closed)
      ? <p>الشهر محفوظ بحساباته وأسعاره وقت الإغلاق.</p>
      : !saved && admin && <button className="button outline" onClick={onSave}>حفظ تقرير الشهر</button>}
  </details>
 </div>;
}
