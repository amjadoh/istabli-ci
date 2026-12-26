/** Dates without time are business dates; timestamps are viewed in Riyadh.
 * إسطبلي: الفترة شهر ميلادي عادي من أوله إلى آخره؛ اليوم يتبع الشهر الذي يقع فيه
 * (أُلغيت الدورة القديمة من يوم 28 إلى يوم 27). */
/** إسطبلي (D-014، وD-134 الحكم 5): شهر شراء المخزون هو شهر تاريخ الشراء، لتكلفته وسداده وقيمة المخزون. «الفترة» في سجل قديم لا تغيّره. */
export function purchasePeriod(value: unknown) {
  return businessDay(value).slice(0, 7);
}

// مُنسّق واحد: كان يُنشأ مع كل استدعاء، وهو أغلب وقت الحساب وذاكرته (بيانات ثلاثة أشهر أخذت جيجابايتات خارج ذاكرة JavaScript).
const riyadhDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit" });
export function businessDay(value: unknown) {
  const text = String(value || "");
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const parsed = new Date(text);
  if (!text || !Number.isFinite(parsed.getTime())) return "";
  return riyadhDate.format(parsed);
}
const riyadhClock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
/** ساعة الرياض «134743» لاسم ملف (العطل 73). */
export const businessClock = (at = new Date()) => riyadhClock.format(at).replaceAll(":", "");
/** إسطبلي (الجولة ٣٣، مراجعة ١٠): تاريخ يوم في نص إشعار أو رسالة خادم بالشكل الذي يعرضه التطبيق (formatDate في src/format.ts): «11/12/2026»
 *  بدل «2026-12-11» الخام. نص لا يُقرأ تاريخًا يبقى كما هو. */
export function dayText(value: unknown): string {
  const day = businessDay(value);
  return day ? day.slice(8, 10) + "/" + day.slice(5, 7) + "/" + day.slice(0, 4) : String(value ?? "");
}
/** إسطبلي (T-109، D-112): يوم وقوع المصروف. ما نُسي وتاريخه في شهر مقفل يُحتسب في `incurredAt` (يوم تسجيله)، ويومه هنا للعرض ولمعرفة من كان الخيل باسمه، لا لأي مبلغ. */
export const happenedOn = (e: Record<string, any>) => businessDay(e.originalDate || e.incurredAt || e.createdAt);
/** آخر يوم في شهر «YYYY-MM» (أو في شهر يوم)، وعدد أيامه. دالة واحدة بدل تسع نسخ (T-132 ب). */
export function lastDayOf(month: string) {
  const [y, m] = month.slice(0, 7).split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
export const daysIn = (month: string) => Number(lastDayOf(month).slice(8));
