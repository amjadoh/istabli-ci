import type {State} from "./service";
import {displayAmount,displayMonth} from "./format";

export function MonthlyReports({state,month,onSave,admin}:{state:State;month:string;onSave:()=>void;admin:boolean}){
  const saved=state.financialReports.find(r=>r.id===month);
  const period=state.financialPeriods.find(p=>p.id===month);
  return <details className="card"><summary>تقرير {displayMonth(month)}</summary>
    {period?.source==="opening_history" && <p>تقرير افتتاحي أُعدّ من السجلات المتاحة عند تهيئة الحسابات.</p>}
    {saved?.summary?.movement?.net != null && <p>صافي الشهر عند الحفظ {displayAmount(saved.summary.movement.net)} ر.س</p>}
    {saved?.summary?.plannedPayments != null && <p>مجموع الالتزامات المقدرة عند الحفظ <b>{displayAmount(saved.summary.plannedPayments)} ر.س</b></p>}
    {saved && saved.summary?.movement?.net == null && saved.summary?.plannedPayments == null && <p>يوجد تقرير محفوظ لهذا الشهر.</p>}
    {period?.closed ? <p>حُفظت حسابات الشهر عند إغلاقه.</p>:
      !saved && admin && <button className="button outline" onClick={onSave}>حفظ تقرير الشهر</button>}
  </details>;
}
