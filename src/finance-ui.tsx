import { upcomingDues } from "../functions/src/upcoming-dues";
import { FINANCE } from "../functions/src/finance-terms";
import { TERMS } from "./terms";
import { useEffect, useState } from "react";
import {
  ArrowUpLeft,
  TrendingDown,
  TrendingUp,
  Wallet,
  Receipt,
  AlertCircle,
} from "lucide-react";
import type { Row, State } from "./service";
import { financialSummary, horseFinance, monthEnd } from "../functions/src/finance";
import { horseAccount } from "../functions/src/accounts";
import { businessDay } from "../functions/src/dates";
import { money } from "../functions/src/domain";
const today = () => businessDay(new Date().toISOString());
import {
  displayAmount, displayUpcoming,
  displayMonth,
  displayNumber,
  displayPrice,
  displayQuantity,
} from "./format";

export const amount = displayAmount;
export function FeedCostDetails({item}:{item:any}) {
  if(item.frequency==='recorded') return <span>{item.name}: {displayQuantity(item.quantity)} {item.unit} = {amount(item.amount)} ر.س
    {item.batchPortions?.map((p:any,i:number)=><span key={i}> · {displayQuantity(p.quantity)} {item.purchaseUnit||'وحدة شراء'} من دفعتها: {p.unvalued?'غير مسعّر':`${amount(p.valueCents/100)} ر.س`}</span>)}</span>;
  return <span>{item.name}: {displayQuantity(item.quantity)} {item.unit}{item.frequency==='monthly'?'/مرة':'/يوم'} × {displayPrice(item.rate)} × {displayNumber(item.count)} {item.frequency==='monthly'?'مرات بالشهر':'يومًا'} = {amount(item.amount)} ر.س</span>;
}
export function HorsePhoto({
  horse,
  large = false,
}: {
  horse: Row;
  large?: boolean;
}) {
  const source =
    typeof horse.photoURL === "string"
      ? horse.photoURL
      : horse.imageUrl || horse.imageURL || "";
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [source]);
  const safe = /^(https:\/\/|data:image\/(jpeg|png|webp);base64,)/.test(source);
  return (
    <div className={`horse-photo ${large ? "large" : ""}`}>
      {safe && !failed ? (
        <img
          src={source}
          alt={`صورة ${horse.name}`}
          onError={() => setFailed(true)}
        />
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          aria-label="صورة الخيل غير مضافة"
        >
          <path d="m6 21 1-7-3-3 5-7 4 2 4-2 3 6-6 3-1 8M9 4l1-3 3 5M7 14l7-1" />
        </svg>
      )}
    </div>
  );
}
/** Cost warnings in one short line. The open month is never "fully recorded"
 * before it ends, so that notice is kept for closed months only. */
