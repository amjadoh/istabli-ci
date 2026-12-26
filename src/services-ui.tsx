import { useAllow } from "./member-allow";
import { readsStaffLedger } from "./member-scope";
import { direction as interfaceDirection } from "./i18n";
import { chargeMode, missingSchedule, suggestedDays } from "../functions/src/service-schedule";
import { TIMES_COMPLETE, agreedTimes, countTimes, latestTimes, maxRecorded, reducedFrom } from "../functions/src/service-times";
import { changedService, changedServiceText } from "../functions/src/boarding-offer";
import { ALL_TIMES, HorseDaysField, ServiceTimesField, daysEnough, daysShort, offeredTimes, timesText, timesValue } from "./service-times";
import { DateInput } from "./date-input";
import { t as message, language } from "./i18n";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import { ATTENDANCE_CHANGED, BOOKING_HORSE_NOT_YOURS, bookingConfirmProblem, bookingOwnerChanged, requestedServices } from "../functions/src/service-commands";
import { CircleCheck } from "lucide-react";
import { ownBookingsOrder, upcomingBooking } from "./list-order";
import { originalDateText, savedName } from "./item-names";
import { countPhrase, displayNumber, displayPhone, displayAmount, displayMonthName, peopleCount, riyals } from "./format";
/**
 * Services section: the stable's catalogue, horse services (monthly or per
 * use) and bookings for owners and visitors. Every write goes through the
 * server; this file only shows data and collects input.
 */
import { DecimalInput } from "./decimal-input";
import {scheduleLabel,BOOKING_STATUS,DAY_NAMES,DAY_SHORT,DURATION_LABELS,SERVICE_UNITS,chargeLabel,zeroChargeNote,timeLeftText,unitLabel,unitText,priceText,policyDisplay} from "./service-copy";
import {ServiceDayPanel} from "./service-day";
import { bookingMessage, bookingPhone, whatsappShareUrl } from "./whatsapp-messages";
import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { weekColumns } from "./week-columns";
import { offerVersion, staff, type Actor, type Row, type State } from "../functions/src/domain";
import { staffServiceCancelProblem } from "../functions/src/staff-rules";
import { afterClosing, inClosedMonth, openFromProblem } from "../functions/src/periods";
import { businessDay } from "../functions/src/dates";
import {
  BOARDING_SERVICE_ID, boardingPrice, BOOKING_WINDOW_DAYS, BREAK_OPTIONS, OPEN_BOOKING,
  FREE_HOURS_OPTIONS, PERCENT_OPTIONS, SESSION_DURATIONS, addDays,
  bookingFee, bookingPolicy, bookingPrice, generateSlots, hoursUntil, isLateCancellation, perUsePrice,
  placesTaken, slotStart, subscribedPrice, upcomingServiceBookings, upcomingVisitorAmount, visitorBalance, weekday,
  type BookingStatus, type NoShowRule,
} from "../functions/src/services";
import { DayPicker } from "./day-picker";
import { lateEntry, LateEntryNotice } from "./late-entry";
import { ownerCharges } from "../functions/src/accounts";
import { ownerOnDate, waiverReason } from "../functions/src/owner-transfer";
import { LeaveAsk } from "./leave-ask";
import { bookingDay, bookingMissing, recordableServices, requestMissing, slotNote } from "./service-rules";
import "./services.css";
import { confirmedBookingQuote, type BookingQuote } from "./booking-quote";
import { StopReview } from "./booking-stop";
import { Bidi } from "./bidi";
import { billingStartDay } from "../functions/src/boarding";
import { ServicePauses } from "./service-pause-ui";
import { ServiceScheduleField, ServiceScheduleNote, ServiceStartField, ServiceStartLine, serviceStartToday, serviceStopPreview } from "./service-start-ui";
import { holderNames, openedOwners, ownerCheck, ownershipChangedText, seenOwnership, useFormRequest, usePinned, useSeen, type OpenedOwners } from "./ownership-pin";
import { OwnerConfirm, saveOnOwner } from "./owner-confirm";
import { SavedRecord, similarAsk, type SavedCommand, type Ticket } from "./saved-record";
import { AttendanceBox, AttendanceButtons, AttendanceUndoneLine, FeeWaiverLine, RejectBox, UndoAttendanceBox, WaiveFeeBox, bookingSeen, canUndoAttendance, canWaiveFee } from "./booking-confirm";
import { BillingStartQuestion, InfoTip, billingStartDate, defaultBillingMonth } from "./billing-start";
import { stableSetup } from "../functions/src/stable-setup";
import { TermsConsent, NO_TERMS, type Consent } from "./terms-ui";
/** نص رسالة خادم بلغة الواجهة. */
const serverText = (text: string) => renderServerMessage(describeServerMessage(text), language) || text;

