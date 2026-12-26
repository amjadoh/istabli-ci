// إسطبلي (الجولة ٢٦): سؤال «من أي تاريخ تريد احتساب رسوم الإيواء» في نموذج الخيل وعرض طلب الإيواء،
// وسطر النتيجة الحي الذي يُحسب من دالة الكشف نفسها (horseAccount) فيطابق ما سيظهر في كشف الحساب بالهللة.
import { useMemo, useState } from "react";
import type { Row, State } from "../functions/src/domain";
import { applyCommand, prepareFinancialCommand, HORSE_CHANGED_SINCE_OPENED, HORSE_OWNER_LOCKED_STAFF, horseOwnerLockedForStaff, statementHorizon } from "../functions/src/domain";
import { hasReceipts } from "../functions/src/accounts";
import { ownerTransferNeed, pendingTransferRequests, transferEffect, transferOutcome } from "../functions/src/owner-transfer";
import { businessDay, daysIn } from "../functions/src/dates";
import { feeFromValue, termsChanged } from "./fee-from";
import { horseAccount, cycleDueDate, endOfMonth } from "../functions/src/accounts";
import { accountingStart } from "../functions/src/accounting-boundary";
import { t, language } from "./i18n";
import { BRAND } from "./brand";
import { countWords, formatMonthName, formatNumber, formatAmount } from "./format";
import { MonthSelect } from "./month-select";
import { DecimalInput } from "./decimal-input";
import { openingBalanceAllowed, openingBalanceDate } from "../functions/src/stable-setup";
import { priorBoardingPlan, boardingOfMonth, privateConversionProblem, billingStartDrop } from "../functions/src/prior-boarding";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import { horseFormRevision } from "../functions/src/horse-revision";
import { boardingTerms } from "../functions/src/boarding";

type Vals = Record<string, any>;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const monthBefore = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 7);
};
export const monthAfter = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 7);
};
/** أقدم شهر يجوز أن تبدأ منه رسوم الإيواء: شهر الدخول، وبداية الحسابات في الإسطبل.
 *  إسطبلي (الجولة ٣٠، ق-1): الشهر المقفل لم يعد حدًّا؛ رسومه تظهر في دخل الشهر الحالي سطرًا مستقلًا، وتقريره كما هو. */
export function earliestBillingMonth(state: Pick<State, "settings" | "financialPeriods">, entryDate: string) {
  return [DAY.test(entryDate) ? entryDate.slice(0, 7) : "", accountingStart(state as State).slice(0, 7)]
    .filter(Boolean).sort().pop() || "";
}
/** القيمة الافتراضية: الأحدث من بداية الحسابات في الإسطبل وشهر الدخول (قرار ٣٠ نوفمبر، approved-decisions.md:82).
 *  إسطبلي (الجولة ٣٠، ق-1): ولا تقع افتراضيًا في شهر مقفل: الشهر المقفل يُختار باليد، فلا يصير على المالك متأخر
 *  عن أشهر مقفلة دون أن يقرره مالك الإسطبل. */
// إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ٤ / Cx٤-٣): ومعرّفات الأشهر المقفلة في حالة الموظف (closedMonths)، فيكون الافتراضي عنده كما
// عند مالك الإسطبل (بعد آخر شهر مقفل)، والشهر المقفل يُختار باليد.
// إسطبلي (الجولة ٣١، الإصلاح السادس، الحكم ١ / د٥-١١): ولكل عضو، الشهر المنقضي الذي ما زال مفتوحًا يُعدّ مقفلًا (الحالة المجهزة نفسها التي
// تعاين عليها النماذج، preparedState): أول نموذج في الشهر الجديد افتراضيه الشهر الحالي، والشهر المنقضي يُختار باليد (ق-1).
export function defaultBillingMonth(state: Pick<State, "settings" | "financialPeriods" | "closedMonths" | "openMonths">, entryDate: string,
  today = businessDay(new Date().toISOString())) {
  const month = today.slice(0, 7);
  const elapsedOpen = [...(state.financialPeriods || []).filter((p) => !p.closed).map((p) => String(p.id)), ...(state.openMonths || [])]
    .some((id) => id < month);
  const lastClosed = [...(state.financialPeriods || []).filter((p) => p.closed).map((p) => String(p.id)), ...(state.closedMonths || []),
    ...(elapsedOpen ? [monthBefore(month)] : [])].sort().pop();
  return [earliestBillingMonth(state, entryDate), lastClosed ? monthAfter(lastClosed) : ""].filter(Boolean).sort().pop() || "";
}
/** ما يُرسل للخادم: يوم الدخول إن كانت البداية في شهره (فيُحسب «بعدد أيام الإقامة» من يومه)، وإلا أول الشهر المختار. */
export function billingStartDate(entryDate: string, month: string) {
  return DAY.test(entryDate) && entryDate.slice(0, 7) === month ? entryDate : month + "-01";
}
/** إسطبلي (مراجعة الجولة ٢٦): قيم السؤال لخيل محفوظ في نموذج التعديل. البداية المحفوظة تبقى كما هي (لا أول دورة غير مسددة).
 *  وخيل بلا بداية (كان «ملك الإسطبل» ويُحوَّل إلى «إيواء») يأخذ الافتراضي في القيمة المرسلة أيضًا، لا في العرض وحده؛
 *  وإلا عرض النموذج خيارًا مختارًا وأرسل تاريخًا فارغًا فرفضه الخادم. */
export function savedHorseBilling(state: State, h: Row, today: string) {
  const saved = String(h.accountAnchor || h.dueDate || "").slice(0, 10);
  const entry = DAY.test(h.entryDate || "") ? String(h.entryDate) : today;
  if (DAY.test(saved)) return { billingMonth: saved.slice(0, 7), dueDate: String(h.dueDate || saved), billingManual: true };
  const month = defaultBillingMonth(state, entry, today);
  return { billingMonth: month, dueDate: billingStartDate(entry, month), billingManual: false };
}
/** عند تغيير تاريخ الدخول: القيمة الافتراضية تتبعه ما لم يغيّرها المستخدم بيده، و«منذ تاريخ الدخول» يتبعه دائمًا. */
export function followArrival(state: State, values: Vals, entryDate: string, today?: string): Vals {
  if (!DAY.test(entryDate)) return {};
  const sinceArrival = (values.billingChoice || (DAY.test(values.entryDate || "") &&
    values.billingMonth === String(values.entryDate).slice(0, 7) ? "arrival" : "")) === "arrival";
  // إسطبلي (العطل 84): دخول قبل بداية الحسابات: تبدأ الرسوم من شهر بدايتها، كما يحسبها الكشف. كان يُرسل شهر الدخول، ولا خيار له في النموذج.
  const month = !values.billingManual ? defaultBillingMonth(state, entryDate, today)
    : sinceArrival ? earliestBillingMonth(state, entryDate) : String(values.billingMonth || "");
  if (!MONTH.test(month)) return {};
  return { billingMonth: month, dueDate: billingStartDate(entryDate, month) };
}
/** إسطبلي (الجولة ٣١، الإصلاح الثامن، Cx٦-٣): شهر البداية الذي لم يختره العضو بيده لا يُجمَّد عند فتح النموذج: يتبع تاريخ اليوم عند المعاينة
 *  وعند الحفظ (فُتح 30 نوفمبر وحُفظ 1 ديسمبر: ديسمبر، لا نوفمبر). والشهر المختار باليد (billingManual) يبقى كما اختير. */
