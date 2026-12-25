import { Amount, Currency, Label, Stitch, bigSize } from "./look-sarj";
import { useAllow } from "./member-allow";
import { language, direction as interfaceDirection } from "./i18n";
// إسطبلي (الجولة ٢٥، قرار أمجد د٢): الصافي صفر بالهللة يُكتب «توازن» بلا مبلغ.
import { t } from "./i18n";
import { netState, netWords } from "./net-status";
import { unpricedUseText } from "./unpriced-use-ui";
import {stockAdjustmentLabel,reportCredits,reportTitle} from "./report-data";
import { MonthSelect } from "./month-select";
import { FINANCE } from "./i18n/finance";
import { useMemo, useState, type CSSProperties } from "react";
import type { State } from "./service";
import { monthMovement } from "../functions/src/finance";
import { monthlyOverview } from "../functions/src/monthly-overview";
import { monthReceipts, ownerReceiptSummary } from "../functions/src/receipt-cash";
import { collectionHistory } from "../functions/src/collection-history";
import { incomeStatement, ownerReceivablesToDate } from "../functions/src/home-summary";
import { accountingStart } from "../functions/src/accounting-boundary";
import { businessDay } from "../functions/src/dates";
import { displayAmount as amount, displayUpcoming, displayDate, displayMonth, displayMonthName, displayNumber, countPhrase } from "./format";
import "./home-finance.css";

const today = () => businessDay(new Date().toISOString());
const signed = (n: number) => (n < 0 ? "−" : "") + amount(Math.abs(n));
/** إسطبلي (العطل 87): مبلغ بعلامته داخل سطر عربي: «−71.80» لا «71.80−». */
const Signed = ({ text }: { text: string }) => <bdi dir="ltr">{text}</bdi>;
const paren = (n: number) => "(" + amount(Math.abs(n)) + ")";
/** إسطبلي (الجولة الخامسة، البند 17): فرق الجرد في قائمة الدخل: النقص تكلفة تُخصم بأقواس كبقية التكاليف، والزيادة بعلامة «+». */
export const countDifferenceText = (n: number) => n < 0 ? "+" + amount(-n) : paren(n);
/** إسطبلي (العطل 27): فرق الجرد في سطر قيمة المخزون: النقص ينقص المخزون «−25.00»، والزيادة «+32.50». */
export const countStockText = (n: number) => (n > 0 ? "−" : n < 0 ? "+" : "") + amount(Math.abs(n));
/** اسمه بين التكاليف: الزيادة قيمتها سالبة هناك لأنها تُنقص التكلفة، فيذكرها الاسم. */
const countDifferenceName = (n: number) => t(n < 0 ? "countSurplusLowersCost" : "countDifference");
const percent = (n: number) => displayNumber(n) + "%";

