/**
 * Services section: the stable's catalogue, horse services (monthly or per
 * use) and bookings for owners and visitors. Every write goes through the
 * server; this file only shows data and collects input.
 */
import { DecimalInput } from "./decimal-input";
import {scheduleLabel} from "../functions/src/service-schedule";
import {ServiceDayPanel} from "./service-day";
import { bookingMessage, bookingPhone, whatsappShareUrl } from "./whatsapp-messages";
import { useMemo, useState, type ReactNode } from "react";
import type { Actor, Row, State } from "../functions/src/domain";
import { businessDay } from "../functions/src/dates";
import {
  BOARDING_SERVICE_ID, BOOKING_STATUS, BOOKING_WINDOW_DAYS, BREAK_OPTIONS, DAY_NAMES, DURATION_LABELS,
  FREE_HOURS_OPTIONS, PERCENT_OPTIONS, SERVICE_UNITS, SESSION_DURATIONS, addDays,
  bookingFee, bookingPolicy, bookingPrice, chargeLabel, generateSlots, hoursUntil, isLateCancellation, perUsePrice,
  placesTaken, slotStart, subscriptionPrice, upcomingServiceBookings, timeLeftText, unitLabel, visitorBalance, weekday,
  type BookingStatus, type NoShowRule,
} from "../functions/src/services";
import "./services.css";
import { confirmedBookingQuote, type BookingQuote } from "./booking-quote";
import { StopReview } from "./booking-stop";
import { Bidi } from "./bidi";
import { TermsConsent, NO_TERMS, type Consent } from "./terms-ui";

export type Act = (action: string, id?: string, data?: Record<string, any>) => Promise<boolean>;
const money = (n: unknown) =>
  Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