export function liveBillingValues(state: Pick<State, "settings" | "financialPeriods" | "closedMonths" | "openMonths">, values: Vals, today: string): Vals {
  if (values.billingManual || !MONTH.test(values.billingMonth || "")) return values;
  const entry = DAY.test(values.entryDate || "") ? String(values.entryDate) : today;
  const month = defaultBillingMonth(state, entry, today);
  return month === values.billingMonth ? values : { ...values, billingMonth: month, dueDate: billingStartDate(entry, month) };
}
export type BillingChoice = "arrival" | "current" | "other";
export function choiceFor(month: string, entryDate: string, today: string): BillingChoice {
  if (DAY.test(entryDate) && month === entryDate.slice(0, 7)) return "arrival";
  return month === today.slice(0, 7) ? "current" : "other";
}

const monthsText = (n: number) => countWords(n, "month", true);
/** «عن شهر واحد سابق»، «شهرين سابقين»، «3 أشهر سابقة»، «24 شهرًا سابقًا». */
const priorText = (n: number) => language === "en" ? `${formatNumber(n)} earlier ${n === 1 ? "month" : "months"}`
  : `${countWords(n, "month", true)} ${n === 1 ? "سابق" : n === 2 ? "سابقين" : n % 100 < 3 ? "سابق" : n % 100 <= 10 ? "سابقة" : "سابقًا"}`;
const daysText = (n: number) => countWords(n, "day", true);
// إسطبلي (E-16، T-035): المبلغ بهللاته دائمًا كالكشف: «1,500.00» لا «1,500».
const amount = formatAmount;
const dayName = (day: string) => `${Number(day.slice(8))} ${formatMonthName(day.slice(0, 7))}`;

/** سطر النتيجة والتنبيه لخيل لم يُحفظ بعد، من بنود الإيواء في كشفه حتى نهاية الشهر الحالي. */
export function billingPreview(state: State, values: Vals, today: string) {
  const fee = Number(values.boardingFee);
  if (values.status === "private" || !DAY.test(values.entryDate || "") || !DAY.test(values.dueDate || "") || !(fee >= 0))
    return null;
  const policy = values.billingPolicy === "per_day" ? "per_day" : "full_month";
  // إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ٩ / Cx٤-٨): خيل محفوظ يُسعَّر كل شهر برسومه السارية فيه، من سجل الرسوم الذي يكتبه الحفظ نفسه
  // (savedBoardingHistory)، وهو ما يقرؤه الكشف. كان: سجل واحد بسعر النموذج، فمعاينة نوفمبر وديسمبر برسم يناير 900 (1,800) والكشف 600 + 600.
  const horse: Row = { id: "billing-preview", status: values.status || "boarding", entryDate: values.entryDate,
    dueDate: values.dueDate, boardingFee: fee, billingPolicy: policy, paymentTiming: values.paymentTiming === "start" ? "start" : "end",
    boardingHistory: savedBoardingHistory(state, values, today) || [{ month: "0000-00", fee, policy }] };
  const preview = { ...state, horses: [horse], income: [], expenses: [], financialPeriods: [] } as State;
  const month = today.slice(0, 7), start = values.dueDate.slice(0, 7);
  // إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ٤ / Cx٥-٦): رسم كل شهر في السطور من سجل الرسوم بدالة الكشف نفسها (boardingTerms)، لا رسم
  // النموذج؛ كان فرعا الشهر الواحد والمستقبلي يطبعان رسم النموذج (900 من يناير) لشهر ديسمبر (600 في الكشف).
  const feeIn = (m: string) => Number(boardingTerms(horse, m).fee);
  const items = horseAccount(preview, horse, today, endOfMonth(today)).items.filter((x) => x.kind === "boarding");
  const lines: string[] = [];
  if (!items.length) {
    // إسطبلي (الجولة ٣٢، N-03، م١٥ «المعاينة = الحفظ»): شهر بداية قادم «بعدد أيام الإقامة» من يوم الدخول: البند الأول من الكشف نفسه حتى نهاية
    // شهر البداية (160 عن 16 يومًا من يناير)، ثم الرسم الشهري. كان: «من يناير: 310» والكشف 160.
    const startItem = horseAccount(preview, horse, today, endOfMonth(values.dueDate)).items
      .find((x) => x.kind === "boarding" && String(x.cycleKey).slice(0, 7) === start);
    if (startItem && boardingTerms(horse, start).policy === "per_day" && start === values.entryDate.slice(0, 7) && startItem.amount < feeIn(start)) {
      const monthDays = daysIn(start);
      lines.push(t("boardingPreviewDays", { date: dayName(values.entryDate), amount: amount(startItem.amount),
        days: daysText(monthDays - Number(values.entryDate.slice(8)) + 1), month: formatMonthName(start).replace(/ \d{4}$/, ""), fee: amount(feeIn(monthAfter(start))) }));
    } else lines.push(t("boardingPreviewFuture", { month: formatMonthName(start), fee: amount(feeIn(start)), date: dayName(cycleDueDate(horse, values.dueDate)) }));
    return { lines, warning: "" };
  }
  const prior = items.filter((x) => String(x.cycleKey).slice(0, 7) < month);
  const current = items.find((x) => String(x.cycleKey).slice(0, 7) === month);
  const first = items[0];
  const total = items.reduce((n, x) => n + Math.round(x.amount * 100), 0) / 100;
  const priorTotal = prior.reduce((n, x) => n + Math.round(x.amount * 100), 0) / 100;
  // إسطبلي (الجولة ٣١، الإصلاح الثامن، Cx٦-٤): أساس الشهر الأول من سجل الرسوم (boardingTerms، دالة الكشف)، لا أساس النموذج؛ تغيير الأساس إلى
  // «شهر كامل» من يناير كان يطبع لشهر ديسمبر «الشهري 310» والكشف 160 (بعدد أيام الإقامة). والمبلغ مبلغ بند الكشف نفسه.
  const firstMonth = String(first.cycleKey).slice(0, 7);
  const partial = boardingTerms(horse, firstMonth).policy === "per_day" && firstMonth === values.entryDate.slice(0, 7) && first.amount < feeIn(firstMonth);
  if (!prior.length && partial) {
    const monthDays = daysIn(start);
    lines.push(t("boardingPreviewDays", { date: dayName(values.entryDate), amount: amount(first.amount),
      days: daysText(monthDays - Number(values.entryDate.slice(8)) + 1), month: formatMonthName(start).replace(/ \d{4}$/, ""), fee: amount(feeIn(monthAfter(start))) }));
  } else if (!prior.length) lines.push(t("boardingPreviewMonthly", { month: formatMonthName(start), fee: amount(feeIn(start)) }));
  else lines.push(t("boardingPreviewMany", { months: monthsText(items.length), total: amount(total), prior: amount(priorTotal),
    priorMonths: priorText(prior.length), current: amount(current?.amount || 0) }));
  const overdue = items.filter((x) => x.dueDate < today).reduce((n, x) => n + Math.round(x.amount * 100), 0) / 100;
  if (current) {
    // إسطبلي (الجولة ٢٧، إصلاح من الفحص بالعين): «رصيد سابق» يدخل المتأخر، فلا يُقال «لا متأخرات» وفي الحقل رصيد.
    const opening = openingBalanceAllowed(values.entryDate, values.dueDate) && Number(values.openingAmount) > 0;
    if (!overdue && !prior.length && !partial && !opening) lines.push(t("boardingPreviewNoArrears"));
    lines.push(t(current.dueDate < today ? "boardingPreviewDueWas" : "boardingPreviewDueOn",
      { month: formatMonthName(month).replace(/ \d{4}$/, ""), date: dayName(current.dueDate) }));
  }
  // التنبيه يظهر فقط عند وجود أشهر سابقة. مبلغه ما سيظهر متأخرًا (ما حلّ موعده قبل اليوم).
  return { lines, warning: prior.length ? t("boardingPreviewWarning", { amount: amount(overdue) }) : "" };
}

