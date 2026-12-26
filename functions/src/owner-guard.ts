// إسطبلي (T-153، D-021 حكم 26 ديسمبر، 9): رقم نسخة ملكية الخيل. يزيد مع كل نقل (`ownershipVersion` على وثيقة الخيل)، فخيل رجع لمالكه نفسه رقمه مختلف. الشاشة تثبّته لحظة فتح النموذج وترسله،
// والخادم يقارنه داخل معاملة الحفظ: طلب جُهّز قبل البيع لا يضع مبلغًا على المشتري ولا يحذفه عنه، ولا يوصل إليه سببًا كُتب عن غيره.
// القائمة تصنّف كل أمر في operate-needs، ومعها docs/OWNER-COMMANDS.md، والاختبار (tests/owner-guard.test.ts) يطيح لو أُضيف أمر بلا تصنيف، أو موضع إرسال بلا رقم.
import type { Actor, Command, Row, State } from "./domain";
import { handoverCount } from "./owner-transfer";

export const OWNERSHIP_CHANGED = "انتقل الخيل إلى مالك آخر بعد فتح هذه الشاشة. راجع صاحب المبلغ قبل الحفظ.";
type Source = Pick<State, "horses" | "ownerPeriods">;
/** خيل انتقل قبل حفظ الرقم: بعدد نقلاته المحفوظة. */
export const ownershipVersion = (s: Pick<State, "ownerPeriods">, h: Row | undefined) => h ? Number(h.ownershipVersion ?? handoverCount(s, h)) : 0;
/** ما يُرسل مع الأمر (`ownership`): رقم كل خيل كما تعرضه الشاشة. */
export const ownershipOf = (s: Source, ids: readonly unknown[]): Record<string, number> =>
  Object.fromEntries((s.horses || []).filter((h) => ids.includes(h.id)).map((h) => [h.id, ownershipVersion(s, h)]));

type Ids = (s: State, c: Command) => unknown[];
/** version: رقم نسخة الملكية. form: بصمة نموذج الخيل، وفيها الرقم. closed: الطلب يُغلق عند النقل، فلا يُقبل ولو رجع الخيل لصاحبه. none: لا يغيّر مبلغًا على مالك بعينه. */
export type OwnerCheck = { check: "version" | "form" | "closed" | "none"; horses?: Ids; staffOnly?: boolean };
const row = (rows: Row[] | undefined, id: unknown) => (rows || []).find((x) => x.id === id);
const self: Ids = (_s, c) => [c.id];
const bookingHorse: Ids = (s, c) => { const b = row(s.bookings, c.id); return b?.who === "owner" ? [b.horseId] : []; };
const receiptHorse: Ids = (s, c) => [row(s.income, c.id)?.horseId];
/** قبول طلب الخدمة أو عرضها يضع سعرها على الخيل. والرفض لا يلمس مبلغًا، وقد يرفض من باع خيله. */
const requestHorse: Ids = (s, c) => c.data?.decision === "reject" ? [] : [row(s.registrationRequests, c.id)?.horseId];
/** مصروف على مالك الخيل، أو دفعه مباشرة (يظهر اسمه في سجل علاجه). */
const onOwner = (e: Record<string, any> | undefined) => !!e && e.frequency === "once" && (e.paidBy === "owner_direct" || (e.chargedTo ? e.chargedTo === "owner" : !!e.horseIds?.length));
const expenseHorses: Ids = (s, c) => {
  const d = (c.data ?? {}) as Row, old = c.id ? row(s.expenses, c.id) : undefined;
  return [...(onOwner(old) ? old!.horseIds || [] : []), ...(c.action === "expense.save" && onOwner(d) && Array.isArray(d.horseIds) ? d.horseIds : [])];
};
const version = (horses: Ids, more: Partial<OwnerCheck> = {}): OwnerCheck => ({ check: "version", horses, ...more }), closed: OwnerCheck = { check: "closed" }, none: OwnerCheck = { check: "none" };
export const OWNER_COMMANDS: Record<string, OwnerCheck> = {
  "expense.save": version(expenseHorses), "expense.delete": version(expenseHorses),
  "service.record": version((_s, c) => [c.data?.horseId]), "service.record.cancel": version(self), "service.performance": version(self),
  "service.add.review": version(requestHorse), "service.add.respond": version(requestHorse),
  "booking.create": version((_s, c) => [c.data?.horseId]), "booking.attendance": version(bookingHorse), "booking.fee.waive": version(bookingHorse),
  // صاحب الحجز ووكيله: الخادم يتحقق أن الحجز له الآن (ownsBooking)، وجهازه قد لا يصله خيل باعه وبقي حجزه باسمه («يبقى»).
  "booking.cancel": version(bookingHorse, { staffOnly: true }),
  "income.pay": version(self), "income.correct": version(receiptHorse), "income.void": version(receiptHorse),
  "horse.services.save": version(self), "horse.service.pause": version(self), "horse.service.resume": version(self), "horse.checkout": version(self), "horse.restore": version(self),
  "horse.save": { check: "form" },
  "booking.review": closed, "timing.change.review": closed,
  "booking.move": none, "service.add.request": none, "timing.change.request": none, "timing.change.cancel": none,
  "request.accept": none, "request.create": none, "request.review": none, "request.withdraw": none, "horse.photo": none, "owner.save": none, "profile.save": none, "settings.save": none,
  "service.save": none, "stable.setup": none, "finance.setup": none, "finance.rollover": none, "finance.snapshot": none, "finance.reopen": none, "finance.reclose": none, "income.collect": none,
  "expense.pay": none, "expense.payment.void": none, "expense.start": none, "expense.salary.settle-history": none, "visitor.payment": none, "visitor.payment.void": none,
  "meal.save": none, "meal.delete": none, "stock.move": none, "stock.purchase": none, "stock.purchase.correct": none, "stock.reconcile": none, "stock.value": none, "feeding.skip": none,
};
/** أمر على خيل انتقل بعد فتح شاشته: سبب الرفض، أو "". رقم لم يصل كأنه صفر: خيل انتقل يُرفض. مصروف على عدة خيل يُرفض كله. */
export function ownershipProblem(s: State, a: Pick<Actor, "role">, c: Command): string {
  const rule = OWNER_COMMANDS[c.action];
  if (rule?.check !== "version" || (rule.staffOnly && a.role !== "admin" && a.role !== "employee")) return "";
  const seen = (c.data?.ownership ?? {}) as Record<string, unknown>;
  return rule.horses!(s, c).some((id) => { const h = row(s.horses, id); return h && ownershipVersion(s, h) !== Number(seen[h.id] ?? 0); }) ? OWNERSHIP_CHANGED : "";
}