/** Month revenue against every cost of the month (salaries, purchases, other). */
export function MonthResult({ state, month, report=false, onReports, onUnpriced }: { state: State; month: string; report?:boolean; onReports?:()=>void; /** يفتح المخزون على ما صُرف بلا سعر. */ onUnpriced?:()=>void }) {
  const f = useMemo(() => monthlyOverview(state, month), [state, month]);
  const recorded = f.consumption;
  const {cost,visitors,net,revenue}=monthMovement(state,month,f);
  const lines: [string, number][] = [
    [t("boardingFees"), f.expected], [t("services"), f.services], [t("priorMonthsBoarding"), f.priorBoarding || 0], [t("priorMonthsServices"), (f as any).priorServices || 0], [t("ownerBilledExpenses"), f.recoveries], [t("visitors2"),visitors],

    [t("salaries2"), f.salary ?? f.salaryPlan], [t("operations2"), f.other-(f.salary ?? f.salaryPlan)],
  ];
  const max = Math.max(1,...lines.map(([,v])=>Math.abs(v)));
  const title = t("financialActivityFor") + displayMonthName(month);
  return <section className={report ? "hf-card" : "hf-card sj-bare"} aria-label={t("financialActivity")}>
    <h2>{report ? reportTitle(month,today(),state.financialPeriods.some(p=>p.id===month && p.closed)) : onReports ? <button className="text-link" onClick={onReports}>{title}</button> : title}</h2>
    {!report && lines.filter(([,v])=>v !== 0).map(([label,v])=><div className={"movement-line" + (label===t("salaries2") || label===t("operations2") ? " sj-out" : "")} key={label}>
      <span>{label}</span><strong>{amount(v)}<Currency /></strong><progress max={max} value={Math.abs(v)} aria-label={label} />
    </div>)}
    {!recorded ? <p>{t("savedTotalCost")} {amount(f.total)} {t("sarBreakdownUnavailable")}</p> : net===null ? <p className="notice">{unpricedUseText(recorded.unpriced)}{onUnpriced && !!recorded.unpriced?.length && <> <button type="button" className="text-link" onClick={onUnpriced}>{t("setUsedStockPrice")}</button></>}</p> :
      <p className={"sj-net " + netState(net)}><b><span>{t("net")} {netWords(net, () => "").trim()}</span>{netState(net) !== "balanced" && <> <Amount value={Math.abs(net)} /></>}</b></p>}
    {report && reportCredits(f.horses).map(([label,value],i)=><p key={i}>{label} {amount(value)}{t("sar2")}</p>)}
    {report && recorded && <p>{t("revenue")} {amount(revenue)} {t("costs")} {amount(cost)}{t("sar2")}</p>}
    {/* إسطبلي (الجولة ٣٠، ق-1): رسوم أشهر مقفلة يُعترف بها في هذا الشهر سطرًا مستقلًا، داخل «الإيرادات» أعلاه. */}
    {report && Number(f.priorBoarding || 0) > 0 && <p className="prior-boarding-line">{t("priorMonthsBoarding")} {amount(f.priorBoarding)}{t("sar2")}</p>}
    {/* إسطبلي (الجولة ٣١، م٤): وخدمات تلك الأشهر سطر مستقل بجانبه. */}
    {report && Number((f as any).priorServices || 0) > 0 && <p className="prior-boarding-line">{t("priorMonthsServices")} {amount((f as any).priorServices)}{t("sar2")}</p>}
    <details><summary><span><Label text={t("feedAndSupplies")} /></span> <b>{recorded ? <>{amount(recorded.feed+recorded.manual+(recorded.countDifference || 0))}<Currency /></> : t("breakdownUnavailable")}</b></summary>{recorded?.byHorse ? <p>{t("feedForHorses")} {amount(recorded.horseFeed)} {t("horseSupplies")} {amount(recorded.horseSupply)} {t("manualUse2")} {amount(recorded.manual)} · {countDifferenceName(recorded.countDifference)} <Signed text={signed(recorded.countDifference)} /></p>:<p>{t("breakdownUnavailable")}</p>}</details>
    {report && lines.filter(([name])=>name===t("salaries2") || name===t("operations2") || name===t("ownerBilledExpenses")).map(([name,value])=><p key={name}>{name} {amount(value)}{t("sar2")}</p>)}
    <details><summary><span>{t("stockPurchasesThisMonth")}</span> <b>{f.invoicePurchases == null ? t("breakdownUnavailable") : <>{amount(f.invoicePurchases)}<Currency /></>}</b></summary>
    {recorded && f.stockValue!=null && f.invoicePurchases!=null ? <p>{t("opening2")} {f.openingStockValue==null ? t("breakdownUnavailable") : amount(f.openingStockValue)} {t("bought")} {amount(f.invoicePurchases)} {t("used")} {amount(recorded.feed+recorded.manual)} · {t("countDifference")} <Signed text={countStockText(recorded.countDifference || 0)} />{f.stockAdjustments?.map(row=><span key={row.key}> · {stockAdjustmentLabel(row)} <Signed text={signed(row.value)} /></span>)} {t("inStock2")} {amount(f.stockValue)}</p>:<p>{t("breakdownUnavailable")}</p>}</details>
  </section>;
}

