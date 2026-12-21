// إسطبلي (الجولة ٢٦): سؤال «من أي تاريخ تريد احتساب رسوم الإيواء» في نموذج الخيل وعرض طلب الإيواء،
// وسطر النتيجة الحي الذي يُحسب من دالة الكشف نفسها (horseAccount) فيطابق ما سيظهر في كشف الحساب بالهللة.
import { useState } from "react";
import type { Row, State } from "../functions/src/domain";
import { horseAccount, cycleDueDate, endOfMonth } from "../functions/src/accounts";
import { accountingStart } from "../functions/src/accounting-boundary";
import { t, language } from "./i18n";
import { BRAND } from "./brand";
import { formatMonthName, formatNumber, formatAmount } from "./format";
import { MonthSelect } from "./month-select";

type Vals = Record<string, any>;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const monthAfter = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 7);
};
/** أقدم شهر يجوز أن تبدأ منه رسوم الإيواء: شهر الدخول، وبداية الحسابات في الإسطبل، وما بعد آخر شهر مقفل. */
export function earliestBillingMonth(state: Pick<State, "settings" | "financialPeriods">, entryDate: string) {
  const closed = (state.financialPeriods || []).filter((p) => p.closed).map((p) => String(p.id)).sort().pop();
  return [DAY.test(entryDate) ? entryDate.slice(0, 7) : "", accountingStart(state as State).slice(0, 7), closed ? monthAfter(closed) : ""]
    .filter(Boolean).sort().pop() || "";
}
/** القيمة الافتراضية: الأحدث من بداية الحسابات في الإسطبل وشهر الدخول (وما بعد آخر شهر مقفل). */
export const defaultBillingMonth = earliestBillingMonth;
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
  const month = defaultBillingMonth(state, entry);
  return { billingMonth: month, dueDate: billingStartDate(entry, month), billingManual: false };
}
/** عند تغيير تاريخ الدخول: القيمة الافتراضية تتبعه ما لم يغيّرها المستخدم بيده، و«منذ تاريخ الدخول» يتبعه دائمًا. */
export function followArrival(state: State, values: Vals, entryDate: string): Vals {
  if (!DAY.test(entryDate)) return {};
  const sinceArrival = (values.billingChoice || (DAY.test(values.entryDate || "") &&
    values.billingMonth === String(values.entryDate).slice(0, 7) ? "arrival" : "")) === "arrival";
  const month = !values.billingManual ? defaultBillingMonth(state, entryDate)
    : sinceArrival ? entryDate.slice(0, 7) : String(values.billingMonth || "");
  if (!MONTH.test(month)) return {};
  return { billingMonth: month, dueDate: billingStartDate(entryDate, month) };
}
export type BillingChoice = "arrival" | "current" | "other";
export function choiceFor(month: string, entryDate: string, today: string): BillingChoice {
  if (DAY.test(entryDate) && month === entryDate.slice(0, 7)) return "arrival";
  return month === today.slice(0, 7) ? "current" : "other";
}

const pick = (n: number, keys: [string, string, string, string]) => {
  const [one, two, few, many] = keys as (keyof typeof import("./i18n/ar").ar)[];
  if (language === "en") return t(n === 1 ? one : many, { count: n });
  return t(n === 1 ? one : n === 2 ? two : n <= 10 ? few : many, { count: n });
};
const monthsText = (n: number) => pick(n, ["countMonthOne", "countMonthTwo", "countMonthFew", "countMonthMany"]);
const priorText = (n: number) => pick(n, ["countPriorMonthOne", "countPriorMonthTwo", "countPriorMonthFew", "countPriorMonthMany"]);
const daysText = (n: number) => pick(n, ["countDayOne", "countDayTwo", "countDayFew", "countDayMany"]);
const amount = (n: number) => Math.round(n * 100) % 100 ? formatAmount(n) : formatNumber(n);
const dayName = (day: string) => `${Number(day.slice(8))} ${formatMonthName(day.slice(0, 7))}`;