/** `ticket`: معرّف النموذج، ثابت طوال فتحه، ومن يعرض ما كان محفوظًا (T-157). */
export type Act = (action: string, id?: string, data?: Record<string, any>, ticket?: Ticket) => Promise<boolean>;
/** إسطبلي (E-28): أمر يُسأل عنه في نافذة التأكيد قبل تنفيذه: العنوان، وما يُسأل عنه باسمه ومبلغه، والأمر. `danger` (الافتراضي): رفض أو سحب. */
export type Ask = (title: string, what: ReactNode, action: string, id: string, data: Record<string, any>, danger?: boolean) => void;
// إسطبلي (الجولة ٣٢، E-16): مبالغ الخدمات بمنزلتين كالكشف وبقية التطبيق («150.00» لا «150»).
const money = displayAmount;
const nowIso = () => new Date().toISOString();
const todayKey = () => businessDay(nowIso());
const dayLabel = (key: string) => {
  const d = new Date(`${key}T12:00:00Z`);
  return `${DAY_NAMES[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const STATUS_TONE: Record<string, string> = {
  pending: "gold", confirmed: "teal", attended: "teal", no_show: "coral", late_cancelled: "coral", cancelled: "", rejected: "coral",
};
export { Bidi };

/* نتيجة عملية على حجز نجحت في الخادم ولم تصل بياناتها للشاشة بعد: الشاشة تنتظر وصول كل بيانات
 * العملية معًا قبل عرضها (قد يستغرق ثوانٍ)، فنعرض النتيجة فورًا ونخفي الأزرار، وتختفي تلقائيًا حين يتغيّر الحجز. */
type Done = Record<string, { key: string; label: string }>;
const bookingKey = (b: Row) => `${b.status}|${b.date}|${b.time}|${b.updatedAt || ""}`;
const doneLabel = (done: Done, b: Row) => (done[b.id]?.key === bookingKey(b) ? done[b.id].label : "");
function useDone(act: Act) {
  const [done, setDone] = useState<Done>({});
  const actFor = (b: Row, label: string): Act => async (action, id, data, ticket) => {
    const ok = await act(action, id, data, ticket);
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
const servicesByKind = (state: State, kind: "horse" | "booking") =>
  (state.services || []).filter((x) => x.kind === kind)
    .sort((a, b) => (a.id === BOARDING_SERVICE_ID ? -1 : b.id === BOARDING_SERVICE_ID ? 1 : String(a.createdAt).localeCompare(String(b.createdAt))));
const BOARDING_TYPES = ["boarding", "boarding_breeding"];
export const boardingDefaultPrice = (state: State, type: unknown = "boarding") => boardingPrice(state.services, type) ?? 0;
/** إسطبلي (D-142): خيل جديد تغيّر نوع إيوائه: رسومه سعر النوع الجديد، إلا رسومًا كتبها المستخدم (`typed`) ولو طابقت سعرًا في الدليل. */
export const boardingTypePatch = (state: State, status: string, typed: boolean) =>
  BOARDING_TYPES.includes(status) && !typed && boardingPrice(state.services, status) !== undefined ? { boardingFee: boardingDefaultPrice(state, status) } : {};

/* ======================= Manager: catalogue ======================= */

function ServiceRow({ s, manager, viewer, onEdit }: { s: Row; manager: boolean; viewer?: "owner" | "visitor"; onEdit?: () => void }) {
  const pills: ReactNode[] = [];
  if (s.kind === "horse") {
    pills.push(<Pill key="b" tone={s.billing === "monthly" ? "teal" : "gold"}>{s.billing === "monthly" ? message("fixedMonthly") : message("perUse2")}</Pill>);
    if (manager) pills.push(<Pill key="r" tone={s.inRegistration ? "" : "coral"}>{s.inRegistration ? message("shownOnRegistrationRequests") : message("hiddenOnRegistrationRequests")}</Pill>);
    if (s.id === BOARDING_SERVICE_ID && manager) pills.push(<Pill key="d">{message("defaultPriceForNewHorses")}</Pill>);
    if (s.id === BOARDING_SERVICE_ID && s.breedingPrice != null) pills.push(<Pill key="bb" tone="teal">{message("boardingAndBreeding")}: {priceText(s, s.breedingPrice)}</Pill>);
  } else {
    pills.push(<Pill key="d" tone="teal">{DURATION_LABELS[s.duration] || message("servicesuiText13", {value1: s.duration})}</Pill>);
    pills.push(<Pill key="h"><bdi dir="ltr">{s.from}–{s.to}</bdi></Pill>);
    pills.push(<Pill key="c">{peopleCount(s.capacity)} {message("perAppointment")}</Pill>);
    if (manager) {
      pills.push(s.ownerFree ? <Pill key="o" tone="teal">{message("freeForHorseOwners")}</Pill> : <Pill key="o">{message("ownerPrice")} {money(s.ownerPrice)} {message("currency")}</Pill>);
      pills.push(<Pill key="p" tone="gold">{message("freeCancellationHours", {hours: s.policy?.freeHours ?? ""})}</Pill>);
    }
  }
  if (s.active === false) pills.push(<Pill key="x" tone="coral">{message("paused")}</Pill>);
  const price = s.kind === "booking" ? bookingPrice(s, viewer === "owner" ? "owner" : "visitor") : Number(s.price);
  return (
    <div className="svc-row">
      <b><Bidi text={s.name} /></b>
      {s.kind === "booking" && viewer === "owner" && !price
        ? <span className="svc-price free">{message("free2")} <small>{message("forHorseOwners")}</small></span>
        : <span className="svc-price"><bdi className="sj-amt">{money(price)} <small>{message("currency")}</small></bdi> <small>{unitText(s)}{s.kind === "booking" && manager ? message("forVisitors") : ""}</small></span>}
      {s.description && <p dir="auto">{s.description}</p>}
      <div className="svc-pills">{pills}</div>
      {onEdit && <button type="button" className="button outline svc-edit" onClick={onEdit}>{message("edit")}</button>}
    </div>
  );
}

type ServiceDraft = Record<string, any>;
const DEFAULT_PERCENT = 50;
const validPercent = (n: unknown) => Number(n) >= 1 && Number(n) <= 100;
/** إسطبلي (العطل 77): اختيار «نسبة» يضع نسبة صالحة مع الاختيار. الخادم يحفظ 0 لغير النسبة، فكانت القائمة تعرض أول خيار (25%) والقيمة 0 فيُرفض الحفظ. */
export const feeRule = <R extends { percent?: unknown }>(rule: R, noShow: NoShowRule) =>
  ({ ...rule, noShow, percent: noShow === "percent" && !validPercent(rule.percent) ? DEFAULT_PERCENT : Number(rule.percent || 0) });
/** خيارات النسبة ومعها المحفوظة إن كانت غيرها، فالمعروض هو المحفوظ دائمًا. */
export const percentChoices = (saved: unknown) => [...new Set<number>([...PERCENT_OPTIONS, ...(validPercent(saved) ? [Number(saved)] : [])])].sort((a, b) => a - b);
const newDraft = (kind: "horse" | "booking"): ServiceDraft => ({
  kind, name: "", description: "", active: true,
  billing: "per_use", unit: "session", price: "", inRegistration: true,
  visitorPrice: "", ownerPrice: "", ownerFree: true, duration: 60, breakMinutes: 0,
  days: [6, 0, 1, 2, 3, 4], from: "16:00", to: "20:00", capacity: 2,
  policy: { freeHours: 12, noShow: "full", percent: DEFAULT_PERCENT },
});

export function ServiceForm({ initial, bookings, onSave, onCancel }: {
  initial: ServiceDraft; bookings: Row[]; onSave: (d: ServiceDraft) => Promise<boolean>; onCancel: () => void;
}) {
  const [f, setF] = useState<ServiceDraft>(() => structuredClone(initial));
  const isNew = !initial.id, boarding = initial.id === BOARDING_SERVICE_ID;
  // إسطبلي (العطل 61): «إلغاء» بعد كتابة لم تُحفظ يسأل.
  const [leaving, setLeaving] = useState(false);
  const cancel = () => JSON.stringify(f) === JSON.stringify(initial) ? onCancel() : setLeaving(true);
  const set = (patch: ServiceDraft) => setF((x) => ({ ...x, ...patch }));
  const setPolicy = (patch: ServiceDraft) => setF((x) => ({ ...x, policy: { ...x.policy, ...patch } }));
  const slots = generateSlots({ from: f.from, to: f.to, duration: Number(f.duration), breakMinutes: Number(f.breakMinutes) });
  const policy = { freeHours: Number(f.policy.freeHours), noShow: f.policy.noShow as NoShowRule, percent: Number(f.policy.percent),
    ...(f.policy.late ? { late: { noShow: f.policy.late.noShow as NoShowRule, percent: Number(f.policy.late.percent) } } : {}) };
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
    if (f.kind === "horse") Object.assign(d, { billing: f.billing, unit: f.unit, price: f.price, inRegistration: f.inRegistration, schedule:f.schedule||null, ...(boarding ? { breedingPrice: f.breedingPrice ?? null } : {}) });
    else Object.assign(d, {
      visitorPrice: f.visitorPrice, ownerFree: f.ownerFree, ownerPrice: f.ownerFree ? 0 : f.ownerPrice,
      duration: Number(f.duration), breakMinutes: Number(f.breakMinutes), days: f.days, from: f.from, to: f.to,
      capacity: Number(f.capacity), policy,
    });
    if (!await onSave(d)) setReviewed(null);
  };
  return (
    <section className="card svc-form" dir={interfaceDirection}>
      <div className="spread"><h2>{boarding ? message("defaultBoardingPrice") : isNew ? message("newService") : message("editService")}</h2>
        <button type="button" className="button outline svc-small" onClick={cancel}>{message("cancel")}</button></div>
      {leaving && <LeaveAsk onKeep={() => setLeaving(false)} onDiscard={onCancel} />}
      {isNew && (
        <div className="field"><span>{message("serviceType")}</span>
          <Seg label={message("serviceType")} value={f.kind} onChange={(kind) => set({ kind })}
            options={[["horse", message("horseService")], ["booking", message("bookingsForOwnersAndVisitors")]]} />
          <small className="muted">{f.kind === "horse"
            ? message("linkedToOneHorseAndBilledAlongside")
            : message("ownersAndVisitorsBookFromTheSchedule")}</small>
        </div>
      )}
      {!boarding && (
        <label className="field"><span>{message("serviceName")}</span>
          <input value={f.name} onChange={(e) => set({ name: e.target.value })}
            placeholder={f.kind === "horse" ? message("forExampleBoardingHorseWalkerSwimmingOr") : message("forExampleStableVisitRidingOrTraining")} />
        </label>
      )}
      <label className="field"><span>{message("shortDescription")}</span>
        <input value={f.description} onChange={(e) => set({ description: e.target.value })} placeholder={message("shownToOwnersOrVisitors")} />
      </label>
      {f.kind === "horse" ? (
        <>
          {!boarding && (
            <div className="field"><span>{message("serviceBilling")}</span>
              {isNew ? <Seg label={message("serviceBilling")} value={f.billing} onChange={(billing) => set({ billing })}
                options={[["monthly", message("fixedMonthly")], ["per_use", message("perUse2")]]} />
                : <b>{f.billing === "monthly" ? message("fixedMonthly") : message("perUse2")}</b>}
              <small className="muted">{f.billing === "monthly"
                ? message("addedToTheHorseSAccountEach")
                : message("staffRecordEachUseWithTheQuantity")}</small>
            </div>
          )}
          <div className="svc-two">
            <label className="field"><span>{boarding ? message("defaultMonthlyPrice") : f.billing === "monthly" ? message("monthlyPrice") : message("pricePerUse")}</span>
              <DecimalInput min={0} value={f.price} onChange={(e) => set({ price: e.target.value })} />
            </label>
            {boarding && <label className="field"><span>{message("breedingMonthlyPrice")}</span>
              <DecimalInput min={0} value={f.breedingPrice ?? ""} onChange={(e) => set({ breedingPrice: e.target.value })} />
              <small className="muted">{message("breedingPriceHint")}</small></label>}
            {f.billing === "per_use" && !boarding && (
              <label className="field"><span>{message("unit")}</span>
                <select value={f.unit} onChange={(e) => set({ unit: e.target.value })}>
                  {Object.entries(SERVICE_UNITS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </label>
            )}
          </div>
          {!boarding && <fieldset className="field"><legend>{message("trackServiceDelivery")}</legend>
            <select aria-label={message("trackDelivery")} value={f.schedule?.mode||""} onChange={e=>set({schedule:e.target.value?{days:f.schedule?.days||[0],time:f.schedule?.time||"08:00",mode:e.target.value}:null})}>
              <option value="">{message("noSchedule")}</option><option value="auto">{message("automaticallyAsScheduled")}</option><option value="confirm">{message("confirmedByStaff")}</option></select>
            {f.schedule && <><DayPicker label={message("trackServiceDelivery")} days={f.schedule.days} onChange={(days) => set({ schedule: { ...f.schedule, days } })} />
            <label>{message("timeInRiyadh")}<input type="time" value={f.schedule.time} onChange={e=>set({schedule:{...f.schedule,time:e.target.value}})}/></label>
            <small>{message("theScheduleAppliesToSubscriptionsWhoseDates")}</small></>}
          </fieldset>}
          {boarding ? (
            <p className="notice">{message("thisPriceIsSuggestedForNewHorses")}</p>
          ) : (
            <label className="svc-check"><input type="checkbox" checked={f.inRegistration} onChange={(e) => set({ inRegistration: e.target.checked })} />
              <span>{message("showOnHorseRegistrationRequests")}<small>{message("ownersCanSelectThisDuringHorseRegistration")}</small></span></label>
          )}
        </>
      ) : (
        <>
          <h3 className="svc-sub">{message("prices")}</h3>
          <div className="svc-two">
            <label className="field"><span>{message("visitorPrice")}</span>
              <DecimalInput min={0} value={f.visitorPrice} onChange={(e) => set({ visitorPrice: e.target.value })} /></label>
            <label className="field"><span>{message("horseOwnerPrice")}</span>
              <DecimalInput min={0} disabled={f.ownerFree} value={f.ownerFree ? 0 : f.ownerPrice} onChange={(e) => set({ ownerPrice: e.target.value })} /></label>
          </div>
          <label className="svc-check"><input type="checkbox" checked={f.ownerFree} onChange={(e) => set({ ownerFree: e.target.checked })} />
            <span>{message("freeForHorseOwners")}<small>{message("noBookingOrNoShowFeesFor")}</small></span></label>
          <h3 className="svc-sub">{message("schedule")}</h3>
          <label className="field"><span>{message("peoplePerAppointmentOwnersAndVisitorsCombined")}</span>
            <input type="number" min={1} value={f.capacity} onChange={(e) => set({ capacity: e.target.value })} /></label>
          <div className="field"><span>{message("sessionLength")}</span>
            <Seg label={message("sessionLength")} value={Number(f.duration)} onChange={(duration) => set({ duration })}
              options={SESSION_DURATIONS.map((d) => [d, DURATION_LABELS[d]] as [number, string])} /></div>
          <div className="field"><span>{message("workingDays")}</span>
            <DayPicker label={message("workingDays")} days={f.days} onChange={(days) => set({ days })} /></div>
          <div className="svc-two">
            <label className="field"><span>{message("startTime")}</span><input type="time" step={1800} value={f.from} onChange={(e) => set({ from: e.target.value })} /></label>
            <label className="field"><span>{message("endTime")}</span><input type="time" step={1800} value={f.to} onChange={(e) => set({ to: e.target.value })} /></label>
          </div>
          <label className="field"><span>{message("breakBetweenSessions")}</span>
            <select value={f.breakMinutes} onChange={(e) => set({ breakMinutes: Number(e.target.value) })}>
              {BREAK_OPTIONS.map((m) => <option key={m} value={m}>{m === 0 ? message("none") : m === 30 ? message("halfAnHour") : m === 10 ? message("label10Minutes") : message("servicesuiText13", {value1: m})}</option>)}
            </select></label>
          <div className="field"><span>{message("availableBookingSlots")}{slots.length})</span>
            <div className="svc-preview">{slots.length ? slots.map((t) => <span key={t}><bdi dir="ltr">{t}</bdi></span>) : <span>{message("editWorkingHours")}</span>}</div></div>
          <h3 className="svc-sub">{message("cancellationAndNoShowPolicy")}</h3>
          <label className="field"><span>{message("freeCancellationBeforeTheAppointmentBy")}</span>
            <select value={f.policy.freeHours} onChange={(e) => setPolicy({ freeHours: Number(e.target.value) })}>
              {/* إسطبلي (فحص TestSprite D13-د): بعد «قبل الموعد بـ» بالعربية «ساعتين» و«6 ساعات»، لا «2 ساعة» و«6 ساعة». */}
              {FREE_HOURS_OPTIONS.map((n) => <option key={n} value={n}>{countPhrase(n, "hour", true)}</option>)}
            </select></label>
          <div className="field"><span>{message("forANoShowOrLateCancellation")}</span>
            <Seg label={message("noShowFee")} value={f.policy.noShow} onChange={(noShow) => setPolicy(feeRule({ percent: f.policy.percent }, noShow))}
              options={[["none", message("noFeeOption")], ["percent", message("percentage2")], ["full", message("fullAmount")]]} /></div>
          {f.policy.noShow === "percent" && (
            <label className="field"><span>{message("percentage")}</span>
              <select value={f.policy.percent} onChange={(e) => setPolicy({ percent: Number(e.target.value) })}>
                {percentChoices(f.policy.percent).map((n) => <option key={n} value={n}>{n}%</option>)}
              </select></label>
          )}
          {/* إسطبلي (D-020): مالك الإسطبل يحدد رسم واحد للحالتين، أو رسم مستقل للإلغاء المتأخر (والرسم أعلاه يصير لعدم الحضور). */}
          <label className="svc-check"><input type="checkbox" checked={!!f.policy.late}
            onChange={(e) => setPolicy({ late: e.target.checked ? feeRule({ percent: f.policy.percent }, f.policy.noShow) : undefined })} />
            <span>{message("separateLateCancellationFee")}</span></label>
          {f.policy.late && <>
            <div className="field"><span>{message("forALateCancellation")}</span>
              <Seg label={message("lateCancellationFee")} value={f.policy.late.noShow} onChange={(noShow) => setPolicy({ late: feeRule(f.policy.late, noShow) })}
                options={[["none", message("noFeeOption")], ["percent", message("percentage2")], ["full", message("fullAmount")]]} /></div>
            {f.policy.late.noShow === "percent" && (
              <label className="field"><span>{message("percentage")}</span>
                <select value={f.policy.late.percent} onChange={(e) => setPolicy({ late: { ...f.policy.late, percent: Number(e.target.value) } })}>
                  {percentChoices(f.policy.late.percent).map((n) => <option key={n} value={n}>{n}%</option>)}
                </select></label>
            )}
          </>}
          <div className="svc-policy"><b>{message("textVisitorsSeeBeforeConfirming")}</b>{policyDisplay(bookingPolicy({ id: f.id || "", policy }, Number(f.visitorPrice), "visitor"),Number(f.visitorPrice),"visitor")}</div>
          {f.ownerFree && <div className="svc-policy"><b>{message("textShownToHorseOwners")}</b>{policyDisplay(bookingPolicy({ id: f.id || "", policy }, 0, "owner"),0,"owner")}</div>}
        </>
      )}
      {!isNew && !boarding && (
        <label className="svc-check"><input type="checkbox" checked={f.active} onChange={(e) => { setReviewed(null); set({ active: e.target.checked }); }} />
          <span>{message("serviceAvailable")}<small>{f.kind === "booking"
            ? message("pausingThisServiceHidesItFromNew2")
            : message("pausingThisServiceHidesItFromNew")}</small></span></label>
      )}
      {stopping && reviewed && <StopReview bookings={reviewed} />}
      <button type="button" className="button gold" onClick={save}>
        {stopping ? reviewed ? message("confirmPausingService") : message("reviewBookingsBeforePausing") : message("saveService")}
      </button>
    </section>
  );
}

/** `withoutBoarding`: داخل «جهّز إسطبلك»، وسعر الإيواء هناك في قسمه. */
export function ServiceCatalogue({ state, actor, act, withoutBoarding = false }: { state: State; actor: Actor; act: Act; withoutBoarding?: boolean }) {
  const [editing, setEditing] = useState<ServiceDraft | null>(null);
  // إسطبلي (D-128، P-021): الموظف يضيف خدمة ويعدّلها ويوقفها كمالك الإسطبل ونائبه.
  const can = useAllow(), manages = staff(actor) && can("servicesEdit");
  const horse = servicesByKind(state, "horse").filter((x) => !withoutBoarding || x.id !== BOARDING_SERVICE_ID), booking = servicesByKind(state, "booking");
  const hasBoarding = withoutBoarding || horse.some((x) => x.id === BOARDING_SERVICE_ID);
  if (editing)
    return <ServiceForm initial={editing} bookings={state.bookings} onCancel={() => setEditing(null)}
      onSave={async (d) => { const ok = await act("service.save", editing.id, d); if (ok) setEditing(null); return ok; }} />;
  const edit = (s: Row) => setEditing({ ...newDraft(s.kind), ...structuredClone(s), policy: { ...newDraft("booking").policy, ...(s.policy || {}) } });
  return (
    <div dir={interfaceDirection}>
      <div className="svc-sec"><span>{message("horseServices")}</span><small>{message("billedToTheHorseSAccount")}</small></div>
      {manages && <div className="svc-tip">{message("setPricesForBoardingTheHorseWalker")}</div>}
      <section className="card">
        {!hasBoarding && (
          <div className="svc-row">
            <b>{message("boarding2")}</b><span className="svc-price muted">{message("notSet")}</span>
            <p>{manages ? message("setTheDefaultBoardingPriceForNew") : message("theDefaultBoardingPriceHasYetTo")}</p>
            {manages && <button type="button" className="button outline svc-edit" onClick={() => setEditing({ ...newDraft("horse"), id: BOARDING_SERVICE_ID, name: message("boarding2"), billing: "monthly" })}>{message("setPrice")}</button>}
          </div>
        )}
        {horse.map((s) => <ServiceRow key={s.id} s={s} manager onEdit={manages ? () => edit(s) : undefined} />)}
      </section>
      <div className="svc-sec"><span>{message("bookingsForOwnersAndVisitors")}</span><small>{message("byAppointment")}</small></div>
      <div className="svc-tip">{message("examplesIncludeStableVisitsAndRidingSet")}</div>
      <section className="card">
        {booking.length ? booking.map((s) => <ServiceRow key={s.id} s={s} manager onEdit={manages ? () => edit(s) : undefined} />)
          : <p className="muted svc-empty">{message("noBookingServicesYet")}</p>}
      </section>
      {manages && <button type="button" className="svc-add" onClick={() => setEditing(newDraft("horse"))}>{message("addService")}</button>}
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
  const can = useAllow();
  const list = (state.services || []).filter((x) => x.kind === "booking" && x.active !== false);
  const horses = (state.horses || []).filter((h) => h.status !== "archived");
  const today = todayKey();
  // إسطبلي: رسوم الزائر غير المسددة تتبع صاحبها ولو صار مالكاً، فالمنع يظهر له أيضاً (والخادم يرفض الحجز).
  const myAccount = mode !== "staff" ? (state.visitorAccounts || []).find((x) => x.visitorId === actor.uid) : undefined;
  const balance = visitorBalance(myAccount);
  const reset = () => { setSid(""); setDay(""); setTime(""); setAgreed(null); };
  // إسطبلي (T-153): حجز لخيل مالك: رسومه على مالكه الذي عُرض وقت اختيار الخيل.
  // إسطبلي (T-157): المقارنة للخيل المختار وحده: اختيار غيره تثبيت جديد بلا تنبيه. ومعرّف الحجز واحد حتى يُغلق النموذج.
  const chosen = horseId || horses[0]?.id || "";
  const { value: ownership, moved } = usePinned(seenOwnership(state, [chosen]), !!sid && who === "owner", reset, chosen), requestId = useFormRequest(sid || false);
  // إسطبلي (D-130): الحجز متوقف عن الزائر: الخدمات وأسعارها تبقى ظاهرة بلا حجز.
  if (mode === "visitor" && !can("visitBooking"))
    return list.length ? <section className="card" dir={interfaceDirection}>{list.map((s) => <ServiceRow key={s.id} s={s} manager={false} viewer={mode} />)}</section> : null;
  if (mode !== "staff" && balance.blocked)
    return (
      <div dir={interfaceDirection}>
        <div className="svc-bad"><b>{message("newBookingUnavailable")}</b>{message("outstandingNoShowOrLateCancellationFees2")} {money(balance.unpaidFees)} {message("currency")}{mode === "owner" ? message("fromPreviousVisits") : ""}{message("payAtTheStableToBookAgain")}</div>
        <section className="card">{list.map((s) => <ServiceRow key={s.id} s={s} manager={false} viewer={mode} />)}</section>
      </div>
    );
  if (!sid)
    return (
      <div dir={interfaceDirection}>
        {moved && <p className="notice error" role="alert">{ownershipChangedText()}</p>}
        {done && <div className="svc-ok" role="status"><CircleCheck size={18} aria-hidden="true" /> {mode === "staff" ? message("bookingSaved") : message("bookingRequestSentTheStableWillConfirm")}</div>}
        {list.length ? list.map((s) => (
          <section className="card" key={s.id}>
            <ServiceRow s={s} manager={false} viewer={mode === "owner" ? "owner" : "visitor"} />
            <button type="button" className="button gold svc-full" onClick={() => { setSid(s.id); setDone(false); setHorseId(chosen); }}>{message("bookAVisit")}</button>
          </section>
        )) : <section className="card"><p className="muted svc-empty">{message("noBookingServicesAvailableNow")}</p></section>}
      </div>
    );
  const svc = list.find((x) => x.id === sid);
  if (!svc) return <section className="card" dir={interfaceDirection}><p className="muted">{message("thisServiceIsNoLongerAvailableTo")}</p><button type="button" className="button outline" onClick={reset}>{message("back2")}</button></section>;
  // إسطبلي: أيام الحجز نفس نافذة الخادم (٣٠ يوماً؛ كانت الشاشة ١٤ فقط).
  const days = Array.from({ length: BOOKING_WINDOW_DAYS }, (_, i) => addDays(today, i));
  const slots = generateSlots(svc as any);
  const now = Date.now();
  const firstOpen = days.find(d => svc.days.includes(weekday(d)) && slots.some(t =>
    slotStart(d, t) > now && placesTaken(state.bookingSlots || [], svc.id, d, t) < svc.capacity)) || "";
  const chosenDay = day || firstOpen;
  const bookerType = mode === "staff" ? who : mode;
  const price = bookingPrice(svc, bookerType);
  const free = !(price > 0);
  const offeredPolicy = bookingPolicy(svc, price, bookerType);
  const policyNow = offeredPolicy.text;
  const quote = { expectedPrice: price, expectedPolicy: policyNow };
  const agree = confirmedBookingQuote(agreed, quote);
  const ownHorse = chosen;
  // إسطبلي: الزائر يوافق على شروط الزيارة الخاصة بالإسطبل (إن كتبها) قبل تأكيد حجزه.
  const visitTerms = mode !== "staff" && bookerType === "visitor";
  const slotOpen = !!chosenDay && !!time && slotStart(chosenDay,time) > now && placesTaken(state.bookingSlots || [], svc.id, chosenDay, time) < svc.capacity;
  const missing = bookingMissing({ slotOpen, who: bookerType, staff: mode === "staff", free, accepted: !!agree, termsReady: !visitTerms || consent.ready, horse: ownHorse, guest });
  const submit = async () => {
    if (!agree || missing.length) return;
    const data: Record<string, any> = { serviceId: svc.id, date: chosenDay, time, acceptPolicy: true, ...agree };
    if (bookerType === "owner") Object.assign(data, { horseId: ownHorse, ownership });
    if (mode === "staff") Object.assign(data, { who: bookerType }, bookerType === "visitor" ? (guest.visitorId ? { visitorId: guest.visitorId } : { visitorName: guest.visitorName, visitorPhone: guest.visitorPhone }) : {});
    if (visitTerms && consent.version) data.termsVersion = consent.version;
    if (await act("booking.create", undefined, data, { requestId, onSpent: reset })) { reset(); setDone(true); }
  };
  return (
    <section className="card" dir={interfaceDirection} data-typed-form="">
      <div className="spread"><div><h2><Bidi text={svc.name} /></h2>
        <p className="muted small">{free ? (bookerType === "owner" ? message("freeForHorseOwners") : message("free2")) : message("amountPerSession", {amount: money(price)})} · {DURATION_LABELS[svc.duration]}</p></div>
        <button type="button" className="button outline svc-small" onClick={reset}>{message("back2")}</button></div>
      {mode === "staff" && (
        <div className="field"><span>{message("bookingFor")}</span>
          <Seg label={message("bookingFor")} value={who} onChange={(v) => { setWho(v); setAgreed(null); }} options={[["visitor", message("visitor2")], ["owner", message("horseOwner2")]]} />
        </div>
      )}
      <div className="field"><span>{message("chooseADay")}</span>
        <div className="svc-days">{days.map((d) => {
          const open = svc.days.includes(weekday(d));
          return <button type="button" key={d} disabled={!open} aria-pressed={d === chosenDay}
            onClick={() => { setDay(d); setTime(""); setAgreed(null); }}>{DAY_SHORT[weekday(d)]}<b>{Number(d.slice(8))}</b></button>;
        })}</div></div>
      <div className="field"><span>{message("availableTimes")}</span>
        <div className="svc-slots">{!chosenDay && <p>{message("noAppointmentsAvailable")}</p>}{chosenDay && slots.map((t) => {
          const taken = placesTaken(state.bookingSlots || [], svc.id, chosenDay, t), left = Number(svc.capacity) - taken;
          const past = slotStart(chosenDay, t) <= Date.now();
          return <button type="button" key={t} disabled={left <= 0 || past} aria-pressed={time === t} onClick={() => { setDay(chosenDay); setTime(t); }}>
            <bdi dir="ltr">{t}</bdi><small>{past ? message("ended") : left <= 0 ? message("full") : left === 1 ? message("onePlaceAvailable") : message("servicesuiText9", {value1: left})}</small></button>;
        })}</div></div>
      {time && (
        <>
          {bookerType === "owner" && (
            <label className="field"><span>{message("horses")}</span>
              <select value={ownHorse} onChange={(e) => setHorseId(e.target.value)}>
                {horses.map((h) => <option key={h.id} value={h.id}>{h.name}{mode === "staff" ? ` · ${h.ownerName || ""}` : ""}</option>)}
              </select>
              <small className="muted">{message("theHorseWillBeReadyBeforeArrival")}</small></label>
          )}
          {mode === "staff" && bookerType === "visitor" && (
            <>
              <label className="field"><span>{message("visitor")}</span>
                <select value={guest.visitorId} onChange={(e) => setGuest({ ...guest, visitorId: e.target.value })}>
                  <option value="">{message("newVisitor")}</option>
                  {(state.visitorAccounts || []).map((v) => <option key={v.id} value={v.id}>{v.displayName}{v.phone ? ` · ${displayPhone(v.phone)}` : ""}</option>)}
                </select></label>
              {!guest.visitorId && (
                <div className="svc-two">
                  <label className="field"><span>{message("visitorName")}</span><input value={guest.visitorName} onChange={(e) => setGuest({ ...guest, visitorName: e.target.value })} /></label>
                  <label className="field"><span>{message("mobileNumber")}</span><input type="tel" dir="ltr" value={guest.visitorPhone} onChange={(e) => setGuest({ ...guest, visitorPhone: e.target.value })} /></label>
                </div>
              )}
            </>
          )}
          <div className="svc-policy"><b>{free ? bookerType === "owner" ? message("freeBookingForHorseOwners") : message("freeBooking") : message("bookingPolicy")}</b>{policyDisplay(offeredPolicy,price,bookerType)}</div>
          {agreed && !agree && <p className="notice error" role="alert">{message("thePriceOrBookingPolicyChangedReview")}</p>}
          <label className="svc-check"><input type="checkbox" checked={!!agree} onChange={(e) => setAgreed(e.target.checked ? quote : null)} />
            <span>{mode === "staff" ? message("thePersonBookingHasReadAndAccepted") : message("servicesuiText11", {value1: free ? message("terms") : message("policy")})}</span></label>
          {visitTerms && <TermsConsent kind="visit" onChange={setConsent} />}
          {bookerType === "owner" && price > 0 && <p className="muted small">{message("theFee")}{money(price)} {message("sarWillBeAddedToTheHorse")}</p>}
          {bookerType === "visitor" && <p className="small">{message("bookingAmount")} <strong><bdi>{money(quote.expectedPrice)}</bdi> {message("currency")}</strong>{message("payAtTheStable2")}{mode === "staff" ? "." : message("theStableWillReviewAndConfirmThe")}</p>}
          {missing.length > 0 && <p className="muted small" id="booking-missing" role="status">{message(mode === "staff" ? "fillToConfirmBooking" : "fillToSend", { fields: missing.join(message("label")) })}</p>}
          <button type="button" className="button gold svc-full" disabled={missing.length > 0} aria-describedby={missing.length ? "booking-missing" : undefined} onClick={() => void submit()}>
            {mode === "staff" ? message("confirmBooking") : message("sendBookingRequest")} {dayLabel(chosenDay)} <bdi dir="ltr">{time}</bdi></button>
        </>
      )}
    </section>
  );
}

/* ======================= Bookings lists ======================= */

function CancelBox({ b, ownership, staffCancel, act, onClose }: { b: Row; ownership: Record<string, number>; staffCancel: boolean; act: Act; onClose: () => void }) {
  const now = nowIso();
  const fee = !staffCancel && b.status === "confirmed" && isLateCancellation(b, now) ? bookingFee(b, "late_cancel") : 0;
  const [reason, setReason] = useState("");
  return (
    <div className="svc-confirm">
      {fee > 0
        ? <p><b className="svc-coral">{message("timeUntilAppointment")} {timeLeftText(hoursUntil(b as any, now))}{message("pastTheFreeCancellationDeadline")}</b> {message("theFeeWillBe")} {money(fee)} {message("sarUnderThePolicyYouAccepted")}</p>
        : <p>{staffCancel ? message("ifTheStableCancelsThePersonWho")
          : !(b.price > 0) || !(bookingFee(b, "late_cancel") > 0) ? message("noFeeAppliesIfYouCancelThis")
          : b.status === "pending" ? message("cancellationIsFreeBecauseTheBookingIs")
          : message("servicesuiText10", {value1: b.policy?.freeHours})}</p>}
      {staffCancel && <label className="field"><span>{message("reasonForCancellation")}</span><input value={reason} onChange={(e) => setReason(e.target.value)} /></label>}
      <div className="svc-acts">
        <button type="button" className="button outline svc-small" onClick={onClose}>{message("goBack")}</button>
        <button type="button" className="button danger svc-small" onClick={async () => { if (await act("booking.cancel", b.id, { expectedFee: fee, reason, ownership })) onClose(); }}>{message("cancelBooking")}</button>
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
  if (!svc || svc.active === false) return <div className="svc-confirm"><p>{message("thisServiceIsCurrentlyUnavailableToBook")}</p>
    <div className="svc-acts"><button type="button" className="button outline svc-small" onClick={onClose}>{message("goBack")}</button></div></div>;
  const days = Array.from({ length: BOOKING_WINDOW_DAYS }, (_, i) => addDays(today, i)).filter((d) => svc.days.includes(weekday(d)));
  // اليوم الافتراضي أول يوم فيه موعد متاح فعلًا (كان أول يوم عمل ولو انتهت كل مواعيده).
  const slotsOf = generateSlots(svc as any);
  const bookable = (d: string) => slotsOf.some((t) => !(d === b.date && t === b.time) && slotStart(d, t) > Date.now()
    && Number(svc.capacity) - placesTaken(state.bookingSlots || [], svc.id, d, t) > 0);
  const chosen = day || days.find(bookable) || days[0] || "";
  return (
    <div className="svc-confirm" aria-label={message("reschedule")}>
      <p>{staffMove ? message("chooseANewAppointmentThePriceAnd") : b.status === "confirmed"
        ? message("chooseANewTimeTheStableWill")
        : message("chooseANewAppointmentThePriceAnd")}</p>
      <label className="field"><span>{message("day")}</span>
        <select value={chosen} onChange={(e) => { setDay(e.target.value); setTime(""); }}>
          {days.map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}
        </select></label>
      <div className="svc-slots">{slotsOf.map((t) => {
        const same = chosen === b.date && t === b.time;
        const left = Number(svc.capacity) - placesTaken(state.bookingSlots || [], svc.id, chosen, t);
        const past = slotStart(chosen, t) <= Date.now();
        return <button type="button" key={t} disabled={same || left <= 0 || past} aria-pressed={time === t} onClick={() => setTime(t)}>
          <bdi dir="ltr">{t}</bdi><small>{same ? message("currentAppointment") : past ? message("ended") : left <= 0 ? message("full") : message("servicesuiText9", {value1: left})}</small></button>;
      })}</div>
      <div className="svc-acts">
        <button type="button" className="button outline svc-small" onClick={onClose}>{message("goBack")}</button>
        <button type="button" className="button gold svc-small" disabled={!time || !chosen}
          onClick={async () => { if (await act("booking.move", b.id, { date: chosen, time })) onClose(); }}>{message("confirmNewAppointment")}</button>
      </div>
    </div>
  );
}

/** markVisits: للمالك الذي له زيارات حجزها كزائر قبل تسجيل خيله؛ تُميَّز بكلمة «زيارة» بجانب حجوزات خيله. */
export function MyBookings({ state, act, markVisits = false }: { state: State; act: Act; markVisits?: boolean }) {
  const { done, actFor } = useDone(act);
  const [cancelId, setCancelId] = useState("");
  const [moveId, setMoveId] = useState("");
  // إسطبلي (T-132 ب، P-029): رسوم غير مسددة توقف تغيير الموعد من صاحبه (شرط booking.move)، ويبقى «إلغاء».
  const blocked = (state.visitorAccounts || []).some((x) => visitorBalance(x).blocked);
  const list = ownBookingsOrder(state.bookings || []);
  const can = useAllow();
  if (!list.length) return <section className="card" dir={interfaceDirection}><p className="muted svc-empty">{message("noBookings")}</p></section>;
  return (
    <section className="card" dir={interfaceDirection}>
      {list.map((b) => {
        const shown = doneLabel(done, b);
        // إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، د٨-ع٢): حجز خيل لم يعد للعضو: لا «إلغاء» ولا «تغيير موعد»، والسبب بنص الخادم.
        const notYours = !shown && OPEN_BOOKING.includes(b.status) && bookingOwnerChanged(state, b);
        const upcoming = upcomingBooking(b);
        const canCancel = !shown && !notYours && upcoming;
        // إسطبلي (D-143، 4): تغيير الموعد يتوقف مع حجز الزائر، وإلغاؤه يبقى. وزيارات من صار مالك خيل بلا مفتاح.
        const canMove = canCancel && (markVisits || can("visitBooking")) && !blocked && !(b.status === "confirmed" && isLateCancellation(b, nowIso()));
        return (
          <div className="svc-bk" key={b.id}>
            <time><bdi dir="ltr">{b.time}</bdi></time>
            <span className="svc-nm"><Bidi text={b.serviceName} /><small>{dayLabel(b.date)} · {b.price > 0 ? message("AppText11", {value1: money(b.price)}) : message("free")}{b.horseName ? ` · ${b.horseName}` : markVisits && b.who === "visitor" ? message("visit") : ""}</small></span>
            <Pill tone={shown ? "" : STATUS_TONE[b.status]}>{shown || BOOKING_STATUS[b.status as BookingStatus] || b.status}</Pill>
            {/* إسطبلي (T-157): رسوم انتقلت مع الخيل ليست على صاحب الحجز، وكشفه لا يذكرها. */}
            {b.fee > 0 && (b.moneyMoved && !b.feeWaiver ? <p className="svc-line muted">{message("bookingFeeMoved", { amount: money(b.fee) })}</p>
              : <p className={`svc-line ${b.feeWaiver ? "muted svc-strike" : "svc-coral"}`}>{message("fees")} {money(b.fee)} {message("currency")}</p>)}
            <FeeWaiverLine b={b} />
            <AttendanceUndoneLine b={b} />
            {/* إسطبلي (الجولة ٣٢، C-13): سبب رفض الطلب إن كتبه الإسطبل. */}
            {b.status === "rejected" && b.rejectReason && <p className="svc-line muted">{message("reasonForDeclining")}: <bdi dir="auto">{b.rejectReason}</bdi></p>}
            {/* إسطبلي (الجولة ٣٢، الإصلاح، R-5 / N-08): الحجز الذي ألغاه إخراج الخيل (horseLeft يكتبه الخادم) بسطره، لا السطر العام. */}
            {b.status === "cancelled" && b.cancelledByStaff && <p className="svc-line svc-coral">{b.horseLeft ? message("bookingCanceledHorseLeft", { horse: b.horseName || "" }) : b.ownerTransferred ? message("bookingCanceledOwnerTransfer", { horse: b.horseName || "" }) : <>{message("cancelledByStable")}{b.cancelReason ? `: ${b.cancelReason}` : ""}</>}</p>}
            {/* إسطبلي (C-27): السياسة لما يُلغى أو يُغيَّر موعده بعد؛ كانت تتكرر كاملة تحت الماضي والملغى. */}
            {upcoming && <p className="svc-line muted">{b.price > 0 ? message("servicesuiText8", {value1: (b.policy && policyDisplay(b.policy,Number(b.price),b.who))}) : (b.policy && policyDisplay(b.policy,Number(b.price),b.who)) || message("freeBookingWithNoFees")}</p>}
            {notYours && <p className="svc-line svc-coral" role="note">{serverText(BOOKING_HORSE_NOT_YOURS)}</p>}
            {canCancel && blocked && <p className="svc-line svc-coral" role="note">{message("moveAfterFeesPaid")}</p>}
            {canCancel && cancelId !== b.id && moveId !== b.id && <div className="svc-acts">
              {canMove && <button type="button" className="button outline svc-small" onClick={() => setMoveId(b.id)}>{message("reschedule")}</button>}
              <button type="button" className="button outline svc-small" onClick={() => setCancelId(b.id)}>{message("cancel")}</button></div>}
            {cancelId === b.id && !shown && <CancelBox b={b} ownership={seenOwnership(state, [b.horseId])} staffCancel={false} act={actFor(b, message("cancelled3"))} onClose={() => setCancelId("")} />}
            {moveId === b.id && !shown && <MoveBox b={b} state={state} act={actFor(b, message("appointmentChanged"))} staffMove={false} onClose={() => setMoveId("")} />}
          </div>
        );
      })}
    </section>
  );
}

export function StaffBookingRow({ b, state, act, withDate, stableName, role: member }: { stableName: string; b: Row; state: State; act: Act; withDate?: boolean; role?: string }) {
  // إلغاء الرسوم وإلغاء «حضر» (P-031، P-085) بمفتاحهما: بلا صفة لا زر لهما.
  const can = useAllow(), role = can("bookingFeeWaive") ? member : undefined;
  const [cancel, setCancel] = useState(false);
  const [move, setMove] = useState(false);
  // إسطبلي (الجولة ٣٢، C-01 وC-13): خطوة تأكيد واحدة مفتوحة في البطاقة: الحضور، أو عدم الحضور، أو إلغاء الرسوم، أو الرفض.
  const [ask, setAsk] = useState<"" | "attended" | "no_show" | "waive" | "reject" | "undo">("");
  const [reason, setReason] = useState("");
  // بعد نجاح إلغاء الرسوم يختفي الزر فورًا (قبل وصول feeWaiver من الخادم)، ورسالة النجاح «أُلغيت الرسوم» من App (actionDoneText).
  const [waived, setWaived] = useState(false);
  const [undone, setUndone] = useState(false);
  useEffect(() => setUndone(false), [b.status]);
  const open = (next: typeof ask) => { setReason(""); setAsk(next); };
  const { done, actFor } = useDone(act);
  const shown = doneLabel(done, b);
  const started = slotStart(b.date, b.time) <= Date.now();
  const today = todayKey();
  const confirmProblem = b.status === "pending" ? bookingConfirmProblem(state, b) : "";
  // إسطبلي (T-153): التأكيد المفتوح على ما رآه الموظف وقت فتحه. نُقل الخيل أو تغيّر صاحب المبلغ وهو مفتوح: يُغلق ويُمسح السبب.
  // إسطبلي (T-157): تنبيه النقل حين يتغيّر رقم ملكية الخيل وحده. والحجز إن تغيّر من جهاز آخر فله نصه، ويُرسل ما رُئي فيرفضه الخادم. وحفظ البطاقة نفسها لا يُعدّ تغيّرًا.
  const now = bookingSeen(state, b, today), asking = !!ask || cancel, [saving, setSaving] = useState(false);
  const { value: ownership, moved } = usePinned(now.ownership, asking, () => { setAsk(""); setReason(""); setCancel(false); });
  const expected = useSeen(now.expected, asking), seen = { ownership, expected }, changed = asking && !saving && expected !== now.expected;
  const waivable = !shown && !waived && canWaiveFee(state, role, b, today);
  const undoable = !shown && !undone && canUndoAttendance(state, role, b, today);
  // تأكيد لم يعد له محل (سُجّل من هنا أو من جهاز آخر) يُغلق، فتعود أزرار الحالة الجديدة.
  if (!saving && ((ask === "waive" && !waivable) || (ask === "undo" && !undoable) || ((ask === "attended" || ask === "no_show") && b.status !== "confirmed") || (ask === "reject" && b.status !== "pending"))) { setAsk(""); setReason(""); }
  const own = (send: Act): Act => async (...command) => { setSaving(true); try { return await send(...command); } finally { setSaving(false); } };
  const who = b.who === "owner" ? message("servicesuiText7", {value1: b.horseName, value2: b.price > 0 ? message("billedToTheHorse") : message("free4")}) : message("visitor2");
  return (
    <div className="svc-bk">
      <time><bdi dir="ltr">{b.time}</bdi></time>
      <span className="svc-nm">{b.who === "owner" ? b.ownerName : b.visitorName}<small>{withDate ? `${b.serviceName} · ${dayLabel(b.date)} · ` : ""}{who}</small></span>
      <Pill tone={shown ? "" : STATUS_TONE[b.status]}>{shown || BOOKING_STATUS[b.status as BookingStatus] || b.status}</Pill>
      {b.fee > 0 && <p className={`svc-line ${b.feeWaiver ? "muted svc-strike" : "svc-coral"}`}>{message("fees")} {money(b.fee)} {message("currency")}</p>}
      <FeeWaiverLine b={b} state={state} />
      <AttendanceUndoneLine b={b} state={state} />
      {moved && <p className="notice error" role="alert">{ownershipChangedText()}</p>}
      {changed && <p className="notice error" role="alert">{serverText(ATTENDANCE_CHANGED)}</p>}
      {(["confirmed","rejected","cancelled","reminder"] as const).filter(kind =>
        kind === "reminder" ? b.status === "confirmed" && !started : kind === b.status && (kind !== "cancelled" || b.cancelledByStaff)
      ).map(kind => <a key={kind} className="button outline svc-small" target="_blank" rel="noopener noreferrer"
        href={whatsappShareUrl(bookingMessage(kind, stableName, b), bookingPhone(state,b))}>
        {kind === "reminder" ? message("sendReminderViaWhatsapp") : message("sendViaWhatsapp")}
      </a>)}
      {!shown && !ask && <div className="svc-acts">
        {can("bookingsManage") && b.status === "pending" && <>
          <button type="button" className="button outline svc-small" onClick={() => open("reject")}>{message("decline")}</button>
          {/* إسطبلي (الجولة ٣٣، 3-13، glossary.md:115): زر الفريق «تأكيد الحجز» (كان «تأكيد»). */}
          {/* إسطبلي (الجولة ٣١، الإصلاحان العاشر والحادي عشر، د٧-ع١ وCx٨-٤): طلب لا يُؤكَّد (مالك سابق، أو خيل خارج الإسطبل أو «ملك الإسطبل»
              لحجز برسوم): لا زر «تأكيد»، والسبب بنص الخادم (bookingConfirmProblem، الدالة التي يرفض بها الخادم). */}
          {confirmProblem
            ? <p className="svc-line svc-coral" role="note">{serverText(confirmProblem)}</p>
            : <button type="button" className="button gold svc-small" onClick={() => void actFor(b, BOOKING_STATUS.confirmed)("booking.review", b.id, { decision: "confirm" })}>{message("confirmTheBooking")}</button>}
        </>}
        {can("bookingsManage") && b.status === "confirmed" && b.date <= today && started && <AttendanceButtons onAsk={(attended) => open(attended ? "attended" : "no_show")} />}
        {waivable && <button type="button" className="button outline svc-small" onClick={() => open("waive")}>{message("waiveFeeButton")}</button>}
        {undoable && <button type="button" className="button outline svc-small" onClick={() => open("undo")}>{message("undoAttendanceButton")}</button>}
        {can("bookingsManage") && OPEN_BOOKING.includes(b.status) && !started && !cancel && !move && <>
          <button type="button" className="button outline svc-small" onClick={() => setMove(true)}>{message("reschedule")}</button>
          <button type="button" className="button outline svc-small" onClick={() => setCancel(true)}>{message("cancel")}</button></>}
      </div>}
      {can("bookingsManage") && (ask === "attended" || ask === "no_show") && !shown && b.status === "confirmed" &&
        <AttendanceBox b={b} seen={seen} state={state} today={today} attended={ask === "attended"} act={own(actFor(b, BOOKING_STATUS[ask]))} onClose={() => setAsk("")} />}
      {ask === "undo" && undoable && <UndoAttendanceBox b={b} seen={seen} state={state} today={today} reason={reason} onReason={setReason} onClose={() => setAsk("")}
        act={own(async (...command) => { const ok = await act(...command); if (ok) setUndone(true); return ok; })} />}
      {ask === "waive" && waivable && <WaiveFeeBox b={b} seen={seen} state={state} today={today} reason={reason} onReason={setReason} onClose={() => setAsk("")}
        act={own(async (...command) => { const ok = await act(...command); if (ok) setWaived(true); return ok; })} />}
      {can("bookingsManage") && ask === "reject" && !shown && b.status === "pending" &&
        <RejectBox b={b} reason={reason} onReason={setReason} act={own(actFor(b, BOOKING_STATUS.rejected))} onClose={() => setAsk("")} />}
      {can("bookingsManage") && cancel && !shown && <CancelBox b={b} ownership={seen.ownership} staffCancel act={own(actFor(b, message("cancelled3")))} onClose={() => setCancel(false)} />}
      {can("bookingsManage") && move && !shown && <MoveBox b={b} state={state} act={actFor(b, message("appointmentChanged"))} staffMove onClose={() => setMove(false)} />}
    </div>
  );
}

export function PendingBookings({state,stableName,act,role}:{state:State;stableName:string;act:Act;role?:string}) {
  const rows=state.bookings.filter(b=>b.status==="pending").sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time));
  return <section className="card"><h2>{message("bookingRequests")}</h2>{rows.map(b=><StaffBookingRow key={b.id} b={b} state={state} act={act} stableName={stableName} role={role} withDate/>)}
    {!rows.length && <p>{message("noBookingsAwaitingConfirmation")}</p>}</section>;
}

export function ManagerBookings({ state, act, stableName, role }: { stableName: string; state: State; act: Act; role?: string }) {
  const today = todayKey();
  const [day, setDay] = useState(today);
  const bookings = state.bookings || [];
  const review: Act = async (action,id,data,ticket) => {
    const ok = await act(action,id,data,ticket);
    const booking = bookings.find(b => b.id === id);
    if (ok && booking && action === "booking.review") setDay(booking.date);
    return ok;
  };
  const pending = bookings.filter((b) => b.status === "pending").sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  // إسطبلي: آخر ٧ أيام (لتسجيل حضور فات) وكل نافذة الحجز القادمة (٣٠ يوماً).
  const days = Array.from({ length: 7 + BOOKING_WINDOW_DAYS }, (_, i) => addDays(today, i - 7));
  const services = (state.services || []).filter((x) => x.kind === "booking");
  return (
    <div dir={interfaceDirection}>
      {!!pending.length && <>
        <div className="svc-sec"><span>{message("awaitingYourConfirmation")}{pending.length})</span></div>
        <section className="card">{pending.map((b) => <StaffBookingRow stableName={stableName} key={b.id} b={b} state={state} act={review} role={role} withDate />)}</section>
      </>}
      <div className="svc-sec"><span>{message("bookingSchedule")}</span></div>
      <section className="card">
        <div className="svc-days svc-cal" ref={weekColumns}>{days.map((d, i) => { const { count, late } = bookingDay(bookings, d, today); return (
          <Fragment key={d}>
            {(i === 0 || d.endsWith("-01")) && <span className="svc-month">{displayMonthName(d.slice(0, 7))}</span>}
            <button type="button" style={i === 0 || d.endsWith("-01") ? { "--day-col": weekday(d) + 1 } as CSSProperties : undefined} className={[d === today && "is-today", late && "has-late"].filter(Boolean).join(" ") || undefined} aria-current={d === today ? "date" : undefined}
              aria-pressed={d === day} onClick={() => setDay(d)}>{DAY_SHORT[weekday(d)]}<b>{Number(d.slice(8))}</b>{count > 0 && <small>{count}{late && <><span aria-hidden="true">!</span><span className="visually-hidden"> {message("attendanceMissing")}</span></>}</small>}</button>
          </Fragment>); })}</div>
        {!services.length && <p className="muted svc-empty">{message("addABookableServiceFromTheServices")}</p>}
        {services.map((s) => {
          const dayBookings = bookings.filter((b) => b.serviceId === s.id && b.date === day && b.status !== "pending");
          // إسطبلي: حجوزات يوم أُزيل من أيام العمل تبقى ظاهرة هنا ليُتابَع حضورها أو إلغاؤها.
          if (!s.days?.includes(weekday(day)) && !dayBookings.length) return <p className="muted small svc-gap" key={s.id}><b><Bidi text={s.name} /></b>{message("closedOnThisDay")}</p>;
          const times = [...new Set([...(s.days?.includes(weekday(day)) ? generateSlots(s as any) : []), ...dayBookings.map((b) => b.time)])].sort();
          return (
            <div key={s.id} className="svc-gap">
              <h3 className="svc-sub"><Bidi text={s.name} /> <small className="muted">· {s.capacity} {message("perAppointment")}</small></h3>
              {times.map((t) => {
                const here = bookings.filter((b) => b.serviceId === s.id && b.date === day && b.time === t && b.status !== "pending");
                const taken = placesTaken(state.bookingSlots || [], s.id, day, t);
                return (
                  <div key={t} className="svc-slotline">
                    <div className="spread"><b><bdi dir="ltr">{t}</bdi></b>
                      {slotNote(s, day, t, here.length, taken) && <small className="muted">{message(slotNote(s, day, t, here.length, taken) as "available")}</small>}
                      <Pill tone={taken >= s.capacity ? "coral" : taken ? "gold" : ""}>{taken}/{s.capacity}</Pill></div>
                    {here.map((b) => <StaffBookingRow stableName={stableName} key={b.id} b={b} state={state} act={act} role={role} />)}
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
        <tr key={l.id}><td><Bidi text={savedName(l.name)} /><small>{dayLabel(l.date)}{l.remaining > 0 ? message("servicesuiText6", {value1: riyals(l.remaining)}) : message("paid5")}</small></td><td>{riyals(l.amount)}</td></tr>
      ))}
    </tbody></table>
  );
}

export function VisitorAccounts({ state, act, admin = false }: { state: State; act: Act; admin?: boolean }) {
  const can = useAllow();
  const [open, setOpen] = useState("");
  // إسطبلي: مسودة الدفعة لكل حساب على حدة (كانت تنتقل لحساب الزائر التالي).
  const [pay, setPay] = useState<{ account: string; amount: string; method: string; done?: number }>({ account: "", amount: "", method: "cash" });
  // إسطبلي (T-157): دفعة كل حساب بمعرّف واحد حتى تُحفظ أو يُغلق الحساب.
  const requestId = useFormRequest(open ? open + ":" + (pay.done || 0) : false);
  const [voiding, setVoiding] = useState<{ id: string; reason: string }>({ id: "", reason: "" });
  const voidRequest = useFormRequest(voiding.id || false);
  const accounts = [...(state.visitorAccounts || [])].map((a) => ({ a, b: visitorBalance(a) }))
    .sort((x, y) => y.b.balance - x.b.balance || String(x.a.displayName).localeCompare(String(y.a.displayName), "ar"));
  if (!accounts.length) return <section className="card" dir={interfaceDirection}><p className="muted svc-empty">{message("noVisitorAccountsYetAVisitorS")}</p></section>;
  return (
    <div dir={interfaceDirection}>
      <div className="svc-tip">{message("recordVisitorPaymentsWhenYouReceiveThem")}</div>
      {accounts.map(({ a, b }) => (
        <section className="card" key={a.id}>
          <button type="button" className="svc-acc-head" onClick={() => { setOpen(open === a.id ? "" : a.id); setPay({ account: "", amount: "", method: "cash" }); setVoiding({ id: "", reason: "" }); }}>
            <span><b><bdi dir="auto">{a.displayName}</bdi></b><small className="muted">{a.phone ? <bdi dir="ltr">{displayPhone(a.phone)}</bdi> : message("appAccount")}</small></span>
            <span className={`svc-price ${b.balance > 0 ? "svc-coral" : ""}`}>{money(b.balance)} <small>{message("currency")}</small></span>
          </button>
          {b.blocked && <p className="small svc-coral">{message("outstandingNoShowOrLateCancellationFees")} {money(b.unpaidFees)} {message("sarSettleTheseFeesToBookAgain")}</p>}
          {open === a.id && (
            <>
              {b.lines.length ? <AccountLines lines={b.lines} /> : <p className="muted small">{message("noDues")}</p>}
              {upcomingVisitorAmount(state.bookings, a.visitorId || a.id, Date.now()) > 0 && <p className="muted small">{message("visitorUpcomingAmount", { amount: money(upcomingVisitorAmount(state.bookings, a.visitorId || a.id, Date.now())) })}</p>}
              {!!(a.payments || []).filter((p: Row) => !p.void).length && <p className="muted small">{message("paid4")} {money(b.paid)} {message("currency")}</p>}
              {admin && ((a.payments || []) as Row[]).filter((p) => !p.void).map((p) => (
                <div className="svc-line" key={p.id}>
                  <span>{message("payment")} {money(p.amount)} {message("sar")} {dayLabel(p.paidAt)} · {({cash:message("cash"),transfer:message("bankTransfer"),card:message("card"),other:message("other")} as Record<string,string>)[p.method] || message("unspecified2")}</span>
                  {voiding.id === p.id ? (
                    <div className="svc-confirm">
                      <label className="field"><span>{message("reasonForCancellingPayment")}</span><input value={voiding.reason} onChange={(e) => setVoiding({ id: p.id, reason: e.target.value })} /></label>
                      <div className="svc-acts">
                        <button type="button" className="button outline svc-small" onClick={() => setVoiding({ id: "", reason: "" })}>{message("goBack")}</button>
                        <button type="button" className="button danger svc-small" disabled={!voiding.reason.trim()} onClick={async () => {
                          if (await act("visitor.payment.void", a.id, { paymentId: p.id, reason: voiding.reason }, { requestId: voidRequest, onSpent: () => setVoiding({ id: "", reason: "" }) })) setVoiding({ id: "", reason: "" });
                        }}>{message("cancelPayment2")}</button>
                      </div>
                    </div>
                  ) : <button type="button" className="svc-link" onClick={() => setVoiding({ id: p.id, reason: "" })}>{message("cancelPayment2")}</button>}
                </div>
              ))}
              {b.balance > 0 && can("paymentsRecord") && (
                <div className="svc-two svc-pay">
                  <label className="field"><span>{message("paymentAmount")}</span>
                    <DecimalInput min={0} value={pay.account === a.id ? pay.amount : String(b.balance)} onChange={(e) => setPay({ ...pay, account: a.id, amount: e.target.value })} /></label>
                  <label className="field"><span>{message("paymentMethod")}</span>
                    <select value={pay.account === a.id ? pay.method : "cash"} onChange={(e) => setPay({ account: a.id, amount: pay.account === a.id ? pay.amount : String(b.balance), method: e.target.value })}>
                      <option value="cash">{message("cash")}</option><option value="transfer">{message("bankTransfer")}</option><option value="card">{message("card")}</option><option value="other">{message("other")}</option>
                    </select></label>
                  <button type="button" className="button gold svc-full" disabled={pay.account===a.id && !(Number(pay.amount)>0 && Number(pay.amount)<=b.balance)} onClick={async () => {
                    const mine = pay.account === a.id;
                    if (await act("visitor.payment", a.id, { amount: Number(mine ? pay.amount : b.balance), method: mine ? pay.method : "cash" }, { requestId, onSpent: () => setPay({ account: "", amount: "", method: "cash", done: (pay.done || 0) + 1 }) })) {
                      // إسطبلي: بعد نجاح الدفعة يظهر الباقي من سجل الحساب، وتبقى المسودة عند تعذر الإرسال.
                      setPay(current => current === pay ? { account: "", amount: "", method: "cash", done: (pay.done || 0) + 1 } : { ...current, done: (pay.done || 0) + 1 });
                    }
                  }}>{message("recordPayment2")}</button>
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
  const b = visitorBalance(account), upcoming = upcomingVisitorAmount(state.bookings, actor.uid, Date.now());
  if (actor.role !== "visitor" && !account) return null;
  return (
    <div dir={interfaceDirection} aria-label={message("visitAccount")}>
      {actor.role !== "visitor" && <div className="svc-sec"><span>{message("yourPastVisits")}</span></div>}
      <section className="svc-hero"><small>{message("amountDue")}</small><div className="svc-big">{riyals(b.balance)}</div>
        {/* إسطبلي (C-28): «يُسدّد في الإسطبل» لما عليه مبلغ؛ كان تحت 0.00 كذلك. */}
        {b.balance > 0 && <small>{message("payAtTheStable")}</small>}
        {/* إسطبلي (D-127): المستحق 0 قبل الموعد صحيح؛ السطر يوضح أن على الحجز المؤكد مبلغًا يُضاف عند الحضور. */}
        {upcoming > 0 && <small>{message("visitorUpcomingAmount", { amount: money(upcoming) })}</small>}</section>
      {b.blocked && <div className="svc-bad"><b>{message("bookingsTemporarilyOnHold")}</b>{message("payTheNoShowOrLateCancellation")}{riyals(b.unpaidFees)}{message("toBookAgain")}</div>}
      <section className="card"><h2>{message("lineItems")}</h2>{b.lines.length ? <AccountLines lines={b.lines} /> : <p className="muted small">{message("noDues")}</p>}
        {b.paid > 0 && <p className="muted small">{message("paid4")} {riyals(b.paid)}</p>}</section>
    </div>
  );
}

/** Staff page: catalogue, bookings and visitor accounts. Horse owners and their agents: their bookings only. */
export function ServicesPage({ state, actor, act, stableName, initialTab }: { initialTab?:string; stableName: string; state: State; actor: Actor; act: Act }) {
  const staffView = actor.role === "admin" || actor.role === "employee";
  const can = useAllow();
  const pendingCount = (state.bookings || []).filter((b) => b.status === "pending").length;
  const tabs: [string, string][] = [["today",message("todaySServices")],["catalogue", message("services")], ["bookings", message("bookings")], ...(can("bookingsManage") ? [["new", message("newBooking")] as [string, string]] : []), ["visitors", message("visitorAccounts")]];
  const [picked, setTab] = useState(tabs.find(([id]) => id === initialTab)?.[0] || tabs[0][0]), tab = tabs.some(([id]) => id === picked) ? picked : tabs[0][0];
  // إسطبلي (الجولة ٣٢، C-39، الصف 174 وحكم المدير على الصف 177): مالك الخيل ووكيله لا يحجزان؛ ينسّقان مواعيدهما عبر واتساب، وحجوزاتهما
  // السابقة تبقى في «حجوزاتي» (بإلغائها كما يسمح الخادم). كان: تبويبا «حجز موعد» و«حجوزاتي».
  if (!staffView)
    return (
      <div dir={interfaceDirection}>
        <p className="svc-tip svc-owner-whatsapp">{message("ownerBookingViaWhatsapp")}</p>
        <div className="svc-sec"><span>{message("myBookings")}</span></div>
        <MyBookings state={state} act={act} markVisits />
      </div>
    );
  return (
    <div dir={interfaceDirection}>
      <div className="svc-tabs" role="group" aria-label={message("serviceSections")}>
        {tabs.map(([k, l]) => <button type="button" key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}
          {k === "bookings" && pendingCount > 0 && <span className="svc-n">{pendingCount}</span>}</button>)}
      </div>
      {tab === "today" && <ServiceDayPanel state={state} act={act} role={actor.role}/>}
      {tab === "catalogue" && <ServiceCatalogue state={state} actor={actor} act={act} />}
      {tab === "bookings" && <ManagerBookings stableName={stableName} state={state} act={act} role={actor.role} />}
      {tab === "new" && can("bookingsManage") && <BookingFlow state={state} actor={actor} act={act} mode="staff" />}
      {tab === "visitors" && <VisitorAccounts state={state} act={act} admin={can("paymentsCorrect")} />}
    </div>
  );
}

/* ======================= Horse services ======================= */

/** ما في نموذج «تسجيل خدمة»، ومعه معرّف العملية وما رآه وقت فتحه، فلا ينفصل أحدهما عن المكتوب. */
type RecordDraft = { serviceId: string; quantity: string; date: string; billedOwner?: string; requestId: string; opened: OpenedOwners; confirmed?: string; asked?: string };
export function HorseServicesPanel({ state, horse, actor, act }: { state: State; horse: Row; actor: Actor; act: Act }) {
  const staffView = actor.role === "admin" || actor.role === "employee";
  const admin = actor.role === "admin", can = useAllow();
  const now = new Date().toISOString();
  // إسطبلي (D-128، P-025): الموظف يلغي ما سجّله هو في يومه؛ بعدها يظهر أن الإلغاء لمالك الإسطبل أو نائبه.
  const settled = afterClosing(state, todayKey());
  // إسطبلي (T-132 ب): وللإدارة شرط الخادم: خدمة في شهر مقفل، أو بعدها شهر مقفل، لا تُلغى.
  const cancelProblem = (c: Row) => admin ? openFromProblem(settled, String(c.date)) : staffServiceCancelProblem(state, actor, horse, c, now);
  const month = todayKey().slice(0, 7);
  const [editing, setEditing] = useState(false);
  const [record, setRecord] = useState<RecordDraft | null>(null);
  // إسطبلي (T-157): خدمة كانت محفوظة، أو حُفظ أولها ورُفض تعديلها (`typed`: ما كُتب). ولا أمر يعدّل خدمة مسجّلة: تُلغى بسببها ثم يُفتح النموذج بما كُتب (`redo`).
  const [saved, setSaved] = useState<(SavedCommand & { typed?: RecordDraft }) | undefined>(undefined), [redo, setRedo] = useState<Pick<RecordDraft, "serviceId" | "quantity" | "date"> | null>(null);
  // خدمة أُلغيت ليُسجَّل بديلها: يبقى سطرها ظاهرًا، والنموذج مفتوح أو مغلق، حتى يُحفظ البديل. فلا يظن أحد أن المبلغ على المالك وهو ملغى.
  const [unreplaced, setUnreplaced] = useState("");
  const [cancelId, setCancelId] = useState("");
  const [reason, setReason] = useState("");
  const catalogue = (state.services || []).filter((x) => x.kind === "horse" && x.id !== BOARDING_SERVICE_ID);
  const current = ((horse.services || []) as Row[]).map((e) => ({ e, price: subscribedPrice(e, month) })).filter((x) => x.price !== null);
  const charges = [...(staffView ? (horse.serviceCharges || []) as Row[] : ownerCharges(horse))].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 30);
  // إسطبلي (العطل 31): خدمة لها جدول على هذا الخيل يُسجَّل تنفيذها من موعدها، والخادم يرفض تسجيلها هنا، فلا تُعرض.
  const perUse = recordableServices(catalogue, horse);
  const billable = ["boarding", "boarding_breeding"].includes(horse.status);
  const [draft, setDraft] = useState<Record<string, string>>({});
  // إسطبلي (D-124): تاريخ بدء كل خدمة شهرية تُضاف الآن (الافتراضي اليوم).
  const [starts, setStarts] = useState<Record<string, string>>({});
  const added = (x: Row) => x.billing === "monthly" && draft[x.id] !== undefined && !current.some(({ e }) => e.serviceId === x.id);
  // إسطبلي (العطل 41): خدمة مجدولة تُضاف الآن تأخذ جدولها، ويظهر أول موعد قبل الحفظ. واشتراك قائم بلا جدول يُطبَّق عليه الجدول باختيار من يعدّل.
  const [applied, setApplied] = useState<string[]>([]);
  // إسطبلي (D-142): أيام كل خدمة بالمرة وعدد مراتها لهذا الخيل. يُرسل ما لُمس منها فقط، ويسري على المواعيد القادمة.
  const [plans, setPlans] = useState<Record<string, { times?: string; days?: number[] }>>({});
  const entryOf = (x: Row) => current.find(({ e }) => e.serviceId === x.id)?.e;
  /** ما يعرضه النموذج لخدمة بالمرة: عددها وأيامها. العدد الذي وافق عليه مالك الخيل يبقى مع خدمة أُوقفت، فتعود به أو بأقل. `schedule`: ما للخيل من مواعيدها بعد الحفظ، وأيامه أيام الخدمة. */
  const planOf = (x: Row) => {
    const e = entryOf(x), p = plans[x.id], agreed = latestTimes(e || ((horse.services || []) as Row[]).find((y) => y.serviceId === x.id)), times = p?.times ?? (agreed ? String(agreed) : ALL_TIMES);
    const live = e?.schedule && !e.scheduleEndsAt ? e.schedule : undefined, offered = !e || (applied.includes(x.id) && missingSchedule(e, x)) ? x.schedule : undefined;
    const own = ((live || offered)?.days || []) as number[], schedule = live ? x.schedule || live : offered;
    // الأيام تُقترح مع العدد لجدول يُربط الآن أو اشتراك بلا عدد بعد. وخيل له عدد وجدول تبقى أيامه كما اختارها الإسطبل.
    return { agreed, times, schedule, days: p?.days || (!live || (p && !agreed) ? suggestedDays(own, timesValue(times)) : own), sent: !!p || (!live && agreed > 0) };
  };
  /** هل يُرسل الحفظ أيام هذه الخدمة أو عددها، فيلزم أن تكفي؟ خدمة لم تُلمس تبقى كما هي. */
  const planChecked = (x: Row) => planOf(x).sent || applied.includes(x.id) || !entryOf(x);
  const planReady = (x: Row) => { const p = planOf(x); return !p.schedule || daysEnough(p.days, timesValue(p.times), p.schedule.days); };
  /** ما يُرسل: العدد (null = كل المواعيد)، والأيام لخدمة لها مواعيد. */
  const sentPlan = (x: Row) => { const p = planOf(x); return !p.sent ? {} : { times: timesValue(p.times) ?? null, ...(p.schedule ? { days: p.days } : {}) }; };
  const editPlan = (x: Row, patch: { times?: string; days?: number[] }) => setPlans((all) => ({ ...all, [x.id]: { ...all[x.id], ...patch } }));
  const startEdit = () => {
    setApplied([]);
    setPlans({});
    setDraft(Object.fromEntries(current.map(({ e, price }) => [e.serviceId, String(price)])));
    setStarts({});
    setEditing(true);
  };
  // إسطبلي (T-153): تسجيل الخدمة وإلغاؤها وأسعارها على المالك الذي عُرض وقت فتح النموذج.
  const { value: ownership, moved } = usePinned(seenOwnership(state, [horse.id]), editing || !!cancelId, () => { setEditing(false); setCancelId(""); setReason(""); setRedo(null); });
  const formRequest = useFormRequest(editing ? "edit" : cancelId ? "cancel:" + cancelId : false);
  if (!staffView && !current.length && !charges.length) return null;
  const recSvc = record ? perUse.find((x) => x.id === record.serviceId) : undefined;
  // إسطبلي (D-142): شرط الخادم نفسه: لا مرة فوق عدد الشهر.
  const recFull = !!recSvc && !!record && Number(record.quantity) > maxRecorded(horse, recSvc.id, record.date.slice(0, 7));
  const recPrice = recSvc && record ? perUsePrice(horse, recSvc, record.date) : 0;
  // إسطبلي (T-109، D-112 وD-121): خدمة منسية: تُحتسب اليوم إن كان شهرها مقفلًا، وتاريخها قبل نقل الملكية يُسأل عن مالكه.
  // إسطبلي (T-157، D-148 بند 5): الخيل انتقل والنموذج مفتوح: المكتوب باقٍ، ولا يُحفظ إلا بعد تأكيد اسم من يُسجَّل عليه، وبالرقم الذي عُرض. والمعرّف مع المكتوب نفسه.
  const check = record ? ownerCheck(record.opened, record.confirmed || "", state, [horse.id], holderNames(state, [horse.id], record.date, record.billedOwner)) : null;
  const similar = record && recSvc ? similarAsk(state, { kind: "charge", horseId: horse.id, serviceId: recSvc.id, day: record.date }, record.requestId) : "", asking = !!similar && record?.asked === similar;
  const openRecord = (serviceId: string, from?: { quantity: string; date: string }) => { setSaved(undefined); setRecord({ serviceId, quantity: from?.quantity || "1", date: from?.date || todayKey(), requestId: crypto.randomUUID(), opened: openedOwners(state) }); };
  /** أكّد الخادم الإلغاء (الآن، أو كان محفوظًا وضاع رده): عندها وحدها يعود نموذج البديل. */
  const cancelConfirmed = (c: Row, x?: SavedCommand) => {
    setCancelId(""); setReason(""); setRedo(null);
    if (redo) { setUnreplaced(`${chargeLabel(c)} · ${money(c.amount)} ${message("currency")}`); openRecord(redo.serviceId, redo); } else if (x) setSaved(x);
  };
  /** لماذا لا يُلغى المسجَّل، بقاعدة الإلغاء نفسها ونصها (وفيه من يصحّحه إن كان المانع على الموظف وحده). */
  const savedLimit = (c?: Row) => !c || c.cancelled || !cancelProblem(c) ? "" : admin ? inClosedMonth(settled, String(c.date)) ? message("serviceInClosedMonth") : serverText(cancelProblem(c)) : serverText(cancelProblem(c));
  const notReplaced = unreplaced && <p className="notice warning" role="status">{message("savedServiceCanceled", { record: unreplaced })}</p>;
  const late = record ? lateEntry(state, readsStaffLedger(actor) ? "employee" : actor.role, record.date, true) : null, recOwner = record ? ownerOnDate(state, horse, record.date) : null;
  return (
    <section className="svc-horse" dir={interfaceDirection} aria-label={message("horseServices")}>
      <div className="spread"><h3>{message("services")}</h3>
        {staffView && billable && can("servicesEdit") && !editing && <button type="button" className="button outline svc-small" onClick={startEdit}>{message("editServicesAndPrices")}</button>}</div>
      {moved && <p className="notice error" role="alert">{ownershipChangedText()}</p>}
      {editing ? (
        <div>
          <p className="muted small">{message("thePriceAppliesToThisHorseFrom")}</p>
          {catalogue.filter((x) => x.active !== false || draft[x.id] !== undefined).map((x) => (
            <div className="svc-req" key={x.id}>
              <label className="svc-check"><input type="checkbox" checked={draft[x.id] !== undefined}
                onChange={(e) => setDraft((d) => { const n = { ...d }; if (e.target.checked) n[x.id] = String(x.price); else delete n[x.id]; return n; })} />
                <span><Bidi text={x.name} /><small>{x.billing === "monthly" ? message("monthly") : message("perUse2")}</small></span></label>
              <DecimalInput min={0} aria-label={message("servicesuiText4", {value1: x.name})} disabled={draft[x.id] === undefined}
                value={draft[x.id] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [x.id]: e.target.value }))} />
              {added(x) && <ServiceStartField horse={horse} price={Number(draft[x.id])} value={starts[x.id] ?? serviceStartToday()} name={x.name} serviceId={x.id}
                onChange={(v) => setStarts((d) => ({ ...d, [x.id]: v }))} />}
              {draft[x.id] !== undefined && <ServiceScheduleField service={x} entry={current.find(({ e }) => e.serviceId === x.id)?.e} now={now} start={added(x) ? starts[x.id] ?? serviceStartToday() : ""}
                checked={applied.includes(x.id)} onChange={(on) => setApplied((d) => on ? [...d, x.id] : d.filter((id) => id !== x.id))}
                horse={horse} days={x.billing === "per_use" ? planOf(x).days : undefined} />}
              {draft[x.id] !== undefined && x.billing === "per_use" && x.active !== false && <>
                <ServiceTimesField service={{ ...x, schedule: planOf(x).schedule || x.schedule }} price={Number(draft[x.id]) || 0} required={false} max={planOf(x).agreed} value={planOf(x).times} onChange={(times) => editPlan(x, { times })} />
                {!entryOf(x) && !!planOf(x).agreed && <small className="muted">{message("timesKept", { count: countPhrase(planOf(x).agreed, "time") })}</small>}
                {planOf(x).times !== String(planOf(x).agreed) && reducedFrom(horse, x.id, month, timesValue(planOf(x).times) || 0) !== month &&
                  <p className="notice" role="status">{message("timesFromNextMonth", { month: displayMonthName(reducedFrom(horse, x.id, month, timesValue(planOf(x).times)!)) })}</p>}
                {planOf(x).schedule && <HorseDaysField schedule={planOf(x).schedule} times={timesValue(planOf(x).times)} value={planOf(x).days} check={planChecked(x)} onChange={(days) => editPlan(x, { days })} />}
              </>}
              {/* إسطبلي (T-123): إيقاف خدمة شهرية نهائيًا: رسوم ما قُدّم منها هذا الشهر تبقى، وتظهر قبل الحفظ. */}
              {draft[x.id] === undefined && x.billing === "monthly" && current.filter(({ e }) => e.serviceId === x.id).map(({ e }) => (
                <p key="stop" className="muted small service-stop" role="status">{message("serviceStopPreview", { month: displayMonthName(month), amount: money(serviceStopPreview(horse, e, undefined, billingStartDay(horse, state.income))) })}</p>))}
            </div>
          ))}
          <div className="svc-acts">
            <button type="button" className="button outline svc-small" onClick={() => setEditing(false)}>{message("cancel")}</button>
            <button type="button" className="button gold svc-small" disabled={catalogue.some((x) => draft[x.id] !== undefined && x.billing === "per_use" && x.active !== false && planChecked(x) && !planReady(x))} onClick={async () => {
              const services = Object.entries(draft).map(([serviceId, price]) => ({ serviceId, price: Number(price),
                ...(added(catalogue.find((x) => x.id === serviceId) || {} as Row) ? { startDate: starts[serviceId] ?? serviceStartToday() } : {}),
                ...(applied.includes(serviceId) ? { applySchedule: true } : {}),
                ...((x) => x?.billing === "per_use" && x.active !== false ? sentPlan(x) : {})(catalogue.find((x) => x.id === serviceId)) }));
              if (await act("horse.services.save", horse.id, { services, ownership }, { requestId: formRequest, onSpent: () => setEditing(false) })) setEditing(false);
            }}>{message("save")}</button>
          </div>
        </div>
      ) : current.length ? (
        <table className="svc-lines"><tbody>{current.map(({ e, price }) => (
          <tr key={e.serviceId}><td><Bidi text={e.name} /><small>{e.billing === "monthly" ? message("fixedMonthly") : message("perUse2")}</small>
            {/* إسطبلي (D-012): مالك الخيل يشوف عند كل خدمة بالمرة إنها «تنحسب حسب الجدول» أو «بعد التأكيد». */}
            {chargeMode(e) && <small className="svc-mode">{message(chargeMode(e) === "schedule" ? "chargedOnSchedule" : "chargedAfterConfirmation")}</small>}
            {!!latestTimes(e) && ((count) => <small className="svc-mode">{[agreedTimes(e, month) ? message("timesPerMonthDone", { count: countPhrase(agreedTimes(e, month), "time"), done: displayNumber(count.done) }) : "",
              count.waiting ? message("timesWaiting", { count: displayNumber(count.waiting) }) : "",
              latestTimes(e) !== agreedTimes(e, month) ? message("timesNextMonth", { month: displayMonthName(addDays(month + "-28", 7).slice(0, 7)), count: countPhrase(latestTimes(e), "time") }) : ""].filter(Boolean).join(" · ")}</small>)(countTimes(horse, e.serviceId, month))}
            {e.billing === "per_use" && e.schedule && <small className="svc-mode">{e.schedule.days.map((d: number) => DAY_NAMES[d]).join(message("label"))} · {e.schedule.time}</small>}
            {staffView && <ServiceScheduleNote entry={e} service={catalogue.find((x) => x.id === e.serviceId)} />}
            <ServiceStartLine entry={e} month={month} /></td>
            <td>{priceText(e, price)}</td></tr>
        ))}</tbody></table>
      ) : <p className="muted small">{message("noAdditionalServicesRecordedForThisHorse")}</p>}
      {/* إسطبلي (الجولة ٣٠، م٧-١): «إيقاف مؤقت» لكل خدمة شهرية تحت الجدول، وما هو قائم منه لمالك الخيل أيضًا. */}
      {!editing && current.filter(({ e }) => e.billing === "monthly").map(({ e }) =>
        <ServicePauses key={"pause-" + e.serviceId} state={state} horse={horse} entry={e} admin={staffView && billable && can("servicesEdit")} act={act} />)}
      {staffView && billable && can("servicesRecord") && perUse.length > 0 && !record && !redo && (
        <button type="button" className="button outline" onClick={() => openRecord(perUse[0].id)}>{message("recordAPerUseService")}</button>
      )}
      {!record && notReplaced}
      {record && recSvc && (
        <div className="svc-record">
          {notReplaced}
          <div className="svc-two">
            <label className="field"><span>{message("service")}</span>
              <select value={record.serviceId} onChange={(e) => setRecord({ ...record, serviceId: e.target.value })}>
                {perUse.map((x) => <option dir="auto" key={x.id} value={x.id}>{x.name}</option>)}
              </select></label>
            <label className="field"><span>{message("quantity2")}{unitLabel(recSvc.unit)})</span>
              <input type="number" min={1} step={1} value={record.quantity} onChange={(e) => setRecord({ ...record, quantity: e.target.value })} /></label>
          </div>
          <label className="field"><span>{message("date")}</span><DateInput max={todayKey()} value={record.date} onChange={(e) => setRecord({ ...record, date: e.target.value })} /></label>
          {late && <LateEntryNotice key={late.closed} late={late} onReopen={can("monthReopen") ? act : undefined} />}
          {recOwner && <label className="field"><span>{message("serviceOwnerQuestion")}</span>
            <select value={record.billedOwner || "previous"} onChange={(e) => setRecord({ ...record, billedOwner: e.target.value })}>
              <option value="previous">{message("serviceOwnerPrevious")}</option><option value="current">{message("expenseOwnerCurrent")}</option></select>
            <small className="field-hint">{message("serviceOwnerHint", { previous: recOwner.name, current: String(horse.ownerName || "") })}</small></label>}
          {recFull && <p className="notice error" role="alert">{serverText(TIMES_COMPLETE)}</p>}
          <p className="small">{message("price2")} {money(recPrice)} {message("sarTotal")} <b>{money(recPrice * Number(record.quantity || 0))} {message("currency")}</b> {message("onTheHorseSAccount")}</p>
          <OwnerConfirm check={check} onConfirm={(confirmed) => setRecord({ ...record, confirmed })} />
          {asking && <p className="notice warning" role="status">{similar}</p>}
          <div className="svc-acts">
            <button type="button" className="button outline svc-small" onClick={() => setRecord(null)}>{message("cancel")}</button>
            <button type="button" className="button gold svc-small" disabled={recFull || !check!.ready} onClick={async () => {
              if (!check!.ready) return;
              if (similar && !asking) { setRecord({ ...record, asked: similar }); return; }
              if (await act("service.record", undefined, { ownership: check!.ownership, horseId: horse.id, serviceId: recSvc.id, quantity: Number(record.quantity), date: record.date, expectedUnitPrice: recPrice,
                ...(late ? { countedMonth: late.counted } : {}), ...(recOwner ? { billedOwner: record.billedOwner || "previous" } : {}) },
                { requestId: record.requestId, onSaved: (x) => { setSaved({ ...x, typed: x.match === "different" ? record : undefined }); setRecord(null); setUnreplaced(""); } })) { setRecord(null); setUnreplaced(""); }
            }}>{saveOnOwner(check, message(asking ? "recordAgain" : "record"))}</button>
          </div>
        </div>
      )}
      {saved && !record && <SavedRecord saved={saved} state={state} limit={savedLimit(charges.find((c) => c.id === saved.record?.id))} onClose={() => setSaved(undefined)} edit={((c, typed) => c && !c.cancelled && can("servicesRecord") && !cancelProblem(c)
        ? { label: message("replaceSavedService"), onClick: () => { setCancelId(c.id); setReason(""); setRedo(typed || { serviceId: String(c.serviceId), quantity: String(c.quantity), date: String(c.originalDate || c.date) }); setSaved(undefined); } } : undefined)(charges.find((c) => c.id === saved.record?.id), saved.typed)} />}
      {!!charges.length && (
        <>
          <h4 className="svc-sub">{message("recentServices")}</h4>
          {charges.map((c) => (
            <div className="svc-charge" key={c.id}>
              <div className="spread"><span><Bidi text={chargeLabel(c)} /><small className="muted"> · {dayLabel(c.date)}{c.originalDate && <> · {originalDateText(c)}</>}</small></span>
                {zeroChargeNote(c) ? <small className="muted">{zeroChargeNote(c)}</small> : <b className={c.cancelled ? "svc-strike" : ""}>{money(c.amount)} {message("currency")}</b>}</div>
              {/* إسطبلي (الجولة ٣٢، C-01): رسوم عدم حضور أُلغيت تظهر بسطر الإلغاء وسببه. */}
              {c.cancelled && <small className="muted">{c.feeWaived || c.attendanceUndone ? ((reason) => reason ? message(c.feeWaived ? "waiveFeeLine" : "undoAttendanceLine", { reason }) : message(c.feeWaived ? "waiveFeeDone" : "undoAttendanceDone"))(String(c.cancelReason || (staffView ? waiverReason(state, horse.id, c.bookingId, c.cancelledAt) : ""))) : c.horseLeft ? message("canceledHorseLeft") : <>{message("cancelled2")} {c.cancelReason || c.reason}</>}</small>}
              {staffView && can("servicesRecord") && !c.cancelled && c.source === "record" && cancelId !== c.id && !cancelProblem(c) && (
                <button type="button" className="svc-link" onClick={() => { setCancelId(c.id); setReason(""); setRedo(null); }}>{message("cancelEntry")}</button>
              )}
              {!admin && staffView && !c.cancelled && c.source === "record" && c.createdBy === actor.uid && !!cancelProblem(c) && <small className="muted staff-limit">{message("staffChangeOwnerOnly")}</small>}
              {admin && staffView && !c.cancelled && c.source === "record" && !!cancelProblem(c) && <small className="muted staff-limit">{inClosedMonth(settled, String(c.date)) ? message("serviceInClosedMonth") : serverText(cancelProblem(c))}</small>}
              {cancelId === c.id && (
                <div className="svc-confirm">
                  <label className="field"><span>{message("reasonForCancellation")}</span><input value={reason} onChange={(e) => setReason(e.target.value)} /></label>
                  <div className="svc-acts">
                    <button type="button" className="button outline svc-small" onClick={() => { setCancelId(""); setRedo(null); }}>{message("goBack")}</button>
                    <button type="button" className="button danger svc-small" onClick={async () => { if (await act("service.record.cancel", horse.id, { chargeId: c.id, reason, ownership }, { requestId: formRequest, onSaved: (x) => cancelConfirmed(c, x) })) cancelConfirmed(c); }}>{message("cancelEntry")}</button>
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

export function RegistrationRequestForm({ state, act, onDone, needTerms = false, waitlist=false, dueTiming }: { waitlist?:boolean; state: State; act: Act; onDone: () => void; /** مالك الخيل أو الزائر يوافق على شروط الإيواء قبل الإرسال. */ needTerms?: boolean;
  /** إسطبلي (الجولة ٢٧): موعد استحقاق رسوم الإيواء في الإسطبل: start أو end (نص ثابت) أو owner_choice (اختيار إلزامي).
   *  undefined = لم يصل إعداد الإسطبل بعد (العطل 65): ينتظره الإرسال. */ dueTiming?: string | undefined }) {
  const [consent, setConsent] = useState<Consent>(NO_TERMS);
  const [timing, setTiming] = useState("");
  const ownerChoice = dueTiming === "owner_choice", loadingTiming = dueTiming === undefined;
  const options = (state.services || []).filter((x) => x.kind === "horse" && x.active !== false && x.inRegistration && x.id !== BOARDING_SERVICE_ID);
  const [v, setV] = useState({ horseName: "", age: "", requestType: "boarding", registrationNum: "", notes: "" });
  // إسطبلي (D-142): سعر النوع المختار يظهر ولو لم تكن في الإسطبل خدمات اختيارية، وصفر سعر محدد.
  const boardingSet = boardingPrice(state.services, v.requestType), boarding = boardingSet ?? 0;
  const [sel, setSel] = useState<string[]>([]);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const chosen = options.filter((x) => sel.includes(x.id));
  const monthly = boarding + chosen.filter((x) => x.billing === "monthly").reduce((n, x) => n + Number(x.price), 0);
  const perUse = chosen.filter((x) => x.billing === "per_use");
  // إسطبلي (العطل 46): الزر المعطّل يقول ما الناقص (كان معطّلًا بصمت حتى يُكتب العمر).
  // إسطبلي (D-142): كل خدمة بسعر للمرة لها عدد مرات يختاره الطالب قبل الإرسال.
  const missing = [...requestMissing({ ...v, timing, dueTiming, termsReady: !needTerms || consent.ready }), ...perUse.filter((x) => !counts[x.id]).map((x) => message("timesOfService", { name: x.name }))];
  return (
    <div dir={interfaceDirection} className="svc-form">
      <label className="field"><span>{message("horseName")} <b aria-hidden="true">*</b></span><input aria-required="true" value={v.horseName} onChange={(e) => setV({ ...v, horseName: e.target.value })} /></label>
      <label className="field"><span>{message("age2")} <b aria-hidden="true">*</b></span><input aria-required="true" value={v.age} onChange={(e) => setV({ ...v, age: e.target.value })} /></label>
      <label className="field"><span>{message("boardingType")}</span>
        <select value={v.requestType} onChange={(e) => setV({ ...v, requestType: e.target.value })}>
          <option value="boarding">{message("boarding3")}</option><option value="boarding_breeding">{message("boardingAndBreeding")}</option>
        </select></label>
      <label className="field"><span>{message("registrationNumber2")}</span><input value={v.registrationNum} onChange={(e) => setV({ ...v, registrationNum: e.target.value })} /></label>
      <label className="field"><span>{message("notes")}</span><textarea value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></label>
      {(options.length > 0 || boardingSet !== undefined) && <>
        <h3 className="svc-sub">{message("services")}</h3>
        <label className="svc-check"><input type="checkbox" checked disabled /><span><b>{message(v.requestType === "boarding_breeding" ? "boardingAndBreeding" : "boarding2")}</b>{boardingSet !== undefined ? message("servicesuiText5", {value1: money(boarding)}) : ""}<small>{message("required")}</small></span></label>
        {options.map((x) => (
          <div key={x.id}>
            <label className="svc-check"><input type="checkbox" checked={sel.includes(x.id)}
              onChange={(e) => setSel((s) => e.target.checked ? [...s, x.id] : s.filter((y) => y !== x.id))} />
              <span><b><Bidi text={x.name} /></b> · {priceText(x, x.price)}{x.description && <small><bdi dir="auto">{x.description}</bdi></small>}</span></label>
            {sel.includes(x.id) && <ServiceTimesField service={x} value={counts[x.id] || ""} onChange={(n) => setCounts((c) => ({ ...c, [x.id]: n }))} />}
          </div>
        ))}
        {(boardingSet !== undefined || monthly > 0) && <div className="svc-hero"><small>{message("monthlyEstimate")}</small><div className="svc-big">{money(monthly)} <small>{message("sarPerMonth")}</small></div>
          {perUse.length > 0 && <small>+ {perUse.map((x) => x.name).join(message("and"))} {message("perUse")}</small>}</div>}
      </>}
      {(dueTiming === "start" || dueTiming === "end") &&
        <p className="notice request-due-timing">{message("requestDueTimingFixed", { timing: message(dueTiming === "start" ? "boardingFeeDueStart" : "boardingFeeDueEnd") })}</p>}
      {ownerChoice && <fieldset className="billing-start request-due-timing">
        <legend>{message("boardingFeeDueDate")} <b>*</b> <InfoTip field={message("boardingFeeDueDate")} text={message("boardingFeeDueOwnerChoiceInfo")} /></legend>
        {(["start", "end"] as const).map((id) => <label className="check-field" key={id}>
          <input type="radio" name="requestPaymentTiming" checked={timing === id} onChange={() => setTiming(id)} /> {message(id === "start" ? "boardingFeeDueStart" : "boardingFeeDueEnd")}
        </label>)}
      </fieldset>}
      <p className="muted small">{message("theStableReviewsYourRequestAndConfirms")}</p>
      {needTerms && <TermsConsent kind="boarding" onChange={setConsent} />}
      {loadingTiming ? <p className="muted small" role="status">{message("loading")}</p>
        : missing.length > 0 && <p className="muted small request-missing" id="request-missing" role="status">{message("fillToSend", { fields: missing.join(message("label")) })}</p>}
      <button type="button" className="button gold" disabled={loadingTiming || missing.length > 0} aria-describedby={missing.length ? "request-missing" : undefined}
        onClick={async () => { if (await act("request.create", undefined, { ...v, waitlist, services: sel, serviceTimes: Object.fromEntries(perUse.map((x) => [x.id, timesValue(counts[x.id] || "")]).filter(([, n]) => n)), ...(ownerChoice ? { paymentTiming: timing } : {}), ...(needTerms && consent.version ? { termsVersion: consent.version } : {}) })) onDone(); }}>{message("sendRequest")}</button>
    </div>
  );
}

export function RequestReviewForm({ state, request, act, onDone }: { state: State; request: Row; act: Act; onDone: () => void }) {
  const options = (state.services || []).filter((x) => x.kind === "horse" && x.id !== BOARDING_SERVICE_ID && (x.active !== false || (request.services || []).some((r: Row) => r.serviceId === x.id)));
  const [fee, setFee] = useState(String(request.boardingFee ?? boardingPrice(state.services, request.requestType) ?? ""));
  const [notes, setNotes] = useState(request.supervisorNotes || "");
  // إسطبلي (C-21، P-087): عرض أُرسل ولم يرد عليه صاحبه: النموذج نفسه بقيم العرض، ويُرسل معه رقم النسخة المفتوحة.
  const [revising] = useState(() => request.status === "awaiting_owner_approval" ? offerVersion(request) : 0);
  // إسطبلي (D-142): عرض أُرسل من قبل يبدأ من شروطه المحفوظة، وما لم يُلمس منها لا يُرسل فيبقى كما هو.
  const sent = !!request.reviewedAt, offered = sent ? (request.services || []) as Row[] : [];
  const askedFor = (x: Row) => requestedServices(request).find((y) => y.serviceId === x.id);
  const [decision, setDecision] = useState("awaiting_owner_approval"), rejecting = decision === "rejected";
  const [missing, setMissing] = useState("");
  // إسطبلي (D-132): عرض إيواء برسوم 0 يُسأل عنه كنموذج الخيل.
  const [askFree, setAskFree] = useState(false);
  // إسطبلي (C-24): والرفض يُسأل عنه قبل إرساله؛ كان «حفظ المراجعة» ينفّذه بضغطة.
  const [askReject, setAskReject] = useState(false), [backToReject, setBackToReject] = useState(false);
  // إسطبلي (الجولة ٢٦): بداية احتساب رسوم الإيواء في العرض. الخيل يدخل يوم قبول العرض، فالافتراضي شهر الدخول.
  const today = todayKey();
  const [billing, setBilling] = useState<Record<string, any>>(() => {
    const month = request.billingStartMonth || defaultBillingMonth(state, today, today);
    return { billingMonth: month, dueDate: billingStartDate(today, month), billingManual: !!request.billingStartMonth };
  });
  const [firstBilling] = useState(billing);
  const [prices, setPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(((request.services || []) as Row[]).map((x) => [x.serviceId, String(x.price)])));
  // إسطبلي (D-142): أيام كل خدمة مجدولة بالمرة لهذا الخيل؛ والعدد كما طلبه مالك الخيل.
  const [days, setDays] = useState<Record<string, number[]>>({});
  // خدمة بالمرة يقترحها الإسطبل: يكتب عددها، وموافقة صاحب الطلب على العرض موافقة عليه.
  const [counts, setCounts] = useState<Record<string, string>>(() => Object.fromEntries(offered.filter((x) => x.times).map((x) => [x.serviceId, String(x.times)])));
  const proposes = (x: Row) => x.billing === "per_use" && prices[x.id] !== undefined && !askedFor(x);
  const timesOf = (x: Row): number | undefined => proposes(x) ? timesValue(counts[x.id] || "") : askedFor(x)?.times;
  const savedDays = (x: Row) => offered.find((y) => y.serviceId === x.id)?.schedule?.days as number[] | undefined;
  // خدمة عُرضت بلا مواعيد تبقى كذلك، ولو وُضع لها جدول في الدليل بعد العرض.
  const planned = (x: Row) => x.billing === "per_use" && !!x.schedule && prices[x.id] !== undefined && (!!savedDays(x) || !offered.some((y) => y.serviceId === x.id));
  /** ما اختاره من يراجع، أو أيام العرض المرسل ما دامت من أيام الخدمة، أو المقترح. */
  const daysOf = (x: Row) => {
    const saved = (savedDays(x) || []).filter((d) => x.schedule.days.includes(d));
    return days[x.id] || (saved.length ? saved : suggestedDays(x.schedule.days, timesOf(x)));
  };
  /** خدمة في العرض تغيّرت في الدليل بعده: أُوقفت، أو لم تعد أيامها من أيامها. شرط الخادم نفسه. */
  const changedOf = (x: Row) => prices[x.id] === undefined ? undefined : changedService(state, [{ serviceId: x.id, name: x.name, billing: x.billing, ...(savedDays(x) && !days[x.id] ? { schedule: { days: savedDays(x) } } : {}) } as unknown as Row]);
  const setup = stableSetup(state);
  // إسطبلي (الجولة ٢٧، إصلاح البند ٥): طلب قُدّم بلا موعد في إسطبل صار «يختاره مالك الخيل»: يحدد مالك الإسطبل الموعد في العرض صراحة.
  const chooseTiming = !["start", "end"].includes(request.paymentTiming) && setup.dueTiming === "owner_choice";
  const [chosenTiming, setChosenTiming] = useState("");
  const offerTiming = ["start", "end"].includes(request.paymentTiming) ? request.paymentTiming
    : setup.dueTiming === "start" || setup.dueTiming === "end" ? setup.dueTiming : chooseTiming ? chosenTiming : "";
  const requestId = useFormRequest(true);
  const send = async (data: Record<string, any>) => { if (await act("request.review", request.id, { status: decision, supervisorNotes: notes, ...(revising ? { expectedOffer: revising } : {}), ...data }, { requestId, onSpent: onDone })) onDone(); };
  const sendOffer = () => {
    // إسطبلي: الحقل الفارغ كان يُرسل عرضاً بصفر (Number("") = 0). العرض يحتاج رسوماً وأسعاراً مكتوبة؛ الرفض وحده بلا رسوم.
    if (!fee.trim()) { setMissing(message("enterMonthlyBoardingFees")); return; }
    const empty = options.find((x) => prices[x.id] !== undefined && !String(prices[x.id]).trim());
    if (empty) { setMissing(message("servicesuiText3", {value1: empty.name})); return; }
    if (chooseTiming && !chosenTiming) { setMissing(message("chooseOfferDueTiming")); return; }
    const stopped = options.map(changedOf).find((x) => x?.change === "stopped");
    if (stopped) { setMissing(serverText(changedServiceText(stopped))); return; }
    const uncounted = options.find((x) => proposes(x) && !timesOf(x));
    if (uncounted) { setMissing(serverText(`اكتب عدد مرات الخدمة «${uncounted.name}» في الشهر`)); return; }
    const short = options.find((x) => planned(x) && !daysEnough(daysOf(x), timesOf(x), x.schedule?.days));
    if (short) { setMissing(`${short.name}: ${daysShort(timesOf(short))}`); return; }
    setMissing("");
    if (Number(fee) === 0 && !askFree) { setAskFree(true); return; }
    void send({ boardingFee: Number(fee), services: Object.entries(prices).map(([serviceId, price]) => { const x = options.find((y) => y.id === serviceId); return { serviceId, price: Number(price), ...(x && proposes(x) ? { times: timesOf(x) } : {}), ...(x && planned(x) && (days[x.id] || String(daysOf(x)) !== String(savedDays(x))) ? { days: daysOf(x) } : x && savedDays(x) && !x.schedule ? { days: [] } : {}) }; }),
      ...(sent && billing.billingMonth === firstBilling.billingMonth ? {} : { billingStartMonth: billing.billingMonth <= today.slice(0, 7) ? "" : billing.billingMonth }), ...(chooseTiming ? { paymentTiming: chosenTiming } : {}) });
  };
  return (
    <div dir={interfaceDirection} className="svc-form">
      {/* إسطبلي (C-24): القرار أولًا: مع الرفض لا رسوم ولا موعد ولا خدمات، والزر باسم ما يفعله. كان آخر خانة، وتبقى الرسوم والخدمات أمام من يرفض. */}
      {revising ? <p className="muted small">{message("editSentOfferHint")}</p> : <label className="field"><span>{message("decision")}</span>
        <select value={decision} onChange={(e) => { setDecision(e.target.value); setMissing(""); setAskFree(false); setAskReject(false); }}>
          <option value="awaiting_owner_approval">{message("sendOfferToOwner")}</option><option value="rejected">{message("declineRequest")}</option>
        </select></label>}
      {/* مع الرفض تُخفى ولا تُزال: ما كُتب فيها يبقى، وحارس المكتوب يعرفه بعد الرجوع إلى العرض. */}
      <div style={{ display: rejecting ? "none" : "contents" }}>
      <label className="field"><span>{message("monthlyBoardingFees")}</span><DecimalInput min={0} value={fee} onChange={(e) => { setFee(e.target.value); setAskFree(false); }} /></label>
      {/* إسطبلي (الجولة ٢٧): العرض يثبّت موعد الطلب (أو موعد الإسطبل لطلب قديم) وأساس الاحتساب من «جهّز إسطبلك». */}
      {!chooseTiming && offerTiming && <p className="muted small">{message("offerDueTiming", { timing: message(offerTiming === "start" ? "boardingFeeDueStart" : "boardingFeeDueEnd") })}</p>}
      {chooseTiming && <fieldset className="billing-start request-due-timing">
        <legend>{message("boardingFeeDueDate")} <b>*</b> <InfoTip field={message("boardingFeeDueDate")} text={message("boardingFeeDueOwnerChoiceInfo")} /></legend>
        <p className="small muted">{message("offerDueTimingChoose")}</p>
        {(["start", "end"] as const).map((id) => <label className="check-field" key={id}>
          <input type="radio" name="offerPaymentTiming" checked={chosenTiming === id} onChange={() => setChosenTiming(id)} /> {message(id === "start" ? "boardingFeeDueStart" : "boardingFeeDueEnd")}
        </label>)}
      </fieldset>}
      <BillingStartQuestion state={state} today={today}
        values={{ ...billing, status: "boarding", entryDate: today, boardingFee: fee, billingPolicy: (sent ? request.billingPolicy : setup.basis) || "full_month", paymentTiming: offerTiming || "end" }}
        update={(patch) => setBilling((b) => ({ ...b, ...patch }))} />
      {options.length > 0 && <>
        <h3 className="svc-sub">{message("services")}</h3>
        <p className="muted small">{message("servicesRequestedByTheOwnerAreSelected")}</p>
        {options.map((x) => (
          <div className="svc-req" key={x.id}>
            <label className="svc-check"><input type="checkbox" checked={prices[x.id] !== undefined}
              onChange={(e) => setPrices((p) => { const n = { ...p }; if (e.target.checked) n[x.id] = String(x.price); else delete n[x.id]; return n; })} />
              <span><Bidi text={x.name} /><small>{x.billing === "monthly" ? message("monthly") : message("perUse2")}{askedFor(x) ? message("requestedByOwner") : ""}{x.active === false ? " · " + message("serviceStoppedNow") : ""}</small></span></label>
            <DecimalInput min={0} aria-label={message("servicesuiText4", {value1: x.name})} disabled={prices[x.id] === undefined}
              value={prices[x.id] ?? ""} onChange={(e) => setPrices((p) => ({ ...p, [x.id]: e.target.value }))} />
            {proposes(x) ? <ServiceTimesField service={x} price={Number(prices[x.id]) || 0} numberOnly value={counts[x.id] || ""} onChange={(n) => setCounts((c) => ({ ...c, [x.id]: n }))} />
              : prices[x.id] !== undefined && !!timesOf(x) && <small className="muted">{timesText(timesOf(x))}</small>}
            {changedOf(x)?.change === "days" && <p className="notice" role="status">{serverText(changedServiceText(changedOf(x)!))}</p>}
            {planned(x) && <HorseDaysField schedule={x.schedule} times={timesOf(x)} value={daysOf(x)} onChange={(v) => setDays((d) => ({ ...d, [x.id]: v }))} />}
          </div>
        ))}
      </>}
      </div>
      <label className="field"><span>{message("stableNotesToTheOwner")}</span><textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      {missing && <p className="notice error" role="alert">{missing}</p>}
      {askFree && <p className="notice warning save-ask" role="status">{message("noBoardingFeeAsk")}</p>}
      {askReject ? <div className="svc-confirm" role="alertdialog" aria-labelledby="reject-ask" aria-describedby="reject-what">
        <b id="reject-ask">{message("declineRequest")} · <Bidi text={request.horseName} /></b>
        <p id="reject-what">{message("thisClosesTheRequestWithoutRegisteringThe")}</p>
        <div className="svc-acts">
          <button type="button" autoFocus className="button outline svc-small" onClick={() => { setAskReject(false); setBackToReject(true); }}>{message("goBack")}</button>
          {/* رسوم وأسعار لم يرها من يرفض لا تُرسل؛ وخدمات الطلب تبقى كما طلبها المالك. */}
          <button type="button" className="button danger svc-small" onClick={() => void send({ boardingFee: "", billingStartMonth: "" })}>{message("declineRequest")}</button>
        </div></div>
        : <button type="button" autoFocus={backToReject} className={`button ${rejecting ? "danger" : "gold"}`} onClick={rejecting ? () => setAskReject(true) : sendOffer}>{message(rejecting ? "declineRequest" : askFree ? "saveAnyway" : revising ? "sendRevisedOffer" : "sendOfferToOwner")}</button>}
    </div>
  );
}

export function RequestServicesSummary({ request }: { request: Row }) {
  const list = (request.services || []) as Row[];
  if (!list.length) return null;
  return (
    <table className="svc-lines" dir={interfaceDirection}><tbody>{list.map((x) => (
      <tr key={x.serviceId}><td><Bidi text={x.name} /><small>{x.billing === "monthly" ? message("monthly") : message("perUse2")}</small></td>
        <td>{priceText(x, x.price)}{!!x.times && <small>{offeredTimes(x)}</small>}{x.schedule && <small>{scheduleLabel(x.schedule)}</small>}</td></tr>
    ))}</tbody></table>
  );
}
export const requestServicesText = (r: Row) => ((r.services || []) as Row[])
  .map((x) => message("servicesuiText14", {value1: x.name, value2: money(x.price), value3: unitText(x), value4: (x.times ? " · " + offeredTimes(x) : "") + (x.schedule ? " · " + scheduleLabel(x.schedule) : "")})).join(message("label"));

