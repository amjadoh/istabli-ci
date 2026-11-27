import { displayUpcoming } from "./format";
import { FINANCE } from "../functions/src/finance-terms";
import { CheckCircle2, ChevronLeft } from "lucide-react";
import type { FollowUpObservation, OperationalFollowUp } from "../functions/src/follow-up";
import { displayAmount, displayDate, displayMonth, displayNumber } from "./format";
import { TERMS } from "./terms";
import "./follow-up-ui.css";

export type TodayStockItem = {id:string;name:string;message:string};

const dayMs = 86400000;
const daysLate = (today: string, due: string) =>
  Math.max(0, Math.round((Date.parse(today + "T12:00:00Z") - Date.parse(due + "T12:00:00Z")) / dayMs));
const daysText = (n: number) => n === 1 ? "يوم واحد" : n === 2 ? "يومين" : n <= 10 ? `${displayNumber(n)} أيام` : `${displayNumber(n)} يوماً`;

type Task = { key: string; kind: "overdue" | "today" | "stock" | "requests"; title: string; detail: string; tag: string; tone: "urgent" | "high" | "today" | "stock"; amount?: number; open: () => void };

/** Today's work as one prioritised task list: oldest debts first, then today's dues, stock and requests. */
export function TodayActions({followUp,showTotal=true,stockItems=[],onHorse,onInventory,onRequests}:{
  followUp:OperationalFollowUp;
  stockItems?:TodayStockItem[];
  showTotal?:boolean;
  onHorse:(id:string)=>void;
  onInventory:(id:string)=>void;
  onRequests:()=>void;
}) {
  const {collections,pendingRequests,today}=followUp;
  const tasks: Task[] = [
    ...[...collections.overdue].sort((a,b)=>a.oldestDueDate.localeCompare(b.oldestDueDate)).map((row): Task => {
      const late = daysLate(today, row.oldestDueDate);
      return { key: "o" + row.horseId, kind: "overdue", title: `تحصيل متأخرات ${row.horseName}`, detail: `${row.ownerName || "المالك"} · متأخر منذ ${daysText(late)}`,
        tag: late > 30 ? "عاجل" : "مرتفع", tone: late > 30 ? "urgent" : "high", amount: row.amount, open: () => onHorse(row.horseId) };
    }),
    ...collections.dueToday.map((row): Task => ({ key: "t" + row.horseId, kind: "today",
      title: row.boarding > 0 ? `تحصيل مستحق ${row.horseName}` : `تحصيل مصروف ${row.horseName}`,
      detail: row.ownerName || "فتح كشف الحساب", tag: "اليوم", tone: "today", amount: row.amount, open: () => onHorse(row.horseId) })),
    ...stockItems.map((item): Task => ({ key: "s" + item.id, kind: "stock", title: `توفير ${item.name}`, detail: item.message, tag: "مخزون", tone: "stock", open: () => onInventory(item.id) })),
    ...(pendingRequests.length ? [{ key: "requests", kind: "requests", title: "مراجعة طلبات تسجيل الخيل", detail: `${displayNumber(pendingRequests.length)} طلب بانتظار المتابعة`, tag: "طلبات", tone: "stock", open: onRequests } as Task] : []),
  ];
  const collect = followUp.collectionTotals.overdue + followUp.collectionTotals.dueToday;
  return <section className="card follow-up-card today-actions" dir="rtl" aria-label="مهام اليوم">
    <header className="follow-up-heading"><h2>مهام اليوم</h2><time dateTime={today}>{displayDate(today)}</time></header>
    {!tasks.length?<p className="follow-up-empty"><CheckCircle2 size={19}/> لا توجد مهام مطلوبة اليوم حسب السجلات الحالية.</p>:<>
      <div className="task-banner">
        <span><b>{displayNumber(tasks.length)}</b> {tasks.length === 1 ? "مهمة بانتظارك اليوم" : "مهام بانتظارك اليوم"}</span>
        {showTotal && <span>{FINANCE.taskCollection} <strong className="task-total">{displayAmount(collect)}</strong> ر.س</span>}
      </div>
      <ul className="task-list">{tasks.map(task=><li key={task.key}>
        <button type="button" data-kind={task.kind} onClick={task.open}>
          <span className="task-box" aria-hidden="true"/>
          <span className="task-text"><b>{task.title}<em className={`task-tag ${task.tone}`}>{task.tag}</em></b><small>{task.detail}</small></span>
          {task.amount !== undefined ? <strong>{displayAmount(task.amount)}</strong> : <ChevronLeft size={17}/>}
        </button>
      </li>)}</ul>
    </>}
  </section>;
}

export function AccountReview({followUp,onObservation}:{followUp:OperationalFollowUp;onObservation:(observation:FollowUpObservation)=>void}) {
  const observations=followUp.observations;
  return <section className="card follow-up-card account-review" dir="rtl" aria-label="مراجعة بيانات الحسابات">
    <details className="follow-up-collapse"><summary className="follow-up-heading"><h2>مراجعة بيانات الحسابات</h2>{!!observations.length&&<span className="follow-up-count">{displayNumber(observations.length)}</span>}</summary>
    <p className="follow-up-description">ملاحظات تساعدك على استكمال بيانات حسابات الشهر.</p>
    {observations.length?<div className="follow-up-rows">{observations.map(item=><button className="follow-up-row review-observation" key={`${item.code}:${item.entity}:${item.id}`} onClick={()=>onObservation(item)}>
      <span><b>{item.name}</b><small>{item.message}</small></span><span className="follow-up-review-tag">للمراجعة</span><ChevronLeft size={17}/>
    </button>)}</div>:<p className="follow-up-empty"><CheckCircle2 size={19}/> لا توجد ملاحظات ظاهرة في فحوص البيانات الحالية.</p>}
    </details>
  </section>;
}