/** سجل الرسوم الذي سيكتبه الخادم لخيل محفوظ (horse.save على نسخة من الحالة المجهزة، بطلب النموذج نفسه)، أو null لخيل جديد أو حفظ سيُرفض. */
function savedBoardingHistory(state: State, values: Vals, today: string): Row[] | null {
  const old = values.id ? state.horses.find((h) => h.id === values.id) : undefined;
  if (!old) return null;
  try {
    const prepared = preparedState(state, today);
    const before = prepared.horses.find((h) => h.id === old.id) || old;
    const { expectedRevision: _r, ...data } = horseFormPayload(prepared, before, values, today, "admin");
    const next = applyCommand(prepared, { uid: "form-preview", role: "admin", displayName: "form" } as Parameters<typeof applyCommand>[1],
      { action: "horse.save", id: old.id, requestId: "form_preview_" + old.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60), data }, instantOf(today));
    const history = next.horses.find((h) => h.id === old.id)?.boardingHistory;
    return Array.isArray(history) && history.length ? history : null;
  } catch {
    return null;
  }
}

export function InfoTip({ field, text }: { field: string; text: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="info-tip" aria-expanded={open} aria-label={t("explainField", { field })} onClick={() => setOpen(!open)}>ⓘ</button>
    {open && <span className="notice info-tip-text" role="note">{text}</span>}
  </>;
}

/** إسطبلي (الجولة ٢٧، البند و): سبب اختفاء «منذ تاريخ الدخول»: بداية الحسابات في الإسطبل.
 *  إسطبلي (الجولة ٣٠، ق-1): الشهر المقفل لم يعد يُخفي الخيار، فسقط سببه. */
export function arrivalHiddenReason(state: Pick<State, "settings" | "financialPeriods">, entryDate: string) {
  if (!DAY.test(entryDate)) return "";
  const floor = earliestBillingMonth(state, entryDate);
  if (!floor || entryDate.slice(0, 7) >= floor) return "";
  return t("boardingStartFloorAccounting", { month: formatMonthName(floor) });
}

/** إسطبلي (الجولة ٣٠، ق-1): الأشهر المقفلة التي سيطالب بها الكشف بعد الحفظ، ومبلغها الذي يظهر في دخل الشهر الحالي
 *  سطرًا مستقلًا «رسوم إيواء عن أشهر سابقة». من دالة الخادم نفسها (priorBoardingPlan) على الخيل كما سيُحفظ. */
export function closedMonthsCharge(input: State, values: Vals, today: string) {
  const fee = Number(values.boardingFee);
  if (values.status === "private" || !DAY.test(values.entryDate || "") || !DAY.test(values.dueDate || "") || !(fee >= 0)) return null;
  // إسطبلي (الجولة ٣١، الإصلاح الثالث، د-م٢ / Cx٢-٤): المعاينة على الحالة نفسها التي يحفظ عليها الخادم: أول أمر في شهر جديد يقفل
  // الشهر المنقضي قبل الحفظ (prepareFinancialCommand)، فتُقفل نسخة المعاينة كذلك. كان: نوفمبر المفتوح في حالة النموذج يعطي معاينة
  // فارغة، والحفظ يقفله ثم يثبت 600 و200.
  // إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ٥ / Cx٤-٥): حالة الموظف بلا صفوف التقارير المقفلة؛ فلخيل محفوظ لا يأتي سطر «أشهر سابقة» إلا
  // من تغيير في حقول الاحتساب (الدخول، والبداية، والرسوم، والأساس). بلا تغيير لا سطر (الحفظ يثبت صفرًا)، ومع التغيير يرى رفض الحارس A.
  const saved = values.id ? input.horses.find((h) => h.id === values.id) : undefined;
  if (saved && !(input.financialPeriods || []).length && (input.closedMonths !== undefined || input.openMonths !== undefined) &&
    ["entryDate", "dueDate", "boardingFee", "billingPolicy"].every((k) => String(values[k] ?? "") === String(saved[k] ?? ""))) return null;
  const state = preparedState(input, today);
  if (!(state.financialPeriods || []).some((p) => p.closed)) return null;
  const old = state.horses.find((h) => h.id === values.id) || null;
  const policy = values.billingPolicy === "per_day" ? "per_day" : "full_month";
  const horse: Row = { ...(old || {}), id: old?.id || "billing-preview", status: values.status || "boarding", entryDate: values.entryDate,
    dueDate: values.dueDate, boardingFee: fee, billingPolicy: policy, paymentTiming: values.paymentTiming === "start" ? "start" : "end",
    // إسطبلي (الجولة ٣١، الإصلاح الثامن، Cx٦-٤): سجل الرسوم الذي يكتبه الحفظ نفسه (savedBoardingHistory)، كما في معاينة الإيواء.
    boardingHistory: (old && savedBoardingHistory(input, values, today)) || (old?.boardingHistory?.length ? old.boardingHistory : [{ month: "0000-00", fee, policy }]) };
  const after = { ...state, horses: [...state.horses.filter((h) => h.id !== horse.id), horse] } as State;
  const plan = priorBoardingPlan(after, old, horse, today);
  let current = plan.entries.filter((e) => e.recognizedIn === today.slice(0, 7));
  // إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ٣ / Cx٥-٥): حالة الموظف بلا صفوف التقارير، فلخيل محفوظ يُطرح من كل شهر ما تعطيه الخطة نفسها
  // للخيل كما هو محفوظ (المحسوب في تقريره أو المعترف به من قبل): يبقى أثر التعديل وحده. رسوم تسري من يناير لا تمس نوفمبر المقفل: صفر.
  if (old && !(input.financialPeriods || []).length) {
    const base = new Map(priorBoardingPlan(state, old, old, today).entries.filter((e) => e.recognizedIn === today.slice(0, 7)).map((e) => [e.month, e]));
    current = current.map((e) => ({ ...e, boarding: Number(e.boarding || 0) - Number(base.get(e.month)?.boarding || 0),
      services: Number(e.services || 0) - Number(base.get(e.month)?.services || 0) }))
      .filter((e) => Math.round(e.boarding * 100) > 0 || Math.round(e.services * 100) > 0);
  }
  // إسطبلي (الجولة ٣١، م-5): المبلغان من سجل الخطة نفسها التي يحفظها الخادم (الإيواء والخدمات الشهرية لكل شهر)، فالمعاينة = الحفظ.
  const sum = (kind: "boarding" | "services") => current.reduce((n, e) => n + Math.round(Number(e[kind] || 0) * 100), 0) / 100;
  return { months: current.map((e) => e.month), amount: sum("boarding"), services: sum("services"), problem: plan.problem };
}
/** لحظة الأمر الذي سيرسله النموذج اليوم (للمعاينة: اللحظة الحالية إن كانت اليوم نفسه). */
const instantOf = (today: string) => { const now = new Date().toISOString(); return businessDay(now) === today ? now : today + "T09:00:00Z"; };
/** إسطبلي (الجولة ٣١، الإصلاح الثالث، د-م٢): نسخة من حالة النموذج بعد تجهيز الفترات الذي يسبق الأمر في الخادم (أو الحالة نفسها إن لم
 *  يبقَ ما يُجهَّز). */
export function preparedState(input: State, today: string): State {
  // إسطبلي (الجولة ٣١، الإصلاح الرابع، B): حالة الموظف بلا تقارير مقفلة؛ معرّفات الأشهر المقفلة (closedMonths، بلا أرقام) تكفي لخطة
  // «أشهر سابقة» لخيل جديد (لا صف له في أي تقرير)، فتطابق معاينته ما يحفظه الخادم.
  // إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ٣ / د٤-٤): وكل شهر انقضى من شهر مفتوح (openMonths) يُعدّ مقفلًا، كما يقفله تجهيز الفترات
  // في الخادم قبل أول أمر من الشهر الجديد (closePeriods: من أول شهر مفتوح إلى ما قبل الشهر الحالي).
  const month = today.slice(0, 7);
  const closedIds = new Set(input.closedMonths || []);
  for (const open of input.openMonths || []) for (let m = open; m < month; m = monthAfter(m)) closedIds.add(m);
  const state = !(input.financialPeriods || []).length && closedIds.size
    ? { ...input, financialPeriods: [...closedIds].sort().map((id) => ({ id, closed: true })) } as State : input;
  if (!(state.financialPeriods || []).some((p) => !p.closed && p.id < month) && !state.horses.some((h) => (h.services || []).some((x: Row) => x.schedule)))
    return state;
  return prepareFinancialCommand(structuredClone(state), instantOf(today));
}
/** إسطبلي (الجولة ٣١، الإصلاح الثالث): ما يرسله نموذج الخيل (App.tsx) بعينه: شهر سريان الرسوم حين تتغير، و«رصيد سابق» حسب openingAmountData. */
// إسطبلي (الجولة ٣١، الإصلاح الرابع E، والخامس الحكم ١): ويحمل بصمة حقول النموذج حين فُتح: `formRevision` في قيم النموذج (يضعها
// App.tsx عند الفتح)، وإلا بصمة الخيل `old` الذي فُتح عليه. يرفض الخادم الحفظ إن تغيّر حقل منها بعدها.
export function horseFormPayload(state: State, old: Row | undefined, d: Vals, today: string, role?: string): Vals {
  const { formRevision, ...values } = liveBillingValues(state, d, today);
  // إسطبلي (A-11): اسم المالك الجديد وجواله يُحفظان في سجله (saveNewOwner)، وطلب الخيل يحمل معرّفه في ownerId.
  delete values.newOwnerName; delete values.newOwnerPhone; delete values.newOwnerEmail;
  // إسطبلي (العطل 1): «ملك الإسطبل»: حقلا المالك والرسوم مخفيان. خيل جديد أو يُحوَّل: بلا مالك خيل؛ وخيل كان «ملك الإسطبل» يبقى بسجله.
  if (values.status === "private") Object.assign(values, { ownerId: old?.status === "private" ? String(old.ownerId ?? "") : "", boardingFee: Number(old?.boardingFee ?? 0) });
  return openingAmountData({ ...values, feeFromMonth: old && termsChanged(old, values) ? feeFromValue(state, old, values.feeFromMonth, today, values) : undefined,
    ...(old ? { expectedRevision: String(formRevision ?? horseFormRevision(old)) } : {}) },
    (!!old && hasReceipts(state, old)) || role === "employee");
}
// إسطبلي (الجولة ٣١، الإصلاح الرابع، C / Cx٣-٧): ومعها رفض تصحيح الدخول على شهر مدفوع، وتغيير شهر مقفل محسوب، ونموذج قديم.
const CHECKED = ["openingBlocksStart", "openingBlocksStartStaff", "openingLockedBlocksStart", "openingLockedBlocksStartStaff",
  "openingBeforeDate", "openingBeforeDateStaff", "employeeChangesDue", "entryDatePaidMonth", "closedClaimChanged", "boardingStartAfterClosedReport",
  "horseChangedSinceOpened", "horseOwnerLockedStaff"];
/**
 * إسطبلي (الجولة ٣١، ح-2، والإصلاح الثالث د-م٣ / د-م٤ / د-ح١): فحص نموذج الخيل قبل الحفظ بأمر الخادم نفسه (horse.save) على نسخة من
 * الحالة المجهزة، وبالطلب الذي سيرسله النموذج كاملًا (كل الحقول المعدلة، لا التاريخان وحدهما):
 * - `warning`: النقص في المستحق الذي حلّ موعده (billingStartDrop بين الكشف قبل الحفظ وبعده)، نص billingStartDropsDue.
 * - `problem`: رفض الخادم الذي يُعرض قبل الحفظ («رصيد سابق» مع الاحتساب من شهر الدخول، والموظف يُزيل مستحقًا).
 */
export function horseFormCheck(state: State, values: Vals, today: string, role = "admin"): { warning: string; problem: string; amount: number } {
  const none = { warning: "", problem: "", amount: 0 };
  const old = values.id ? state.horses.find((h) => h.id === values.id) : undefined;
  if (!old) return none;
  // إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ٧ / Cx٤-٩): نموذج فُتح على بصمة غير بصمة الحالة الحية: يُعرض رفض النموذج القديم فورًا، لا أرقام
  // حفظ سيُرفض.
  if (values.formRevision !== undefined && String(values.formRevision) !== horseFormRevision(old))
    return { ...none, problem: renderServerMessage(describeServerMessage(HORSE_CHANGED_SINCE_OPENED), language) || HORSE_CHANGED_SINCE_OPENED };
  if (values.status === "private") return none;
  // إسطبلي (الجولة ٣١، الإصلاح الرابع، A): ومالك الخيل؛ نقله ينقل ما حلّ موعده بين مالكين (رفض للموظف يُعرض قبل الحفظ).
  const keys = ["entryDate", "dueDate", "boardingFee", "billingPolicy", "paymentTiming", "status", "feeFromMonth", "openingAmount", "ownerId"];
  const savedOpening = Number(old.openingBalance?.amount) > 0 ? String(old.openingBalance.amount) : "";
  if (keys.every((k) => k === "openingAmount" ? String(values.openingAmount ?? "").trim() === savedOpening || values.openingAmount === undefined
    : values[k] === undefined || String(values[k]) === String(old[k] ?? ""))) return none;
  const prepared = preparedState(state, today);
  const actor = { uid: "form-check", role: role === "employee" ? "employee" : "admin", displayName: "form" } as Parameters<typeof applyCommand>[1];
  try {
    const next = applyCommand(prepared, actor, { action: "horse.save", id: old.id, requestId: "form_check_" + old.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60),
      data: horseFormPayload(prepared, old, values, today, role) }, instantOf(today));
    const saved = next.horses.find((h) => h.id === old.id)!;
    const before = prepared.horses.find((h) => h.id === old.id)!;
    const drop = billingStartDrop(prepared, before, saved, today);
    // إسطبلي (الجولة ٣١، الإصلاح الرابع، علم ١، حكم المدير): وحين يرفع الحفظ ما حلّ موعده ولم يُسدَّد على الخيل (160 ← 310) يظهر سطر
    // بالرقمين في مكان تحذير النقص نفسه، تنبيهًا لا منعًا، فتطابق المعاينة الحفظ.
    // إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ٦ / Cx٤-٧): السطران معًا حين يجتمعان (محو «رصيد سابق» 450 مع إرجاع البداية: 450 ← 1,200)،
    // كل سطر في فقرته (يفصلهما سطر جديد)؛ لا يحجب أحدهما الآخر.
    const dueBefore = dueTotal(prepared, before, today), dueAfter = dueTotal(next, saved, today);
    const lines = [
      ...(drop.amount > 0 ? [t("billingStartDropsDue", { amount: amount(drop.amount), months: drop.months.map(formatMonthName).join("، ") })] : []),
      ...(dueAfter > dueBefore ? [t("billingStartRaisesDue", { before: amount(dueBefore), after: amount(dueAfter) })] : []),
    ];
    return lines.length ? { warning: lines.join("\n"), problem: "", amount: Math.max(0, drop.amount) } : none;
  } catch (e) {
    const message = (e as Error).message, details = describeServerMessage(message);
    if (!details?.messageKey || !CHECKED.includes(details.messageKey)) return none;
    // إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، د٨-ع١): رفض قاعدة الموظف يحمل معه ما كان الحفظ سيغيّره (التحذير نفسه الذي يراه مالك الإسطبل)، ليطابق
    // رقمُ الرفض رقمَ التحذير (القاعدة ٣). الواجهة لا تعرض التحذير بجانب الرفض (blocked).
    const warning = role === "employee" && details.messageKey === "employeeChangesDue" ? horseFormCheck(state, values, today, "admin").warning : "";
    return { warning, problem: renderServerMessage(details, language) || message, amount: 0 };
  }
}
/** ما حلّ موعده ولم يُسدَّد على الخيل في يوم (بالهللات ثم ر.س)، كما يحسبه الخادم في قاعدة الموظف (horseStatementChange). */
function dueTotal(state: State, h: Row, today: string) {
  return horseAccount(state, h, today).items.filter((i) => i.amount > 0 && i.remaining > 0 && i.dueDate <= today)
    .reduce((n, i) => n + Math.round(i.remaining * 100), 0) / 100;
}
/** إسطبلي (الجولة ٣١، ح-2): تحذير قبل الحفظ حين يُزيل تعديل خيل محفوظ مبلغًا حلّ موعده أو يُنقصه (horseFormCheck لمالك الإسطبل). */
export function startDropWarning(state: State, values: Vals, today: string) {
  return horseFormCheck(state, values, today).warning;
}
/** إسطبلي (الجولة ٣١، م-5): نص معاينة الأشهر المقفلة: كل مبلغ باسمه المعتمد («رسوم إيواء عن أشهر سابقة» و«خدمات عن أشهر سابقة»)،
 *  ويُذكر المبلغ الموجب وحده. */
