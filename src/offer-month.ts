// إسطبلي (D-132 حكم 5، ثم D-142): عرض الإيواء يكتب أول رسوم الإيواء والخدمات الشهرية وموعدها قبل الموافقة، من دوال الكشف نفسها (functions/src/boarding-offer.ts).
import type { Row } from "../functions/src/domain";
import { boardingTerms } from "../functions/src/boarding";
import { boardingOfferFirst } from "../functions/src/boarding-offer";
import { countPhrase, displayAmount, displayDate, displayMonthName } from "./format";
import { serviceStartPreview } from "./service-start-ui";
import { t } from "./i18n";

/** سطر أول الرسوم في العرض، أو "" لعرض بلا رسوم. وخدمة بالمرة فيه: سطر بعده يقول إنها تُضاف بعد تنفيذها. */
export function boardingOfferMonth(r: Row, today: string) {
  const x = boardingOfferFirst(r, today), month = displayMonthName(x.month), total = (Math.round(x.boarding * 100) + Math.round(x.services * 100)) / 100;
  const period = x.days ? t("offerPeriodDays", { days: countPhrase(x.days, "day", true), month }) : t("offerPeriodFull", { month });
  const split = x.boarding && x.services ? " " + t("offerFirstSplit", { boarding: displayAmount(x.boarding), services: displayAmount(x.services) }) : "";
  return [total ? t("offerFirstAmount", { amount: displayAmount(total), split, period, date: displayDate(x.date) }) : "",
    ((r.services || []) as Row[]).some((y) => y.billing === "per_use") ? t("offerPerUseLater") : ""].filter(Boolean).join(" ");
}
/** عرض خدمة شهرية ينتظر موافقة مالك الخيل: يبدأ يوم موافقته، أو في تاريخ العرض إن كان بعده (service.add.respond). */
export function serviceOfferMonth(r: Row, horse: Row | undefined, today: string) {
  const start = String(r.offeredStartDate || "") > today ? String(r.offeredStartDate) : today, month = start.slice(0, 7);
  if (r.billing !== "monthly" || !horse || boardingTerms(horse, month).policy === "per_day") return "";
  const amount = serviceStartPreview(horse, Number(r.offeredPrice), start, today, r.serviceId);
  return amount ? t("offerFullMonth", { month: displayMonthName(month), amount: displayAmount(amount) }) : "";
}
