import { useId } from "react";
import { direction as interfaceDirection } from "./i18n";
import { language, t,systemLabel,costReason } from "./i18n";
import { displayUpcoming } from "./format";
import { FINANCE } from "./i18n/finance";
import { CheckCircle2, ChevronLeft } from "lucide-react";
import { requestsTaskKey, type FollowUpObservation, type OperationalFollowUp } from "../functions/src/follow-up";
import type { UnpaidExpense } from "../functions/src/unpaid-expenses";
import { countPhrase, displayAmount, displayDate, displayMonth, displayMonthName, displayNumber } from "./format";
import { TERMS } from "./terms";
import { dueInMonthLabel } from "./account-labels";
import "./follow-up-ui.css";

export type TodayStockItem = {id:string;name:string;message:string};

type Payable = UnpaidExpense;
/** إسطبلي (D-139، قرار أمجد ٢٥ ديسمبر): ما على الإسطبل سداده، منفصلًا عن مستحقاته عند الملاك. بنوده من حسابات الشهر (unpaidExpenses)،
 *  ومنها الأشهر السابقة. الموظف لا تصله الرواتب (P-047)، فاسم السطر عنده «مصروفات» وحدها. لا يظهر إن سُدّد كل شيء. */
export const unpaidTitle = (admin: boolean) => t(admin ? "unpaidSalariesAndExpenses" : "unpaidExpensesOnly");
/** `incomplete`: تعذّر تحميل شهر، فالعدد ليس كاملًا ولا يُكتب. */
export function UnpaidLink({ rows, admin, onOpen, incomplete }: { rows: Payable[]; admin: boolean; onOpen: () => void; incomplete?: boolean }) {
  if (!rows.length && !incomplete) return null;
  return <button type="button" className="follow-up-link" onClick={onOpen}><span>{unpaidTitle(admin)}</span>{incomplete ? <small>{t("loadIncomplete")}</small> : <b className="follow-up-count">{displayNumber(rows.length)}</b>}<ChevronLeft size={16} aria-hidden="true"/></button>;
}
/** صفحته: كل بند باسمه وشهره والباقي عليه، ويُسدَّد من مكانه (P-046). «الكل» تعيد المصروفات بشهرها. */
export function UnpaidExpenses({ rows, admin, onPay, onAll, incomplete, onRetry }: { rows: Payable[]; admin: boolean; onPay: (row: Payable) => void; onAll: () => void; /** سبب تعذّر تحميل شهر: ما وصل يظهر، بلا مجموع. */ incomplete?: string; onRetry?: () => void }) {
  const id = useId();
  return <>
    <div className="tabs late-filter" role="group" aria-label={unpaidTitle(admin)}>
      <button type="button" className="selected" aria-pressed="true">{unpaidTitle(admin)}</button>
      <button type="button" aria-pressed="false" onClick={onAll}>{t("all")}</button>
    </div>
    {incomplete ? <div className="notice warning" role="alert"><p><b>{t("loadIncomplete")}</b> {incomplete}</p><button type="button" className="button outline" onClick={onRetry}>{t("retry")}</button></div>
      : rows.length ? <p className="unpaid-total"><b>{t("unpaidAmount", { amount: displayAmount(rows.reduce((n, x) => n + Math.round(x.remaining * 100), 0) / 100) })}</b></p> : <section className="card"><p>{t("everyExpensePaid")}</p></section>}
    {rows.map((row, n) => <section className="card" key={row.period + ":" + row.expenseId}>
      <div className="spread"><h2 id={`${id}${n}h`}><bdi dir="auto">{row.name}</bdi></h2><b className="expense-month-cost" id={`${id}${n}c`}>{displayAmount(row.remaining)}{t("sar2")}</b></div>
      <p className="muted small"><span id={`${id}${n}m`}>{displayMonthName(row.period)}</span>{row.paid > 0 && <> · {t("paid")}: {displayAmount(row.paid)}{t("sar2")}</>}</p>
      <button type="button" className="button outline" id={`${id}${n}b`} aria-labelledby={["b", "h", "m", "c"].map((x) => `${id}${n}${x}`).join(" ")} onClick={() => onPay(row)}>{t("recordExpensePayment")}</button>
    </section>)}
  </>;
}

const dayMs = 86400000;
const daysLate = (today: string, due: string) =>
  Math.max(0, Math.round((Date.parse(today + "T12:00:00Z") - Date.parse(due + "T12:00:00Z")) / dayMs));
const daysText = (n: number) => countPhrase(n, "day", true);