export function closedMonthsLines(closed: { months: string[]; amount: number; services: number }, current: string) {
  const months = closed.months.length === 1 ? formatMonthName(closed.months[0])
    : t("dateRange", { from: formatMonthName(closed.months[0]), to: formatMonthName(closed.months[closed.months.length - 1]) });
  const lines: string[] = [];
  if (closed.amount > 0) lines.push(t("boardingPreviewClosedMonths", { months, amount: amount(closed.amount), month: formatMonthName(current) }));
  if (closed.services > 0) lines.push(closed.amount > 0 ? t("servicesPreviewClosedMonthsAlso", { amount: amount(closed.services) })
    : t("servicesPreviewClosedMonths", { months, amount: amount(closed.services), month: formatMonthName(current) }));
  return lines;
}
/** إسطبلي (الجولة ٢٧): قيمة «رصيد سابق» المرسلة للخادم من نموذج الخيل. بعد أول دفعة لا تُرسل (تبقى المحفوظة)،
 *  وخيل خاص أو خيل يبدأ حسابه من شهر دخوله يُرسل فارغًا فلا يرفضه الخادم بقيمة مخفية. */
// إسطبلي (الجولة ٣١، الإصلاح الثالث، د-ح١، حكم المدير): الحقل المخفي لا يُرسل أبدًا (الخادم يُبقي المحفوظ بمبلغه وتاريخه). وحقل رصيد
// محفوظ يبقى ظاهرًا لمالك الإسطبل ونائبه ولو صارت البداية في شهر الدخول، فيُرسل كما هو، وتفريغه عمدًا يُرسل صفرًا صريحًا (المحو).
// كان: الحقل المخفي يُرسل فارغًا فيمحو الخادم 450 بصمت.
export function openingAmountData(d: Vals, locked: boolean): Vals {
  const { openingAmount, ...rest } = d;
  if (locked || d.status === "private") return rest;
  const stored = Number(d.openingBalance?.amount) > 0;
  const value = String(openingAmount ?? "").trim();
  if (stored) return { ...rest, openingAmount: value === "" ? "0" : value };
  return openingBalanceAllowed(String(d.entryDate || ""), String(d.dueDate || "")) && value ? { ...rest, openingAmount: value } : rest;
}

