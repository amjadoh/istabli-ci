/** عرض الإيواء (D-132 حكم 5، ثم D-142): أول رسومه وموعدها من دوال الكشف نفسها، ومطابقة خدماته للدليل وقت الإرسال ووقت الموافقة. الخادم والشاشة. */
import { acceptedBillingStart, type Row, type State } from "./domain";
import { cycleDueDate } from "./accounts";
import { boardingAmount, boardingTerms, stayDays } from "./boarding";
import { lastDayOf } from "./dates";
import { serviceRevenue } from "./services";
import { subscriptionsFromRequest } from "./service-commands";

/** أول رسوم الإيواء والخدمات الشهرية لو قُبل العرض اليوم: الخيل كما يسجّله request.accept (دخوله اليوم، وبداية الاحتساب من العرض)، والمبلغ لشهر البداية.
 *  `days`: أيام الاحتساب إن كانت أقل من الشهر، وإلا 0. الخدمات بالمرة ليست فيه: تُضاف بعد تنفيذها. */
export function boardingOfferFirst(r: Row, today: string) {
  const start = acceptedBillingStart(r.billingStartMonth, today), month = start.slice(0, 7);
  const horse = { id: "offer", status: r.requestType, entryDate: today, dueDate: start, boardingFee: r.boardingFee, billingPolicy: r.billingPolicy, paymentTiming: r.paymentTiming,
    services: subscriptionsFromRequest(r, today.slice(0, 7)) } as Row;
  const days = stayDays(horse, month), byDays = boardingTerms(horse, month).policy === "per_day" && days < Number(lastDayOf(month).slice(8));
  return { boarding: boardingAmount(horse, month), services: serviceRevenue(horse, month), month, days: byDays ? days : 0, date: cycleDueDate(horse, start) };
}
/** المبلغ أو الموعد الذي رآه صاحب الطلب يوم `shown` تغيّر اليوم؟ */
export const firstAmountChanged = (r: Row, shown: string, today: string) => {
  const figures = (day: string) => { const x = boardingOfferFirst(r, day); return [x.boarding, x.services, x.date].join(); };
  return shown !== today && figures(shown) !== figures(today);
};
export type ServiceChange = { serviceId: string; name: string; change: "stopped" | "days" };
/** أول خدمة في العرض تغيّرت في الدليل بعد كتابته: أُوقفت، أو لم تعد أيام الخيل من أيامها. */
export function changedService(s: Pick<State, "services">, list: Row[]): ServiceChange | undefined {
  for (const x of list) {
    const svc = (s.services || []).find((y) => y.id === x.serviceId), at = { serviceId: String(x.serviceId), name: String(x.name || svc?.name || "") };
    if (!svc || svc.active === false || svc.kind !== "horse" || svc.billing !== x.billing) return { ...at, change: "stopped" };
    if (x.billing === "per_use" && x.schedule && !(x.schedule.days as number[]).every((d) => svc.schedule?.days?.includes(d))) return { ...at, change: "days" };
  }
}
export const changedServiceText = (x: ServiceChange) => x.change === "stopped" ? `الخدمة «${x.name}» موقوفة. أزلها من العرض أو أعد تفعيلها أولًا` : `تغيّرت أيام الخدمة «${x.name}» في الدليل. اختر أيام هذا الخيل من جديد`;