type Task = { key: string; kind: "overdue" | "today" | "stock" | "requests"; title: string; detail: string; tag: string; tone: "urgent" | "high" | "today" | "stock"; amount?: number; open: () => void };

/** Today's work as one prioritised task list: oldest debts first, then today's dues, stock and requests. */
export function TodayActions({followUp,showTotal=true,stockItems=[],onHorse,onInventory,onRequests}:{
  followUp:OperationalFollowUp;
  stockItems?:TodayStockItem[];
  showTotal?:boolean;
  onHorse:(id:string,ownerId?:string)=>void;
  onInventory:(id:string)=>void;
  onRequests:()=>void;
}) {
  const {collections,pendingRequests,today}=followUp;
  const tasks: Task[] = [
    ...[...collections.overdue].sort((a,b)=>a.oldestDueDate.localeCompare(b.oldestDueDate)).map((row): Task => {
      const late = daysLate(today, row.oldestDueDate);
      return { key: "o" + row.horseId + ":" + (row.ownerId || ""), kind: "overdue", title: `${FINANCE.late} · ${row.horseName}`, detail: t("followupuiText3", {value1: row.ownerName || t("owner"), value2: daysText(late)}),
        tag: late > 30 ? t("urgent") : t("high"), tone: late > 30 ? "urgent" : "high", amount: row.amount, open: () => onHorse(row.horseId, row.ownerId) };
    }),
    ...collections.dueToday.map((row): Task => ({ key: "t" + row.horseId + ":" + (row.ownerId || ""), kind: "today",
      title: `${FINANCE.today} · ${row.horseName}`,
      detail: row.ownerName || t("openAccountStatement"), tag: t("day"), tone: "today", amount: row.amount, open: () => onHorse(row.horseId, row.ownerId) })),
    ...stockItems.map((item): Task => ({ key: "s" + item.id, kind: "stock", title: t("followupuiText2", {value1: item.name}), detail: item.message, tag: t("stock"), tone: "stock", open: () => onInventory(item.id) })),
    ...(pendingRequests.length ? [{ key: "requests", kind: "requests", title: t(requestsTaskKey(pendingRequests)), detail: t("followupuiText1", {value1: displayNumber(pendingRequests.length)}), tag: t("requests"), tone: "stock", open: onRequests } as Task] : []),
  ];
  const collect = followUp.collectionTotals.overdue + followUp.collectionTotals.dueToday;
  return <section className="card follow-up-card today-actions" dir={interfaceDirection} aria-label={t("todaySTasks")}>
    <header className="follow-up-heading"><h2>{t("todaySTasks")}</h2><time dateTime={today}>{displayDate(today)}</time></header>
    {!tasks.length?<p className="follow-up-empty"><CheckCircle2 size={19}/> {t("noTasksDueTodayInTheCurrent")}</p>:<>
      <div className="task-banner">
        <span><b>{displayNumber(tasks.length)}</b> {tasks.length === 1 ? t("taskDueToday") : t("tasksDueToday")}</span>
        {showTotal && <span>{t("outstanding2")} <strong className="task-total">{displayAmount(collect)}</strong> {t("currency")}</span>}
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
  if (!observations.length) return null;
  return <section className="card follow-up-card account-review" dir={interfaceDirection} aria-label={t("reviewAccountData")}>
    <details className="follow-up-collapse"><summary className="follow-up-heading"><h2>{t("dataToReview")}{displayNumber(observations.length)})</h2></summary>
    <p className="follow-up-description">{t("reviewTheseNotesToCompleteTheMonth")}</p>
    <div className="follow-up-rows">{observations.map(item=><button className="follow-up-row review-observation" key={`${item.code}:${item.entity}:${item.id}`} onClick={()=>onObservation(item)}>
      <span><b><bdi dir="auto">{item.entity==="finance" ? systemLabel(item.name) : item.name}</bdi></b><small>{language==="en" && item.reasons ? item.reasons.map(reason=>t("reviewData",{reason:costReason(reason)})).join(", ") : systemLabel(item.message)}</small></span><span className="follow-up-review-tag">{t("forReview")}</span><ChevronLeft size={17}/>
    </button>)}</div>
    </details>
  </section>;
}