/** إسطبلي (الجولة ٣١، م٣): اختيار «ملك الإسطبل» لخيل محفوظ عليه مبلغ متبقٍ أو رسوم في تقرير مقفل: السبب قبل الحفظ (دالة الخادم نفسها). */
// إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ٥ / Cx٥-١٠): فرع «ملك الإسطبل» يمر بفحص النموذج المرئي نفسه قبل الحفظ (horseFormCheck على قيم
// النموذج): رفض النموذج القديم يظهر هنا أيضًا، قبل سبب التحويل.
/** إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ١ / Cx٥-٢): سبب عرض مالك الخيل للقراءة في نموذج الموظف (خيل له بنود في كشفه)، أو "". */
export function horseOwnerLock(state: State, h: Row | undefined, today: string, role?: string): string {
  // إسطبلي (الجولة ٣١، الإصلاح التاسع): الشرط نفسه الذي يرفض به الخادم (بنود الكشف، وحجز مؤكد برسوم). الموظف يقرأ حجوزات الإسطبل كلها.
  if (!h || role !== "employee" || !horseOwnerLockedForStaff(state, h, today)) return "";
  return renderServerMessage(describeServerMessage(HORSE_OWNER_LOCKED_STAFF), language) || HORSE_OWNER_LOCKED_STAFF;
}
/** إسطبلي (الجولة ٣٢، A-10): من يُختار مالكًا في نموذج الخيل: سجلات الملاك، والحسابات بعضوية مالك خيل أو زائر بلا سجل مالك.
 *  لا مالك الإسطبل ونائبه، ولا الموظف، ولا وكيل المالك (يعمل عن مالك له سجله). */
