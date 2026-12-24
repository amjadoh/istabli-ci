import { language, t } from "./i18n";
import { arabicCount, type CountNoun } from "../functions/src/arabic-count";
import type { DatedDue } from "../functions/src/upcoming-dues";
// Keep storage, calculations and input values numeric. Isolation belongs only to display text.
const LRI = "\u2066";
const PDI = "\u2069";
const locale = "en-US-u-nu-latn";
const timeZone = "Asia/Riyadh";
const missing = "—";

function finiteNumber(value: unknown): number | undefined {
  if (
    typeof value !== "number" &&
    !(typeof value === "string" && value.trim() !== "")
  )
    return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function numeric(
  value: unknown,
  minimumFractionDigits: number,
  maximumFractionDigits: number,
): string {
  const number = finiteNumber(value);
  if (number === undefined) return missing;
  const text = new Intl.NumberFormat(locale, {
    useGrouping: true,
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(number);
  // A rounded loss of less than half a halala must not be shown as negative zero.
  return /^-0(?:\.0+)?$/.test(text) ? text.slice(1) : text;
}

/** Plain Western digits for file content or other non-UI output. */
export const formatAmount = (value: unknown): string => numeric(value, 2, 2);
export const formatNumber = (value: unknown): string => numeric(value, 0, 8);
/** إسطبلي (العطل 95): ثلاث خانات تكفي الكمية من واحد فأكثر، وثلاث بعد أول رقم لما دونه: كان باقي القسمة على وزن الكيس يظهر «109.0000581 كجم». المحفوظ بدقته. */
export const quantityDigits = (value: unknown): number => {
  const n = Math.abs(finiteNumber(value) ?? 0);
  return n >= 1 ? 3 : n > 0 ? Math.min(8, Math.ceil(-Math.log10(n)) + 3) : 8;
};
export const formatQuantity = (value: unknown): string => numeric(value, 0, quantityDigits(value));
export const formatPrice = (value: unknown): string => numeric(value, 2, 8);
export const formatPercent = (value: unknown): string =>
  `${numeric(value, 0, 2)}${finiteNumber(value) === undefined ? "" : "%"}`;

/** Isolate the sign, grouping and decimal point from the surrounding Arabic. */
export const isolateNumber = (text: string): string =>
  text === missing ? text : `${LRI}${text}${PDI}`;

export const displayAmount = (value: unknown): string =>
  isolateNumber(formatAmount(value));
export const displayNumber = (value: unknown): string =>
  isolateNumber(formatNumber(value));
export const displayQuantity = (value: unknown): string =>
  isolateNumber(formatQuantity(value));
export const displayPrice = (value: unknown): string =>
  isolateNumber(formatPrice(value));
export const displayPercent = (value: unknown): string =>
  isolateNumber(formatPercent(value));

function dateValue(value: unknown): Date | undefined {
  if (typeof value !== "string" || !value) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T12:00:00Z`);
    return Number.isFinite(date.valueOf()) &&
      date.toISOString().slice(0, 10) === value
      ? date
      : undefined;
  }
  // Persisted timestamps carry an explicit offset; never interpret a local wall clock.
  if (!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value))
    return undefined;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) ? date : undefined;
}

export function formatDate(value: unknown): string {
  const date = dateValue(value);
  return date
    ? new Intl.DateTimeFormat("en-GB-u-ca-gregory-nu-latn", {
        timeZone,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(date)
    : missing;
}

function monthDate(value: unknown): Date | undefined {
  return typeof value === "string" && /^\d{4}-\d{2}$/.test(value)
    ? dateValue(`${value}-01`)
    : undefined;
}

export function formatMonth(value: unknown): string {
  const date = monthDate(value);
  return date
    ? new Intl.DateTimeFormat("en-GB-u-ca-gregory-nu-latn", {
        timeZone,
        month: "2-digit",
        year: "numeric",
      }).format(date)
    : missing;
}

export function formatMonthName(value: unknown): string {
  const date = monthDate(value);
  if (!date) return missing;
  const month = new Intl.DateTimeFormat(language === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-US-u-ca-gregory-nu-latn", {
    timeZone,
    month: "long",
  }).format(date);
  return `${month} ${date.getUTCFullYear()}`;
}

export const displayDate = (value: unknown): string =>
  isolateNumber(formatDate(value));
export const displayMonth = (value: unknown): string =>
  isolateNumber(formatMonth(value));
export function displayDateTime(value: unknown): string {
  const d = dateValue(value);if(!d)return missing;
  return isolateNumber(formatDate(value)+" "+new Intl.DateTimeFormat("en-GB-u-nu-latn",{timeZone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(d));
}
export function displayIdentifier(value: unknown): string {
  const text=String(value??"").replace(/[٠-٩]/g,c=>String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).replace(/[۰-۹]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)));
  return text?isolateNumber(text):missing;
}
/** إسطبلي (D-127): رقم جوال سعودي محفوظ «966500000009» أو «05…» يُعرض «+966 50 000 0009»؛ وغيره كما كُتب. */
export function displayPhone(value: unknown): string {
  const digits = displayIdentifier(value).replace(/[^\d]/g, "").replace(/^00/, "").replace(/^0(?=5\d{8}$)/, "966");
  return /^9665\d{8}$/.test(digits) ? isolateNumber(`+966 ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`) : displayIdentifier(value);
}
export function displayMonthName(value: unknown): string {
  const text = formatMonthName(value);
  return text.replace(/\d{4}$/, (year) => isolateNumber(year));
}

/** قيمة المواعيد المعروضة وأقرب تاريخ لها، بعد التجميع حسب اليوم. */
export function displayUpcoming(dues: DatedDue[]): string {
  if (!dues.length) return missing;
  const cents = dues.reduce((sum, due) => sum + Math.round(due.amount * 100), 0);
  const date = displayDate(dues[0].date);
  return t(dues.length === 1 ? "upcomingSingle" : "upcomingMany", {amount: displayAmount(cents / 100), date});
}

/** تبقى الفاصلة العشرية جزءًا من المبلغ، ولا تُحذف فواصل آلاف غير مكتملة. */
export function decimalInputValue(value: string): string {
  const digits = value.replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 0x6f0)).replace(/٫/g, ".");
  return /^\d{1,3}(?:[٬,]\d{3})+(?:\.\d*)?$/.test(digits) ? digits.replace(/[٬,]/g, "") : digits;
}

// إسطبلي (الجولة ٢٩): المبلغ بمنزلتين كبقية مبالغ التطبيق («0.00 ر.س» لا «0 ر.س»)، ومعزول الاتجاه كـdisplayAmount.
export const riyals = (amount: number) => displayAmount(amount) + " " + t("currency");
const ENGLISH_COUNT: Record<CountNoun, [string, string]> = {
  second: ["second", "seconds"], minute: ["minute", "minutes"], hour: ["hour", "hours"], day: ["day", "days"], month: ["month", "months"], time: ["time", "times"],
  session: ["session", "sessions"], horse: ["horse", "horses"], person: ["person", "people"], member: ["member", "members"], request: ["request", "requests"],
  booking: ["booking", "bookings"], appointment: ["date", "dates"], expense: ["expense", "expenses"], record: ["record", "records"], letter: ["character", "characters"],
};
/** إسطبلي (D-127): العدد مع معدوده بلغة الواجهة: «6 ساعات»، «11 يومًا»، «6 hours». `genitive`: بعد حرف جر أو ظرف أو مفعولًا به («عن شهرين»). */
export const countWords = (n: number, noun: CountNoun, genitive = false, text = formatNumber(n)) => language === "ar"
  ? arabicCount(n, noun, { genitive, text }) : `${text} ${ENGLISH_COUNT[noun][n === 1 ? 0 : 1]}`;
/** نفسه والرقم معزول الاتجاه، للشاشات. `countWords` للرسائل والنصوص المركبة. */
export const countPhrase = (n: number, noun: CountNoun, genitive = false) => countWords(n, noun, genitive, displayNumber(n));
/** إسطبلي (الجولة الخامسة، البند 20، D-127): «3 خيول نشطة»، «خيلان نشطان»، «11 خيلًا نشطًا». */
export function activeHorsesText(n: number) {
  if (language !== "ar") return `${displayNumber(n)} active ${n === 1 ? "horse" : "horses"}`;
  const rest = n % 100;
  return `${countPhrase(n, "horse")} ${n === 2 ? "نشطان" : rest < 3 ? "نشط" : rest <= 10 ? "نشطة" : "نشطًا"}`;
}
export const peopleCount = (n: number) => countWords(n, "person");