const nowIso = () => new Date().toISOString();
const todayKey = () => businessDay(nowIso());
const dayLabel = (key: string) => {
  const d = new Date(`${key}T12:00:00Z`);
  return `${DAY_NAMES[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const STATUS_TONE: Record<string, string> = {
  pending: "gold", confirmed: "teal", attended: "teal", no_show: "coral", late_cancelled: "coral", cancelled: "", rejected: "",
};
export { Bidi };

/* نتيجة عملية على حجز نجحت في الخادم ولم تصل بياناتها للشاشة بعد: الشاشة تنتظر وصول كل بيانات
 * العملية معًا قبل عرضها (قد يستغرق ثوانٍ)، فنعرض النتيجة فورًا ونخفي الأزرار، وتختفي تلقائيًا حين يتغيّر الحجز. */
type Done = Record<string, { key: string; label: string }>;
const bookingKey = (b: Row) => `${b.status}|${b.date}|${b.time}`;
const doneLabel = (done: Done, b: Row) => (done[b.id]?.key === bookingKey(b) ? done[b.id].label : "");
function useDone(act: Act) {
  const [done, setDone] = useState<Done>({});
  const actFor = (b: Row, label: string): Act => async (action, id, data) => {
    const ok = await act(action, id, data);
    if (ok) setDone((x) => ({ ...x, [b.id]: { key: bookingKey(b), label } }));
    return ok;
  };
  return { done, actFor };
}
const Pill = ({ tone = "", children }: { tone?: string; children: ReactNode }) => (
  <span className={`svc-pill ${tone}`}>{children}</span>
);
function Seg<T extends string | number>({ value, options, onChange, label }: {
  value: T; options: [T, string][]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div className="svc-seg" role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button type="button" key={String(v)} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}
const unitText = (s: Row) => s.kind === "booking" ? "الجلسة" : s.billing === "monthly" ? "بالشهر" : `/ ${unitLabel(s.unit)}`;
const servicesByKind = (state: State, kind: "horse" | "booking") =>
  (state.services || []).filter((x) => x.kind === kind)
    .sort((a, b) => (a.id === BOARDING_SERVICE_ID ? -1 : b.id === BOARDING_SERVICE_ID ? 1 : String(a.createdAt).localeCompare(String(b.createdAt))));
export const boardingDefaultPrice = (state: State) =>
  Number((state.services || []).find((x) => x.id === BOARDING_SERVICE_ID)?.price || 0);

/* ======================= Manager: catalogue ======================= */

function ServiceRow({ s, manager, viewer, onEdit }: { s: Row; manager: boolean; viewer?: "owner" | "visitor"; onEdit?: () => void }) {
  const pills: ReactNode[] = [];
  if (s.kind === "horse") {
    pills.push(<Pill key="b" tone={s.billing === "monthly" ? "teal" : "gold"}>{s.billing === "monthly" ? "شهرية ثابتة" : "بالمرة"}</Pill>);
    if (manager) pills.push(<Pill key="r" tone={s.inRegistration ? "" : "coral"}>{s.inRegistration ? "تظهر في طلب التسجيل" : "لا تظهر في طلب التسجيل"}</Pill>);
    if (s.id === BOARDING_SERVICE_ID && manager) pills.push(<Pill key="d">السعر الافتراضي للخيول الجديدة</Pill>);
  } else {
    pills.push(<Pill key="d" tone="teal">{DURATION_LABELS[s.duration] || `${s.duration} دقيقة`}</Pill>);
    pills.push(<Pill key="h"><bdi dir="ltr">{s.from}–{s.to}</bdi></Pill>);
    pills.push(<Pill key="c">{s.capacity} {s.capacity > 1 ? "أشخاص" : "شخص"} في الموعد</Pill>);
    if (manager) {
      pills.push(s.ownerFree ? <Pill key="o" tone="teal">مجانية لملاك الخيول</Pill> : <Pill key="o">سعر المالك {money(s.ownerPrice)} ر.س</Pill>);
      pills.push(<Pill key="p" tone="gold">إلغاء مجاني قبل {s.policy?.freeHours} ساعة</Pill>);
    }
  }
  if (s.active === false) pills.push(<Pill key="x" tone="coral">موقوفة</Pill>);
  const price = s.kind === "booking" ? bookingPrice(s, viewer === "owner" ? "owner" : "visitor") : Number(s.price);
  return (
    <div className="svc-row">
      <b><Bidi text={s.name} /></b>
      {s.kind === "booking" && viewer === "owner" && !price
        ? <span className="svc-price free">مجانية <small>لملاك الخيول</small></span>
        : <span className="svc-price">{money(price)} <small>ر.س {unitText(s)}{s.kind === "booking" && manager ? " للزائر" : ""}</small></span>}
      {s.description && <p>{s.description}</p>}
      <div className="svc-pills">{pills}</div>
      {onEdit && <button type="button" className="button outline svc-edit" onClick={onEdit}>تعديل</button>}
    </div>
  );
}

type ServiceDraft = Record<string, any>;
const newDraft = (kind: "horse" | "booking"): ServiceDraft => ({
  kind, name: "", description: "", active: true,
  billing: "per_use", unit: "session", price: "", inRegistration: true,
  visitorPrice: "", ownerPrice: "", ownerFree: true, duration: 60, breakMinutes: 0,
  days: [6, 0, 1, 2, 3, 4], from: "16:00", to: "20:00", capacity: 2,
  policy: { freeHours: 12, noShow: "full", percent: 50 },
});

export function ServiceForm({ initial, bookings, onSave, onCancel }: {
  initial: ServiceDraft; bookings: Row[]; onSave: (d: ServiceDraft) => Promise<boolean>; onCancel: () => void;
}) {
  const [f, setF] = useState<ServiceDraft>(() => structuredClone(initial));
  const isNew = !initial.id, boarding = initial.id === BOARDING_SERVICE_ID;
  const set = (patch: ServiceDraft) => setF((x) => ({ ...x, ...patch }));
  const setPolicy = (patch: ServiceDraft) => setF((x) => ({ ...x, policy: { ...x.policy, ...patch } }));
  const slots = generateSlots({ from: f.from, to: f.to, duration: Number(f.duration), breakMinutes: Number(f.breakMinutes) });
  const policy = { freeHours: Number(f.policy.freeHours), noShow: f.policy.noShow as NoShowRule, percent: Number(f.policy.percent) };
  const stopping = !isNew && f.kind === "booking" && initial.active !== false && f.active === false;
  const [reviewed, setReviewed] = useState<Row[] | null>(null);
  const save = async () => {
    if (stopping && reviewed === null) {
      setReviewed(upcomingServiceBookings(bookings, initial.id, Date.now()));
      return;
    }
    const d: ServiceDraft = { kind: f.kind, name: f.name, description: f.description, active: f.active };
    if (stopping && reviewed) {
      d.confirmCancelBookings = true;
      d.expectedBookingIds = reviewed.map(b => b.id);
    }
    if (f.kind === "horse") Object.assign(d, { billing: f.billing, unit: f.unit, price: f.price, inRegistration: f.inRegistration, schedule:f.schedule||null });
    else Object.assign(d, {
      visitorPrice: f.visitorPrice, ownerFree: f.ownerFree, ownerPrice: f.ownerFree ? 0 : f.ownerPrice,
      duration: Number(f.duration), breakMinutes: Number(f.breakMinutes), days: f.days, from: f.from, to: f.to,
      capacity: Number(f.capacity), policy,
    });
    if (!await onSave(d)) setReviewed(null);
  };
  return (
    <section className="card svc-form" dir="rtl">
      <div className="spread"><h2>{boarding ? "سعر الإيواء الافتراضي" : isNew ? "خدمة جديدة" : "تعديل الخدمة"}</h2>
        <button type="button" className="button outline svc-small" onClick={onCancel}>إلغاء</button></div>
      {isNew && (
        <div className="field"><span>نوع الخدمة</span>
          <Seg label="نوع الخدمة" value={f.kind} onChange={(kind) => set({ kind })}
            options={[["horse", "خدمة للخيل"], ["booking", "حجز للملاك والزوار"]]} />
          <small className="muted">{f.kind === "horse"
            ? "خدمة مرتبطة بخيل محدد، وتُضاف إلى حسابه مع رسوم الإيواء."
            : "يحجز الملاك والزوار موعدًا من جدول المواعيد الذي تحدده."}</small>
        </div>
      )}
      {!boarding && (
        <label className="field"><span>اسم الخدمة</span>
          <input value={f.name} onChange={(e) => set({ name: e.target.value })}
            placeholder={f.kind === "horse" ? "مثلًا: الإيواء، التمشية الآلية (Walker)، المسبح، الحذوة" : "مثلًا: زيارة الإسطبل، ركوب الخيل، حصص تدريبية"} />
        </label>
      )}
      <label className="field"><span>وصف قصير</span>
        <input value={f.description} onChange={(e) => set({ description: e.target.value })} placeholder="يظهر للمالك أو الزائر" />
      </label>
      {f.kind === "horse" ? (
        <>
          {!boarding && (
            <div className="field"><span>طريقة التحصيل</span>
              {isNew ? <Seg label="طريقة التحصيل" value={f.billing} onChange={(billing) => set({ billing })}
                options={[["monthly", "شهرية ثابتة"], ["per_use", "بالمرة"]]} />
                : <b>{f.billing === "monthly" ? "شهرية ثابتة" : "بالمرة"}</b>}
              <small className="muted">{f.billing === "monthly"
                ? "تُضاف إلى حساب الخيل كل شهر مع الإيواء."
                : "يسجّلها الموظف في كل مرة بالكمية والتاريخ."}</small>
            </div>
          )}
          <div className="svc-two">
            <label className="field"><span>{boarding ? "السعر الافتراضي بالشهر" : f.billing === "monthly" ? "السعر بالشهر" : "سعر المرة"}</span>
              <DecimalInput min={0} value={f.price} onChange={(e) => set({ price: e.target.value })} />
            </label>
            {f.billing === "per_use" && !boarding && (
              <label className="field"><span>الوحدة</span>
                <select value={f.unit} onChange={(e) => set({ unit: e.target.value })}>
                  {Object.entries(SERVICE_UNITS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </label>
            )}
          </div>
          {!boarding && <fieldset className="field"><legend>متابعة تنفيذ الخدمة</legend>
            <select aria-label="متابعة التنفيذ" value={f.schedule?.mode||""} onChange={e=>set({schedule:e.target.value?{days:f.schedule?.days||[0],time:f.schedule?.time||"08:00",mode:e.target.value}:null})}>
              <option value="">بلا جدول</option><option value="auto">حسب الجدول تلقائيًا</option><option value="confirm">بتأكيد الفريق</option></select>
            {f.schedule && <><div className="svc-chips">{DAY_NAMES.map((name,i)=><button key={i} type="button" aria-pressed={f.schedule.days.includes(i)} onClick={()=>set({schedule:{...f.schedule,days:f.schedule.days.includes(i)?f.schedule.days.filter((d:number)=>d!==i):[...f.schedule.days,i]}})}>{name}</button>)}</div>
            <label>الموعد بتوقيت الرياض<input type="time" value={f.schedule.time} onChange={e=>set({schedule:{...f.schedule,time:e.target.value}})}/></label>
            <small>يسري الجدول على الاشتراكات التي يوافق المالك على مواعيدها.</small></>}
          </fieldset>}
          {boarding ? (
            <p className="notice">يُقترح هذا السعر عند إضافة خيل جديد أو مراجعة طلب تسجيل، ويمكنك تغييره لكل خيل. لا يتغير سعر الإيواء للخيول الحالية.</p>
          ) : (
            <label className="svc-check"><input type="checkbox" checked={f.inRegistration} onChange={(e) => set({ inRegistration: e.target.checked })} />
              <span>تظهر في طلب تسجيل الخيل<small>يستطيع المالك اختيارها عند تقديم طلب تسجيل خيله</small></span></label>
          )}
        </>
      ) : (
        <>
          <h3 className="svc-sub">الأسعار</h3>
          <div className="svc-two">
            <label className="field"><span>سعر الزائر</span>
              <DecimalInput min={0} value={f.visitorPrice} onChange={(e) => set({ visitorPrice: e.target.value })} /></label>
            <label className="field"><span>سعر مالك الخيل</span>
              <DecimalInput min={0} disabled={f.ownerFree} value={f.ownerFree ? 0 : f.ownerPrice} onChange={(e) => set({ ownerPrice: e.target.value })} /></label>
          </div>
          <label className="svc-check"><input type="checkbox" checked={f.ownerFree} onChange={(e) => set({ ownerFree: e.target.checked })} />
            <span>مجانية لملاك الخيول<small>لا تُحتسب على المالك رسوم الحجز ولا رسوم عدم الحضور</small></span></label>
          <h3 className="svc-sub">الجدول</h3>
          <label className="field"><span>عدد الأشخاص في الموعد الواحد (للملاك والزوار معًا)</span>
            <input type="number" min={1} value={f.capacity} onChange={(e) => set({ capacity: e.target.value })} /></label>
          <div className="field"><span>مدة الجلسة</span>
            <Seg label="مدة الجلسة" value={Number(f.duration)} onChange={(duration) => set({ duration })}
              options={SESSION_DURATIONS.map((d) => [d, DURATION_LABELS[d]] as [number, string])} /></div>
          <div className="field"><span>أيام العمل</span>
            <div className="svc-chips">{[6, 0, 1, 2, 3, 4, 5].map((d) => (
              <button type="button" key={d} aria-pressed={f.days.includes(d)}
                onClick={() => set({ days: f.days.includes(d) ? f.days.filter((x: number) => x !== d) : [...f.days, d] })}>{DAY_NAMES[d]}</button>
            ))}</div></div>
          <div className="svc-two">
            <label className="field"><span>من الساعة</span><input type="time" step={1800} value={f.from} onChange={(e) => set({ from: e.target.value })} /></label>
            <label className="field"><span>إلى الساعة</span><input type="time" step={1800} value={f.to} onChange={(e) => set({ to: e.target.value })} /></label>
          </div>
          <label className="field"><span>الاستراحة بين الجلسات</span>
            <select value={f.breakMinutes} onChange={(e) => set({ breakMinutes: Number(e.target.value) })}>
              {BREAK_OPTIONS.map((m) => <option key={m} value={m}>{m === 0 ? "بدون" : m === 30 ? "نصف ساعة" : m === 10 ? "10 دقائق" : `${m} دقيقة`}</option>)}
            </select></label>
          <div className="field"><span>المواعيد المتاحة للحجز ({slots.length})</span>
            <div className="svc-preview">{slots.length ? slots.map((t) => <span key={t}><bdi dir="ltr">{t}</bdi></span>) : <span>عدّل ساعات العمل</span>}</div></div>
          <h3 className="svc-sub">سياسة الإلغاء وعدم الحضور</h3>
          <label className="field"><span>الإلغاء مجاني قبل الموعد بـ</span>
            <select value={f.policy.freeHours} onChange={(e) => setPolicy({ freeHours: Number(e.target.value) })}>
              {FREE_HOURS_OPTIONS.map((n) => <option key={n} value={n}>{n} ساعة</option>)}
            </select></label>
          <div className="field"><span>عند عدم الحضور أو الإلغاء المتأخر</span>
            <Seg label="رسوم عدم الحضور" value={f.policy.noShow} onChange={(noShow) => setPolicy({ noShow })}
              options={[["none", "بدون رسوم"], ["percent", "نسبة"], ["full", "كاملة"]]} /></div>
          {f.policy.noShow === "percent" && (
            <label className="field"><span>النسبة</span>
              <select value={f.policy.percent} onChange={(e) => setPolicy({ percent: Number(e.target.value) })}>
                {PERCENT_OPTIONS.map((n) => <option key={n} value={n}>{n}%</option>)}
              </select></label>
          )}
          <div className="svc-policy"><b>النص الذي يظهر للزائر قبل تأكيد الحجز</b>{bookingPolicy({ id: f.id || "", policy }, Number(f.visitorPrice), "visitor").text}</div>
          {f.ownerFree && <div className="svc-policy"><b>النص الذي يظهر لمالك الخيل</b>{bookingPolicy({ id: f.id || "", policy }, 0, "owner").text}</div>}
        </>
      )}
      {!isNew && !boarding && (
        <label className="svc-check"><input type="checkbox" checked={f.active} onChange={(e) => { setReviewed(null); set({ active: e.target.checked }); }} />
          <span>الخدمة متاحة<small>{f.kind === "booking"
            ? "إيقاف الخدمة يخفيها من الحجوزات الجديدة، ويلغي حجوزاتها القادمة ويظهر الإلغاء لأصحابها"
            : "إيقاف الخدمة يخفيها من الطلبات والحجوزات الجديدة، ولا يغيّر ما سُجّل سابقًا"}</small></span></label>
      )}
      {stopping && reviewed && <StopReview bookings={reviewed} />}
      <button type="button" className="button gold" onClick={save}>
        {stopping ? reviewed ? "تأكيد إيقاف الخدمة" : "مراجعة الحجوزات قبل الإيقاف" : "حفظ الخدمة"}
      </button>
    </section>
  );
}

export function ServiceCatalogue({ state, actor, act }: { state: State; actor: Actor; act: Act }) {
  const [editing, setEditing] = useState<ServiceDraft | null>(null);
  const admin = actor.role === "admin";
  const horse = servicesByKind(state, "horse"), booking = servicesByKind(state, "booking");
  const hasBoarding = horse.some((x) => x.id === BOARDING_SERVICE_ID);
  if (editing)
    return <ServiceForm initial={editing} bookings={state.bookings} onCancel={() => setEditing(null)}
      onSave={async (d) => { const ok = await act("service.save", editing.id, d); if (ok) setEditing(null); return ok; }} />;
  const edit = (s: Row) => setEditing({ ...newDraft(s.kind), ...structuredClone(s), policy: { ...newDraft("booking").policy, ...(s.policy || {}) } });
  return (
    <div dir="rtl">
      <div className="svc-sec"><span>خدمات الخيل</span><small>تُضاف إلى حساب الخيل</small></div>
      {admin && <div className="svc-tip">حدّد أسعار الإيواء والتمشية الآلية (<bdi dir="ltr">Walker</bdi>) وغيرها من خدمات الخيل.</div>}
      <section className="card">
        {!hasBoarding && (
          <div className="svc-row">
            <b>الإيواء</b><span className="svc-price muted">لم يُحدد</span>
            <p>{admin ? "حدّد سعر الإيواء الافتراضي للخيل الجديدة." : "لم يُحدّد سعر الإيواء الافتراضي بعد."}</p>
            {admin && <button type="button" className="button outline svc-edit" onClick={() => setEditing({ ...newDraft("horse"), id: BOARDING_SERVICE_ID, name: "الإيواء", billing: "monthly" })}>تحديد السعر</button>}
          </div>
        )}
        {horse.map((s) => <ServiceRow key={s.id} s={s} manager onEdit={admin ? () => edit(s) : undefined} />)}
      </section>
      <div className="svc-sec"><span>حجز للملاك والزوار</span><small>بمواعيد محددة</small></div>
      <div className="svc-tip">مثل: زيارة الإسطبل، وركوب الخيل. لكل خدمة سعر للزائر وسعر لمالك الخيل، ويمكن جعلها مجانية للملاك.</div>
      <section className="card">
        {booking.length ? booking.map((s) => <ServiceRow key={s.id} s={s} manager onEdit={admin ? () => edit(s) : undefined} />)
          : <p className="muted svc-empty">لا توجد خدمات حجز بعد.</p>}
      </section>
      {admin && <button type="button" className="svc-add" onClick={() => setEditing(newDraft("horse"))}>+ إضافة خدمة</button>}
    </div>
  );
}

/* ======================= Booking flow ======================= */

export function BookingFlow({ state, actor, act, mode }: {
  state: State; actor: Actor; act: Act; mode: "owner" | "visitor" | "staff";
}) {
  const [sid, setSid] = useState("");
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  // إسطبلي: الموافقة مربوطة بنص السياسة نفسه؛ إن تغيّرت السياسة والنموذج مفتوح تسقط الموافقة.
  const [agreed, setAgreed] = useState<BookingQuote | null>(null);
  const [horseId, setHorseId] = useState("");
  const [who, setWho] = useState<"visitor" | "owner">(mode === "owner" ? "owner" : "visitor");
  const [guest, setGuest] = useState({ visitorId: "", visitorName: "", visitorPhone: "" });
  const [done, setDone] = useState(false);
  const [consent, setConsent] = useState<Consent>(NO_TERMS);
  const list = (state.services || []).filter((x) => x.kind === "booking" && x.active !== false);
  const horses = (state.horses || []).filter((h) => h.status !== "archived");
  const today = todayKey();
  // إسطبلي: رسوم الزائر غير المسددة تتبع صاحبها ولو صار مالكاً، فالمنع يظهر له أيضاً (والخادم يرفض الحجز).
  const myAccount = mode !== "staff" ? (state.visitorAccounts || []).find((x) => x.visitorId === actor.uid) : undefined;
  const balance = visitorBalance(myAccount);
  const reset = () => { setSid(""); setDay(""); setTime(""); setAgreed(null); };
  if (mode !== "staff" && balance.blocked)
    return (
      <div dir="rtl">
        <div className="svc-bad"><b>لا يمكنك حجز موعد جديد</b>عليك رسوم عدم حضور أو إلغاء متأخر بقيمة {money(balance.unpaidFees)} ر.س{mode === "owner" ? " من زياراتك السابقة" : ""}، ويمكنك الحجز مباشرة بعد سدادها في الإسطبل.</div>
        <section className="card">{list.map((s) => <ServiceRow key={s.id} s={s} manager={false} viewer={mode} />)}</section>
      </div>
    );
  if (!sid)
    return (
      <div dir="rtl">
        {done && <div className="svc-ok" role="status">{mode === "staff" ? "تم حفظ الحجز ✅" : "تم إرسال طلب الحجز ✅ وسيصلك التأكيد من الإسطبل."}</div>}
        {list.length ? list.map((s) => (
          <section className="card" key={s.id}>
            <ServiceRow s={s} manager={false} viewer={mode === "owner" ? "owner" : "visitor"} />
            <button type="button" className="button gold svc-full" onClick={() => { setSid(s.id); setDone(false); }}>احجز موعدًا</button>
          </section>
        )) : <section className="card"><p className="muted svc-empty">لا توجد خدمات حجز حاليًا.</p></section>}
      </div>
    );
  const svc = list.find((x) => x.id === sid);
  if (!svc) return <section className="card" dir="rtl"><p className="muted">الخدمة لم تعد متاحة للحجز.</p><button type="button" className="button outline" onClick={reset}>رجوع</button></section>;
  // إسطبلي: أيام الحجز نفس نافذة الخادم (٣٠ يوماً؛ كانت الشاشة ١٤ فقط).
  const days = Array.from({ length: BOOKING_WINDOW_DAYS }, (_, i) => addDays(today, i));
  const firstOpen = days.find((d) => svc.days.includes(weekday(d))) || "";
  const chosenDay = day || firstOpen;
  const bookerType = mode === "staff" ? who : mode;
  const price = bookingPrice(svc, bookerType);
  const free = !(price > 0);
  const policyNow = bookingPolicy(svc, price, bookerType).text;
  const quote = { expectedPrice: price, expectedPolicy: policyNow };
  const agree = confirmedBookingQuote(agreed, quote);
  const slots = generateSlots(svc as any);
  const ownHorse = horseId || horses[0]?.id || "";
  // إسطبلي: الزائر يوافق على شروط الزيارة الخاصة بالإسطبل (إن كتبها) قبل تأكيد حجزه.
  const visitTerms = mode !== "staff" && bookerType === "visitor";
  const canSubmit = agree && time && chosenDay && (!visitTerms || consent.ready) && (bookerType === "owner" ? !!ownHorse
    : mode !== "staff" || guest.visitorId || (guest.visitorName.trim() && guest.visitorPhone.trim()));
  const submit = async () => {
    if (!agree) return;
    const data: Record<string, any> = { serviceId: svc.id, date: chosenDay, time, acceptPolicy: true, ...agree };
    if (bookerType === "owner") data.horseId = ownHorse;
    if (mode === "staff") Object.assign(data, { who: bookerType }, bookerType === "visitor" ? (guest.visitorId ? { visitorId: guest.visitorId } : { visitorName: guest.visitorName, visitorPhone: guest.visitorPhone }) : {});
    if (visitTerms && consent.version) data.termsVersion = consent.version;
    if (await act("booking.create", undefined, data)) { reset(); setDone(true); }
  };
  return (
    <section className="card" dir="rtl">
      <div className="spread"><div><h2><Bidi text={svc.name} /></h2>
        <p className="muted small">{free ? (bookerType === "owner" ? "مجانية لملاك الخيول" : "مجانية") : `${money(price)} ر.س للجلسة`} · {DURATION_LABELS[svc.duration]}</p></div>
        <button type="button" className="button outline svc-small" onClick={reset}>رجوع</button></div>
      {mode === "staff" && (
        <div className="field"><span>الحجز باسم</span>
          <Seg label="الحجز باسم" value={who} onChange={(v) => { setWho(v); setAgreed(null); }} options={[["visitor", "زائر"], ["owner", "مالك خيل"]]} />
        </div>
      )}
      <div className="field"><span>اختر اليوم</span>
        <div className="svc-days">{days.map((d) => {
          const open = svc.days.includes(weekday(d));
          return <button type="button" key={d} disabled={!open} aria-pressed={d === chosenDay}
            onClick={() => { setDay(d); setTime(""); setAgreed(null); }}>{DAY_NAMES[weekday(d)].replace("ال", "")}<b>{Number(d.slice(8))}</b></button>;
        })}</div></div>
      <div className="field"><span>المواعيد المتاحة</span>
        <div className="svc-slots">{slots.map((t) => {
          const taken = placesTaken(state.bookingSlots || [], svc.id, chosenDay, t), left = Number(svc.capacity) - taken;
          const past = slotStart(chosenDay, t) <= Date.now();
          return <button type="button" key={t} disabled={left <= 0 || past} aria-pressed={time === t} onClick={() => setTime(t)}>
            <bdi dir="ltr">{t}</bdi><small>{past ? "انتهى" : left <= 0 ? "مكتمل" : left === 1 ? "مكان واحد متاح" : `متاح ${left}`}</small></button>;
        })}</div></div>
      {time && (
        <>
          {bookerType === "owner" && (
            <label className="field"><span>الخيل</span>
              <select value={ownHorse} onChange={(e) => setHorseId(e.target.value)}>
                {horses.map((h) => <option key={h.id} value={h.id}>{h.name}{mode === "staff" ? ` · ${h.ownerName || ""}` : ""}</option>)}
              </select>
              <small className="muted">يُجهَّز الخيل قبل موعد الوصول.</small></label>
          )}
          {mode === "staff" && bookerType === "visitor" && (
            <>
              <label className="field"><span>الزائر</span>
                <select value={guest.visitorId} onChange={(e) => setGuest({ ...guest, visitorId: e.target.value })}>
                  <option value="">زائر جديد</option>
                  {(state.visitorAccounts || []).map((v) => <option key={v.id} value={v.id}>{v.displayName}{v.phone ? ` · ${v.phone}` : ""}</option>)}
                </select></label>
              {!guest.visitorId && (
                <div className="svc-two">
                  <label className="field"><span>اسم الزائر</span><input value={guest.visitorName} onChange={(e) => setGuest({ ...guest, visitorName: e.target.value })} /></label>
                  <label className="field"><span>الجوال</span><input type="tel" dir="ltr" value={guest.visitorPhone} onChange={(e) => setGuest({ ...guest, visitorPhone: e.target.value })} /></label>
                </div>
              )}
            </>
          )}
          <div className="svc-policy"><b>{free ? bookerType === "owner" ? "حجز مجاني لملاك الخيول" : "حجز مجاني" : "سياسة الحجز"}</b>{policyNow}</div>
          {agreed && !agree && <p role="alert">تغيّر السعر أو سياسة الحجز. راجع التفاصيل ووافق من جديد.</p>}
          <label className="svc-check"><input type="checkbox" checked={!!agree} onChange={(e) => setAgreed(e.target.checked ? quote : null)} />
            <span>{mode === "staff" ? "أُبلغ صاحب الحجز بالسياسة ووافق عليها" : `اطّلعت على ${free ? "الشروط" : "السياسة"} وأوافق عليها`}</span></label>
          {visitTerms && <TermsConsent kind="visit" onChange={setConsent} />}
          {bookerType === "owner" && price > 0 && <p className="muted small">تُضاف الرسوم ({money(price)} ر.س) إلى حساب الخيل بعد الجلسة.</p>}
          {bookerType === "visitor" && <p className="small">مبلغ الحجز <strong><bdi>{money(quote.expectedPrice)}</bdi> ر.س</strong>. يُسدّد المبلغ في الإسطبل{mode === "staff" ? "." : "، ويُؤكَّد الحجز بعد موافقة الإدارة."}</p>}
          <button type="button" className="button gold svc-full" disabled={!canSubmit} onClick={() => void submit()}>
            تأكيد الحجز · {dayLabel(chosenDay)} <bdi dir="ltr">{time}</bdi></button>
        </>
      )}
    </section>
  );
}

/* ======================= Bookings lists ======================= */

function CancelBox({ b, staffCancel, act, onClose }: { b: Row; staffCancel: boolean; act: Act; onClose: () => void }) {
  const now = nowIso();
  const fee = !staffCancel && b.status === "confirmed" && isLateCancellation(b, now) ? bookingFee(b) : 0;
  const [reason, setReason] = useState("");
  return (
    <div className="svc-confirm">
      {fee > 0
        ? <p><b className="svc-coral">متبقٍّ على الموعد {timeLeftText(hoursUntil(b as any, now))}، أي بعد انتهاء مهلة الإلغاء المجاني.</b> ستُحتسب رسوم بقيمة {money(fee)} ر.س وفق السياسة التي وافقت عليها.</p>
        : <p>{staffCancel ? "الإلغاء من الإسطبل لا تترتب عليه أي رسوم على صاحب الحجز."
          : !(b.price > 0) || !(bookingFee(b) > 0) ? "لا تترتب على إلغاء هذا الحجز أي رسوم."
          : b.status === "pending" ? "الإلغاء مجاني لأن الحجز لم يُؤكَّد بعد."
          : `الإلغاء مجاني، لأنه يسبق الموعد بـ ${b.policy?.freeHours} ساعة أو أكثر.`}</p>}
      {staffCancel && <label className="field"><span>سبب الإلغاء</span><input value={reason} onChange={(e) => setReason(e.target.value)} /></label>}
      <div className="svc-acts">
        <button type="button" className="button outline svc-small" onClick={onClose}>تراجع</button>
        <button type="button" className="button danger svc-small" onClick={async () => { if (await act("booking.cancel", b.id, { expectedFee: fee, reason })) onClose(); }}>إلغاء الحجز</button>
      </div>
    </div>
  );
}

/** إسطبلي: تغيير موعد حجز قائم (نفس الخدمة والسعر والسياسة). */
function MoveBox({ b, state, act, staffMove, onClose }: { b: Row; state: State; act: Act; staffMove: boolean; onClose: () => void }) {
  const svc = (state.services || []).find((x) => x.id === b.serviceId);
  const today = todayKey();
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  if (!svc || svc.active === false) return <div className="svc-confirm"><p>الخدمة غير متاحة للحجز حاليًا.</p>
    <div className="svc-acts"><button type="button" className="button outline svc-small" onClick={onClose}>تراجع</button></div></div>;
  const days = Array.from({ length: BOOKING_WINDOW_DAYS }, (_, i) => addDays(today, i)).filter((d) => svc.days.includes(weekday(d)));
  // اليوم الافتراضي أول يوم فيه موعد متاح فعلًا (كان أول يوم عمل ولو انتهت كل مواعيده).
  const slotsOf = generateSlots(svc as any);
  const bookable = (d: string) => slotsOf.some((t) => !(d === b.date && t === b.time) && slotStart(d, t) > Date.now()
    && Number(svc.capacity) - placesTaken(state.bookingSlots || [], svc.id, d, t) > 0);
  const chosen = day || days.find(bookable) || days[0] || "";
  return (
    <div className="svc-confirm" aria-label="تغيير الموعد">
      <p>{staffMove ? "اختر الموعد الجديد. يبقى السعر والسياسة كما هما." : b.status === "confirmed"
        ? "اختر الموعد الجديد. يرجع الحجز لتأكيد الإسطبل، ويبقى السعر والسياسة كما هما."
        : "اختر الموعد الجديد. يبقى السعر والسياسة كما هما."}</p>
      <label className="field"><span>اليوم</span>
        <select value={chosen} onChange={(e) => { setDay(e.target.value); setTime(""); }}>
          {days.map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}
        </select></label>
      <div className="svc-slots">{slotsOf.map((t) => {
        const same = chosen === b.date && t === b.time;
        const left = Number(svc.capacity) - placesTaken(state.bookingSlots || [], svc.id, chosen, t);
        const past = slotStart(chosen, t) <= Date.now();
        return <button type="button" key={t} disabled={same || left <= 0 || past} aria-pressed={time === t} onClick={() => setTime(t)}>
          <bdi dir="ltr">{t}</bdi><small>{same ? "الموعد الحالي" : past ? "انتهى" : left <= 0 ? "مكتمل" : `متاح ${left}`}</small></button>;
      })}</div>
      <div className="svc-acts">
        <button type="button" className="button outline svc-small" onClick={onClose}>تراجع</button>
        <button type="button" className="button gold svc-small" disabled={!time || !chosen}
          onClick={async () => { if (await act("booking.move", b.id, { date: chosen, time })) onClose(); }}>تأكيد الموعد الجديد</button>
      </div>
    </div>
  );
}

/** markVisits: للمالك الذي له زيارات حجزها كزائر قبل تسجيل خيله؛ تُميَّز بكلمة «زيارة» بجانب حجوزات خيله. */
export function MyBookings({ state, act, markVisits = false }: { state: State; act: Act; markVisits?: boolean }) {
  const { done, actFor } = useDone(act);
  const [cancelId, setCancelId] = useState("");
  const [moveId, setMoveId] = useState("");
  const list = [...(state.bookings || [])].sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  if (!list.length) return <section className="card" dir="rtl"><p className="muted svc-empty">لا توجد حجوزات.</p></section>;
  return (
    <section className="card" dir="rtl">
      {list.map((b) => {
        const shown = doneLabel(done, b);
        const canCancel = !shown && ["pending", "confirmed"].includes(b.status) && slotStart(b.date, b.time) > Date.now();
        const canMove = canCancel && !(b.status === "confirmed" && isLateCancellation(b, nowIso()));
        return (
          <div className="svc-bk" key={b.id}>
            <time><bdi dir="ltr">{b.time}</bdi></time>
            <span className="svc-nm"><Bidi text={b.serviceName} /><small>{dayLabel(b.date)} · {b.price > 0 ? `${money(b.price)} ر.س` : "مجاني"}{b.horseName ? ` · ${b.horseName}` : markVisits && b.who === "visitor" ? " · زيارة" : ""}</small></span>
            <Pill tone={shown ? "" : STATUS_TONE[b.status]}>{shown || BOOKING_STATUS[b.status as BookingStatus] || b.status}</Pill>
            {b.fee > 0 && <p className="svc-line svc-coral">رسوم {money(b.fee)} ر.س</p>}
            {b.status === "cancelled" && b.cancelledByStaff && <p className="svc-line svc-coral">ألغاه الإسطبل{b.cancelReason ? `: ${b.cancelReason}` : ""}</p>}
            <p className="svc-line muted">{b.price > 0 ? `السياسة: ${b.policy?.text}` : b.policy?.text || "حجز مجاني دون رسوم."}</p>
            {canCancel && cancelId !== b.id && moveId !== b.id && <div className="svc-acts">
              {canMove && <button type="button" className="button outline svc-small" onClick={() => setMoveId(b.id)}>تغيير الموعد</button>}
              <button type="button" className="button outline svc-small" onClick={() => setCancelId(b.id)}>إلغاء</button></div>}
            {cancelId === b.id && !shown && <CancelBox b={b} staffCancel={false} act={actFor(b, "تم الإلغاء")} onClose={() => setCancelId("")} />}
            {moveId === b.id && !shown && <MoveBox b={b} state={state} act={actFor(b, "تم تغيير الموعد")} staffMove={false} onClose={() => setMoveId("")} />}
          </div>
        );
      })}
    </section>
  );
}

function StaffBookingRow({ b, state, act, withDate, stableName }: { stableName: string; b: Row; state: State; act: Act; withDate?: boolean }) {
  const [cancel, setCancel] = useState(false);
  const [move, setMove] = useState(false);
  const { done, actFor } = useDone(act);
  const shown = doneLabel(done, b);
  const started = slotStart(b.date, b.time) <= Date.now();
  const today = todayKey();
  const who = b.who === "owner" ? `مالك · ${b.horseName}${b.price > 0 ? " · على حساب الخيل" : " · مجاني"}` : "زائر";
  return (
    <div className="svc-bk">
      <time><bdi dir="ltr">{b.time}</bdi></time>
      <span className="svc-nm">{b.who === "owner" ? b.ownerName : b.visitorName}<small>{withDate ? `${b.serviceName} · ${dayLabel(b.date)} · ` : ""}{who}</small></span>
      <Pill tone={shown ? "" : STATUS_TONE[b.status]}>{shown || BOOKING_STATUS[b.status as BookingStatus] || b.status}</Pill>
      {b.fee > 0 && <p className="svc-line svc-coral">رسوم {money(b.fee)} ر.س</p>}
      {(["confirmed","rejected","cancelled","reminder"] as const).filter(kind =>
        kind === "reminder" ? b.status === "confirmed" && !started : kind === b.status && (kind !== "cancelled" || b.cancelledByStaff)
      ).map(kind => <a key={kind} className="button outline svc-small" target="_blank" rel="noopener noreferrer"
        href={whatsappShareUrl(bookingMessage(kind, stableName, b), bookingPhone(state,b))}>
        {kind === "reminder" ? "إرسال تذكير عبر واتساب" : "إرسال عبر واتساب"}
      </a>)}
      {!shown && <div className="svc-acts">
        {b.status === "pending" && <>
          <button type="button" className="button outline svc-small" onClick={() => void actFor(b, BOOKING_STATUS.rejected)("booking.review", b.id, { decision: "reject" })}>رفض</button>
          <button type="button" className="button gold svc-small" onClick={() => void actFor(b, BOOKING_STATUS.confirmed)("booking.review", b.id, { decision: "confirm" })}>تأكيد</button>
        </>}
        {b.status === "confirmed" && b.date <= today && started && <>
          <button type="button" className="button danger svc-small" onClick={() => void actFor(b, BOOKING_STATUS.no_show)("booking.attendance", b.id, { attended: false })}>لم يحضر</button>
          <button type="button" className="button gold svc-small" onClick={() => void actFor(b, BOOKING_STATUS.attended)("booking.attendance", b.id, { attended: true })}>حضر</button>
        </>}
        {["pending", "confirmed"].includes(b.status) && !started && !cancel && !move && <>
          <button type="button" className="button outline svc-small" onClick={() => setMove(true)}>تغيير الموعد</button>
          <button type="button" className="button outline svc-small" onClick={() => setCancel(true)}>إلغاء</button></>}
      </div>}
      {cancel && !shown && <CancelBox b={b} staffCancel act={actFor(b, "تم الإلغاء")} onClose={() => setCancel(false)} />}
      {move && !shown && <MoveBox b={b} state={state} act={actFor(b, "تم تغيير الموعد")} staffMove onClose={() => setMove(false)} />}
    </div>
  );
}

export function PendingBookings({state,stableName,act}:{state:State;stableName:string;act:Act}) {
  const rows=state.bookings.filter(b=>b.status==="pending").sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time));
  return <section className="card"><h2>طلبات الحجوزات</h2>{rows.map(b=><StaffBookingRow key={b.id} b={b} state={state} act={act} stableName={stableName} withDate/>)}
    {!rows.length && <p>لا توجد حجوزات تنتظر التأكيد.</p>}</section>;
}

export function ManagerBookings({ state, act, stableName }: { stableName: string; state: State; act: Act }) {
  const today = todayKey();
  const [day, setDay] = useState(today);
  const bookings = state.bookings || [];
  const review: Act = async (action,id,data) => {
    const ok = await act(action,id,data);
    const booking = bookings.find(b => b.id === id);
    if (ok && booking && action === "booking.review") setDay(booking.date);
    return ok;
  };
  const pending = bookings.filter((b) => b.status === "pending").sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  // إسطبلي: آخر ٧ أيام (لتسجيل حضور فات) وكل نافذة الحجز القادمة (٣٠ يوماً).
  const days = Array.from({ length: 7 + BOOKING_WINDOW_DAYS }, (_, i) => addDays(today, i - 7));
  const services = (state.services || []).filter((x) => x.kind === "booking");
  return (
    <div dir="rtl">
      {!!pending.length && <>
        <div className="svc-sec"><span>بانتظار تأكيدك ({pending.length})</span></div>
        <section className="card">{pending.map((b) => <StaffBookingRow stableName={stableName} key={b.id} b={b} state={state} act={review} withDate />)}</section>
      </>}
      <div className="svc-sec"><span>جدول الحجوزات</span></div>
      <section className="card">
        <div className="svc-days">{days.map((d) => (
          <button type="button" key={d} aria-pressed={d === day} onClick={() => setDay(d)}>{DAY_NAMES[weekday(d)].replace("ال", "")}<b>{Number(d.slice(8))}</b></button>
        ))}</div>
        {!services.length && <p className="muted svc-empty">أضف خدمة حجز من قائمة الخدمات.</p>}
        {services.map((s) => {
          const dayBookings = bookings.filter((b) => b.serviceId === s.id && b.date === day && b.status !== "pending");
          // إسطبلي: حجوزات يوم أُزيل من أيام العمل تبقى ظاهرة هنا ليُتابَع حضورها أو إلغاؤها.
          if (!s.days?.includes(weekday(day)) && !dayBookings.length) return <p className="muted small svc-gap" key={s.id}><b><Bidi text={s.name} /></b>: لا يوجد عمل في هذا اليوم.</p>;
          const times = [...new Set([...(s.days?.includes(weekday(day)) ? generateSlots(s as any) : []), ...dayBookings.map((b) => b.time)])].sort();
          return (
            <div key={s.id} className="svc-gap">
              <h3 className="svc-sub"><Bidi text={s.name} /> <small className="muted">· {s.capacity} في الموعد</small></h3>
              {times.map((t) => {
                const here = bookings.filter((b) => b.serviceId === s.id && b.date === day && b.time === t && b.status !== "pending");
                const taken = placesTaken(state.bookingSlots || [], s.id, day, t);
                return (
                  <div key={t} className="svc-slotline">
                    <div className="spread"><b><bdi dir="ltr">{t}</bdi></b>
                      {here.length || taken >= s.capacity ? null : <small className="muted">متاح</small>}
                      <Pill tone={taken >= s.capacity ? "coral" : taken ? "gold" : ""}>{taken}/{s.capacity}</Pill></div>
                    {here.map((b) => <StaffBookingRow stableName={stableName} key={b.id} b={b} state={state} act={act} />)}
                  </div>
                );
              })}
            </div>
          );
        })}
      </section>
    </div>
  );
}

function AccountLines({ lines }: { lines: Row[] }) {
  return (
    <table className="svc-lines"><tbody>
      {lines.map((l) => (
        <tr key={l.id}><td><Bidi text={l.name} /><small>{dayLabel(l.date)}{l.remaining > 0 ? ` · المتبقي ${money(l.remaining)} ر.س` : " · سُدد"}</small></td><td>{money(l.amount)} ر.س</td></tr>
      ))}
    </tbody></table>
  );
}

export function VisitorAccounts({ state, act, admin = false }: { state: State; act: Act; admin?: boolean }) {
  const [open, setOpen] = useState("");
  // إسطبلي: مسودة الدفعة لكل حساب على حدة (كانت تنتقل لحساب الزائر التالي).
  const [pay, setPay] = useState<{ account: string; amount: string; method: string }>({ account: "", amount: "", method: "cash" });
  const [voiding, setVoiding] = useState<{ id: string; reason: string }>({ id: "", reason: "" });
  const accounts = [...(state.visitorAccounts || [])].map((a) => ({ a, b: visitorBalance(a) }))
    .sort((x, y) => y.b.balance - x.b.balance || String(x.a.displayName).localeCompare(String(y.a.displayName), "ar"));
  if (!accounts.length) return <section className="card" dir="rtl"><p className="muted svc-empty">لا توجد حسابات زوار بعد. يُنشأ الحساب مع أول حجز للزائر.</p></section>;
  return (
    <div dir="rtl">
      <div className="svc-tip">تُسجّل دفعات الزوار في حساباتهم عند استلامها في الإسطبل.</div>
      {accounts.map(({ a, b }) => (
        <section className="card" key={a.id}>
          <button type="button" className="svc-acc-head" onClick={() => { setOpen(open === a.id ? "" : a.id); setPay({ account: "", amount: "", method: "cash" }); setVoiding({ id: "", reason: "" }); }}>
            <span><b>{a.displayName}</b><small className="muted">{a.phone ? <bdi dir="ltr">{a.phone}</bdi> : "حساب في التطبيق"}</small></span>
            <span className={`svc-price ${b.balance > 0 ? "svc-coral" : ""}`}>{money(b.balance)} <small>ر.س</small></span>
          </button>
          {b.blocked && <p className="small svc-coral">عليه رسوم عدم حضور أو إلغاء متأخر بقيمة {money(b.unpaidFees)} ر.س، ولا يمكنه الحجز حتى سدادها.</p>}
          {open === a.id && (
            <>
              {b.lines.length ? <AccountLines lines={b.lines} /> : <p className="muted small">لا توجد مستحقات.</p>}
              {!!(a.payments || []).filter((p: Row) => !p.void).length && <p className="muted small">المدفوع: {money(b.paid)} ر.س</p>}
              {admin && ((a.payments || []) as Row[]).filter((p) => !p.void).map((p) => (
                <div className="svc-line" key={p.id}>
                  <span>دفعة {money(p.amount)} ر.س · {dayLabel(p.paidAt)} · {({cash:"نقدًا",transfer:"تحويل",card:"بطاقة",other:"أخرى"} as Record<string,string>)[p.method] || "غير محددة"}</span>
                  {voiding.id === p.id ? (
                    <div className="svc-confirm">
                      <label className="field"><span>سبب إلغاء الدفعة</span><input value={voiding.reason} onChange={(e) => setVoiding({ id: p.id, reason: e.target.value })} /></label>
                      <div className="svc-acts">
                        <button type="button" className="button outline svc-small" onClick={() => setVoiding({ id: "", reason: "" })}>تراجع</button>
                        <button type="button" className="button danger svc-small" disabled={!voiding.reason.trim()} onClick={async () => {
                          if (await act("visitor.payment.void", a.id, { paymentId: p.id, reason: voiding.reason })) setVoiding({ id: "", reason: "" });
                        }}>إلغاء الدفعة</button>
                      </div>
                    </div>
                  ) : <button type="button" className="svc-link" onClick={() => setVoiding({ id: p.id, reason: "" })}>إلغاء الدفعة</button>}
                </div>
              ))}
              {b.balance > 0 && (
                <div className="svc-two svc-pay">
                  <label className="field"><span>مبلغ الدفعة</span>
                    <DecimalInput min={0} value={pay.account === a.id ? pay.amount : String(b.balance)} onChange={(e) => setPay({ ...pay, account: a.id, amount: e.target.value })} /></label>
                  <label className="field"><span>طريقة الدفع</span>
                    <select value={pay.account === a.id ? pay.method : "cash"} onChange={(e) => setPay({ account: a.id, amount: pay.account === a.id ? pay.amount : String(b.balance), method: e.target.value })}>
                      <option value="cash">نقدًا</option><option value="transfer">تحويل</option><option value="card">بطاقة</option><option value="other">أخرى</option>
                    </select></label>
                  <button type="button" className="button gold svc-full" disabled={pay.account===a.id && !(Number(pay.amount)>0 && Number(pay.amount)<=b.balance)} onClick={async () => {
                    const mine = pay.account === a.id;
                    if (await act("visitor.payment", a.id, { amount: Number(mine ? pay.amount : b.balance), method: mine ? pay.method : "cash" })) {
                      // إسطبلي: بعد نجاح الدفعة يظهر الباقي من سجل الحساب، وتبقى المسودة عند تعذر الإرسال.
                      setPay(current => current === pay ? { account: "", amount: "", method: "cash" } : current);
                    }
                  }}>تسجيل الدفعة</button>
                </div>
              )}
            </>
          )}
        </section>
      ))}
    </div>
  );
}

/** حساب زيارات العضو نفسه. الزائر يراه دائماً؛ ومن صار مالكاً يراه إن كان له حساب زائر سابق (بعنوان يميّزه عن حساب خيله). */
export function VisitorOwnAccount({ state, actor }: { state: State; actor: Actor }) {
  const account = (state.visitorAccounts || []).find((x) => x.visitorId === actor.uid);
  const b = visitorBalance(account);
  if (actor.role !== "visitor" && !account) return null;
  return (
    <div dir="rtl" aria-label="حساب الزيارات">
      {actor.role !== "visitor" && <div className="svc-sec"><span>حساب زياراتك السابقة</span></div>}
      <section className="svc-hero"><small>المبلغ المستحق</small><div className="svc-big">{money(b.balance)}<small>ر.س</small></div>
        <small>يُسدّد المبلغ في الإسطبل</small></section>
      {b.blocked && <div className="svc-bad"><b>الحجز موقوف مؤقتًا</b>سدّد رسوم عدم الحضور أو الإلغاء المتأخر ({money(b.unpaidFees)} ر.س) لتتمكن من الحجز.</div>}
      <section className="card"><h2>البنود</h2>{b.lines.length ? <AccountLines lines={b.lines} /> : <p className="muted small">لا توجد مستحقات.</p>}
        {b.paid > 0 && <p className="muted small">المدفوع: {money(b.paid)} ر.س</p>}</section>
    </div>
  );
}

/** Staff page: catalogue, bookings and visitor accounts. Owners: book and my bookings. */
export function ServicesPage({ state, actor, act, stableName, initialTab }: { initialTab?:string; stableName: string; state: State; actor: Actor; act: Act }) {
  const staffView = actor.role === "admin" || actor.role === "employee";
  const pendingCount = (state.bookings || []).filter((b) => b.status === "pending").length;
  const tabs: [string, string][] = staffView
    ? [["today","خدمات اليوم"],["catalogue", "الخدمات"], ["bookings", "الحجوزات"], ["new", "حجز جديد"], ["visitors", "حسابات الزوار"]]
    : [["book", "حجز موعد"], ["mine", "حجوزاتي"]];
  const [tab, setTab] = useState(tabs.find(([id]) => id === initialTab)?.[0] || tabs[0][0]);
  return (
    <div dir="rtl">
      <div className="svc-tabs" role="group" aria-label="أقسام الخدمات">
        {tabs.map(([k, l]) => <button type="button" key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}
          {k === "bookings" && pendingCount > 0 && <span className="svc-n">{pendingCount}</span>}</button>)}
      </div>
      {tab === "today" && <ServiceDayPanel state={state} act={act}/>}
      {tab === "catalogue" && <ServiceCatalogue state={state} actor={actor} act={act} />}
      {tab === "bookings" && <ManagerBookings stableName={stableName} state={state} act={act} />}
      {tab === "new" && <BookingFlow state={state} actor={actor} act={act} mode="staff" />}
      {tab === "visitors" && <VisitorAccounts state={state} act={act} admin={actor.role === "admin"} />}
      {tab === "book" && <BookingFlow state={state} actor={actor} act={act} mode="owner" />}
      {tab === "mine" && <MyBookings state={state} act={act} markVisits />}
    </div>
  );
}

/* ======================= Horse services ======================= */

export function HorseServicesPanel({ state, horse, actor, act }: { state: State; horse: Row; actor: Actor; act: Act }) {
  const staffView = actor.role === "admin" || actor.role === "employee";
  const admin = actor.role === "admin";
  const month = todayKey().slice(0, 7);
  const [editing, setEditing] = useState(false);
  const [record, setRecord] = useState<{ serviceId: string; quantity: string; date: string } | null>(null);
  const [cancelId, setCancelId] = useState("");
  const [reason, setReason] = useState("");
  const catalogue = (state.services || []).filter((x) => x.kind === "horse" && x.id !== BOARDING_SERVICE_ID);
  const current = ((horse.services || []) as Row[]).map((e) => ({ e, price: subscriptionPrice(e, month) })).filter((x) => x.price !== null);
  const charges = [...((horse.serviceCharges || []) as Row[])].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 30);
  const perUse = catalogue.filter((x) => x.billing === "per_use" && x.active !== false);
  const billable = ["boarding", "boarding_breeding"].includes(horse.status);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const startEdit = () => {
    setDraft(Object.fromEntries(current.map(({ e, price }) => [e.serviceId, String(price)])));
    setEditing(true);
  };
  if (!staffView && !current.length && !charges.length) return null;
  const recSvc = record ? perUse.find((x) => x.id === record.serviceId) : undefined;
  const recPrice = recSvc && record ? perUsePrice(horse, recSvc, record.date.slice(0, 7)) : 0;
  return (
    <section className="svc-horse" dir="rtl" aria-label="خدمات الخيل">
      <div className="spread"><h3>الخدمات</h3>
        {admin && billable && !editing && <button type="button" className="button outline svc-small" onClick={startEdit}>تعديل الخدمات والأسعار</button>}</div>
      {editing ? (
        <div>
          <p className="muted small">السعر الذي تحدده هنا خاص بهذا الخيل، ويسري من الشهر الحالي. الأشهر السابقة لا تتغير.</p>
          {catalogue.filter((x) => x.active !== false || draft[x.id] !== undefined).map((x) => (
            <div className="svc-req" key={x.id}>
              <label className="svc-check"><input type="checkbox" checked={draft[x.id] !== undefined}
                onChange={(e) => setDraft((d) => { const n = { ...d }; if (e.target.checked) n[x.id] = String(x.price); else delete n[x.id]; return n; })} />
                <span><Bidi text={x.name} /><small>{x.billing === "monthly" ? "شهرية" : `بالمرة / ${unitLabel(x.unit)}`}</small></span></label>
              <DecimalInput min={0} aria-label={`سعر ${x.name}`} disabled={draft[x.id] === undefined}
                value={draft[x.id] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [x.id]: e.target.value }))} />
            </div>
          ))}
          <div className="svc-acts">
            <button type="button" className="button outline svc-small" onClick={() => setEditing(false)}>إلغاء</button>
            <button type="button" className="button gold svc-small" onClick={async () => {
              const services = Object.entries(draft).map(([serviceId, price]) => ({ serviceId, price: Number(price) }));
              if (await act("horse.services.save", horse.id, { services })) setEditing(false);
            }}>حفظ</button>
          </div>
        </div>
      ) : current.length ? (
        <table className="svc-lines"><tbody>{current.map(({ e, price }) => (
          <tr key={e.serviceId}><td><Bidi text={e.name} /><small>{e.billing === "monthly" ? "شهرية ثابتة" : `بالمرة / ${unitLabel(e.unit)}`}</small></td>
            <td>{money(price)} ر.س</td></tr>
        ))}</tbody></table>
      ) : <p className="muted small">لا توجد خدمات إضافية مسجلة لهذا الخيل.</p>}
      {staffView && billable && perUse.length > 0 && !record && (
        <button type="button" className="button outline" onClick={() => setRecord({ serviceId: perUse[0].id, quantity: "1", date: todayKey() })}>تسجيل خدمة بالمرة</button>
      )}
      {record && recSvc && (
        <div className="svc-record">
          <div className="svc-two">
            <label className="field"><span>الخدمة</span>
              <select value={record.serviceId} onChange={(e) => setRecord({ ...record, serviceId: e.target.value })}>
                {perUse.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select></label>
            <label className="field"><span>الكمية ({unitLabel(recSvc.unit)})</span>
              <input type="number" min={1} step={1} value={record.quantity} onChange={(e) => setRecord({ ...record, quantity: e.target.value })} /></label>
          </div>
          <label className="field"><span>التاريخ</span><input type="date" max={todayKey()} value={record.date} onChange={(e) => setRecord({ ...record, date: e.target.value })} /></label>
          <p className="small">السعر: {money(recPrice)} ر.س · الإجمالي: <b>{money(recPrice * Number(record.quantity || 0))} ر.س</b> على حساب الخيل</p>
          <div className="svc-acts">
            <button type="button" className="button outline svc-small" onClick={() => setRecord(null)}>إلغاء</button>
            <button type="button" className="button gold svc-small" onClick={async () => {
              if (await act("service.record", undefined, { horseId: horse.id, serviceId: recSvc.id, quantity: Number(record.quantity), date: record.date, expectedUnitPrice: recPrice })) setRecord(null);
            }}>تسجيل</button>
          </div>
        </div>
      )}
      {!!charges.length && (
        <>
          <h4 className="svc-sub">آخر الخدمات المسجلة</h4>
          {charges.map((c) => (
            <div className="svc-charge" key={c.id}>
              <div className="spread"><span><Bidi text={chargeLabel(c)} /><small className="muted"> · {dayLabel(c.date)}</small></span>
                <b className={c.cancelled ? "svc-strike" : ""}>{money(c.amount)} ر.س</b></div>
              {c.cancelled && <small className="muted">ملغاة: {c.cancelReason}</small>}
              {admin && !c.cancelled && c.source === "record" && cancelId !== c.id && (
                <button type="button" className="svc-link" onClick={() => { setCancelId(c.id); setReason(""); }}>إلغاء التسجيل</button>
              )}
              {cancelId === c.id && (
                <div className="svc-confirm">
                  <label className="field"><span>سبب الإلغاء</span><input value={reason} onChange={(e) => setReason(e.target.value)} /></label>
                  <div className="svc-acts">
                    <button type="button" className="button outline svc-small" onClick={() => setCancelId("")}>تراجع</button>
                    <button type="button" className="button danger svc-small" onClick={async () => { if (await act("service.record.cancel", horse.id, { chargeId: c.id, reason })) setCancelId(""); }}>إلغاء التسجيل</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </section>
  );
}

/* ======================= Registration requests ======================= */

export function RegistrationRequestForm({ state, act, onDone, needTerms = false, waitlist=false }: { waitlist?:boolean; state: State; act: Act; onDone: () => void; /** مالك الخيل أو الزائر يوافق على شروط الإيواء قبل الإرسال. */ needTerms?: boolean }) {
  const [consent, setConsent] = useState<Consent>(NO_TERMS);
  const options = (state.services || []).filter((x) => x.kind === "horse" && x.active !== false && x.inRegistration && x.id !== BOARDING_SERVICE_ID);
  const boarding = boardingDefaultPrice(state);
  const [v, setV] = useState({ horseName: "", age: "", requestType: "boarding", registrationNum: "", notes: "" });
  const [sel, setSel] = useState<string[]>([]);
  const chosen = options.filter((x) => sel.includes(x.id));
  const monthly = boarding + chosen.filter((x) => x.billing === "monthly").reduce((n, x) => n + Number(x.price), 0);
  const perUse = chosen.filter((x) => x.billing === "per_use");
  return (
    <div dir="rtl" className="svc-form">
      <label className="field"><span>اسم الخيل</span><input value={v.horseName} onChange={(e) => setV({ ...v, horseName: e.target.value })} /></label>
      <label className="field"><span>العمر</span><input value={v.age} onChange={(e) => setV({ ...v, age: e.target.value })} /></label>
      <label className="field"><span>نوع الإيواء</span>
        <select value={v.requestType} onChange={(e) => setV({ ...v, requestType: e.target.value })}>
          <option value="boarding">إيواء</option><option value="boarding_breeding">إيواء وتشبيه</option>
        </select></label>
      <label className="field"><span>رقم التسجيل</span><input value={v.registrationNum} onChange={(e) => setV({ ...v, registrationNum: e.target.value })} /></label>
      <label className="field"><span>ملاحظات</span><textarea value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></label>
      {options.length > 0 && <>
        <h3 className="svc-sub">الخدمات</h3>
        <label className="svc-check"><input type="checkbox" checked disabled /><span><b>الإيواء</b>{boarding ? ` · ${money(boarding)} ر.س بالشهر` : ""}<small>أساسية</small></span></label>
        {options.map((x) => (
          <label className="svc-check" key={x.id}><input type="checkbox" checked={sel.includes(x.id)}
            onChange={(e) => setSel((s) => e.target.checked ? [...s, x.id] : s.filter((y) => y !== x.id))} />
            <span><b><Bidi text={x.name} /></b> · {money(x.price)} ر.س {x.billing === "monthly" ? "بالشهر" : `/ ${unitLabel(x.unit)}`}{x.description && <small>{x.description}</small>}</span></label>
        ))}
        {boarding > 0 && <div className="svc-hero"><small>التقدير الشهري</small><div className="svc-big">{money(monthly)}<small>ر.س بالشهر</small></div>
          {perUse.length > 0 && <small>+ {perUse.map((x) => x.name).join(" و")} حسب الاستخدام</small>}</div>}
      </>}
      <p className="muted small">تراجع الإدارة الطلب وتؤكد الأسعار. بعد موافقتك يُسجَّل الخيل ويظهر في حسابك.</p>
      {needTerms && <TermsConsent kind="boarding" onChange={setConsent} />}
      <button type="button" className="button gold" disabled={!v.horseName.trim() || !v.age.trim() || (needTerms && !consent.ready)}
        onClick={async () => { if (await act("request.create", undefined, { ...v, waitlist, services: sel, ...(needTerms && consent.version ? { termsVersion: consent.version } : {}) })) onDone(); }}>إرسال الطلب</button>
    </div>
  );
}

export function RequestReviewForm({ state, request, act, onDone }: { state: State; request: Row; act: Act; onDone: () => void }) {
  const options = (state.services || []).filter((x) => x.kind === "horse" && x.id !== BOARDING_SERVICE_ID && (x.active !== false || (request.services || []).some((r: Row) => r.serviceId === x.id)));
  const [fee, setFee] = useState(String(request.boardingFee ?? (boardingDefaultPrice(state) || "")));
  const [notes, setNotes] = useState(request.supervisorNotes || "");
  const [decision, setDecision] = useState("awaiting_owner_approval");
  const [missing, setMissing] = useState("");
  const [prices, setPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(((request.services || []) as Row[]).map((x) => [x.serviceId, String(x.price)])));
  return (
    <div dir="rtl" className="svc-form">
      <label className="field"><span>رسوم الإيواء الشهرية</span><DecimalInput min={0} value={fee} onChange={(e) => setFee(e.target.value)} /></label>
      {options.length > 0 && <>
        <h3 className="svc-sub">الخدمات</h3>
        <p className="muted small">الخدمات التي طلبها المالك محددة. يمكنك تعديل السعر لهذا الخيل قبل إرسال العرض.</p>
        {options.map((x) => (
          <div className="svc-req" key={x.id}>
            <label className="svc-check"><input type="checkbox" checked={prices[x.id] !== undefined}
              onChange={(e) => setPrices((p) => { const n = { ...p }; if (e.target.checked) n[x.id] = String(x.price); else delete n[x.id]; return n; })} />
              <span><Bidi text={x.name} /><small>{x.billing === "monthly" ? "شهرية" : `بالمرة / ${unitLabel(x.unit)}`}{(request.services || []).some((r: Row) => r.serviceId === x.id) ? " · طلبها المالك" : ""}</small></span></label>
            <DecimalInput min={0} aria-label={`سعر ${x.name}`} disabled={prices[x.id] === undefined}
              value={prices[x.id] ?? ""} onChange={(e) => setPrices((p) => ({ ...p, [x.id]: e.target.value }))} />
          </div>
        ))}
      </>}
      <label className="field"><span>ملاحظات الإدارة للمالك</span><textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <label className="field"><span>القرار</span>
        <select value={decision} onChange={(e) => setDecision(e.target.value)}>
          <option value="awaiting_owner_approval">إرسال العرض للمالك</option><option value="rejected">رفض الطلب</option>
        </select></label>
      {missing && <p className="notice" role="alert">{missing}</p>}
      <button type="button" className="button gold" onClick={async () => {
        // إسطبلي: الحقل الفارغ كان يُرسل عرضاً بصفر (Number("") = 0). العرض يحتاج رسوماً وأسعاراً مكتوبة؛ الرفض وحده بلا رسوم.
        if (decision !== "rejected") {
          if (!fee.trim()) { setMissing("اكتب رسوم الإيواء الشهرية"); return; }
          const empty = options.find((x) => prices[x.id] !== undefined && !String(prices[x.id]).trim());
          if (empty) { setMissing(`اكتب سعر «${empty.name}» أو ألغِ اختيارها`); return; }
        }
        setMissing("");
        const services = Object.entries(prices).map(([serviceId, price]) => ({ serviceId, price: Number(price) }));
        if (await act("request.review", request.id, { boardingFee: fee.trim() === "" ? "" : Number(fee), supervisorNotes: notes, status: decision, services })) onDone();
      }}>حفظ المراجعة</button>
    </div>
  );
}

export function RequestServicesSummary({ request }: { request: Row }) {
  const list = (request.services || []) as Row[];
  if (!list.length) return null;
  return (
    <table className="svc-lines" dir="rtl"><tbody>{list.map((x) => (
      <tr key={x.serviceId}><td><Bidi text={x.name} /><small>{x.billing === "monthly" ? "شهرية" : `بالمرة / ${unitLabel(x.unit)}`}</small></td>
        <td>{money(x.price)} ر.س{ x.schedule && <small>{scheduleLabel(x.schedule)}</small>}</td></tr>
    ))}</tbody></table>
  );
}
export const requestServicesText = (r: Row) => ((r.services || []) as Row[])
  .map((x) => `${x.name} ${money(x.price)} ر.س ${x.billing === "monthly" ? "شهريًا" : `لكل ${unitLabel(x.unit)}`}${x.schedule?" · "+scheduleLabel(x.schedule):""}`).join("، ");

export function useServiceCounts(state: State) {
  return useMemo(() => ({
    pendingBookings: (state.bookings || []).filter((b) => b.status === "pending").length,
  }), [state.bookings]);
}