export function horseOwnerOptions(state: Pick<State, "owners" | "users">, label: (name: string) => string, currentOwnerId = "", currentOwnerName = ""): [string, string][] {
  const options = [
    ...state.owners.map((o) => [o.id, o.displayName] as [string, string]),
    ...state.users
      .filter((u) => !u.disabled && !u.deleted && !u.ownerRecordId && (u.role === "owner" || u.role === "visitor") && !state.owners.some((o) => o.id === u.id))
      .map((u) => [u.id, label(u.displayName)] as [string, string]),
  ];
  // إسطبلي (الجولة ٣٢، A-10، إصلاح البناء): المالك الحالي للخيل يبقى خيارًا ولو استُبعد من القائمة (مثل خيل «ملك الإسطبل» مالكه حساب
  // مالك الإسطبل)؛ وإلا صار الحقل الإلزامي فارغًا ولم يُحفظ أي تعديل على الخيل. الاستبعاد يمنع اختياره مالكًا جديدًا فقط.
  const current = currentOwnerId && !options.some(([id]) => id === currentOwnerId) ? state.users.find((u) => u.id === currentOwnerId) : undefined;
  if (current) return [...options, [current.id, label(current.displayName)]];
  // إسطبلي (M2): الموظف لا يقرأ عضوية مالك الإسطبل، فخيل «ملك الإسطبل» يبقى مالكها خيارًا باسمه المحفوظ في الخيل.
  return currentOwnerId && currentOwnerName && !options.some(([id]) => id === currentOwnerId) ? [...options, [currentOwnerId, label(currentOwnerName)]] : options;
}
/** إسطبلي (الجولة ٣٢، N-02، حكم المدير في الإصلاح التاسع للجولة ٣١): قبل حفظ تغيير مالك الخيل من مالك الإسطبل أو نائبه: ما ينتقل إلى المالك
 *  الجديد (المتبقي على هذا الخيل، وعدد الحجوزات المؤكدة)، ويُحذف الجزء الذي قيمته صفر. بلا بنود ولا حجوزات: "". */
/** إسطبلي (D-021، T-091 وT-036): تغيير مالك خيل في النموذج: كم عليه (كل بند مسجل غير مسدد، حلّ موعده أو لا)، وكم حجز جاي برسوم، وكم حجز بدأ موعده وما انسجل حضوره،
 *  وهل لازم سؤال «ينتقل أو يبقى». نفس دالة الخادم (ownerTransferNeed)، فالسؤال يطلع بالضبط لما الخادم يطلبه. */
export function ownerTransferInfo(state: State, values: Vals, today: string, role?: string) {
  if (role !== "admin" || !values.id) return null;
  const old = state.horses.find((h) => h.id === values.id);
  const next = String(values.ownerId || "");
  if (!old || !next || next === String(old.ownerId || "")) return null;
  const need = ownerTransferNeed(state, old, today, instantOf(today));
  if (!need.needed) return null;
  const name = (id: string) => state.owners.find((o) => o.id === id)?.displayName || state.users.find((u) => u.id === id)?.displayName || "";
  return { ...need, params: { horse: old.name, newOwner: name(next), currentOwner: old.ownerName || name(String(old.ownerId || "")),
    amount: formatAmount(need.amount), count: formatNumber(need.bookings), unsettled: formatNumber(need.unsettled), holders: new Intl.ListFormat(language).format(need.unsettledFor), date: today } };
}
let lastTransfer: { state: State; key: string; effect: ReturnType<typeof transferOutcome> | null } | undefined;
/** إسطبلي (D-132، مراجعة): أثر النقل من الحفظ نفسه (horse.save) على نسخة من الحالة، بكل ما في النموذج: رسوم رُفعت من هذا الشهر مع النقل تنتقل بمبلغها الجديد (1,500 لا 1,000).
 *  null: نموذج سيُرفض حفظه (لم يكتمل). آخر نتيجة تُعاد ما لم يتغيّر النموذج، فالحالة تُنسخ مرة واحدة لكل تعديل. */
function savedTransfer(state: State, values: Vals, today: string) {
  const { photoURL: _photo, ...form } = values, key = today + JSON.stringify(form);
  if (lastTransfer?.state === state && lastTransfer.key === key) return lastTransfer.effect;
  let effect: ReturnType<typeof transferOutcome> | null = null;
  try {
    const prepared = preparedState(state, today), old = prepared.horses.find((h) => h.id === values.id)!;
    const next = applyCommand(prepared, { uid: "form-transfer", role: "admin", displayName: "form" } as Parameters<typeof applyCommand>[1],
      { action: "horse.save", id: old.id, requestId: "form_transfer_" + old.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60), data: horseFormPayload(prepared, old, values, today, "admin") }, instantOf(today));
    effect = transferOutcome(prepared, next, old.id, today);
  } catch { /* الحفظ سيُرفض: سببه يظهر في مكانه، والأثر من تغيير المالك وحده. */ }
  lastTransfer = { state, key, effect };
  return effect;
}
/** إسطبلي (T-036، يحل محل تنبيه N-02): أثر الاختيار قبل الحفظ، محسوب من نفس الاختيار. كان يقول «سينتقل الكشف كله» دايم، ويعدّ المؤكد
 *  بدون رسوم ويترك المعلّق برسوم. بدون اختيار: سطر يطلب الاختيار. */
