/** Dates without time are business dates; timestamps are viewed in Riyadh.
 * إسطبلي: الفترة شهر ميلادي عادي من أوله إلى آخره؛ اليوم يتبع الشهر الذي يقع فيه
 * (أُلغيت الدورة القديمة من يوم 28 إلى يوم 27). */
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
/** إسطبلي (الجولة ٣٣، مراجعة ١٠): تاريخ يوم في نص إشعار أو رسالة خادم بالشكل الذي يعرضه التطبيق (formatDate في src/format.ts): «11/12/2026»
 *  بدل «2026-12-11» الخام. نص لا يُقرأ تاريخًا يبقى كما هو. */
export function dayText(value: unknown): string {
  const day = businessDay(value);
  return day ? day.slice(8, 10) + "/" + day.slice(5, 7) + "/" + day.slice(0, 4) : String(value ?? "");
}