export function CashForecast({forecast}:{forecast:OperationalFollowUp["forecast"]}) {
  return <section className="card follow-up-card cash-forecast" dir={interfaceDirection} aria-label={t("cashForecast")}>
    <details className="follow-up-collapse"><summary className="follow-up-heading"><h2>{t("monthEndCashForecast")}{!forecast.complete&&<small className="follow-up-incomplete-summary">{t("incompleteEstimate")}</small>}</h2><strong className={forecast.projectedMovement<0?"value-negative":"value-positive"}>{displayAmount(forecast.projectedMovement)} <small>{t("currency")}</small></strong></summary>
    <p className="follow-up-description">{t("through")} {displayDate(forecast.end)}</p>
    <p className="follow-up-description">{t("assumesCollectionOfOutstandingAmountsAndPayment")}</p>
    <div className={`follow-up-result ${forecast.projectedMovement<0?"negative":"positive"}`}><span>{t("expectedDifferenceBetweenReceiptsAndPayments")}</span><strong>{displayAmount(forecast.projectedMovement)} <small>{t("currency")}</small></strong>{!forecast.complete&&<small>{t("incompleteEstimateSomeDataNeedsReview")}</small>}</div>
    <dl className="follow-up-amounts">
      <div><dt>{TERMS.cashDifference} {t("toDate")}</dt><dd>{displayAmount(forecast.actual.net)} <small>{t("currency")}</small></dd></div>
      <div><dt>{t("addOutstanding")}</dt><dd>{displayAmount(forecast.receivables.total)} <small>{t("currency")}</small></dd></div>
      {forecast.visitorsDue > 0 && <div><dt>{t("addVisitorsDue")}</dt><dd>{displayAmount(forecast.visitorsDue)} <small>{t("currency")}</small></dd></div>}
      <div><dt>{t("subtractUnpaidExpenses")}</dt><dd>{displayAmount(forecast.payables.total)} <small>{t("currency")}</small></dd></div>
    </dl>
    <p className="follow-up-description">{t("basedOnRecordedDuesAndExpensesExcludes")}</p>
    <details className="follow-up-details"><summary>{t("forecastDetails")}</summary>
      <h3>{t("actualReceiptsAndPayments")}</h3>
      <p className="follow-up-description">{t("fromTheStartOf")} {displayMonth(forecast.month)} {t("through")} {displayDate(forecast.through)}.</p>
      <dl className="follow-up-amounts"><div><dt>{TERMS.collectedAmounts}</dt><dd>{displayAmount(forecast.actual.collected)}{t("sar2")}</dd></div><div><dt>{t("recordedPaymentsOut")}</dt><dd>{displayAmount(forecast.actual.paid)}{t("sar2")}</dd></div></dl>
      <h3>{t("ownersOutstandingThroughMonthEnd")}</h3>
      <dl className="follow-up-amounts">
        {forecast.receivables.priorMonthArrears > 0 && <div><dt>{t("overdueFromPreviousMonths")}</dt><dd>{displayAmount(forecast.receivables.priorMonthArrears)}{t("sar2")}</dd></div>}
        {forecast.receivables.overdueThisMonth > 0 && <div><dt>{FINANCE.late} {t("fromTheCurrentMonth")}</dt><dd>{displayAmount(forecast.receivables.overdueThisMonth)}{t("sar2")}</dd></div>}
        <div><dt>{FINANCE.today}</dt><dd>{displayAmount(forecast.receivables.dueToday)}{t("sar2")}</dd></div>
        {/* إسطبلي (العطل 51): مصروف على المالك وقع ولم يحل موعد دفع شهره: سطر «مستحق {الشهر}» كالبطاقة والكشف. */}
        {forecast.receivables.incurred > 0 && <div><dt>{dueInMonthLabel(forecast.month)}</dt><dd>{displayAmount(forecast.receivables.incurred)}{t("sar2")}</dd></div>}
        {forecast.upcomingDates.length > 0 && <div><dt>{FINANCE.next}</dt><dd>{displayUpcoming(forecast.upcomingDates)}</dd></div>}
      </dl>
      <p className="follow-up-description">{t("outstandingAfterPartialPaymentsAndAdvancePayments")}</p>
      <h3>{t("unpaidExpenses")}</h3>
      {forecast.payables.rows.length?<div className="follow-up-payables">{forecast.payables.rows.map(row=><div key={`${row.period}:${row.expenseId}`}><span><b><bdi dir="auto">{row.name}</bdi></b><small>{displayMonth(row.period)}{row.historical?t("previousPeriod"):""}</small></span><strong>{displayAmount(row.remaining)} <small>{t("currency")}</small></strong></div>)}</div>:<p className="follow-up-description">{t("noUnpaidCommitmentsInKnownPeriods")}</p>}
      <p className="follow-up-description">{t("paymentsIncludeEachPaidStockPurchaseOnce")}</p>
    </details></details>
  </section>;
}
