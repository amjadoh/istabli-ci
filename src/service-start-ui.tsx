// إسطبلي (D-124، قرار أمجد ٢٢ ديسمبر): «تحسب متى ما تقدم الخدمه». «تاريخ بدء الخدمة» عند الموافقة على خدمة شهرية وعند إضافتها من
// الإسطبل: الافتراضي اليوم، وتحته رسوم شهر البدء بالدالة نفسها التي يحسب بها الكشف (monthlyServiceCharge).
import type { Row } from "../functions/src/domain";
import { businessDay } from "../functions/src/dates";
import { lastServiceStart, monthlyServiceCharge, serviceStartOf, startedHistory, upcomingService } from "../functions/src/services";
import { DateInput } from "./date-input";
import { displayAmount, displayDate, displayMonthName } from "./format";
import { t } from "./i18n";

export const serviceStartToday = () => businessDay(new Date().toISOString());
/** رسوم شهر البدء لو بدأت الخدمة في `start` (للمعاينة قبل الحفظ). */
export const serviceStartPreview = (horse: Row, price: number, start: string, today = serviceStartToday()) =>
  /^\d{4}-\d{2}-\d{2}$/.test(start) && Number.isFinite(price)
    ? monthlyServiceCharge(horse, { id: "", billing: "monthly", history: startedHistory([], price, start, today) }, start.slice(0, 7)).cents / 100 : null;
export function ServiceStartField({ horse, price, value, onChange, notBefore = "", name = "" }: { horse?: Row; price: number; value: string; onChange: (v: string) => void;
  /** أقل تاريخ غير دخول الخيل (العرض المعدّل لا يبدأ قبل اليوم). */ notBefore?: string; name?: string }) {
  const today = serviceStartToday(), amount = horse ? serviceStartPreview(horse, price, value, today) : null;
  return <div className="service-start">
    <label className="field"><span>{t("serviceStartDate")}{name && <> · <bdi dir="auto">{name}</bdi></>} <b>*</b></span>
      <DateInput required min={[String(horse?.entryDate || ""), notBefore].sort()[1] || undefined} max={lastServiceStart(today)} value={value} onChange={(e) => onChange(e.target.value)} /></label>
    <p className="muted small">{t("serviceStartHint")}</p>
    {amount !== null && <p className="small service-start-preview" role="status">{t("serviceStartPreview", { month: displayMonthName(value.slice(0, 7)), amount: displayAmount(amount) })}</p>}
  </div>;
}
/** «تاريخ بدء الخدمة: …» تحت خدمة شهرية بدأت هذا الشهر أو تبدأ بعده. */
export function ServiceStartLine({ entry, month }: { entry: Row; month: string }) {
  const start = entry.billing === "monthly" ? String((upcomingService(entry, month) || serviceStartOf(entry, month))?.startDate || "") : "";
  return start.slice(0, 7) >= month && start ? <small className="service-start-line">{t("serviceStartsOn", { date: displayDate(start) })}</small> : null;
}
