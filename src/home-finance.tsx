import { useMemo, useState } from "react";
import type { State } from "./service";
import { monthlyOverview } from "../functions/src/monthly-overview";
import { financialSummary } from "../functions/src/finance";
import { incomeStatement, inventorySufficiency, ownerReceivablesToDate } from "../functions/src/home-summary";
import { accountingStart } from "../functions/src/accounting-boundary";
import { businessDay } from "../functions/src/dates";
import { displayAmount as amount, displayDate, displayMonth, displayNumber } from "./format";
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
      <p className={`hf-hero-net ${net < 0 ? "neg" : "pos"}`}><bdi>{signed(net)}</bdi><small>ر.س صافي الشهر</small></p>
      <div className="hf-pair">
        <div><small>الإيرادات</small><b><bdi>{amount(f.revenue)}</bdi></b></div>
        <div><small>التكاليف</small><b><bdi>{amount(f.cost)}</bdi></b></div>
      </div>
      <dl>
        <dt>الرواتب</dt><dd><bdi>{amount(f.salaryPlan)}</bdi></dd>
        <dt>مشتريات المخزون</dt><dd><bdi>{amount(f.purchases)}</bdi></dd>
        <dt>مصروفات أخرى</dt><dd><bdi>{amount(f.otherPlan)}</bdi></dd>
      </dl>
      {f.currentUnpaid > 0 && <p className="hf-hero-note"><span>منها تكاليف غير مسددة</span><b><bdi>{amount(f.currentUnpaid)}</bdi></b></p>}
      {f.oldUnpaid > 0 && <p className="hf-hero-note late"><span>التزامات متأخرة من أشهر سابقة</span><b><bdi>{amount(f.oldUnpaid)}</bdi></b></p>}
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
        <svg viewBox="0 0 124 124" role="img" aria-label={`نسبة التحصيل ${displayNumber(rate)} بالمئة`}>
          <circle cx="62" cy="62" r="50" className="hf-ring-track" />
          <circle cx="62" cy="62" r="50" className="hf-ring-value" strokeDasharray={`${(Math.min(100, rate) / 100) * circle} ${circle}`} transform="rotate(-90 62 62)" />
          <text x="62" y="62" textAnchor="middle" className="hf-ring-text">{r.rate === null ? "—" : percent(rate)}</text>
          <text x="62" y="80" textAnchor="middle" className="hf-ring-label">نسبة التحصيل</text>
        </svg>
        <dl>
          <dt>إجمالي المستحقات</dt><dd><bdi>{amount(r.due)}</bdi></dd>
          <dt>المحصّل</dt><dd className="pos"><bdi>{amount(r.collected)}</bdi></dd>
          <dt>الرصيد القائم</dt><dd className={r.outstanding > 0 ? "neg" : ""}><bdi>{amount(r.outstanding)}</bdi></dd>
        </dl>
      </div>
      <div className="hf-tiles">
        <div><small>متأخرات من أشهر سابقة</small><b className={r.priorArrears > 0 ? "neg" : ""}><bdi>{amount(r.priorArrears)}</bdi></b></div>
        <div><small>تحصيل متأخرات هذا الشهر</small><b><bdi>{amount(collectedArrears)}</bdi></b></div>
        <div><small>لم يستحق بعد (حتى نهاية الشهر)</small><b><bdi>{amount(r.upcoming)}</bdi></b></div>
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
      <table className="hf-table">
        <thead><tr><th>الصنف</th><th>المتوفر</th><th>الاحتياج</th><th>التغطية</th></tr></thead>
        <tbody>
          {inv.items.map((x) => (
            <tr key={x.id} onClick={() => onItem(x.id)}>
              <td>{x.name}<small>{x.unit}</small></td>
              <td><bdi>{displayNumber(x.available)}</bdi></td>
              <td><bdi>{displayNumber(x.need)}</bdi></td>
              <td><span className={`hf-cov ${(x.coverage ?? 0) >= 100 ? "ok" : "low"}`}><bdi>{x.coverage === null ? "—" : percent(x.coverage)}</bdi></span></td>
            </tr>
          ))}
        </tbody>
      </table>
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
        <label>من شهر<input type="month" value={from} min={first} max={current} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>إلى شهر<input type="month" value={to} min={first} max={current} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      {s && (
        <table className="hf-table">
          <tbody>
            <tr><td>إيرادات مستحقة على الملاك<small>{displayNumber(months)} {months === 1 ? "شهر" : months <= 10 ? "أشهر" : "شهراً"}</small></td><td><bdi>{amount(s.revenue)}</bdi></td></tr>
            <tr><td>مصروفات تشغيلية<small>رواتب ومصروفات أخرى</small></td><td><bdi>{paren(s.operating)}</bdi></td></tr>
            <tr><td>مشتريات المخزون</td><td><bdi>{paren(s.purchases)}</bdi></td></tr>
            <tr className="total"><td>صافي الربح{s.margin !== null && <span className="hf-margin"> · هامش <bdi>{percent(s.margin)}</bdi></span>}</td><td className={s.net < 0 ? "neg" : "pos"}><bdi>{signed(s.net)}</bdi></td></tr>
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Collections of the last six months, from recorded receipts. */
export function CollectionHistory({ state }: { state: State }) {
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - (5 - i));
    const m = d.toISOString().slice(0, 7);
    return { m, v: financialSummary(state, m).collected };
  });
  const max = Math.max(1, ...months.map((x) => x.v));
  return (
    <section className="card">
      <h2>التحصيل خلال ٦ أشهر</h2>
      <div className="chart">
        {months.map(({ m, v }) => (
          <div key={m}>
            <small>{amount(v)}</small>
            <i style={{ height: Math.max(3, (v / max) * 100) + "px" }} />
            <span>{m.slice(5)}</span>
          </div>
        ))}
      </div>
      <p className="muted small">من سجلات التحصيل الفعلية المتاحة.</p>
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