/** Everything owners owe up to today (arrears included) and how much of it was collected. */
export function OwnerCollection({ state }: { state: State }) {
  const day = today();
  const r = useMemo(() => ownerReceivablesToDate(state, day), [state, day]);
  const rate = r.rate ?? 0;
  return (
    <section className="hf-card sj-bare" aria-label={t("ownerCollections")}>
      <h2>{t("ownerCollections")}</h2>
      <p className="hf-sub">{t("cumulativeThrough")} <bdi>{displayDate(day)}</bdi>{t("includingOverdueAmounts")}</p>
      <div className="sj-patch"><Stitch /><div className="hf-ring">
        <div className="sj-rate" role="img" aria-label={r.rate === null ? t("collectionRateUnavailable") : t("homefinanceText1", {value1: displayNumber(rate)})}>
          <b className="hf-ring-text" dir="ltr">{r.rate === null ? "—" : percent(rate)}</b>
          <span className="hf-ring-label">{t("collectionRate")}</span>
          <span className="sj-meter"><i style={{ inlineSize: Math.min(100, Math.max(0, rate)) + "%" }} /></span>
        </div>
        <dl>
          <dt>{t("due")}</dt><dd><bdi>{amount(r.due)}</bdi></dd>
          <dt>{FINANCE.settled}</dt><dd className="pos"><bdi>{amount(r.collected)}</bdi></dd>
          {r.credit > 0 && <><dt>{FINANCE.credit}</dt><dd><bdi>{amount(r.credit)}</bdi></dd></>}
          <dt>{t("outstanding2")}</dt><dd className={"sj-sum " + bigSize(amount(r.outstanding)) + (r.outstanding > 0 ? " neg" : "")}><bdi><Amount value={r.outstanding} currency={false} /></bdi></dd>
        </dl>
      </div></div>
      <p className="hf-sub">{t("paymentsIncludeAny")} {language === "en" ? FINANCE.credit.toLowerCase() : FINANCE.credit} {t("appliedToAmountsThatFellDue")}</p>
      <div className="hf-tiles">
        <div><small>{t("overdue")}</small><b className={r.outstanding-r.dueToday > 0 ? "neg" : undefined}>{amount(r.outstanding-r.dueToday)}</b></div>
        <div><small>{t("dueToday")}</small><b>{amount(r.dueToday)}</b></div>
        <div><small>{t("upcomingThroughMonthEnd")}</small><b>{amount(r.upcoming)}</b></div>
        {/* إسطبلي (الجولة ٢٥): الملاك المتأخرون بعرض البطاقة تحت الخانات، لا داخل خانة «متأخر» الضيقة حيث كانت الأسماء تنكسر كلمة كلمة. */}
        {r.lateOwners.length > 0 && <ul className="hf-late" aria-label={t("overdue")}>
          {r.lateOwners.map((o,i)=><li key={i} style={{ "--w": Math.min(100, 100 * o.amount / Math.max(1, r.outstanding - r.dueToday)) + "%" } as CSSProperties}><bdi dir="auto">{o.name}</bdi><bdi className="hf-amt neg">{amount(o.amount)}</bdi></li>)}</ul>}
      </div>
    </section>
  );
}