/** سطر النتيجة والتنبيه لخيل لم يُحفظ بعد، من بنود الإيواء في كشفه حتى نهاية الشهر الحالي. */
export function billingPreview(state: State, values: Vals, today: string) {
  const fee = Number(values.boardingFee);
  if (values.status === "private" || !DAY.test(values.entryDate || "") || !DAY.test(values.dueDate || "") || !(fee >= 0))
    return null;
  const policy = values.billingPolicy === "per_day" ? "per_day" : "full_month";
  const horse: Row = { id: "billing-preview", status: values.status || "boarding", entryDate: values.entryDate,
    dueDate: values.dueDate, boardingFee: fee, billingPolicy: policy, paymentTiming: values.paymentTiming === "start" ? "start" : "end",
    boardingHistory: [{ month: "0000-00", fee, policy }] };
  const preview = { ...state, horses: [horse], income: [], expenses: [], financialPeriods: [] } as State;
  const month = today.slice(0, 7), start = values.dueDate.slice(0, 7);
  const items = horseAccount(preview, horse, today, endOfMonth(today)).items.filter((x) => x.kind === "boarding");
  const lines: string[] = [];
  if (!items.length) {
    lines.push(t("boardingPreviewFuture", { month: formatMonthName(start), fee: amount(fee), date: dayName(cycleDueDate(horse, values.dueDate)) }));
    return { lines, warning: "" };
  }
  const prior = items.filter((x) => String(x.cycleKey).slice(0, 7) < month);
  const current = items.find((x) => String(x.cycleKey).slice(0, 7) === month);
  const first = items[0];
  const total = items.reduce((n, x) => n + Math.round(x.amount * 100), 0) / 100;
  const priorTotal = prior.reduce((n, x) => n + Math.round(x.amount * 100), 0) / 100;
  const partial = policy === "per_day" && String(first.cycleKey).slice(0, 7) === values.entryDate.slice(0, 7) && first.amount < fee;
  if (!prior.length && partial) {
    const [y, m] = start.split("-").map(Number), monthDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
    lines.push(t("boardingPreviewDays", { date: dayName(values.entryDate), amount: amount(first.amount),
      days: daysText(monthDays - Number(values.entryDate.slice(8)) + 1), month: formatMonthName(start).replace(/ \d{4}$/, ""), fee: amount(fee) }));
  } else if (!prior.length) lines.push(t("boardingPreviewMonthly", { month: formatMonthName(start), fee: amount(fee) }));
  else lines.push(t("boardingPreviewMany", { months: monthsText(items.length), total: amount(total), prior: amount(priorTotal),
    priorMonths: priorText(prior.length), current: amount(current?.amount || 0) }));
  const overdue = items.filter((x) => x.dueDate < today).reduce((n, x) => n + Math.round(x.amount * 100), 0) / 100;
  if (current) {
    if (!overdue && !prior.length && !partial) lines.push(t("boardingPreviewNoArrears"));
    lines.push(t(current.dueDate < today ? "boardingPreviewDueWas" : "boardingPreviewDueOn",
      { month: formatMonthName(month).replace(/ \d{4}$/, ""), date: dayName(current.dueDate) }));
  }
  // التنبيه يظهر فقط عند وجود أشهر سابقة. مبلغه ما سيظهر متأخرًا (ما حلّ موعده قبل اليوم).
  return { lines, warning: prior.length ? t("boardingPreviewWarning", { amount: amount(overdue) }) : "" };
}

export function InfoTip({ field, text }: { field: string; text: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="info-tip" aria-expanded={open} aria-label={t("explainField", { field })} onClick={() => setOpen(!open)}>ⓘ</button>
    {open && <span className="notice info-tip-text" role="note">{text}</span>}
  </>;
}

/** السؤال والخيارات الثلاثة. القيمة المحفوظة `dueDate` (بداية الاحتساب)، و`billingMonth` الشهر المختار في الواجهة. */
export function BillingStartQuestion({ state, values, update, today, locked, arrivalLabel = true }: {
  state: State; values: Vals; update: (patch: Vals) => void; today: string; locked?: string; arrivalLabel?: boolean;
}) {
  const entry: string = DAY.test(values.entryDate || "") ? values.entryDate : today;
  const month: string = MONTH.test(values.billingMonth || "") ? values.billingMonth : defaultBillingMonth(state, entry);
  const floor = earliestBillingMonth(state, entry), current = today.slice(0, 7), entryMonth = entry.slice(0, 7);
  const question = t("boardingStartQuestion", { brand: BRAND.name });
  const preview = billingPreview(state, { ...values, entryDate: entry, dueDate: billingStartDate(entry, month) }, today);
  if (locked) return <section className="billing-start" aria-label={question}>
    <span className="field-label">{question}</span>
    <p className="notice">{t("boardingStartLocked", { month: formatMonthName(locked) })}</p>
  </section>;
  const choose = (choice: BillingChoice, chosen: string) =>
    update({ billingChoice: choice, billingMonth: chosen, billingManual: true, dueDate: billingStartDate(entry, chosen) });
  const choice: BillingChoice = values.billingChoice || choiceFor(month, entry, today);
  const options: [BillingChoice, string, string][] = [];
  if (arrivalLabel && entryMonth >= floor) options.push(["arrival", entryMonth, t("boardingStartSinceArrival", { month: formatMonthName(entryMonth) })]);
  if (current > entryMonth && current >= floor) options.push(["current", current, t("boardingStartThisMonth", { month: formatMonthName(current) })]);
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
    {error && <p className="notice error" role="alert">{error}</p>}
    {!error && preview && <div className="billing-preview" aria-live="polite">
      <p className="notice billing-result">{preview.lines.join(" ")}</p>
      {preview.warning && <p className="notice warning billing-warning" role="status">{preview.warning}</p>}
    </div>}
  </fieldset>;
}