export function costWarnings(missing: string[], month: string) {
  const current = month >= today().slice(0, 7);
  const names = (prefixes: string[]) => [...new Set(missing
    .filter((m) => prefixes.some((p) => m.startsWith(p)))
    .map((m) => m.slice(m.indexOf(":") + 1).trim()))];
  const unpriced = names(["تكلفة دفعة غير مكتملة", "سعر تغذية سابق غير مسجل"]);
  const inactive = names(["خصم التغذية غير مفعل"]);
  const partial = current ? [] : names(["التغذية المسجلة لا تغطي كامل الفترة"]);
  const known = ["تكلفة دفعة غير مكتملة", "سعر تغذية سابق غير مسجل", "خصم التغذية غير مفعل", "التغذية المسجلة لا تغطي كامل الفترة"];
  const other = missing.filter((m) => !known.some((p) => m.startsWith(p)));
  return { unpriced, inactive, partial, other,
    any: unpriced.length + inactive.length + partial.length + other.length > 0 };
}
/** Recorded feeding grouped by item: one row per item, no formulas. */
function feedRows(items: any[]) {
  const rows = new Map<string, { name: string; unit: string; quantity: number; amount: number; unpriced: number; lastPrice: boolean; plan: boolean }>();
  for (const item of items) {
    const key = item.name;
    const row = rows.get(key) || { name: item.name, unit: item.unit, quantity: 0, amount: 0, unpriced: 0, lastPrice: false, plan: false };
    const count = item.frequency === "recorded" ? 1 : Number(item.count || 0);
    row.quantity += Number(item.quantity || 0) * count;
    row.amount = money(row.amount + Number(item.amount || 0));
    row.unpriced += Number(item.uncostedQuantity || 0);
    row.lastPrice ||= !!item.batchPortions?.some((p: any) => p.lastPrice);
    row.plan ||= item.frequency !== "recorded";
    rows.set(key, row);
  }
  return [...rows.values()];
}
export function HorseFinancialPanel({
  state,
  horse,
  month,
  staff,
  figures,
  onOpenInventory,
}: {
  state: State;
  horse: Row;
  month: string;
  staff: boolean;
  figures?: ReturnType<typeof horseFinance>;
  onOpenInventory?: (itemName: string) => void;
}) {
  const f = figures || horseFinance(state, horse, month);
  const end = monthEnd(month), day = [today(), end].sort()[0];
  const basis = state.financialPeriods.find(p => p.closed && p.id === month)?.basis;
  const reportState = basis ? { ...state, ...basis } : state;
  const items = f.privateHorse ? [] : horseAccount(reportState, horse, day, end).items;
  const future = upcomingDues(items, day);
  const late = money(items
    .filter((x) => x.remaining > 0 && x.dueDate < day).reduce((n, x) => n + x.remaining, 0));
  const [open, setOpen] = useState(false);
  const [how, setHow] = useState(false);
  if (!staff)
    return (
      <section className="horse-finance">
        <div className="section-heading compact">
          <h2>حساب {horse.name}</h2>
          <span className="pill">{displayMonth(month)}</span>
        </div>
        <div className="finance-mini-grid">
          {!f.privateHorse && (
            <div>
              <span>{FINANCE.horseDue}</span>
              <b>{amount(f.revenue)} <small>ر.س</small></b>
            </div>
          )}
          {!f.privateHorse && (
            <div>
              <span>التحصيل خلال الشهر</span>
              <b>{amount(f.cash)} <small>ر.س</small></b>
            </div>
          )}
          {!f.privateHorse && (
            <div className="hc-collect">
              <span>{FINANCE.horseBalance} · نهاية الشهر</span>
              <b data-figure="balance" className={late > 0 ? "value-negative" : f.outstanding > 0 ? "" : "value-positive"}>
                {amount(f.outstanding)} <small>ر.س</small>
              </b>
              {f.outstanding > 0 && (
                <small className={late > 0 ? "value-negative" : "muted"}>
                  {late > 0 ? `${FINANCE.late} ${amount(late)} ر.س` : future.length ? FINANCE.next + " " + displayUpcoming(future) : FINANCE.today}
                </small>
              )}
            </div>
          )}
        </div>
      </section>
    );
  const cost = {foodItems: f.foodItems || [], expenseItems: f.expenseItems || []};
  const warn = costWarnings(f.missing || [], month);
  const food = feedRows(cost.foodItems || []);
  const result = f.privateHorse ? f.total : f.margin;
  return (
    <section className="horse-finance horse-card-finance">
      <div className="hc-head">
        <h2>حساب {displayMonth(month)}</h2>
        <span>للإدارة فقط</span>
      </div>
      <div className={`hc-tiles ${f.privateHorse ? "single" : ""}`}>
        {!f.privateHorse && (
          <div className="hc-tile" data-figure="revenue">
            <small>{FINANCE.horseDue}</small>
            <b>{amount(f.revenue)}</b>
          </div>
        )}
        <div className={`hc-tile ${f.privateHorse ? "hc-result" : ""}`} data-figure="cost">
          <small>{f.privateHorse ? FINANCE.care + " (ملك الإسطبل)" : FINANCE.care}</small>
          <b>{amount(f.total)}</b>
        </div>
        {!f.privateHorse && (
          <div className={`hc-tile hc-result ${result < 0 ? "negative" : ""}`} data-figure="result">
            <small>{FINANCE.result}</small>
            <b>{amount(result)}</b>
          </div>
        )}
      </div>
      {warn.any && (
        <div className="hc-warn" role="note">
          <div>
            <b>{warn.unpriced.length ? "أسعار بعض أصناف العلف غير مسجلة" : "التكلفة غير مكتملة"}</b>
            <span>
              {[
                warn.unpriced.length ? `بدون سعر: ${warn.unpriced.join("، ")}` : "",
                warn.inactive.length ? `الخصم التلقائي غير مفعّل: ${warn.inactive.join("، ")}` : "",
                warn.partial.length ? `تغذية غير مسجلة لكامل الشهر: ${warn.partial.join("، ")}` : "",
                ...warn.other,
              ].filter(Boolean).join(" · ")}
              . قد تكون التكلفة أعلى من المعروض.
            </span>
          </div>
          {onOpenInventory && (warn.unpriced[0] || warn.inactive[0]) && (
            <button type="button" className="button small" onClick={() => onOpenInventory(warn.unpriced[0] || warn.inactive[0])}>
              فتح الصنف في المخزون
            </button>
          )}
        </div>
      )}
      <button type="button" className="hc-more" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "إخفاء التفاصيل" : "عرض التفاصيل"}
      </button>
      {open && (
        <div className="hc-details">
          {!f.privateHorse && <p className="hc-collect">التحصيل خلال الشهر {amount(f.cash)} ر.س · {FINANCE.horseBalance} <b data-figure="balance">{amount(f.outstanding)}</b> ر.س{late > 0 && <> · {FINANCE.late} {amount(late)} ر.س</>}</p>}
          {!f.privateHorse && (
            <>
              <h3>الإيواء والخدمات</h3>
              <table><tbody>
                <tr><td>الإيواء</td><td>{amount(f.expected)}</td></tr>
                {Number((f as any).serviceExpected || 0) > 0 && <tr><td>الخدمات</td><td>{amount((f as any).serviceExpected)}</td></tr>}
                {f.recoveredExpected > 0 && <tr><td>مصروفات أخرى على المالك</td><td>{amount(f.recoveredExpected)}</td></tr>}
              </tbody></table>
            </>
          )}
          <h3>التغذية</h3>
          <table><tbody>
            {food.map((r) => (
              <tr key={r.name}>
                <td>
                  {r.name}
                  <small>
                    {displayQuantity(money(r.quantity))} {r.unit}
                    {r.plan ? " · تقدير من خطة التغذية" : ""}
                    {r.lastPrice ? " · جزء منه بآخر سعر شراء" : ""}
                  </small>
                </td>
                <td className={r.unpriced > 0 && !r.amount ? "value-negative" : ""}>
                  {r.unpriced > 0 && !r.amount ? "بدون سعر" : amount(r.amount)}
                  {r.unpriced > 0 && r.amount > 0 && <small className="value-negative">جزء بدون سعر</small>}
                </td>
              </tr>
            ))}
            {!food.length && <tr><td>لا توجد تغذية مسجلة لهذا الشهر</td><td>{amount(0)}</td></tr>}
            <tr className="total" data-figure="food"><td>مجموع التغذية</td><td>{amount(f.food)}</td></tr>
          </tbody></table>
          <h3>المصروفات</h3>
          <table><tbody>
            {cost.expenseItems.map((e, i) => (
              <tr key={i}>
                <td>{e.name}<small>حصة الخيل من {amount(e.monthlyTotal)} ر.س</small></td>
                <td>{amount(e.amount)}</td>
              </tr>
            ))}
            {!cost.expenseItems.length && <tr><td>لا توجد مصروفات على الخيل</td><td>{amount(0)}</td></tr>}
          </tbody></table>
          {!f.privateHorse && (
            <>
              <h3>{FINANCE.horseBalance}</h3>
              <table><tbody>
                <tr><td>الإيواء</td><td>{amount(f.boardingOutstanding)}</td></tr>
                <tr><td>خدمات ومصروفات أخرى</td><td>{amount(f.extrasOutstanding)}</td></tr>
              </tbody></table>
            </>
          )}
          <button type="button" className="hc-how" onClick={() => setHow(!how)}>كيف تُحسب التكلفة؟</button>
          {how && (
            <p className="small muted">
              التغذية تُحسب من الكمية المسجلة للخيل وأيام إقامته، بسعر دفعة الشراء التي صُرف منها العلف، وإذا نفد المخزون فبآخر سعر شراء.
              المصروفات المشتركة تُوزَّع على الخيول الموجودة. الشهر المغلق يحتفظ بأرقامه.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
export function FinancialDashboard({
  state,
  month,
  onGo,
  onHorse,
  onSave,
  admin,
}: {
  state: State;
  month: string;
  onGo: (page: string) => void;
  onHorse: (h: Row) => void;
  onSave: () => void;
  admin: boolean;
}) {
  const live = financialSummary(state, month);
  const closed = state.financialPeriods.find((p) => p.id === month && p.closed);
  const tracking = state.financialPeriods.length > 0;
  const saved = state.financialReports.find((r) => r.id === month);
  const [showSaved, setShowSaved] = useState(false);
  useEffect(() => setShowSaved(false), [month]);
  const f = showSaved && saved ? (saved.summary as typeof live) : live;
  return (
    <>
      <section className="finance-headline">
        <p className="eyebrow">وضع الإسطبل · {displayMonth(month)}</p>
        {closed ? (
          <p className="notice">
            شهر مغلق تلقائيًا · الأسعار والكميات والحسابات محفوظة كما كانت عند
            الإغلاق.
          </p>
        ) : (
          <p className="small muted">
            {tracking &&
            month < state.financialPeriods.map((p) => p.id).sort()[0]
              ? "فترة قديمة قبل بدء الحفظ التلقائي؛ الأرقام تقدير بالبيانات المتاحة."
              : "الشهر الجاري مفتوح؛ يحفظ تلقائيًا عند بدء الشهر التالي قبل أي تعديل."}
          </p>
        )}
        <h2>{TERMS.cashDifference}</h2>
        <div
          className={`headline-amount ${f.cashBalance < 0 ? "value-negative" : "value-positive"}`}
        >
          {f.cashBalance < 0 ? <TrendingDown /> : <TrendingUp />}
          <strong>{amount(f.cashBalance)}</strong>
          <span>ر.س</span>
        </div>
        <p>
          حصلت {amount(f.collected)} − دفعت {amount(f.paid)} ر.س
        </p>
        <p className="small muted">
          وفق تواريخ التحصيل والدفع المسجلة؛ يشمل شراء المخزون والرواتب
          وما سُدد من المصروفات. لا يشمل رصيدًا افتتاحيًا ولا يمثل رصيد البنك.
        </p>
      </section>
      <div className="dashboard-grid finance-grid">
        <button className="stat gold" onClick={() => onGo("income")}>
          <Wallet />
          <span>حصلت من الملاك</span>
          <strong>{amount(f.collected)}</strong>
          <small>تحصيل فعلي خلال الشهر</small>
        </button>
        <button className="stat" onClick={() => onGo("inventory")}>
          <Receipt />
          <span>دفعت للمخزون</span>
          <strong>{amount(f.inventoryPaid || 0)}</strong>
          <small>ما سُدد من مشتريات العلف</small>
        </button>
        <button className="stat" onClick={() => onGo("expenses")}>
          <Receipt />
          <span>دفعت للرواتب</span>
          <strong>{amount(f.salaryPaid || 0)}</strong>
          <small>سداد فعلي</small>
        </button>
        <button className="stat" onClick={() => onGo("expenses")}>
          <Receipt />
          <span>دفعت لمصروفات أخرى</span>
          <strong>{amount(f.otherPaid ?? f.paid)}</strong>
          <small>مثل الطبيب والخدمات</small>
        </button>
      </div>
      <section className="card">
        <h2>الإيواء والتكلفة المتوقعة</h2>
        <div
          className={`profit-banner ${f.operatingBalance < 0 ? "negative" : "positive"}`}
        >
          <span>
            {f.operatingBalance < 0 ? "عجز تشغيل مقدّر" : "فائض تشغيل مقدّر"}
          </span>
          <strong>{amount(f.operatingBalance)} ر.س</strong>
        </div>
        <p className="small muted">
          الإيواء والمصروفات المستردة من الملاك − استهلاك التغذية ومصروفات التشغيل. المصروف غير المدفوع
          يدخل في التكلفة، ويظهر ضمن المدفوعات عند سداده فقط.{" "}
          {f.incompleteCount
            ? "التكلفة مبدئية لوجود بيانات تغذية ناقصة."
            : "التقدير حسب برنامج التغذية وأيام الإقامة وسياسة الإيواء."}
        </p>{" "}
        {state.mealTypes.some(m=>m.batchCostFrom && m.batchCostFrom.slice(0,7)<=month) && <p className="notice">تكلفة علف الدفعات تشمل حصص التغذية المسجلة حتى آخر خصم فقط، بسعر الدفعة الأقدم وقت الصرف. الوجبات القادمة لا تدخل حتى تسجل، والمشتريات تظهر منفصلة ضمن المدفوعات وقيمة المخزون المتبقي.</p>}
      </section>
      <div className="dashboard-grid finance-grid">
        <button className="stat dark" onClick={() => onGo("income")}>
          <Wallet />
          <span>{FINANCE.stableDue}</span>
          <strong>{amount(f.revenue)}</strong>
          <small>
            رسوم الإيواء {amount(f.expected)}
            {f.recoveries ? ` + مصروفات تُسترد ${amount(f.recoveries)}` : ""}
          </small>
        </button>
        <button className="stat" onClick={() => onGo("expenses")}>
          <Receipt />
          <span>تكلفة التشغيل المقدّرة</span>
          <strong>{amount(f.total)}</strong>
          <small>
            التغذية {amount(f.feeding)} · التشغيل {amount(f.other)}
          </small>
        </button>
        <button className="stat gold" onClick={() => onGo("income")}>
          <Wallet />
          <span>التحصيل خلال الشهر</span>
          <strong>{amount(f.collected)}</strong>
          <small>وفق تاريخ التحصيل الفعلي</small>
        </button>
        <button className="stat" onClick={() => onGo("income")}>
          <AlertCircle />
          <span>متبقي على الملاك</span>
          <strong className={f.outstanding ? "value-negative" : ""}>
            {amount(f.outstanding)}
          </strong>
          <small>{displayNumber(f.debtCount)} خيل · حتى نهاية الشهر، شامل السابق</small>
        </button>
      </div>
      <div className="quick-actions">
        <button className="button gold" onClick={() => onGo("income")}>
          تسجيل تحصيل
        </button>
        <button className="button outline" onClick={() => onGo("expenses")}>
          سداد مصروف
        </button>
        <button className="button outline" onClick={() => onGo("horses")}>
          حسابات الخيل
        </button>
      </div>
      <section className="card cash-card">
        <h2>تغطية التزامات الشهر</h2>
        <div
          className={`profit-banner ${f.fundingBalance < 0 ? "negative" : "positive"}`}
        >
          <span>
            {f.fundingBalance < 0
              ? "عجز متوقع لتغطية الالتزامات"
              : "فائض بعد الالتزامات المتوقعة"}
          </span>
          <strong>
            {amount(f.fundingBalance)} <small>ر.س</small>
          </strong>
        </div>
        <p className="small muted">
          الإجمالي المتوقع من الملاك {amount(f.revenue)} − رواتب وتشغيل ومشتريات علف حسب
          التكرار {amount(f.plannedPayments)} ر.س. هذا تخطيط للدفع، مستقل عن
          تكلفة الاستهلاك والسداد الفعلي.
        </p>
        <div className="spread">
          <h2>التحصيل والمدفوعات المسجلة</h2>
          <span className="pill">حركة نقدية</span>
        </div>
        <div className="ledger">
          <span>التحصيل خلال الشهر</span>
          <b>{amount(f.collected)} ر.س</b>
          <span>مدفوعات الشهر الفعلية</span>
          <b>{amount(f.paid)} ر.س</b>
        </div>
        <div
          className={`profit-banner ${f.cashBalance < 0 ? "negative" : "positive"}`}
        >
          <span>
            {f.cashBalance < 0 ? "عجز نقدي مسجّل" : "فائض نقدي مسجّل"}
          </span>
          <strong>
            {amount(f.cashBalance)} <small>ر.س</small>
          </strong>
        </div>
        <p className="small muted">
          الفرق بين التحصيل والمدفوعات المسجلة فقط؛ لا يمثل رصيد البنك ولا يتضمن
          رصيدًا افتتاحيًا.
        </p>
        {!f.expensePaymentCount && (
          <p className="notice warning">
            لم يُسجّل سداد مصروفات لهذا الشهر. سجّل المدفوعات حتى يعكس الفرق
            النقدي واقعك.
          </p>
        )}
        <button className="button outline" onClick={() => onGo("expenses")}>
          تسجيل سداد مصروف <ArrowUpLeft size={16} />
        </button>
      </section>
      <section className="card">
        <div className="spread">
          <h2>المصروفات حسب التكرار</h2>
          <button className="text-button" onClick={() => onGo("expenses")}>
            التفاصيل
          </button>
        </div>
        <dl className="ledger">
          <dt>رواتب وتشغيل وخدمات</dt>
          <dd>{amount(f.other)} ر.س</dd>
          <dt>مشتريات علف</dt>
          <dd>{amount(f.purchases)} ر.س</dd>
          <dt>إجمالي الالتزامات المقدّرة</dt>
          <dd>{amount(f.plannedPayments)} ر.س</dd>
        </dl>
        <p className="small muted">
          خطط شراء العلف تغطيها فواتير الشراء لنفس الصنف؛ لا يجمع الاثنان مرتين.
          تكلفة التشغيل أعلاه تستخدم استهلاك كل خيل بدل إضافة قيمة الشراء مرة
          ثانية.
        </p>
        {f.unallocatedOperating > 0 && (
          <p className="warning small">
            تشمل تكلفة الإسطبل {amount(f.unallocatedOperating)} ر.س لم توزع على
            الخيل النشطة في هذه الفترة.
          </p>
        )}
      </section>
      <section className="card attention-card">
        <h2>يحتاج متابعة</h2>
        {f.incompleteCount > 0 && (
          <p className="warning">
            {displayNumber(f.incompleteCount)} خيل ببيانات تغذية غير مكتملة.
          </p>
        )}
        {f.lossCount > 0 && (
          <p className="value-negative">
            {displayNumber(f.lossCount)} خيل تكلفته أعلى من دخله.
          </p>
        )}
        {f.unpaidExpenseCount > 0 && (
          <p>{displayNumber(f.unpaidExpenseCount)} مصروفات لهذه الفترة لم يكتمل سدادها.</p>
        )}
        {f.horses
          .filter(
            (h) =>
              h.outstanding > 0 ||
              (h.active && (!h.complete || (!h.privateHorse && h.margin < 0))),
          )
          .slice(0, 5)
          .map((h) => (
            <button
              className="finance-followup"
              key={h.id}
              onClick={() => {
                if (showSaved) {
                  const savedDetail = document.getElementById(
                    `saved-horse-${h.id}`,
                  ) as HTMLDetailsElement | null;
                  if (savedDetail) {
                    savedDetail.open = true;
                    savedDetail.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    });
                  }
                  return;
                }
                const row = state.horses.find((x) => x.id === h.id);
                if (row) onHorse(row);
              }}
            >
              <span>
                <b>{h.name}</b>
                <small>
                  {h.outstanding > 0
                    ? `متبقي ${amount(h.outstanding)} ر.س`
                    : !h.complete
                      ? "بيانات تكلفة ناقصة"
                      : `عجز ${amount(Math.abs(h.margin))} ر.س`}
                </small>
              </span>
              <ArrowUpLeft size={18} />
            </button>
          ))}
        {!f.incompleteCount &&
          !f.lossCount &&
          !f.outstanding &&
          !f.unpaidExpenseCount && (
            <p className="muted">لا توجد ملاحظات مالية في السجلات الحالية.</p>
          )}
      </section>
      <section className="card report-controls">
        <h2>تقرير الشهر</h2>
        <p className="small muted">
          احفظ نسخة من الأرقام وتفاصيل تكلفة الخيل للرجوع إليها بعد تغيير
          الأسعار.
        </p>
        {saved ? (
          <button
            className="button outline"
            onClick={() => setShowSaved(!showSaved)}
          >
            {showSaved ? "العودة للأرقام المباشرة" : "عرض التقرير المحفوظ"}
          </button>
        ) : (
          admin && (
            <button className="button outline" onClick={onSave}>
              حفظ تقرير {displayMonth(month)}
            </button>
          )
        )}
        {showSaved && (
          <p className="notice">
            أنت تعرض الأرقام المحفوظة وقت حفظ التقرير. العمليات التالية لا تغيّر
            هذه النسخة.
          </p>
        )}
        {showSaved &&
          f.horses.map((h) => (
            <details
              className="saved-horse"
              key={h.id}
              id={`saved-horse-${h.id}`}
            >
              <summary>
                {h.name} · تكلفة {amount(h.total)} ر.س
              </summary>
              <HorseFinancialPanel
                state={state}
                horse={h}
                month={month}
                staff
                figures={h}
              />
              {h.foodItems.map((item: any, i: number) => (
                <p className="small" key={i}>
                  <FeedCostDetails item={{...item,count:item.count??h.days}} />
                </p>
              ))}
              {h.expenseItems.map((item, i) => (
                <p className="small" key={i}>
                  {item.name}: {amount(item.amount)} ر.س
                </p>
              ))}
            </details>
          ))}
      </section>
    </>
  );
}
