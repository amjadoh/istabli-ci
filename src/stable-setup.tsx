// إسطبلي (الجولة ٢٧): «جهّز إسطبلك»: موعد استحقاق رسوم الإيواء (ثلاثة خيارات)، وأساس احتسابها، و«متى تبدأ الحسابات؟».
// النصوص من النموذج الأولي المعتمد (dl/prototype/page.html) ومن القاموس. الخادم يتحقق من كل قيمة (stable.setup).
import { useState, type ReactNode } from "react";
import type { Row, State } from "../functions/src/domain";
import { accountingStart } from "../functions/src/accounting-boundary";
import { stableSetup, type BoardingDueTiming } from "../functions/src/stable-setup";
import { businessDay } from "../functions/src/dates";
import { t, direction, language } from "./i18n";
import { formatMonthName } from "./format";
import { MonthSelect } from "./month-select";
import { InfoTip } from "./billing-start";
import { accountingStartProblem, accountingStartShift, recordedPaymentDays } from "../functions/src/accounting-start-shift";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import { displayAmount, displayDate } from "./format";
import type { Act } from "./services-ui";
import { BOARDING_SERVICE_ID } from "../functions/src/services";
import { DecimalInput } from "./decimal-input";

const TIMINGS: [BoardingDueTiming, Parameters<typeof t>[0]][] = [
  ["start", "boardingFeeDueStart"], ["end", "boardingFeeDueEnd"], ["owner_choice", "boardingFeeDueOwnerChoice"],
];
const BASES: ["full_month" | "per_day", Parameters<typeof t>[0]][] = [
  ["full_month", "boardingFeeBasisFullMonth"], ["per_day", "boardingFeeBasisByDays"],
];

/** ما يُرسل للخادم. شهر البداية يُرسل فقط إن تغيّر، فتبقى البداية المحفوظة بيومها (من التهيئة القديمة) كما هي. */
export function stableSetupData(values: { dueTiming: string; basis: string; month: string }, savedMonth: string) {
  return {
    boardingDueTiming: values.dueTiming, boardingBasis: values.basis,
    ...(values.month && values.month !== savedMonth ? { accountingStartMonth: values.month } : {}),
  };
}

/** إسطبلي (العطل 2، ٢٢ ديسمبر): الشهر المعروض أول مرة هو الشهر المرسل. كان الحقل يعرض الشهر الحالي وقيمته فارغة، فيُحفظ التجهيز بلا بداية
 *  حسابات، ويُحتسب خيل دخل قبلها من يوم دخوله. إسطبل عليه حسابات سابقة يسقطها الشهر الحالي: أقدم شهر دخول خيل، فلا يسقط منها شيء. */
export function initialAccountingMonth(state: State, today: string) {
  const saved = accountingStart(state).slice(0, 7), current = today.slice(0, 7);
  if (saved || !accountingStartProblem(state, current, today).problem) return saved || current;
  const first = [...state.horses.map((h) => businessDay(h.entryDate)), ...recordedPaymentDays(state)].filter(Boolean).sort()[0] || today;
  return [first.slice(0, 7), current].sort()[0];
}

const cents = (value: unknown) => Math.round(Number(value || 0) * 100);
/** هل كُتب سعر إيواء غير المحفوظ؟ الفارغ لا يُرسل: السعر اختياري، ومسح الحقل لا يصفّر سعرًا محفوظًا. */
export const setupPriceChanged = (typed: string, saved: unknown) => typed.trim() !== "" && cents(typed) !== cents(saved);
/** قيمة لا تُقرأ رقمًا تُرسل كما كُتبت، فيرفضها الخادم برسالته ولا تُهمل بصمت. */
const sent = (typed: string) => (Number.isFinite(Number(typed)) ? Number(typed) : typed);
/** سعر «إيواء وتشبيه»: الفارغ يعني «سعر الإيواء نفسه»، والصفر سعر محدد (D-142)، فمسحه أو كتابة صفر تغيير. */
export const setupBreedingChanged = (typed: string, saved: unknown) =>
  typed.trim() === "" ? saved != null : saved == null || cents(typed) !== cents(saved);
