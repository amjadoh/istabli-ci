// إسطبلي (D-142، نص أمجد ٢٧ نوفمبر): «خدمة محسوبه بعدد معين بالشهر اذا خرج بعد مرتين يدفع حقها... قيمتها 100 واختار المالك يبغاها 3 مرات».
// خدمة بسعر للمرة: مالك الخيل يختار عدد المرات في الشهر، والإسطبل يحدد أيام هذا الخيل، ويُحتسب ما تم وحده. الحدود والاقتراح من دوال الخادم نفسها.
import type { Row } from "../functions/src/domain";
import { lineTotal } from "../functions/src/services";
import { maxTimes } from "../functions/src/service-times";
import type { Schedule } from "../functions/src/service-schedule";
import { DAY_NAMES } from "./service-copy";
import { countPhrase, displayAmount } from "./format";
import { t } from "./i18n";

/** الاختيار في القائمة: "" لم يُختر، و"all" كل المواعيد (أو حسب الحاجة)، وإلا رقم. `timesValue` ما يُرسل للخادم. */
export const ALL_TIMES = "all";
export const timesValue = (choice: string) => choice === "" || choice === ALL_TIMES ? undefined : Number(choice);
/** «3 مرات في الشهر»، أو "" بلا عدد محدد. */
export const timesText = (times: unknown) => Number(times) > 0 ? t("serviceTimesPerMonth", { count: countPhrase(Number(times), "time") }) : "";

export function ServiceTimesField({ service, price = Number(service.price), value, onChange, required = true, max, numberOnly = false }: {
  service: Row; /** سعر هذا الخيل إن كان غير سعر الدليل. */ price?: number; value: string; onChange: (choice: string) => void; required?: boolean;
  /** العدد الذي اختاره مالك الخيل: من بطاقة الخيل ينقص ولا يزيد (شرط الخادم في horse.services.save). */ max?: number;
  /** خدمة يقترحها الإسطبل في عرض: عددها رقم يوافق عليه صاحب الطلب، لا «كل المواعيد» (D-142). */ numberOnly?: boolean }) {
  if (service.billing !== "per_use") return null;
  const times = timesValue(value);
  return <label className="field"><span>{t("timesPerMonthQuestion")}{required && <> <b aria-hidden="true">*</b></>}</span>
    <select required={required} value={value} onChange={(e) => onChange(e.target.value)}>
      {value === "" && <option value="">{t("chooseTimes")}</option>}
      {Array.from({ length: max || maxTimes(service.schedule) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{countPhrase(n, "time")}</option>)}
      {!max && !numberOnly && <option value={ALL_TIMES}>{t(service.schedule ? "everyScheduledTime" : "timesAsNeeded")}</option>}
    </select>
    {/* «على الأكثر» وعد: الخادم يوقف المواعيد ويرفض التسجيل اليدوي عند العدد. */}
    {value && <small className="muted service-times-cost">{times ? t("timesPerMonthCost", { amount: displayAmount(lineTotal(price, times)) }) : t("everyTimeCharged")}</small>}
    {!!max && <small className="muted">{t("timesRaiseHint")}</small>}
  </label>;
}
/** «اقترحها الإسطبل: مرتان في الشهر، 200.00 ر.س على الأكثر»، أو عدد ما طلبه صاحب الطلب. */
export const offeredTimes = (x: Row) => !x.times ? "" : x.proposed ? t("proposedByStable", { count: timesText(x.times), amount: displayAmount(lineTotal(Number(x.price), Number(x.times))) }) : timesText(x.times);
/** سبب عودة العرض إلى الإسطبل، أو "". */
export const returnedText = (r: Row) => r.returned ? t(r.returned.change === "days" ? "offerReturnedDays" : "offerReturnedStopped", { name: String(r.returned.name || "") }) : "";
/** الأيام المختارة تكفي العدد؟ (حد الخادم نفسه في horseSchedule). */
export const daysEnough = (days: number[], times?: number) => days.length > 0 && maxTimes({ days }) >= (times || 1);
export const daysShort = (times?: number) => times ? t("horseServiceDaysShort", { count: countPhrase(times, "time", true) }) : t("chooseServiceDays");
export function HorseDaysField({ schedule, times, value, onChange }: { schedule: Schedule; times?: number; value: number[]; onChange: (days: number[]) => void }) {
  // أيام الخدمة وحدها، ومعها يوم قديم ما زال على الخيل حتى يُلغى: الخادم يرفض غيرها (horseSchedule).
  const shown = DAY_NAMES.map((_, i) => i).filter((i) => schedule.days.includes(i) || value.includes(i));
  return <fieldset className="field horse-days"><legend>{t("horseServiceDays")}</legend>
    <div className="svc-chips">{shown.map((i) => <button type="button" key={i} aria-pressed={value.includes(i)}
      onClick={() => onChange(value.includes(i) ? value.filter((d) => d !== i) : [...value, i].sort((a, b) => a - b))}>{DAY_NAMES[i]}</button>)}</div>
    {!daysEnough(value, times) ? <p className="notice error" role="alert">{daysShort(times)}</p>
      : times ? <small className="muted">{t("horseServiceDaysHint")}</small> : null}
  </fieldset>;
}
