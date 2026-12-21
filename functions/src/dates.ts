/** Dates without time are business dates; timestamps are viewed in Riyadh.
 * إسطبلي: الفترة شهر ميلادي عادي من أوله إلى آخره؛ اليوم يتبع الشهر الذي يقع فيه
 * (أُلغيت الدورة القديمة من يوم 28 إلى يوم 27). */
export function purchasePeriod(value: unknown) {
  return businessDay(value).slice(0, 7);
}

export function businessDay(value: unknown) {
  const text = String(value || "");
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const parsed = new Date(text);
  if (!text || !Number.isFinite(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(parsed);
}
