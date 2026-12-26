import type { Command, Row, State } from "./domain";
import { cashCategory } from "./finance";

/**
 * إسطبلي (D-127): تفاصيل سطر «سجل العمليات»: الخيل (أو الزائر)، والخدمة، والمبلغ.
 * السجل يقرؤه الموظف كله، ومالك الخيل ووكيله عملياته هو؛ فالمبلغ لما يخص صاحب العملية وحده (دفعاته وخدماته ورسومه). المصروفات والرواتب والمشتريات
 * والتقارير بلا مبلغ (D-015 وD-032)، ومصروف على خيل يُذكر بلا خيله كذلك.
 */
export type ActivityDetail = { horseName?: string; personName?: string; serviceName?: string; amount?: number; ownerTransferred?: boolean;
  /** إسطبلي (العطل 48): نتيجة المراجعة أو الرد: قبول، أو رفض، أو عرض أُرسل، أو لم يحضر. */
  outcome?: "accepted" | "declined" | "offered" | "revised" | "cancelled" | "absent";
  /** إسطبلي (D-131): صنف الوجبة المتخطاة وموعدها. */
  itemName?: string; day?: string };
const REVIEWS = ["booking.review", "request.review", "request.accept", "service.add.review", "service.add.respond", "timing.change.review", "booking.attendance"];
const OUTCOME: Record<string, ActivityDetail["outcome"]> = { confirmed: "accepted", approved: "accepted", rejected: "declined", awaiting_owner_approval: "offered", no_show: "absent" };
const outcomeOf = (action: string, status: unknown): ActivityDetail => {
  const outcome = REVIEWS.includes(action) ? OUTCOME[String(status)] : undefined;
  return outcome ? { outcome } : {};
};
const row = (rows: Row[] | undefined, id: unknown) => (id ? (rows || []).find((x) => x.id === id) : undefined);
export function activityDetail(before: State, after: State, c: Command): ActivityDetail {
  const d = (c.data ?? {}) as Row, id = c.id || c.requestId, [group] = c.action.split(".");
  const horseOf = (horseId: unknown) => row(after.horses, horseId)?.name || row(before.horses, horseId)?.name;
  const detail = (horse?: unknown, service?: unknown, amount?: unknown, person?: unknown): ActivityDetail => ({
    ...(horse ? { horseName: String(horse) } : {}), ...(person ? { personName: String(person) } : {}), ...(service ? { serviceName: String(service) } : {}),
    ...(amount !== undefined && Number.isFinite(Number(amount)) ? { amount: Number(amount) } : {}),
  });
  if (group === "income") {
    const receipt = row(after.income, c.action === "income.void" ? id : c.requestId);
    return receipt ? detail(horseOf(receipt.horseId) || receipt.horseName, undefined, receipt.amount) : {};
  }
  if (group === "booking") {
    const b = row(after.bookings, id);
    if (!b) return {};
    if (c.action === "booking.fee.waive" && row(before.bookings, id)?.status === "attended")
      return { ...detail(b.who === "owner" ? b.horseName : "", b.serviceName, Number(b.attendanceUndone?.amount) > 0 ? b.attendanceUndone.amount : undefined, b.who === "visitor" ? b.visitorName : ""), outcome: "cancelled" };
    // مبلغ الحضور من بند الجلسة نفسه (D-127)؛ كان سطر «حضر» بلا مبلغ وهو على صاحبه.
    const session = b.who === "owner" ? ((row(after.horses, b.horseId)?.serviceCharges || []) as Row[]).find((x) => x.bookingId === b.id && !x.cancelled)?.amount : b.price;
    const amount = c.action === "booking.create" ? b.price : c.action === "booking.attendance" && b.status === "attended" ? session : c.action === "booking.fee.waive" ? b.feeWaiver?.amount
      : ["booking.attendance", "booking.cancel"].includes(c.action) && Number(b.fee) > 0 ? b.fee : undefined;
    return { ...detail(b.who === "owner" ? b.horseName : "", b.serviceName, Number(amount) > 0 ? amount : undefined, b.who === "visitor" ? b.visitorName : ""), ...outcomeOf(c.action, b.status) };
  }
  if (group === "visitor") {
    const account = row(after.visitorAccounts, id), payment = row(account?.payments, c.action === "visitor.payment" ? c.requestId : d.paymentId);
    return detail("", "", payment?.amount, account?.displayName);
  }
  if (group === "request" || group === "timing" || c.action.startsWith("service.add.")) {
    const r = row(after.registrationRequests, c.action === "service.add.request" ? c.requestId : c.action === "timing.change.request" ? c.requestId : id);
    return r ? { ...detail(r.horseName, r.serviceName, c.action.startsWith("service.add.") ? r.agreedPrice ?? r.offeredPrice ?? r.requestedPrice : undefined), ...outcomeOf(c.action, r.status), ...(c.action === "request.review" && row(before.registrationRequests, id)?.status === r.status ? { outcome: "revised" as const } : {}) } : {};
  }
  if (["service.record", "service.record.cancel", "service.performance"].includes(c.action)) {
    const h = row(after.horses, c.action === "service.record" ? d.horseId : id);
    const charge = row(h?.serviceCharges, c.action === "service.record" ? c.requestId : d.chargeId);
    return detail(h?.name, charge?.name, charge && !charge.cancelled ? charge.amount : c.action === "service.record.cancel" ? charge?.amount : undefined);
  }
  if (c.action.startsWith("horse.")) {
    const h = row(after.horses, id), subscription = row(((h?.services || []) as Row[]).map((x) => ({ ...x, id: x.serviceId })), d.serviceId);
    // نقل الملكية بلا اسم أي مالك: السجل يقرؤه المالك الجديد (D-122).
    const old = c.action === "horse.save" ? row(before.horses, id) : undefined;
    return { ...detail(h?.name, subscription?.name), ...(old?.ownerId && h?.ownerId && String(old.ownerId) !== String(h.ownerId) ? { ownerTransferred: true } : {}) };
  }
  // إسطبلي (العطل 48): الخدمة باسمها. السعر ليس عملية على أحد، فلا يُذكر.
  if (c.action === "service.save") return detail("", row(after.services, id)?.name);
  // إسطبلي (D-132): مصروف أُلغي بعد إلغاء سداده يُذكر باسمه بلا مبلغ؛ والراتب بلا اسمه (الموظف يقرأ السجل، P-047).
  if (c.action === "expense.delete") {
    const e = row(before.expenses, id), paid = (before.expensePayments || []).some((p) => p.expenseId === id);
    return e && paid ? { outcome: "cancelled", ...(cashCategory(e) === "salary" ? {} : { itemName: String(e.name) }) } : {};
  }
  if (c.action === "feeding.skip") {
    const item = row(after.mealTypes, d.mealTypeId)?.name;
    return { ...detail(horseOf(d.horseId || id)), ...(item ? { itemName: String(item) } : {}), ...(d.date ? { day: String(d.date).slice(0, 10) } : {}) };
  }
  // إسطبلي (B-29): الصنف والمالك باسمهما في السجل. الشراء بلا مبلغ (D-127): الموظف يقرأ السجل.
  if (group === "meal" || group === "stock") {
    const itemId = c.action === "stock.purchase.correct" ? row(after.inventoryTransactions, id)?.mealTypeId : id;
    const item = row(after.mealTypes, itemId) || row(before.mealTypes, itemId) || (c.action === "meal.save" ? (after.mealTypes || []).find((m) => m.name === String(d.name || "").trim()) : undefined);
    return item ? { itemName: String(item.name) } : {};
  }
  if (c.action === "owner.save") return detail("", "", undefined, row(after.owners, id)?.displayName);
  return {};
}
