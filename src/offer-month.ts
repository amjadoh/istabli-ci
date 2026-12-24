// إسطبلي (D-132، حكم محمد): إسطبل يحسب «الشهر كاملًا»: عرض الإيواء والخدمة يكتب مبلغ شهر البدء كاملًا قبل الموافقة («ديسمبر 2026 كاملًا: 1,240.00 ر.س»)،
// من دوال الكشف نفسها. كان «1,240.00 شهريًا، تُحتسب من ديسمبر» بلا بيان أن 8 أيام منه عليها الشهر كله. الحساب لم يتغيّر.
import type { Row } from "../functions/src/domain";
import { boardingAmount, boardingTerms } from "../functions/src/boarding";
import { serviceRevenue } from "../functions/src/services";
import { subscriptionsFromRequest } from "../functions/src/service-commands";
import { displayAmount, displayMonthName } from "./format";
import { serviceStartPreview } from "./service-start-ui";
import { t } from "./i18n";

/** عرض إيواء: الخيل كما يُسجَّل لو قُبل اليوم (request.accept). "" لإسطبل يحسب بالأيام، ولعرض يبدأ احتسابه من شهر قادم (يُحتسب كاملًا أصلًا). */
export function boardingOfferMonth(r: Row, today: string) {
  const month = today.slice(0, 7);
  if (r.billingPolicy === "per_day" || String(r.billingStartMonth || "") > month) return "";
  const horse = { id: "offer", status: r.requestType, entryDate: today, dueDate: today, boardingFee: r.boardingFee, services: subscriptionsFromRequest(r, month) } as Row;
  const boarding = boardingAmount(horse, month), services = serviceRevenue(horse, month, today);
  if (!boarding && !services) return "";
  return t(services ? "offerFullMonthWithServices" : "offerFullMonth", { month: displayMonthName(month), amount: displayAmount(boarding), services: displayAmount(services) });
}
/** عرض خدمة شهرية ينتظر موافقة مالك الخيل: يبدأ يوم موافقته، أو في تاريخ العرض إن كان بعده (service.add.respond). */
export function serviceOfferMonth(r: Row, horse: Row | undefined, today: string) {
  const start = String(r.offeredStartDate || "") > today ? String(r.offeredStartDate) : today, month = start.slice(0, 7);
  if (r.billing !== "monthly" || !horse || boardingTerms(horse, month).policy === "per_day") return "";
  const amount = serviceStartPreview(horse, Number(r.offeredPrice), start, today, r.serviceId);
  return amount ? t("offerFullMonth", { month: displayMonthName(month), amount: displayAmount(amount) }) : "";
}
