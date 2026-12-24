// إسطبلي (الجولة ٣٠، م٧-١، قرار أمجد ٢ ديسمبر، approved-decisions.md:132): إيقاف خدمة شهرية لخيل مؤقتًا.
// مالك الإسطبل يحدد المدة والسبب، ويختار: «تبقى الرسوم كاملة» (الافتراضي) أو «تُخصم أيام الإيقاف».
// الخصم بنسبة أيام الإيقاف من أيام الشهر: 600 ر.س، 10 أيام من 30 → 400.00، مقرّبًا إلى الهللة كما في «بعدد أيام الإقامة».
// الإيقاف محفوظ على اشتراك الخيل (`services[].pauses`)، فيدخل أساس الشهر المقفل وكشف الحساب كبقية بيانات الخيل.
// دوال خالصة: الخادم (horse.service.pause) والكشف (monthlyServiceLines) والنموذج.
import type { Row } from "./domain";
import { businessDay } from "./dates";
import { lastStayDay } from "./boarding";

export type PauseRule = "full" | "deduct";
export const PAUSE_RULES: readonly PauseRule[] = ["full", "deduct"];
export type ServicePause = { id: string; from: string; to: string; reason: string; feeRule: PauseRule; createdAt?: string; createdBy?: string };
/** أطول إيقاف: سنة. */
export const MAX_PAUSE_DAYS = 366;
export const MAX_PAUSES = 100;

const DAY = 86400000;
const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d + "T00:00:00Z")) &&
  new Date(d + "T00:00:00Z").toISOString().slice(0, 10) === d;
export const nextDay = (d: string, n = 1) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
export const dayCount = (from: string, to: string) => Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / DAY) + 1;
const monthEnd = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
export const monthDaysOf = (month: string) => Number(monthEnd(month).slice(8, 10));

/** أيام إقامة الخيل في الشهر بتواريخها (كدالة stayDays في boarding.ts): يوم الخروج ما ينحسب (D-106). */
export function stayDates(h: Row, month: string): Set<string> {
  const first = month + "-01", last = monthEnd(month), out = new Set<string>();
  const periods: Row[] = h.stayPeriods?.length ? h.stayPeriods : [{ entryDate: h.entryDate, exitDate: h.exitDate }];
  for (const p of periods) {
    const from = [first, businessDay(p.entryDate) || first].sort().pop()!;
    const until = [last, lastStayDay(p.exitDate) || last].sort()[0];
    for (let d = from; d <= until; d = nextDay(d)) out.add(d);
  }
  return out;
}

export const pausesOf = (entry: Row | undefined) => ((entry?.pauses || []) as ServicePause[]);
/** هل الخدمة موقوفة في هذا اليوم؟ (لا تُسجَّل مواعيدها المجدولة) */
export const pausedOn = (entry: Row | undefined, day: string) => pausesOf(entry).some((p) => p.from <= day && day <= p.to);

/** أيام الإيقاف في شهر ضمن أيام الإقامة، وما يُخصم منها. */
export function pauseInMonth(entry: Row | undefined, h: Row, month: string, from = "", until = "") {
  const stay = stayDates(h, month);
  let days = 0, deducted = 0;
  for (const day of stay) {
    // إسطبلي (D-124): أيام قبل تاريخ بدء الخدمة ليست من أيامها، فلا يُخصم إيقافها. وكذلك من يوم إيقافها النهائي (`until`، T-123).
    if ((from && day < from) || (until && day >= until)) continue;
    const p = pausesOf(entry).find((x) => x.from <= day && day <= x.to);
    if (!p) continue;
    days++;
    if (p.feeRule === "deduct") deducted++;
  }
  return { days, deducted };
}

/**
 * مبلغ الخدمة الشهرية بالهللة. `stay` أيام الإقامة في الشهر، و`perDay` أساس «بعدد أيام الإقامة».
 * - شهر كامل بلا خصم: السعر كاملًا.
 * - «بعدد أيام الإقامة» وإقامة جزئية: السعر × أيام الإقامة ÷ أيام الشهر.
 * - «تُخصم أيام الإيقاف»: تُطرح الأيام المخصومة من الأيام المحتسبة، والسعر × الباقي ÷ أيام الشهر.
 * - إيقاف بخصم يغطي كل أيام الإقامة في الشهر: صفر.
 */
