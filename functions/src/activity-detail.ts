import type { Command, Row, State } from "./domain";

/**
 * إسطبلي (D-127): تفاصيل سطر «سجل العمليات»: الخيل (أو الزائر)، والخدمة، والمبلغ.
 * السجل يقرؤه الموظف كله، ومالك الخيل ووكيله عملياته هو؛ فالمبلغ لما يخص صاحب العملية وحده (دفعاته وخدماته ورسومه). المصروفات والرواتب والمشتريات
 * والتقارير بلا مبلغ (D-015 وD-032)، ومصروف على خيل يُذكر بلا خيله كذلك.
 */
export type ActivityDetail = { horseName?: string; personName?: string; serviceName?: string; amount?: number; ownerTransferred?: boolean };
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
    const amount = c.action === "booking.create" ? b.price : c.action === "booking.fee.waive" ? b.feeWaiver?.amount
      : ["booking.attendance", "booking.cancel"].includes(c.action) && Number(b.fee) > 0 ? b.fee : undefined;
    return detail(b.who === "owner" ? b.horseName : "", b.serviceName, Number(amount) > 0 ? amount : undefined, b.who === "visitor" ? b.visitorName : "");
  }
  if (group === "visitor") {
    const account = row(after.visitorAccounts, id), payment = row(account?.payments, c.action === "visitor.payment" ? c.requestId : d.paymentId);
    return detail("", "", payment?.amount, account?.displayName);
  }
  if (group === "request" || group === "timing" || c.action.startsWith("service.add.")) {
    const r = row(after.registrationRequests, c.action === "service.add.request" ? c.requestId : c.action === "timing.change.request" ? c.requestId : id);
    return r ? detail(r.horseName, r.serviceName, c.action.startsWith("service.add.") ? r.agreedPrice ?? r.offeredPrice ?? r.requestedPrice : undefined) : {};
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
  if (c.action === "feeding.skip") return detail(horseOf(d.horseId || id));
  return {};
}