export function CashForecast({forecast}:{forecast:OperationalFollowUp["forecast"]}) {
  return <section className="card follow-up-card cash-forecast" dir="rtl" aria-label="توقع التحصيل والمدفوعات">
    <details className="follow-up-collapse"><summary className="follow-up-heading"><h2>توقع التحصيل والمدفوعات{!forecast.complete&&<small className="follow-up-incomplete-summary">تقدير غير مكتمل</small>}</h2><strong className={forecast.projectedMovement<0?"value-negative":"value-positive"}>{displayAmount(forecast.projectedMovement)} <small>ر.س</small></strong></summary>
    <p className="follow-up-description">حتى {displayDate(forecast.end)}</p>
    <p className="follow-up-description">إذا تم تحصيل المستحقات وسداد الالتزامات المعروفة حتى نهاية الشهر.</p>
    <div className={`follow-up-result ${forecast.projectedMovement<0?"negative":"positive"}`}><span>الفرق المتوقع بين التحصيل والمدفوعات</span><strong>{displayAmount(forecast.projectedMovement)} <small>ر.س</small></strong>{!forecast.complete&&<small>تقدير غير مكتمل؛ توجد بيانات تحتاج مراجعة.</small>}</div>
    <dl className="follow-up-amounts">
      <div><dt>{TERMS.cashDifference} حتى اليوم</dt><dd>{displayAmount(forecast.actual.net)} <small>ر.س</small></dd></div>
      <div><dt>يضاف: المتبقي على الملاك</dt><dd>{displayAmount(forecast.receivables.total)} <small>ر.س</small></dd></div>
      <div><dt>يخصم: مصروفات لم تُسدّد</dt><dd>{displayAmount(forecast.payables.total)} <small>ر.س</small></dd></div>
    </dl>
    <p className="follow-up-description">التقدير حسب المستحقات والمصروفات المسجلة؛ لا يشمل مشتريات جديدة لم تُسجّل، ولا يمثل رصيد البنك.</p>
    <details className="follow-up-details"><summary>تفاصيل التوقع</summary>
      <h3>التحصيل والمدفوعات الفعلية</h3>
      <p className="follow-up-description">من بداية {displayMonth(forecast.month)} حتى {displayDate(forecast.through)}.</p>
      <dl className="follow-up-amounts"><div><dt>{TERMS.collectedAmounts}</dt><dd>{displayAmount(forecast.actual.collected)} ر.س</dd></div><div><dt>المدفوعات المسجلة</dt><dd>{displayAmount(forecast.actual.paid)} ر.س</dd></div></dl>
      <h3>المتبقي على الملاك</h3>
      <dl className="follow-up-amounts">
        {forecast.receivables.priorMonthArrears > 0 && <div><dt>متأخرات من أشهر سابقة</dt><dd>{displayAmount(forecast.receivables.priorMonthArrears)} ر.س</dd></div>}
        {forecast.receivables.overdueThisMonth > 0 && <div><dt>{FINANCE.late} من الشهر الحالي</dt><dd>{displayAmount(forecast.receivables.overdueThisMonth)} ر.س</dd></div>}
        <div><dt>{FINANCE.today}</dt><dd>{displayAmount(forecast.receivables.dueToday)} ر.س</dd></div>
        {forecast.upcomingDates.length > 0 && <div><dt>{FINANCE.next}</dt><dd>{displayUpcoming(forecast.upcomingDates)}</dd></div>}
      </dl>
      <p className="follow-up-description">المتبقي بعد احتساب الدفعات الجزئية والمقدمة، ويشمل الإيواء والمصروفات المطلوب استردادها من الملاك.</p>
      <h3>مصروفات لم تُسدّد</h3>
      {forecast.payables.rows.length?<div className="follow-up-payables">{forecast.payables.rows.map(row=><div key={`${row.period}:${row.expenseId}`}><span><b>{row.name}</b><small>{displayMonth(row.period)}{row.historical?" · فترة سابقة":""}</small></span><strong>{displayAmount(row.remaining)} <small>ر.س</small></strong></div>)}</div>:<p className="follow-up-description">لا توجد التزامات غير مسددة ضمن الفترات المعروفة.</p>}
      {!!forecast.missingHistoricalPeriods.length&&<p className="notice">توجد فترات سابقة دون حسابات محفوظة؛ يشمل التوقع الالتزامات السابقة المعروفة فقط.</p>}
      <p className="follow-up-description">شراء المخزون المسدّد داخل المدفوعات مرة واحدة. استهلاك التغذية لا يُخصم كدفعة أخرى. احتياج الشراء حتى نهاية الشهر يظهر في المخزون مستقلًا عن هذا التوقع.</p>
    </details></details>
  </section>;
}
