import { MonthSelect } from "./month-select";
import { FINANCE } from "../functions/src/finance-terms";
import { useMemo, useState } from "react";
import type { State } from "./service";
import { monthlyOverview } from "../functions/src/monthly-overview";
import { receiptCash } from "../functions/src/receipt-cash";
import { collectionHistory } from "../functions/src/collection-history";
import { incomeStatement, inventorySufficiency, ownerReceivablesToDate } from "../functions/src/home-summary";
import { accountingStart } from "../functions/src/accounting-boundary";
import { businessDay } from "../functions/src/dates";
import { displayAmount as amount, displayUpcoming, displayDate, displayMonth, displayNumber } from "./format";
import "./home-finance.css";

const today = () => businessDay(new Date().toISOString());
const signed = (n: number) => (n < 0 ? "−" : "") + amount(Math.abs(n));
const paren = (n: number) => "(" + amount(Math.abs(n)) + ")";
const percent = (n: number) => displayNumber(n) + "%";

/** Month revenue against every cost of the month (salaries, purchases, other). */
export function MonthResult({ state, month }: { state: State; month: string }) {
  const f = useMemo(() => monthlyOverview(state, month, today()), [state, month]);
  const net = f.revenue - f.cost;
  return (
    <section className="hf-hero" aria-label="إيرادات وتكاليف الشهر">
      <h2>إيرادات وتكاليف الشهر</h2>
      <p className="hf-sub">{displayMonth(month)} · على أساس الاستحقاق</p>
      <p className={`hf-hero-net ${net < 0 ? "neg" : "pos"}`}><bdi>{signed(net)}</bdi><small>ر.س · {FINANCE.monthResult}</small></p>
      <p className="hf-sub">{FINANCE.purchaseNote}</p>
      <div className="hf-pair">
        <div><small>الإيرادات</small><b><bdi>{amount(f.revenue)}</bdi></b></div>
        <div><small>التكاليف</small><b><bdi>{amount(f.cost)}</bdi></b></div>
      </div>
      <dl>
        <dt>الرواتب</dt><dd><bdi>{amount(f.salaryPlan)}</bdi></dd>
        <dt>مشتريات المخزون</dt><dd><bdi>{amount(f.purchases)}</bdi></dd>
        <dt>مصروفات أخرى</dt><dd><bdi>{amount(f.otherPlan)}</bdi></dd>
      </dl>
      {f.currentUnpaid > 0 && <p className="hf-hero-note"><span>{FINANCE.currentCosts}</span><b><bdi>{amount(f.currentUnpaid)}</bdi></b></p>}
      {f.oldUnpaid > 0 && <p className="hf-hero-note late"><span>{FINANCE.priorCosts}</span><b><bdi>{amount(f.oldUnpaid)}</bdi></b></p>}
    </section>
  );
}

/** Everything owners owe up to today (arrears included) and how much of it was collected. */
export function OwnerCollection({ state, collectedArrears }: { state: State; collectedArrears: number }) {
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
          <dt>{FINANCE.due}</dt><dd><bdi>{amount(r.due)}</bdi></dd>
          <dt>{FINANCE.settled}</dt><dd className="pos"><bdi>{amount(r.collected)}</bdi></dd>
          <dt>{FINANCE.remaining}</dt><dd className={r.outstanding > 0 ? "neg" : ""}><bdi>{amount(r.outstanding)}</bdi></dd>
        </dl>
      </div>
      <p className="hf-sub">يشمل السداد أي {FINANCE.credit} غطّى استحقاقًا حلّ موعده.</p>
      <div className="hf-tiles">
        {r.priorArrears > 0 && <div><small>متأخرات من أشهر سابقة</small><b className="neg"><bdi>{amount(r.priorArrears)}</bdi></b></div>}
        <div><small>تحصيل متأخرات هذا الشهر</small><b><bdi>{amount(collectedArrears)}</bdi></b></div>
        {r.upcomingDates.length > 0 && <div><small>{FINANCE.next} (ضمن الكشف)</small><b>{displayUpcoming(r.upcomingDates)}</b></div>}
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
            <tr><td>إيرادات مستحقة على الملاك<small>{displayNumber(months)} {months === 1 ? "شهر" : months <= 10 ? "أشهر" : "شهراً"}</small></td><td><bdi>{amount(s.revenue)}</bdi></td></tr>
            <tr><td>مصروفات تشغيلية<small>رواتب ومصروفات أخرى</small></td><td><bdi>{paren(s.operating)}</bdi></td></tr>
            <tr><td>مشتريات المخزون</td><td><bdi>{paren(s.purchases)}</bdi></td></tr>
            <tr className="total"><td>{s.months === 1 ? FINANCE.monthResult : "نتيجة الفترة"}{s.margin !== null && <span className="hf-margin"> · هامش <bdi>{percent(s.margin)}</bdi></span>}</td><td className={s.net < 0 ? "neg" : "pos"}><bdi>{signed(s.net)}</bdi></td></tr>
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Collections of the last six months, from recorded receipts. */
export function CollectionHistory({ state, owner = false }: { state: State; owner?: boolean }) {
  const months = collectionHistory(state, new Date().toISOString());
  const max = Math.max(1, ...months.map((x) => Math.abs(x.v)));
  const hasPayments = !owner || receiptCash(state).some(r => months.some(m => m.m === businessDay(r.collectedAt).slice(0,7)));
  return (
    <section className="card">
      <h2>{owner ? FINANCE.payments : "التحصيل خلال ٦ أشهر"}</h2>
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
export function HomeFinance({ state, month, onInventory }: { state: State; month: string; onInventory: (id: string) => void }) {
  const f = useMemo(() => monthlyOverview(state, today().slice(0, 7), today()), [state]);
  return (
    <div className="home-finance" dir="rtl">
      <MonthResult state={state} month={month} />
      <OwnerCollection state={state} collectedArrears={f.collectedArrears} />
      <InventorySufficiency state={state} onItem={onInventory} />
    </div>
  );
}
