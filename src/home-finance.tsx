import { MonthSelect } from "./month-select";
import { FINANCE } from "../functions/src/finance-terms";
import { useMemo, useState } from "react";
import type { State } from "./service";
import { monthMovement } from "../functions/src/finance";
import { monthlyOverview } from "../functions/src/monthly-overview";
import { ownerReceiptSummary, receiptCash } from "../functions/src/receipt-cash";
import { collectionHistory } from "../functions/src/collection-history";
import { incomeStatement, inventorySufficiency, ownerReceivablesToDate } from "../functions/src/home-summary";
import { accountingStart } from "../functions/src/accounting-boundary";
import { businessDay } from "../functions/src/dates";
import { displayAmount as amount, displayUpcoming, displayDate, displayMonth, displayMonthName, displayNumber } from "./format";
import "./home-finance.css";

const today = () => businessDay(new Date().toISOString());
const signed = (n: number) => (n < 0 ? "−" : "") + amount(Math.abs(n));
const paren = (n: number) => "(" + amount(Math.abs(n)) + ")";
const percent = (n: number) => displayNumber(n) + "%";

/** Month revenue against every cost of the month (salaries, purchases, other). */
export function MonthResult({ state, month, report=false, onReports }: { state: State; month: string; report?:boolean; onReports?:()=>void }) {
  const f = useMemo(() => monthlyOverview(state, month, today()), [state, month]);
  const recorded = f.consumption;
  const {cost,visitors,net,revenue}=monthMovement(state,month,f);
  const lines: [string, number][] = [
    ["الإيواء", f.expected], ["الخدمات", f.services], ["المسترد من الملاك", f.recoveries], ["دفعات الزوار",visitors],
    ["العلف المستهلك", recorded?.feed ?? 0], ["الصرف اليدوي من المخزون", recorded?.manual ?? 0],
    ["الرواتب", f.salaryPlan], ["المصروفات الأخرى", f.otherPlan],
  ];
  const max = Math.max(1,...lines.map(([,v])=>Math.abs(v)));
  const title = "الحركة المالية لشهر " + displayMonthName(month);
  return <section className="hf-card" aria-label="الحركة المالية">
    <h2>{report ? "صافي الشهر" : onReports ? <button className="text-link" onClick={onReports}>{title}</button> : title}</h2>
    {!report && lines.filter(([,v])=>v !== 0).map(([label,v])=><div className="movement-line" key={label}>
      <span>{label}</span><strong>{amount(v)} ر.س</strong><progress max={max} value={Math.abs(v)} aria-label={label} />
    </div>)}
    {net===null ? <p className="notice">قيمة الصرف غير مكتملة لهذا الشهر.</p> :
      <p><b>الصافي · {net < 0 ? "عجز" : "فائض"} {amount(Math.abs(net))} ر.س</b></p>}
    {report && <p>الإيرادات {amount(revenue)} · التكاليف {amount(cost)} ر.س</p>}
    <p className="hf-sub">يُحتسب المخزون عند صرفه. مشتريات الشهر المسجلة والمخططة {amount(f.purchases)} ر.س.</p>
  </section>;
}

/** Everything owners owe up to today (arrears included) and how much of it was collected. */
export function OwnerCollection({ state }: { state: State }) {
  const day = today();
  const r = useMemo(() => ownerReceivablesToDate(state, day), [state, day]);
  const rate = r.rate ?? 0, circle = 2 * Math.PI * 50;
  return (
    <section className="hf-card" aria-label="تحصيل مستحقات الملاك">
      <h2>تحصيل مستحقات الملاك</h2>
      <p className="hf-sub">تراكمي حتى <bdi>{displayDate(day)}</bdi>، شامل المتأخرات</p>
      <div className="hf-ring">
        <svg viewBox="0 0 124 124" role="img" aria-label={r.rate === null ? "نسبة التحصيل غير متاحة" : `نسبة التحصيل ${displayNumber(rate)} بالمئة`}>
          <circle cx="62" cy="62" r="50" className="hf-ring-track" />
          <circle cx="62" cy="62" r="50" className="hf-ring-value" strokeDasharray={`${(Math.min(100, rate) / 100) * circle} ${circle}`} transform="rotate(-90 62 62)" />
          <text x="62" y="62" textAnchor="middle" className="hf-ring-text">{r.rate === null ? "—" : percent(rate)}</text>
          <text x="62" y="80" textAnchor="middle" className="hf-ring-label">نسبة التحصيل</text>
        </svg>
        <dl>
          <dt>استحق</dt><dd><bdi>{amount(r.due)}</bdi></dd>
          <dt>{FINANCE.settled}</dt><dd className="pos"><bdi>{amount(r.collected)}</bdi></dd>
          <dt>الباقي على الملاك</dt><dd className={r.outstanding > 0 ? "neg" : ""}><bdi>{amount(r.outstanding)}</bdi></dd>
        </dl>
      </div>
      <p className="hf-sub">يشمل السداد أي {FINANCE.credit} غطّى استحقاقًا حلّ موعده.</p>
      <div className="hf-tiles">
        <div><small>متأخر</small><b>{amount(r.outstanding-r.dueToday)}</b>
          {r.lateOwners.map((o,i)=><span key={i}>{o.name} · {amount(o.amount)}</span>)}</div>
        <div><small>مستحق اليوم</small><b>{amount(r.dueToday)}</b></div>
        <div><small>القادم حتى نهاية الشهر</small><b>{amount(r.upcoming)}</b></div>
      </div>
    </section>
  );
}