/** وثيقة خدمة الإيواء كاملة مع السعر الجديد: الخادم يعيد كتابة الوصف من الطلب، فإرسال السعر وحده يمسحه. سعر الإيواء الفارغ يُبقي المحفوظ. */
export const setupPriceData = (boarding: Row | undefined, typed: string, breeding = ""): Record<string, any> => ({
  ...(boarding ? structuredClone(boarding) : {}), kind: "horse", billing: "monthly",
  price: typed.trim() === "" ? Number(boarding?.price || 0) : sent(typed),
  ...(breeding.trim() !== "" ? { breedingPrice: sent(breeding) } : boarding?.breedingPrice != null ? { breedingPrice: null } : {}),
});

/** `services`: قسم الخدمات الاختياري، يرسمه App من البيانات الحية. */
export function StableSetupForm({ state, act, onDone, services }: { state: State; act: Act; onDone: () => void; services?: ReactNode }) {
  // إسطبلي (T-148): سعر الإيواء الافتراضي من وثيقة خدمة الإيواء نفسها؛ لا نسخة ثانية منه في الإعدادات.
  const boarding = (state.services || []).find((x) => x.id === BOARDING_SERVICE_ID);
  const [price, setPrice] = useState(() => (Number(boarding?.price) > 0 ? String(boarding!.price) : ""));
  const [breeding, setBreeding] = useState(() => String(boarding?.breedingPrice ?? ""));
  // سعر «إيواء وتشبيه» وحده لا يُحفظ قبل سعر الإيواء: الخدمة نفسها تُحفظ عندئذ بسعر صفر لم يكتبه أحد.
  const priceFirst = !boarding && !price.trim() && !!breeding.trim();
  const saved = stableSetup(state);
  const savedMonth = accountingStart(state).slice(0, 7);
  const current = businessDay(new Date().toISOString()).slice(0, 7);
  const [v, setV] = useState(() => ({ dueTiming: saved.dueTiming as string, basis: saved.basis as string, month: initialAccountingMonth(state, businessDay(new Date().toISOString())) }));
  // إسطبلي (الجولة ٣٠، ق-5): قبل الحفظ: الإرجاع يبيّن كم يصير متأخرًا على كل مالك، والتقديم الممنوع يقول السبب (دوال الخادم نفسها).
  const today = businessDay(new Date().toISOString());
  const moved = !!v.month && v.month !== savedMonth;
  const check = moved ? accountingStartProblem(state, v.month, today) : { problem: "", firstPayment: "" };
  const shift = moved && savedMonth && v.month < savedMonth ? accountingStartShift(state, v.month, today) : null;
  const ready = !!v.dueTiming && !!v.basis && !check.problem && !priceFirst;
  const timingLabel = t("boardingFeeDueDate"), basisLabel = t("boardingFeeBasis");
  return (
    <div dir={direction} className="svc-form stable-setup">
      <p className="muted small">{t("stableSetupLead")}</p>
      <fieldset className="billing-start">
        <legend>{timingLabel}</legend>
        {/* إسطبلي (الجولة ٢٧، إصلاح من الفحص بالعين): نص الخيار في عنصر مرن مستقل، وشرح ⓘ في سطر كامل تحته، فلا ينضغط الخيار كلمةً في كل سطر ولا تنكمش دائرته. */}
        {TIMINGS.map(([id, key]) => <label className={"check-field" + (id === "owner_choice" ? " check-field-info" : "")} key={id}>
          <input type="radio" name="boardingDueTiming" checked={v.dueTiming === id} onChange={() => setV({ ...v, dueTiming: id })} /> <span className="check-field-text">{t(key)}</span>
          {id === "owner_choice" && <InfoTip field={t(key)} text={t("boardingFeeDueOwnerChoiceInfo")} />}
        </label>)}
      </fieldset>
      <fieldset className="billing-start">
        <legend>{basisLabel} <InfoTip field={basisLabel} text={t("boardingFeeBasisInfo")} /></legend>
        {BASES.map(([id, key]) => <label className="check-field" key={id}>
          <input type="radio" name="boardingBasis" checked={v.basis === id} onChange={() => setV({ ...v, basis: id })} /> {t(key)}
        </label>)}
      </fieldset>
      <fieldset className="billing-start">
        <legend>{t("accountingStartQuestion")}</legend>
        <p className="muted small">{t("accountingStartHint")}</p>
        <MonthSelect label={t("accountingStartMonth")} value={v.month} max={current} onChange={(month) => setV({ ...v, month })} />
        <p className="notice">{t("accountingStartExample", { date: "1 " + formatMonthName(v.month || current) })}</p>
        {check.problem && <p className="notice error accounting-start-problem" role="alert">
          {renderServerMessage(describeServerMessage(check.problem), language)}
          {check.firstPayment && <><br />{t("accountingStartFirstPayment", { date: displayDate(check.firstPayment) })}</>}</p>}
        {shift && <div className="notice accounting-start-shift" role="status">
          {shift.owners.length ? <>
            <b>{t("accountingStartEarlierWarning", { month: formatMonthName(v.month), current: formatMonthName(savedMonth) })}</b>
            {shift.owners.map((o) => <p className="small" key={o.ownerId}>{t("accountingStartEarlierOwner", { owner: o.ownerName, amount: displayAmount(o.extra) })}</p>)}
            {/* إسطبلي (مراجعة الجولة ٣٠، ن-7): وتقارير الأشهر بين البداية الجديدة والقديمة تزيد إيراداتها. */}
            {shift.reports && <p className="small accounting-start-reports">{shift.reports.from === shift.reports.to
              ? t("accountingStartEarlierReport", { month: formatMonthName(shift.reports.from) })
              : t("accountingStartEarlierReports", { from: formatMonthName(shift.reports.from), to: formatMonthName(shift.reports.to) })}</p>}
          </> : t("accountingStartEarlierNone", { month: formatMonthName(v.month) })}
        </div>}
      </fieldset>
      <fieldset className="billing-start">
        <legend>{t("defaultBoardingPrice")}</legend>
        <label className="field"><span>{t("setupBoardingPriceField")}</span>
          <DecimalInput min={0} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <p className="muted small">{t("setupBoardingPriceHint")}</p>
        <label className="field"><span>{t("breedingMonthlyPrice")}</span>
          <DecimalInput min={0} value={breeding} onChange={(e) => setBreeding(e.target.value)} />
          <small className="muted">{t("breedingPriceHint")}</small></label>
        {priceFirst && <p className="notice" role="status">{t("setupBoardingPriceFirst")}</p>}
      </fieldset>
      {services && <details className="billing-start setup-services">
        <summary>{t("setupServicesOptional")}</summary>
        <p className="muted small">{t("setupServicesHint")}</p>
        {services}
      </details>}
      {(!v.dueTiming || !v.basis) && <p className="notice" role="status">{t("stableSetupChooseAll")}</p>}
      <button type="button" className="button gold" disabled={!ready}
        onClick={async () => {
          // السعر أولًا: نموذج أول خيل يفتح حين يصل التجهيز، فيجب أن يجد سعره محفوظًا.
          if ((setupPriceChanged(price, boarding?.price) || setupBreedingChanged(breeding, boarding?.breedingPrice)) &&
            !(await act("service.save", BOARDING_SERVICE_ID, setupPriceData(boarding, price, breeding)))) return;
          if (await act("stable.setup", undefined, stableSetupData(v, savedMonth))) onDone();
        }}>{t("saveStableSetup")}</button>
      <p className="muted small">{t("stableSetupLater")}</p>
    </div>
  );
}