export function monthlyServiceCents(priceCents: number, monthDays: number, stay: number, perDay: boolean, deducted = 0) {
  // إسطبلي (مراجعة الجولة ٣٠، ن-5، قرار المنسق): إيقاف بخصم يغطي كل أيام الخدمة المحتسبة في الشهر (أيام الإقامة) = صفر،
  // ولو كان الأساس «الشهر كاملًا» والإقامة جزئية (كان: السعر × (أيام الشهر − أيام الإيقاف) ÷ أيام الشهر).
  if (deducted > 0 && deducted >= stay) return 0;
  const base = perDay && stay < monthDays ? stay : monthDays;
  const billable = Math.max(0, base - deducted);
  return billable === monthDays ? priceCents : Math.round(priceCents * billable / monthDays);
}

/** نص الإيقاف في الكشف: أيام الإيقاف ونوع المعاملة. */
export function pauseNote(p: { days: number; deducted: number }) {
  if (!p.days) return null;
  return { days: p.days, deducted: p.deducted, rule: (p.deducted === 0 ? "full" : p.deducted === p.days ? "deduct" : "mixed") as PauseRule | "mixed" };
}

export const PAUSE_DATES_INVALID = "حدد مدة الإيقاف: من يوم إلى يوم لا يسبقه، خلال سنة";
export const PAUSE_PAST_MONTH = "الإيقاف يبدأ من الشهر الحالي أو بعده؛ الأشهر السابقة محسوبة";
export const PAUSE_OVERLAP = "مدة الإيقاف تتداخل مع إيقاف آخر لهذه الخدمة";
export const PAUSE_NOT_MONTHLY = "الإيقاف المؤقت للخدمات الشهرية المشترك فيها الخيل فقط";
export const PAUSE_RULE_MISSING = "اختر: تبقى الرسوم كاملة أو تُخصم أيام الإيقاف";
export const PAUSE_PAID_MONTH = "توجد دفعة مسجلة من رسوم هذه الخدمة لشهر في مدة الإيقاف؛ اختر «تبقى الرسوم كاملة» أو مدة تبدأ بعده";
export const PAUSE_NOT_FOUND = "الإيقاف غير موجود أو انتهى";
/** إسطبلي (الجولة ٣١، م١٤). */
export const PAUSE_RESUME_CLOSED = "إنهاء الإيقاف اليوم يغيّر رسوم شهر مقفل؛ التقارير المقفلة لا تتغير";

/** شهور مدة الإيقاف (YYYY-MM). */
export function pauseMonths(from: string, to: string) {
  const out: string[] = [];
  for (let m = from.slice(0, 7); m <= to.slice(0, 7) && out.length < 24;) {
    out.push(m);
    const [y, mo] = m.split("-").map(Number);
    m = new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 7);
  }
  return out;
}

/**
 * التحقق من إيقاف جديد. `paidMonths` أشهر سُدّد من بند هذه الخدمة فيها شيء (من كشف الخيل).
 * يعيد رسالة المنع أو "".
 */
export function pauseProblem(entry: Row | undefined, pause: { from: unknown; to: unknown; feeRule: unknown }, today: string, paidMonths: string[] = []) {
  if (!entry || entry.billing !== "monthly") return PAUSE_NOT_MONTHLY;
  if (!isDay(pause.from) || !isDay(pause.to) || pause.to < pause.from || dayCount(pause.from, pause.to) > MAX_PAUSE_DAYS) return PAUSE_DATES_INVALID;
  if (pause.from < today.slice(0, 7) + "-01") return PAUSE_PAST_MONTH;
  if (!PAUSE_RULES.includes(pause.feeRule as PauseRule)) return PAUSE_RULE_MISSING;
  if (pausesOf(entry).some((p) => p.from <= (pause.to as string) && (pause.from as string) <= p.to)) return PAUSE_OVERLAP;
  if (pause.feeRule === "deduct" && pauseMonths(pause.from, pause.to).some((m) => paidMonths.includes(m))) return PAUSE_PAID_MONTH;
  return "";
}

/**
 * إنهاء إيقاف: لم يبدأ بعد → يُحذف. بدأ → ينتهي أمس (أو يُحذف إن بدأ اليوم). انتهى → مرفوض.
 * يعيد قائمة الإيقافات الجديدة، أو null إن لم يوجد إيقاف قائم بهذا المعرف.
 */
export function endPause(entry: Row, pauseId: unknown, today: string): ServicePause[] | null {
  const all = pausesOf(entry), p = all.find((x) => x.id === pauseId);
  if (!p || p.to < today) return null;
  if (p.from >= today) return all.filter((x) => x !== p);
  return all.map((x) => x === p ? { ...x, to: nextDay(today, -1) } : x);
}