/** Each stocked item: available against one full inventory cycle. */
export function InventorySufficiency({ state, onItem }: { state: State; onItem: (id: string) => void }) {
  const day = today();
  const inv = useMemo(() => inventorySufficiency(state, day), [state, day]);
  if (!inv.items.length) return null;
  const short = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7);
  return (
    <section className="hf-card" aria-label="قائمة كفاية المخزون">
      <div className="hf-head"><h2>قائمة كفاية المخزون</h2><span>الشهر <bdi>{short(inv.cycle.start)} – {short(inv.cycle.end)}</bdi></span></div>
      {[...new Set(inv.items.map(x => x.unit))].map(unit => <table className="hf-table" key={unit}>
        <thead><tr><th>الصنف</th><th>المتوفر ({unit})</th><th>احتياج الشهر كامل ({unit})</th><th>التغطية</th></tr></thead>
        <tbody>
          {inv.items.filter(x => x.unit === unit).map((x) => (
            <tr key={x.id} onClick={() => onItem(x.id)}>
              <td>{x.name}</td>
              <td><bdi>{displayNumber(x.available)}</bdi></td>
              <td><bdi>{displayNumber(x.need)}</bdi></td>
              <td><span className={`hf-cov ${(x.coverage ?? 0) >= 100 ? "ok" : "low"}`}><bdi>{x.coverage === null ? "—" : percent(x.coverage)}</bdi></span></td>
            </tr>
          ))}
        </tbody>
      </table>)}
    </section>
  );
}

/** Accrual income statement for a chosen month range (default: this year to date). */
export function IncomeStatement({ state }: { state: State }) {
  const current = today().slice(0, 7);
  const first = accountingStart(state).slice(0, 7) || undefined;
  const [from, setFrom] = useState(current.slice(0, 4) + "-01");
  const [to, setTo] = useState(current);
  const s = useMemo(() => {
    try { return incomeStatement(state, from || current, to || current); } catch { return null; }
  }, [state, from, to, current]);
  const months = s?.months || 0;
  return (
    <section className="hf-card" aria-label="قائمة الدخل">
      <div className="hf-head"><h2>قائمة الدخل</h2><span>على أساس الاستحقاق</span></div>
      <div className="hf-range">
        <label>من شهر<MonthSelect label="من شهر" value={from} min={first} max={current} onChange={setFrom} /></label>
        <label>إلى شهر<MonthSelect label="إلى شهر" value={to} min={first} max={current} onChange={setTo} /></label>
      </div>
      {s && (
        <table className="hf-table">
          <tbody>
            <tr><td>استحقاقات الملاك ودفعات الزوار<small>{displayNumber(months)} {months === 1 ? "شهر" : months <= 10 ? "أشهر" : "شهراً"}</small></td><td><bdi>{amount(s.revenue)}</bdi></td></tr>
            <tr><td>مصروفات تشغيلية<small>رواتب ومصروفات أخرى</small></td><td><bdi>{paren(s.operating)}</bdi></td></tr>
            <tr><td>العلف المستهلك</td><td><bdi>{paren(s.feed)}</bdi></td></tr>
            <tr><td>الصرف اليدوي من المخزون</td><td><bdi>{paren(s.manual)}</bdi></td></tr>
            <tr className="total"><td>{s.months === 1 ? FINANCE.monthResult : "نتيجة الفترة"}{!s.incomplete && s.margin !== null && <span className="hf-margin"> · هامش <bdi>{percent(s.margin)}</bdi></span>}</td><td className={s.net < 0 ? "neg" : "pos"}>{s.incomplete ? "الصرف غير مكتمل" : <bdi>{signed(s.net)}</bdi>}</td></tr>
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
  const hasPayments = !owner || receiptCash(state).some(r => r.ownerId===ownerId && months.some(m => m.m === businessDay(r.collectedAt).slice(0,7)));
  return (
    <section className="card">
      <h2>{owner ? FINANCE.payments : "التحصيل خلال ٦ أشهر"}</h2>
      {owner && <p>{latest ? <>آخر دفعة {amount(latest.amount)} ر.س · {displayDate(latest.collectedAt)}</> : "لا توجد دفعات بعد"}</p>}
      {!hasPayments ? <p>ما سجلت دفعات في آخر ٦ أشهر</p> : <>
      <div className="chart">
        {months.map(({ m, v }) => (
          <div key={m}>
            <small>{amount(v)}</small>
            <i style={{ height: Math.max(3, (Math.abs(v) / max) * 100) + "px" }} />
            <span>{m.slice(5)}</span>
          </div>
        ))}
      </div>
      <p className="muted small">من سجلات التحصيل الفعلية المتاحة.</p></>}
    </section>
  );
}

/** Home finance in the approved order. The income statement is rendered last by the caller. */
export function HomeFinance({ state, month, admin, onReports, stock }: { stock:React.ReactNode; state: State; month: string; admin:boolean; onReports:()=>void }) {
  return (
    <div className="home-finance" dir="rtl">
      <OwnerCollection state={state}/>
      {admin && <MonthResult state={state} month={month} onReports={onReports}/>}
      {stock}
    </div>
  );
}