export function ownerChangeWarning(state: State, values: Vals, today: string, role?: string): string {
  const info = ownerTransferInfo(state, values, today, role);
  if (!info) return "";
  const choice = values.ownerTransfer;
  if (choice !== "move" && choice !== "keep") return t("ownerTransferChoose", info.params);
  // «keep»: المبلغ اللي يبقى على المالك الحالي فعلًا (قبل يوم النقل)، مو كل المتبقي على الخيل. و«move»: ما يصير على الجديد فعلًا (العطل 79). الاثنان من حساب النقل نفسه.
  const effect = savedTransfer(state, values, today) || transferEffect(state, state.horses.find((h) => h.id === values.id)!, choice, today, String(values.ownerId));
  const shown = choice === "keep" ? effect.kept : effect.moved;
  const amount = Math.round(shown * 100) > 0, bookings = info.bookings > 0, params = { ...info.params, amount: formatAmount(shown), prepaid: formatAmount(effect.prepaid),
    covered: formatAmount(effect.covered), left: formatAmount(effect.moved - effect.covered) };
  // خيل رجع لمالك له دفعة مقدّمة عليه: تغطي ما ينتقل أو بعضه.
  const covered = choice === "move" && effect.covered > 0 ? " " + t("ownerTransferCovered", params) : "";
  // إسطبلي (T-153، D-021): حجز بدأ موعده ولم يُسجَّل حضوره لا ينتقل، ورسومه إن سُجّلت على من اختير.
  const unsettled = info.unsettled > 0 ? t(choice === "move" ? "ownerTransferUnsettledMove" : "ownerTransferUnsettledKeep", params) : "", ending = covered + (unsettled && " " + unsettled);
  if (choice === "move" && amount && effect.prepaid > 0) return t(bookings ? "ownerTransferMovesPrepaidAll" : "ownerTransferMovesPrepaidAmount", params) + ending;
  if (choice === "move" && !amount && !bookings && !info.prepaid && unsettled) return unsettled;
  const key = choice === "move" ? (amount && bookings ? "ownerTransferMovesAll" : amount ? "ownerTransferMovesAmount" : bookings ? "ownerTransferMovesBookings" : "ownerTransferMovesPrepaid")
    : (amount && bookings ? "ownerTransferKeepsAll" : amount ? "ownerTransferKeepsAmount" : bookings ? "ownerTransferKeepsBookings" : info.prepaid ? "ownerTransferKeepsPrepaid" : "ownerTransferNothingKept"); // العطل 35: لا «ما دفعه» لمن لم يدفع شيئًا.
  // إسطبلي (العطل 96): «يبقى» يقول ما يُحتسب على الجديد من يوم النقل. كان السؤال عن 7.63 من خدمة اليوم، وبعد الحفظ كانت الخدمة كلها على الجديد بلا نص يقولها.
  const starts = choice === "keep" && Math.round(effect.moved * 100) > 0 ? " " + t("ownerTransferStartsWith", { ...params, amount: formatAmount(effect.moved) }) : "";
  return t(key, params) + covered + starts + (unsettled && " " + unsettled);
}
/** إسطبلي (T-091، مراجعة): تغيير مالك خيل له طلبات حجز معلّقة باسم مالكه الحالي: تُلغى عند النقل بلا رسوم، فيُنبَّه بذلك قبل الحفظ.
 *  مستقل عن سؤال «ينتقل أو يبقى»: السؤال يعدّ الحجوزات المؤكدة برسوم فقط. بلا تغيير مالك أو بلا طلبات معلّقة: "". */
export function ownerTransferPendingNotice(state: State, values: Vals): string {
  const old = values.id ? state.horses.find((h) => h.id === values.id) : undefined;
  const next = String(values.ownerId || "");
  if (!old || !next || next === String(old.ownerId || "")) return "";
  const count = pendingTransferRequests(state, old).length;
  if (!count) return "";
  const name = old.ownerName || state.owners.find((o) => o.id === old.ownerId)?.displayName || "";
  return t("ownerTransferCancelsPending", { currentOwner: name, count: formatNumber(count) });
}
/** إسطبلي (الجولة الخامسة، البند 23): السؤال يذكر ما على الخيل فقط: لا «0 من الحجوزات» ولا «0.00 ر.س». */
export const ownerTransferQuestion = (info: NonNullable<ReturnType<typeof ownerTransferInfo>>) => t(info.amount > 0
  ? info.bookings > 0 ? "ownerTransferQuestion" : "ownerTransferQuestionAmount"
  : info.bookings > 0 ? "ownerTransferQuestionBookings" : info.unsettled > 0 && !info.prepaid ? "ownerTransferQuestionUnsettled" : "ownerTransferQuestionPrepaid", info.params);
/** إسطبلي (D-021): سؤال نقل الملكية في نموذج الخيل لمالك الإسطبل أو نائبه، والأثر تحته (T-036). */
export function OwnerTransferQuestion({ state, values, update, today, role }: { state: State; values: Vals; update: (name: string, value: unknown) => void; today: string; role?: string }) {
  const info = ownerTransferInfo(state, values, today, role);
  if (!info) return null;
  const effect = ownerChangeWarning(state, values, today, role);
  return (
    <fieldset className="owner-transfer">
      <legend>{ownerTransferQuestion(info)}</legend>
      {(["move", "keep"] as const).map((choice) => (
        <label key={choice} className="check-field">
          <input type="radio" name="ownerTransfer" value={choice} checked={values.ownerTransfer === choice} onChange={() => update("ownerTransfer", choice)} />
          {t(choice === "move" ? "ownerTransferMoveOption" : "ownerTransferKeepOption", info.params)}
        </label>
      ))}
      <p className="notice warning owner-change-warning" role="status">{effect}</p>
      <p className="muted small">{t("ownerTransferSettleNote")}</p>
    </fieldset>
  );
}
export function PrivateConversionNotice({ state, saved, today, values, role }: { state: State; saved: Vals; today: string; values?: Vals; role?: string }) {
  const old = saved.id ? state.horses.find((h) => h.id === saved.id) : undefined;
  const check = values && old ? horseFormCheck(state, values, today, role) : undefined;
  if (check?.problem) return <p className="notice error billing-blocked" role="alert">{check.problem}</p>;
  if (!old || old.status === "private") return null;
  const problem = privateConversionProblem(state, old, today);
  if (!problem) return null;
  return <p className="notice error private-conversion" role="alert">{renderServerMessage(describeServerMessage(problem), language) || problem}</p>;
}

/** السؤال والخيارات الثلاثة. القيمة المحفوظة `dueDate` (بداية الاحتساب)، و`billingMonth` الشهر المختار في الواجهة.
 *  `opening`: حقل «رصيد سابق» وسطر إرشاده (نموذج الخيل وحده). */