/** Accrual income statement for a chosen month range (default: this year to date). */
export function IncomeStatement({ state }: { state: State }) {
  const current = today().slice(0, 7);
  const first = accountingStart(state).slice(0, 7) || undefined;
  const [from, setFrom] = useState(first || current.slice(0, 4) + "-01");
  const [to, setTo] = useState(current);
  const s = useMemo(() => {
    try { return incomeStatement(state, from || current, to || current); } catch { return null; }
  }, [state, from, to, current]);
  const months = s?.months || 0;
  return (
    <section className="hf-card" aria-label={t("incomeStatement")}>
      <div className="hf-head"><h2>{t("incomeStatement")}</h2><span>{t("accrualBasis")}</span></div>
      <div className="hf-range">
        <label>{t("fromMonth")}<MonthSelect label={t("fromMonth")} value={from} min={first} max={current} onChange={setFrom} /></label>
        <label>{t("throughMonth")}<MonthSelect label={t("throughMonth")} value={to} min={first} max={current} onChange={setTo} /></label>
      </div>
      {s && (
        <table className="hf-table">
          <tbody>
            <tr><td>{t("ownerDuesAndVisitorPayments")}<small>{countPhrase(months, "month")}</small></td><td><bdi>{amount(s.revenue)}</bdi></td></tr>
            {/* إسطبلي (D-017): «مصروفات على المالك» تكلفة بنفس مبلغ استردادها في الإيراد، مثل التقرير. */}
            {s.recoveries > 0 && <tr><td>{t("ownerBilledExpenses")}</td><td><bdi>{paren(s.recoveries)}</bdi></td></tr>}
            <tr><td>{t("salaries2")}</td><td>{s.salary==null ? t("breakdownUnavailable") : paren(s.salary)}</td></tr>
            <tr><td>{t("operations2")}</td><td>{s.salary==null ? t("breakdownUnavailable") : paren(s.operating-s.salary)}</td></tr>
            <tr><td>{t("usedForHorses")}</td><td><bdi>{paren(s.feed)}</bdi></td></tr>
            <tr><td>{t("manualUse")}</td><td><bdi>{paren(s.manual)}</bdi></td></tr>
            <tr><td>{t("countDifference")}</td><td><bdi>{countDifferenceText(s.countDifference)}</bdi></td></tr>
            <tr className="total"><td>{s.months === 1 ? FINANCE.monthResult : t("netForPeriod")}{!s.incomplete && s.margin !== null && <span className="hf-margin"> {t("margin")} <bdi>{percent(s.margin)}</bdi></span>}</td><td className={s.net < 0 ? "neg" : "pos"}>{s.incomplete ? t("stockUseIncomplete") : <bdi>{signed(s.net)}</bdi>}</td></tr>
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Collections of the last six months, from recorded receipts. */
export function CollectionHistory({ state, ownerId, through }: { state: State; ownerId?: string; through?:string }) {
  const owner = !!ownerId;
  const latest = ownerId ? ownerReceiptSummary(state, ownerId).latest : undefined;
  const months = collectionHistory(state, through || new Date().toISOString(), ownerId);
  const max = Math.max(1, ...months.map((x) => Math.abs(x.v)));
  const hasPayments = !owner || months.some(({ m }) => monthReceipts(state, m, ownerId).owners.length > 0);
  return (
    <section className="card">
      <h2>{owner ? FINANCE.payments : t("paymentsReceivedOverSixMonths")}</h2>
      {owner && <p>{latest ? <>{t("lastPayment")} {amount(latest.amount)} {t("sar")} {displayDate(latest.collectedAt)}</> : t("noPaymentsYet")}</p>}
      {!hasPayments ? <p>{t("noPaymentsRecordedInTheLastSix")}</p> : <>
      <div className="chart">
        {months.map(({ m, v }) => (
          <div key={m}>
            <small>{amount(v)}</small>
            <i style={{ height: Math.max(3, (Math.abs(v) / max) * 100) + "px" }} />
            <span>{m.slice(5)}</span>
          </div>
        ))}
      </div>
      <p className="muted small">{t(owner ? "basedOnStableRecords" : "basedOnAvailablePaymentRecords")}</p></>}
    </section>
  );
}

/** إسطبلي (الجولة ٣٣، V-19): إسطبل بلا خيل (كل الخيل مؤرشفة أو لا خيل) يرى في رئيسيته خطوته الأولى بدل أصفار: «ابدأ بإضافة أول خيل
 *  إلى إسطبلك» وتحتها زر «إضافة خيل» (نموذج إضافة الخيل نفسه). لمالك الإسطبل ونائبه وحدهما (admin)، لا للموظف. */
export function FirstHorseCard({ state, admin, onAdd }: { state: State; admin: boolean; onAdd?: () => void }) {
  if (!admin || !onAdd || state.horses.some((h) => h.status !== "archived")) return null;
  return <section className="card silver-feature first-horse" aria-label={t("addHorse")}>
    <p>{t("startByAddingFirstHorse")}</p>
    <button type="button" className="button" onClick={onAdd}>{t("addHorse")}</button>
  </section>;
}

/** Home finance in the approved order. The income statement is rendered last by the caller. */
export function HomeFinance({ state, month, admin, onReports, stock, onAddHorse, onUnpriced }: { onUnpriced?: () => void; stock:React.ReactNode; state: State; month: string; admin:boolean; onReports:()=>void; /** V-19: يفتح نموذج «إضافة خيل». */ onAddHorse?: () => void }) {
  const can = useAllow();
  return (
    <div className="home-finance" dir={interfaceDirection}>
      <FirstHorseCard state={state} admin={admin} onAdd={onAddHorse}/>
      {can("statementsView") && <OwnerCollection state={state}/>}
      {admin && can("financeReports") && <MonthResult state={state} month={month} onReports={onReports} onUnpriced={onUnpriced}/>}
      {stock}
    </div>
  );
}
