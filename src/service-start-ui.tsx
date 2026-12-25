// إسطبلي (D-124، قرار أمجد ٢٢ ديسمبر): «تحسب متى ما تقدم الخدمه». «تاريخ بدء الخدمة» عند الموافقة على خدمة شهرية وعند إضافتها من
// الإسطبل: الافتراضي اليوم، وتحته رسوم شهر البدء بالدالة نفسها التي يحسب بها الكشف (monthlyServiceCharge).
import type { Row } from "../functions/src/domain";
import { businessDay } from "../functions/src/dates";
import { billingStartDay } from "../functions/src/boarding";
import { lastServiceStart, monthlyServiceCharge, servedUntil, serviceStartOf, startedHistory, upcomingService } from "../functions/src/services";
import { firstServiceDay, missingSchedule, type Schedule } from "../functions/src/service-schedule";
import { timesLeft } from "../functions/src/service-times";
import { DateInput } from "./date-input";
import { scheduleLabel } from "./service-copy";
import { displayAmount, displayDate, displayMonthName } from "./format";
import { t } from "./i18n";

export const serviceStartToday = () => businessDay(new Date().toISOString());
const entryOf = (horse: Row | undefined, serviceId = "") => ((horse?.services || []) as Row[]).find((e) => e.serviceId === serviceId);
/** رسوم شهر البدء لو بدأت الخدمة في `start` (للمعاينة قبل الحفظ)، ومعها أيام قُدّمت في الشهر نفسه قبل إيقافها (T-123). */
export const serviceStartPreview = (horse: Row, price: number, start: string, today = serviceStartToday(), serviceId = "") =>
  /^\d{4}-\d{2}-\d{2}$/.test(start) && Number.isFinite(price)
    ? monthlyServiceCharge(horse, { id: "", serviceId, billing: "monthly", pauses: entryOf(horse, serviceId)?.pauses, history: startedHistory(entryOf(horse, serviceId)?.history || [], price, start, today) }, start.slice(0, 7)).cents / 100 : null;
/** إسطبلي (T-123): رسوم الشهر لو أُوقفت الخدمة اليوم: الأيام التي قُدّمت إلى أمس. */
export const serviceStopPreview = (horse: Row, entry: Row, today = serviceStartToday(), billingFrom = billingStartDay(horse)) => {
  const month = today.slice(0, 7), served = servedUntil(entry, month, today);
  return monthlyServiceCharge(horse, { ...entry, history: [...((entry.history || []) as Row[]).filter((x) => x.month < month), { month, price: null, served } as unknown as Row] }, month, billingFrom).cents / 100;
};
export function ServiceStartField({ horse, price, value, onChange, notBefore = "", name = "", serviceId = "" }: { horse?: Row; /** خدمة أُوقفت قبل: تبدأ من يوم إيقافها أو بعده، وأيامها السابقة في المعاينة. */ serviceId?: string; price: number; value: string; onChange: (v: string) => void;
  /** أقل تاريخ غير دخول الخيل (العرض المعدّل لا يبدأ قبل اليوم). */ notBefore?: string; name?: string }) {
  const today = serviceStartToday(), amount = horse ? serviceStartPreview(horse, price, value, today, serviceId) : null;
  const stopped = ((entryOf(horse, serviceId)?.history || []) as Row[]).flatMap((x) => (x.served || []) as { until: string }[]).map((x) => x.until);
  return <div className="service-start">
    <label className="field"><span>{t("serviceStartDate")}{name && <> · <bdi dir="auto">{name}</bdi></>} <b>*</b></span>
      <DateInput required min={[String(horse?.entryDate || ""), notBefore, ...stopped].sort().at(-1) || undefined} max={lastServiceStart(today)} value={value} onChange={(e) => onChange(e.target.value)} /></label>
    <p className="muted small">{t("serviceStartHint")}</p>
    {amount !== null && <p className="small service-start-preview" role="status">{t("serviceStartPreview", { month: displayMonthName(value.slice(0, 7)), amount: displayAmount(amount) })}</p>}
  </div>;
}
/** «تاريخ بدء الخدمة: …» تحت خدمة شهرية بدأت هذا الشهر أو تبدأ بعده. */
export function ServiceStartLine({ entry, month }: { entry: Row; month: string }) {
  const start = entry.billing === "monthly" ? String((upcomingService(entry, month) || serviceStartOf(entry, month))?.startDate || "") : "";
  return start.slice(0, 7) >= month && start ? <small className="service-start-line">{t("serviceStartsOn", { date: displayDate(start) })}</small> : null;
}
/** إسطبلي (العطل 41، D-131): خدمة مجدولة في «تعديل الخدمات والأسعار»: المضافة الآن يظهر جدولها وأول موعد، واشتراك قائم بلا جدول (`entry`) له
 *  اختيار تطبيق الجدول من أول موعد قادم. */
export function ServiceScheduleField({ service, entry, now, start, checked, onChange, horse, days }: { service: Row; entry?: Row; now: string; start: string; checked: boolean; onChange: (on: boolean) => void;
  /** إسطبلي (D-142): أول موعد من أيام هذا الخيل، وبعد شهر اكتمل عدده. */ horse?: Row; days?: number[] }) {
  if (!service.schedule || service.active === false || (entry && !missingSchedule(entry, service))) return null;
  const plan: Schedule = days?.length ? { ...service.schedule, days } : service.schedule;
  const first = t("firstServiceDate", { date: `${displayDate(firstServiceDay(plan, now, start, (month) => !!horse && !timesLeft(horse, service.id, month)))} · ${plan.time}` });
  return entry ? <label className="svc-check"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{t("applyServiceSchedule")}<small>{scheduleLabel(plan)}</small><small>{first}</small></span></label>
    : <p className="muted small service-first-date" role="status">{scheduleLabel(plan)}<br />{first}</p>;
}
/** لفريق الإسطبل: خدمة لها جدول والخيل مشترك فيها بلا جدول. */
export const ServiceScheduleNote = ({ entry, service }: { entry: Row; service?: Row }) =>
  missingSchedule(entry, service) ? <small className="value-negative service-no-schedule">{t("serviceWithoutSchedule")}</small> : null;