export function BillingStartQuestion({ state, values, update, today, locked, arrivalLabel = true, opening = false, openingReadOnly = false, role }: {
  state: State; values: Vals; update: (patch: Vals) => void; today: string; locked?: string; arrivalLabel?: boolean; opening?: boolean;
  /** إسطبلي (الجولة ٣١، الإصلاح الثالث): صفة من يحفظ، لفحص الحفظ قبل إرساله (horseFormCheck). */
  role?: string;
  /** إسطبلي (الجولة ٣١، م٩): الموظف يرى «رصيد سابق» المحفوظ للقراءة، بلا حقل ولا سطر إرشاد. */
  openingReadOnly?: boolean;
}) {
  const entry: string = DAY.test(values.entryDate || "") ? values.entryDate : today;
  const auto = liveBillingValues(state, values, today);
  const floor = earliestBillingMonth(state, entry), savedMonth: string = MONTH.test(auto.billingMonth || "") ? auto.billingMonth : defaultBillingMonth(state, entry, today);
  // إسطبلي (العطل 84): بداية محفوظة قبل بداية الحسابات (وليست قبل الدخول) تُعرض بشهرها الذي تُحتسب منه، فالخيار المختار وسطر النتيجة وسبب الإخفاء على شهر واحد.
  const month = !locked && savedMonth >= entry.slice(0, 7) && savedMonth < floor ? floor : savedMonth;
  const current = today.slice(0, 7), entryMonth = entry.slice(0, 7);
  const question = t("boardingStartQuestion", { brand: BRAND.name });
  const preview = billingPreview(state, { ...values, entryDate: entry, dueDate: billingStartDate(entry, month) }, today);
  const closed = closedMonthsCharge(state, { ...values, entryDate: entry, dueDate: billingStartDate(entry, savedMonth) }, today);
  const candidate = locked ? values : { ...values, entryDate: entry, dueDate: billingStartDate(entry, savedMonth) };
  const checkKey = JSON.stringify(candidate);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const check = useMemo(() => horseFormCheck(state, candidate, today, role), [state, checkKey, today, role]);
  // إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ٥ / Cx٥-١٠): مع رفض النموذج القديم لا تُعرض مبالغ المعاينة (حفظ سيُرفض).
  // إسطبلي (الجولة ٣١، الإصلاح الثامن، Cx٦-٧ وCx٦-٨): ومع كل رفض قبل الحفظ (قاعدة الموظف أو النموذج القديم)، لا مبلغ معاينة ولا قيمة محفوظة
  // قديمة بجانبه؛ والرصيد المحفوظ المعروض من سجل الخيل الحي لا من قيم النموذج عند فتحه.
  const blocked = !!check.problem;
  const checkLines = <>
    {!blocked && check.warning && check.warning.split("\n").map((line) => <p key={line} className="notice warning billing-drop" role="status">{line}</p>)}
    {check.problem && <p className="notice error billing-blocked" role="alert">{check.problem}</p>}
  </>;
  const live = values.id ? state.horses.find((h) => h.id === values.id) : undefined;
  const saved = (live ? live.openingBalance : values.openingBalance) as Vals | undefined;
  if (locked) return <section className="billing-start" aria-label={question}>
    <span className="field-label">{question}</span>
    <p className="notice">{t("boardingStartLocked", { month: formatMonthName(locked) })}</p>
    {opening && !blocked && Number(saved?.amount) > 0 && DAY.test(saved?.dueDate || "") &&
      <p className="notice">{t("openingBalanceSaved", { date: dayName(saved!.dueDate), amount: amount(Number(saved!.amount)) })}</p>}
    {checkLines}
  </section>;
  const start = billingStartDate(entry, month);
  // إسطبلي (الجولة ٣١، الإصلاح الثالث، د-ح١): رصيد محفوظ يُبقي حقله ظاهرًا ولو صارت البداية في شهر الدخول، ليُصفَّر عمدًا، وسبب الرفض
  // يظهر قبل الحفظ (check.problem). وتاريخه المعروض المحفوظ ما لم يتغير المبلغ.
  const storedOpening = Number(saved?.amount) > 0 && DAY.test(saved?.dueDate || "");
  const openingAllowed = opening && !openingReadOnly && (openingBalanceAllowed(entry, start) || storedOpening);
  const openingDate = storedOpening && Number(values.openingAmount) === Number(saved!.amount) ? saved!.dueDate : openingBalanceDate(start);
  const hiddenReason = arrivalLabel ? arrivalHiddenReason(state, entry) : "";
  const choose = (choice: BillingChoice, chosen: string) =>
    update({ billingChoice: choice, billingMonth: chosen, billingManual: true, dueDate: billingStartDate(entry, chosen) });
  const options: [BillingChoice, string, string][] = [];
  if (arrivalLabel && entryMonth >= floor) options.push(["arrival", entryMonth, t("boardingStartSinceArrival", { month: formatMonthName(entryMonth) })]);
  if (current > entryMonth && current >= floor) options.push(["current", current, t("boardingStartThisMonth", { month: formatMonthName(current) })]);
  // خيار لم يعد معروضًا (تغيّر تاريخ الدخول بعد اختياره) لا يبقى مختارًا.
  const choice: BillingChoice = [values.billingChoice, choiceFor(month, entry, today)].find((id) => id === "other" || options.some(([x]) => x === id)) || "other";
  const error = month < entryMonth ? t("boardingStartBeforeArrival") : "";
  return <fieldset className="billing-start">
    <legend>{question} <InfoTip field={question} text={t("boardingStartExplanation")} /></legend>
    {options.map(([id, chosen, label]) => <label className="check-field" key={id}>
      <input type="radio" name="billingChoice" checked={choice === id} onChange={() => choose(id, chosen)} /> {label}
    </label>)}
    <label className="check-field">
      <input type="radio" name="billingChoice" checked={choice === "other"} onChange={() => choose("other", month)} /> {t("boardingStartOtherMonth")}
    </label>
    {choice === "other" && <MonthSelect label={t("boardingStartMonth")} required min={floor || entryMonth} value={month}
      onChange={(chosen) => choose("other", chosen)} />}
    {hiddenReason && <p className="muted small billing-floor">{hiddenReason}</p>}
    {opening && !openingReadOnly && current > entryMonth && <p className="muted small billing-opening-guide">{t("openingBalanceGuidance")}</p>}
    {error && <p className="notice error" role="alert">{error}</p>}
    {!error && !blocked && preview && <div className="billing-preview" aria-live="polite">
      <p className="notice billing-result">{preview.lines.join(" ")}</p>
      {preview.warning && <p className="notice warning billing-warning" role="status">{preview.warning}</p>}
      {closed?.problem && <p className="notice error billing-closed" role="alert">{renderServerMessage(describeServerMessage(closed.problem), language) || closed.problem}</p>}
      {!closed?.problem && !!closed?.months.length && <p className="notice billing-closed" role="status">{closedMonthsLines(closed, current).join(" ")}</p>}
    </div>}
    {!error && checkLines}
    {opening && openingReadOnly && !blocked && Number(saved?.amount) > 0 && DAY.test(saved?.dueDate || "") &&
      <p className="notice billing-opening-saved">{t("openingBalanceStaffView", { date: dayName(saved!.dueDate), amount: amount(Number(saved!.amount)) })}</p>}
    {!error && openingAllowed && <label className="field billing-opening">
      <span>{t("openingBalanceField", { date: dayName(openingDate) })}</span>
      <DecimalInput min={0} max={1000000} value={values.openingAmount ?? ""} onChange={(e) => update({ openingAmount: e.target.value, ...(month !== savedMonth ? { billingMonth: month, dueDate: start, billingManual: true } : {}) })} />
    </label>}
  </fieldset>;
}
