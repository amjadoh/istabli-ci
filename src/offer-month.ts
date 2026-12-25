// إسطبلي (D-132 حكم 5، ثم D-142): عرض الإيواء يكتب الثابت شهريًا، وأول مبلغ وموعد استحقاقه قبل الموافقة، من دوال الكشف نفسها
// (boardingAmount وcycleDueDate). كان إسطبل «بعدد أيام الإقامة» لا يعرض أول مبلغ، والموعد «آخر كل شهر» بلا تاريخ. الحساب لم يتغيّر.
import { acceptedBillingStart, type Row } from "../functions/src/domain";
import { cycleDueDate } from "../functions/src/accounts";
import { lastDayOf } from "../functions/src/dates";
import { boardingAmount, boardingTerms, stayDays } from "../functions/src/boarding";
import { serviceRevenue } from "../functions/src/services";
import { subscriptionsFromRequest } from "../functions/src/service-commands";
import { countPhrase, displayAmount, displayDate, displayMonthName } from "./format";
import { serviceStartPreview } from "./service-start-ui";
import { t } from "./i18n";

/** أول مبلغ لو قُبل العرض اليوم: الخيل كما يسجّله request.accept (دخوله اليوم، وبداية الاحتساب من العرض)، والمبلغ لشهر البداية. `days`: أيام الاحتساب إن كانت أقل من الشهر، وإلا 0. */
export function boardingOfferFirst(r: Row, today: string) {
  const start = acceptedBillingStart(r.billingStartMonth, today), month = start.slice(0, 7);
  const horse = { id: "offer", status: r.requestType, entryDate: today, dueDate: start, boardingFee: r.boardingFee, billingPolicy: r.billingPolicy, paymentTiming: r.paymentTiming,
    services: subscriptionsFromRequest(r, today.slice(0, 7)) } as Row;
  const days = stayDays(horse, month), byDays = boardingTerms(horse, month).policy === "per_day" && days < Number(lastDayOf(month).slice(8));
  return { boarding: boardingAmount(horse, month), services: serviceRevenue(horse, month), month, days: byDays ? days : 0, date: cycleDueDate(horse, start) };
}
/** سطر أول مبلغ في العرض، أو "" لعرض بلا رسوم. */
export function boardingOfferMonth(r: Row, today: string) {
  const x = boardingOfferFirst(r, today);
  if (!x.boarding && !x.services) return "";
  const month = displayMonthName(x.month), period = x.days ? t("offerPeriodDays", { days: countPhrase(x.days, "day", true), month }) : t("offerPeriodFull", { month });
  return t(x.services ? "offerFirstAmountWithServices" : "offerFirstAmount", { amount: displayAmount(x.boarding), services: displayAmount(x.services), period, date: displayDate(x.date) });
}
/** عرض خدمة شهرية ينتظر موافقة مالك الخيل: يبدأ يوم موافقته، أو في تاريخ العرض إن كان بعده (service.add.respond). */
export function serviceOfferMonth(r: Row, horse: Row | undefined, today: string) {
  const start = String(r.offeredStartDate || "") > today ? String(r.offeredStartDate) : today, month = start.slice(0, 7);
  if (r.billing !== "monthly" || !horse || boardingTerms(horse, month).policy === "per_day") return "";
  const amount = serviceStartPreview(horse, Number(r.offeredPrice), start, today, r.serviceId);
  return amount ? t("offerFullMonth", { month: displayMonthName(month), amount: displayAmount(amount) }) : "";
}
