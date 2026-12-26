// إسطبلي (D-021، قرار أمجد ٢١ ديسمبر، T-091 وT-036): نقل ملكية الخيل لمالك جديد داخل نفس الإسطبل.
// لما يتغيّر المالك وعلى الخيل مبلغ أو حجز برسوم، مالك الإسطبل أو نائبه يختار:
//   «move»: المبلغ ينتقل للمالك الجديد (والحجوزات الجاية اللي عليها فلوس معه).
//   «keep»: المبلغ يبقى على المالك القديم، والجديد يبدأ معه من صفر من يوم النقل (والحجوزات الجاية تبقى باسم القديم).
// ما فيه خدمة نقل فلوس بين الملاك: مالك الإسطبل يصفّي مع المالك، والتطبيق يسجّل اختياره بس.
// التنفيذ: فترة للمالك القديم في مجموعة `ownerPeriods` (وثيقة بمعرّف الخيل) فيها حصته من كل بند وقت النقل، وكشف كل مالك يقرأ حصته (horseAccount).
import { heldSessionIds } from "./service-times";
import { chargeBookingId, chargeName, ALL_OWNERS, horseAccount, itemMatcher, ownerPeriodsOf, priorOwnerShares, wholeItemId, wholeItems, type AccountItem } from "./accounts";
import { accountingView } from "./accounting-boundary";
import { billingStartDay, boardingTerms, stayDays } from "./boarding";
import { amountText } from "./amount-text";
import { businessDay, happenedOn, daysIn as daysInMonth } from "./dates";
import type { Row, State } from "./domain";
import { money, statementHorizon } from "./domain";
import { bookingMovesWithHorse, bookingOnHorseAccount, isPrivateHorse, monthlyServiceCharge, recordedCharges } from "./services";

export type OwnerTransferChoice = "move" | "keep";
export const OWNER_TRANSFER_CHOICES: OwnerTransferChoice[] = ["move", "keep"];
/** نوع سجل النشاط اللي يشوف منه المالك القديم كشف خيله المنتقل (بنوده هو بس، بدون أي بيانات للمالك الجديد). */
export const TRANSFERRED_ACCOUNT = "horse.transfer.account";
export const OWNER_TRANSFER_REQUIRED = "على الخيل مبلغ أو حجز برسوم: اختر هل المبلغ ينتقل للمالك الجديد أو يبقى على المالك الحالي.";
export const OWNER_TRANSFER_ADMIN = "نقل ملكية خيل عليه مبلغ أو حجز برسوم لمالك الإسطبل أو نائبه.";
export const OWNER_TRANSFER_INVALID = "اختيار نقل الملكية غير صحيح.";
export const PREVIOUS_OWNER_UNKNOWN = "هذا المالك ليس مالكًا سابقًا لهذا الخيل.";
/** إسطبلي (D-131): أكبر دفعة تُقبل من المالك السابق: ما بقي عليه من الخيل المنتقل، والتصحيح لا يزيد على مبلغ الدفعة الأصلية إن كانت أكبر. الخادم ونموذج الدفعة. */
export const previousOwnerPaymentLimit = (outstanding: number, original?: Row) => Math.max(outstanding, Number(original?.amount || 0));
export const previousOwnerOverpaid = (limit: number) => `المبلغ يتجاوز متبقي المالك السابق من هذا الخيل (${amountText(limit)} ر.س)`;

/** إسطبلي (G-10، قرار أمجد ٢١ ديسمبر): مصروف بتاريخ قبل نقل الملكية يُدخل بعده: «يبقى الخيار للموظف او مالك الاسطبل يختار يحطها على مين».
 *  «previous»: المالك الذي كان الخيل باسمه يوم المصروف. «current»: مالكه الحالي (وهو ما يحدث بلا اختيار). */
export const EXPENSE_OWNER_CHOICES = ["previous", "current"];
export const EXPENSE_OWNER_INVALID = "اختيار المالك الذي يتحمل المصروف غير صحيح.";
export const EXPENSE_OWNER_NO_PREVIOUS = "لا يوجد مالك سابق لهذا الخيل في تاريخ المصروف.";
/** إسطبلي (G-10، مراجعة): مصروف كان مسجلًا وقت نقل الملكية وله حصة نقل محفوظة: لا يُختار عليه مالك، فلا تضيع حصة النقل ولا تنتقل. */
export const EXPENSE_OWNER_TRANSFER_FIXED = "حُدّد من يتحمل هذا المصروف عند نقل ملكية الخيل، ولا يمكن تغيير المالك الذي يتحمله.";

/** تاريخه قبل نقل الملكية ولم يصل اختيار (نُقل الخيل والنموذج مفتوح): يُطلب، ولا يُحمَّل المالك الحالي مبلغ من سبقه. */
export const OWNER_CHOICE_NEEDED = "كان الخيل باسم مالك آخر في هذا التاريخ؛ اختر المالك الذي يتحمل المبلغ ثم احفظ.";

const cents = (n: unknown) => Math.round(Number(n || 0) * 100);
const shiftDay = (day: string, n: number) => new Date(Date.parse(day + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const dayBefore = (day: string) => shiftDay(day, -1), dayAfter = (day: string) => shiftDay(day, 1);
/** إسطبلي (D-148، أحكام المراجعة، 2): `owners` في وثيقة `ownerPeriods`: كل من كان الخيل باسمه قبل مالكه الحالي ويوما بدايته ونهايته (شاملين)، ولو نُقل بلا مبلغ. منفصلة عن
 *  الفترات المالية (`periods`)، فلا يظهر بسببها «مالك سابق» بلا مبلغ. بلا بداية: من أول يوم للخيل. */
const ownersOf = (s: Pick<State, "ownerPeriods">, h: Row) => ((s.ownerPeriods || []).find((x) => x.id === h.id)?.owners || []) as Row[];
/** فترة الملكية التي وقع فيها يوم `day` قبل المالك الحالي (وقد تكون له هو من ملك سابق)، أو undefined. وثيقة أقدم بلا `owners`: من فتراتها المالية. */
export const ownershipOn = (s: Pick<State, "ownerPeriods">, h: Row, day: string): Row | undefined => !day ? undefined
  : ownersOf(s, h).find((o) => String(o.from || "") <= day && day <= String(o.to)) || ownerPeriodsOf(s, h).find((p) => day < String(p.from || ""));
/** كل نقل ملكية محفوظ للخيل، الأقدم أولًا: من سُلّم منه (`ownerId`)، ويوم النقل، ووقته بالثانية. وثيقة فيها نقل أقدم من حفظ `owners`: من فتراتها المالية. */
function handovers(s: Pick<State, "ownerPeriods">, h: Row) {
  const owners = ownersOf(s, h), first = String(owners[0]?.from || "");
  const older = (ownerPeriodsOf(s, h) as Row[]).filter((p) => !owners.length || (first && String(p.from || "") <= first));
  return [...older.map((p) => ({ ownerId: String(p.ownerId ?? ""), day: String(p.from || ""), at: Date.parse(String(p.at)) })),
    ...owners.map((o) => ({ ownerId: String(o.ownerId ?? ""), day: dayAfter(String(o.to)), at: Date.parse(String(o.at)) }))];
}
export const ownershipKnown = (s: Pick<State, "ownerPeriods">, h: Row) => handovers(s, h).length > 0;
/** إسطبلي (T-153): سجل المالك الذي كان الخيل باسمه لحظة التسجيل `at` (بالثانية، فيوم النقل نفسه ينقسم)، أو null إن لم يثبت. خيل بلا نقل محفوظ: مالكه الحالي. */
export function holderAt(s: Pick<State, "ownerPeriods">, h: Row, at: unknown): string | null {
  const rows = handovers(s, h), t = Date.parse(String(at || ""));
  if (!rows.length) return String(h.ownerId ?? "");
  if (!t || rows.some((x) => !x.at)) return null;
  return rows.sort((a, b) => a.at - b.at).find((x) => t < x.at)?.ownerId ?? String(h.ownerId ?? "");
}
/** هل يخص المالك `who` ما وقع يوم `day` وسُجّل وقت `at`؟ سُجّل في يومه أو قبله: لمن كان الخيل باسمه وقت التسجيل. سُجّل بعد يومه (منسي): لمالك ذلك اليوم.
 *  وبلا وقت تسجيل: بيومه، ويوم النقل نفسه لا يثبت لأحد فليس له. */
export function belongsToOwner(s: Pick<State, "ownerPeriods">, h: Row, day: string, at: unknown, who = String(h.ownerId ?? "")) {
  const mine = String(h.ownerId ?? ""), dayOwner = ownershipOn(s, h, day), ofDay = String(dayOwner ? dayOwner.ownerId ?? "" : mine), recorder = holderAt(s, h, at);
  if (recorder === null) return ofDay === who && !handovers(s, h).some((x) => x.day === day);
  return (businessDay(at) > day ? ofDay : recorder) === who;
}
/** إسطبلي (T-153، P-008): اسم مصروف سُجّل والخيل باسم غير `who` ثم صار مبلغه عليه: الاسم يكتبه الإسطبل وقد يذكر مالكًا آخر، فلا يُكتب في سند `who` ولا كشفه ولا نسخة خيله.
 *  المبلغ والتاريخ كما هما، والإدارة ترى الاسم الأصلي من وثيقة المصروف (`expenseId`). والمنسي (سُجّل بعد يومه) لا يكفي أن يكون الخيل لـ`who` في ذلك اليوم: سُجّل والخيل له، أو
 *  اختير تحميله على مالك يومه (`billedOwner`، D-121). كان مصروف حُمّل على المالك الأوسط يظهر باسمه للأول بعد رجوع الخيل. */
export const EXPENSE_BEFORE_TRANSFER = "مصروف على الخيل قبل انتقاله إليك";
export const expenseNameFor = (s: Pick<State, "ownerPeriods">, h: Row, x: Row, who: string): string =>
  belongsToOwner(s, h, happenedOn(x), x.createdAt, who) && (x.billedOwner === "previous" || [who, null].includes(holderAt(s, h, x.createdAt))) ? String(x.name || "") : EXPENSE_BEFORE_TRANSFER;
export const ownerItemName = (s: Pick<State, "ownerPeriods">, h: Row, x: AccountItem, who: string) => x.kind === "expense" ? expenseNameFor(s, h, x as Row, who) : x.name;
/** المالك السابق الذي كان الخيل باسمه يوم `day`، أو null إن كان يومها باسم مالكه الحالي (أو ملك الإسطبل، أو بلا نقل ملكية بعده). */
export function ownerOnDate(s: Pick<State, "ownerPeriods">, h: Row, day: string) {
  const p = ownershipOn(s, h, day);
  return p?.ownerId && String(p.ownerId) !== String(h.ownerId ?? "") ? { id: String(p.ownerId), name: String(p.ownerName || "") } : null;
}
/** يحفظ من كان الخيل باسمه حتى أمس. يُنادى قبل إضافة الفترة المالية للنقل نفسه. */
export function recordHandover(s: State, h: Row, old: Row, day: string, now: string) {
  const row = periodsRow(s, h), last = (row.owners || []).at(-1);
  const from = last ? dayAfter(String(last.to)) : String((row.periods as Row[]).at(-1)?.from || "");
  Object.assign(row, { owners: [...(row.owners || []), { ownerId: String(old.ownerId ?? ""), ownerName: String(old.ownerName || ""), from, to: dayBefore(day), at: now }], updatedAt: now });
}
/** هل للمصروف حصة محفوظة من نقل ملكية (بند في فترة مالك سابق غير معلَّم `assigned`)؟ */
export function expenseHasTransferShare(s: Pick<State, "ownerPeriods" | "horses">, expenseId: string) {
  const key = "expense_" + expenseId;
  return (s.horses || []).some((h) => ownerPeriodsOf(s, h).some((p) => ((p.items || []) as Row[]).some((x) => x.id === key && !x.assigned)));
}
/** وثيقة فترات الخيل. وثيقة قديمة: الفترات على الخيل؛ تُنقل للمجموعة مع هذا التعديل. */
export function periodsRow(s: State, h: Row): Row {
  const saved = (s.ownerPeriods || []).find((x) => x.id === h.id);
  if (saved) return saved;
  const row: Row = { id: h.id, periods: structuredClone(ownerPeriodsOf(s, h)) };
  s.ownerPeriods = [...(s.ownerPeriods || []), row];
  delete h.ownerPeriods;
  return row;
}
/** الفترة المالية لمن كان الخيل باسمه يوم `day`. نُقل بلا مبلغ فلا فترة له: تُفتح بموضعها ليُحفظ فيها المبلغ المنسي، بلا أثر على مواعيد غيره (`move`). */
function periodOn(row: Row, h: Row, day: string): Row {
  const o = ownershipOn({ ownerPeriods: [row] } as Pick<State, "ownerPeriods">, h, day)!, periods = row.periods as Row[];
  if (!("to" in o)) return o;
  const from = dayAfter(String(o.to)), saved = periods.find((p) => String(p.ownerId) === String(o.ownerId) && String(p.from) === from);
  if (saved) return saved;
  const opened: Row = { ownerId: o.ownerId, ownerName: o.ownerName, until: o.to, from, choice: "move", items: [], bookingIds: [], at: o.at } as unknown as Row, next = periods.findIndex((p) => String(p.from) >= from);
  periods.splice(next < 0 ? periods.length : next, 0, opened);
  return opened;
}
/** يضع حصة كل خيل من مصروف «على المالك» على مالكه السابق (choice = previous) أو يعيدها لمالكه الحالي، ويحدّث ملخص وثيقة الخيل.
 *  البند المضاف معلَّم (`assigned`) فيُزال ويُعاد عند تعديل المصروف أو حذفه، ولا يمس حصص النقل نفسها. */
export function assignExpenseOwner(s: State, expense: Row, choice: string, now: string) {
  const key = "expense_" + expense.id;
  const touched = new Set<string>();
  for (const row of s.ownerPeriods || [])
    for (const p of (row.periods || []) as Row[])
      if ((p.items || []).some((x: Row) => x.assigned && x.id === key)) {
        p.items = (p.items as Row[]).filter((x) => !(x.assigned && x.id === key));
        touched.add(row.id);
      }
  if (choice === "previous" && expense.chargedTo === "owner")
    for (const horseId of (expense.horseIds || []) as string[]) {
      const h = s.horses.find((x) => x.id === horseId);
      const amount = cents(expense.allocations?.[horseId]);
      const previous = h && ownerOnDate(s, h, happenedOn(expense));
      if (!h || !previous || !(amount > 0)) continue;
      const row = periodsRow(s, h), period = periodOn(row, h, happenedOn(expense));
      period.items = [...(period.items || []).filter((x: Row) => x.id !== key), { id: key, kind: "expense", dueDate: String(expense.incurredAt), name: chargeName(expense), ...(expense.originalDate ? { originalDate: expense.originalDate } : {}),
        amount: amount / 100, expenseId: expense.id, assigned: true }];
      touched.add(horseId);
    }
  for (const horseId of touched) {
    const row = s.ownerPeriods.find((x) => x.id === horseId)!, h = s.horses.find((x) => x.id === horseId);
    row.updatedAt = now;
    if (!h) continue;
    const prior = priorOwnerShares(row.periods as Row[], String(h.ownerId ?? ""));
    if (JSON.stringify(prior || null) === JSON.stringify(h.priorOwnerShares || null)) continue;
    if (prior) h.priorOwnerShares = prior; else delete h.priorOwnerShares;
    h.updatedAt = now;
  }
}
/** إسطبلي (T-109، D-121): خدمة سُجّلت بيد بتاريخ كان الخيل فيه على مالك سابق، وفيمن يتحملها الاختيار نفسه الذي في المصروف. `previous`: تبقى على كشف المالك السابق
 *  (معرّفها مع ما بقي باسمه في فترته)، ويحسبها الحالي خارج كشفه من ملخص وثيقة خيله. */
export const SERVICE_OWNER_NO_PREVIOUS = "لا يوجد مالك سابق لهذا الخيل في هذا التاريخ.";
export function assignServiceOwner(s: State, h: Row, chargeId: string, day: string, now: string) {
  const previous = ownerOnDate(s, h, day);
  if (!previous) return "";
  const row = periodsRow(s, h), period = periodOn(row, h, day);
  period.bookingIds = [...(period.bookingIds || []), chargeId];
  row.updatedAt = now;
  const prior = priorOwnerShares(row.periods as Row[], String(h.ownerId ?? ""));
  if (prior) h.priorOwnerShares = prior;
  return previous.id;
}
/** إسطبلي (T-091، خصوصية، مراجعة): وثيقة خيل قديمة ما زالت تحمل `ownerPeriods` (اسم المالك السابق ومعرّفه وحصصه، ويقرؤها مالكه الحالي)
 *  تُنقل لمجموعة `ownerPeriods` مع أول أمر يقرأ الخيل، ويبقى على الخيل الملخص بلا أسماء. كان النقل عند نقل الملكية التالي فقط. */
export function migrateOwnerPeriods(s: State) {
  for (const h of s.horses) {
    if (!Array.isArray(h.ownerPeriods)) {
      // إسطبلي (D-129): خيل انتقل قبل القرار: يُكتب على وثيقته يوم استلام مالكه الحالي، فيرى الموعد الذي تراه الإدارة.
      const saved = (s.ownerPeriods || []).find((x) => x.id === h.id), now = saved && priorOwnerShares((saved.periods || []) as Row[], String(h.ownerId ?? ""));
      if (now && ((now.dueFrom || "") !== (h.priorOwnerShares?.dueFrom || "") || now.items.length !== (h.priorOwnerShares?.items || []).length || now.own?.some((x, i) => x.start !== h.priorOwnerShares?.own?.[i]?.start))) h.priorOwnerShares = now;
      continue;
    }
    const periods = ownerPeriodsOf(s, h);
    if (periods.length && !(s.ownerPeriods || []).some((x) => x.id === h.id)) s.ownerPeriods = [...(s.ownerPeriods || []), { id: h.id, periods }];
    delete h.ownerPeriods;
    const prior = priorOwnerShares(periods, String(h.ownerId ?? ""));
    if (prior) h.priorOwnerShares = prior; else delete h.priorOwnerShares;
  }
}

/** حجوزات الخيل اللي أموالها على كشفه أو بتصير عليه (bookingOnHorseAccount)، والمعلّق برسوم لحساب السؤال. */
export const transferBookings = (s: Pick<State, "bookings">, horseId: string) =>
  ((s.bookings || []) as Row[]).filter((b) => b.horseId === horseId && b.who === "owner" && bookingOnHorseAccount(b));
/** إسطبلي (T-091، مراجعة): حجوزات بقيت باسم مالك أسبق من المالك المنقول منه («keep» في نقل سابق، bookingIds في فترته). لا تتبع نقلًا
 *  لاحقًا: تبقى باسم صاحبها ورسومها على كشفه، ولا تُعدّ في سؤال النقل. كان: النقل التالي يضمّها لفترة المالك الأوسط أو ينقلها للجديد. */
export const bookingsKeptByPrevious = (s: Pick<State, "ownerPeriods">, old: Row) =>
  new Set(ownerPeriodsOf(s, old).filter((p) => String(p.ownerId) !== String(old.ownerId ?? "")).flatMap((p) => ((p.bookingIds || []) as unknown[]).map(String)));
/** إسطبلي (T-153): فترات الخيل بعد نقله من `old`. خيل رجع لمالك سابق ثم «ينتقل»: حجز بقي باسمه من نقله الأول ولم يُسجَّل حضوره، أو سُجّلت رسومه
 *  بعد رجوع الخيل إليه، يتبع اختيار اليوم (D-118، وD-021 حكم 26 ديسمبر، 1 و2)، فلا تربطه الفترة القديمة برسومه. `movedBookingIds` أثره للإدارة. كان الحجز ينتقل إلى المالك الثالث ورسومه تقع على الأول. */
export function periodsAfter(s: Pick<State, "bookings" | "ownerPeriods">, old: Row, choice: OwnerTransferChoice, period: Row | null): Row[] {
  const mine = (p: Row) => String(p.ownerId) === String(old.ownerId ?? ""), periods = ownerPeriodsOf(s, old), others = bookingsKeptByPrevious(s, old);
  const since = handovers(s, old).at(-1)?.at || 0, recent = new Set(((old.serviceCharges || []) as Row[]).filter((c) => !c.cancelled && Date.parse(String(c.createdAt)) >= since).map(chargeBookingId));
  const moving = new Set(choice === "move" ? transferBookings(s, old.id).filter((b) => b.status === "confirmed" || recent.has(String(b.id))).map((b) => String(b.id)).filter((id) => !others.has(id)) : []);
  return [...periods.map((p) => {
    const ids = ((p.bookingIds || []) as unknown[]).map(String), gone = mine(p) ? ids.filter((id) => moving.has(id)) : [];
    return gone.length ? { ...p, bookingIds: ids.filter((id) => !moving.has(id)), movedBookingIds: [...(p.movedBookingIds || []), ...gone] } : p;
  }), ...(period ? [period] : [])];
}
/** الحجوزات المؤكدة اللي عليها فلوس (ما انسجل حضورها). الجاي منها (bookingMovesWithHorse) يتبع الاختيار وينعد في السؤال والتنبيه، واللي بدأ موعده يبقى باسم صاحبه ورسومه تتبع الاختيار (D-021).
 *  إسطبلي (T-091، مراجعة): المعلّق ما ينعد: ينلغى وقت النقل في الخيارين (pendingTransferRequests)، فما «ينتقل» ولا «يبقى». */
const openFeeBookings = (s: Pick<State, "bookings">, horseId: string) =>
  ((s.bookings || []) as Row[]).filter((b) => b.horseId === horseId && b.who === "owner" && b.status === "confirmed" && cents(b.price) > 0);
/** إسطبلي (T-153، D-021): حجز قادم انتقل مع الخيل: وثيقته للمالك الجديد بحقول محددة وسجل يبدأ من النقل، فلا يصله من حجز قبله ولا حسابه ولا مواعيده السابقة.
 *  الوثيقة كما كانت تُحفظ في فترات الملاك (للإدارة والموظف). */
export function bookingForNewOwner(s: State, h: Row, b: Row, now: string): Row {
  const row = periodsRow(s, h);
  row.bookings = [...(row.bookings || []), structuredClone(b)];
  const kept = Object.fromEntries(["id", "serviceId", "serviceName", "who", "horseId", "horseName", "date", "time", "duration", "price", "policy", "status"].filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));
  return { ...kept, ownerId: h.ownerId, ownerName: h.ownerName || "", charged: 0, createdByStaff: true, createdAt: now, updatedAt: now, ownerChangedAt: now, history: [{ status: b.status, at: now }] } as unknown as Row;
}
/** إسطبلي (T-153، P-031): سبب إلغاء مبلغ حجز على خيل انتقل، من فترات الملاك (للإدارة والموظف وحدهم؛ مالك الخيل لا تصله، فلا يراه). `at` وقت الإلغاء. */
export const waiverReason = (s: Pick<State, "ownerPeriods">, horseId: unknown, bookingId: unknown, at: unknown) =>
  String((((s.ownerPeriods || []).find((x) => x.id === horseId)?.waivers || []) as Row[]).find((x) => x.bookingId === bookingId && x.at === at)?.reason || "");
/** طلبات الحجز المعلّقة باسم المالك المنقول منه: تُلغى عند النقل بلا رسوم ويُبلَّغ بها (cancelPendingOnTransfer). للتنبيه في نموذج الخيل. */
export const pendingTransferRequests = (s: Pick<State, "bookings">, old: Row) =>
  ((s.bookings || []) as Row[]).filter((b) => b.horseId === old.id && b.who === "owner" && b.status === "pending" && String(b.ownerId ?? "") === String(old.ownerId ?? ""));

/** الخيل كأنه خرج يوم النقل: إقامته قبل يوم النقل وحدها (يوم النقل للمالك الجديد، مثل يوم الخروج D-106). */
function stayBefore(h: Row, day: string): Row {
  const cut = (exit: unknown) => { const e = businessDay(exit); return e && e < day ? e : day; };
  return h.stayPeriods?.length
    ? { ...h, stayPeriods: (h.stayPeriods as Row[]).map((p) => ({ ...p, exitDate: cut(p.exitDate) })) }
    : { ...h, exitDate: cut(h.exitDate) };
}
const daysBefore = (h: Row, month: string, day: string) => stayDays(stayBefore(h, day), month);

/** حصة المالك القديم من بند في «keep»: كل اللي قبل يوم النقل. شهر النقل: بالأيام لو الإيواء بالأيام (ومعه الخدمة الشهرية، D-126)، وكامل لو الشهر كامل
 *  (ما يتكرر الشهر على الاثنين؛ الجديد يبدأ من الشهر اللي بعده)، وصفر لو النقل أول يوم في الشهر. */
function keepShare(h: Row, item: AccountItem, day: string, chargeDates: Map<string, string>, undatedFrom: string) {
  const month = day.slice(0, 7), firstDay = month + "-01";
  if (item.kind === "opening") return cents(item.amount);
  const monthly = (m: string, perDay: boolean) => {
    if (m < month) return cents(item.amount);
    if (m > month || day === firstDay) return 0;
    if (!perDay) return cents(item.amount);
    const all = stayDays(h, m);
    if (!all) return 0;
    const rate = Number(item.baseFee ?? 0);
    const part = rate ? Math.round((rate * daysBefore(h, m, day) * 100) / daysInMonth(m)) : Math.round(cents(item.amount) * daysBefore(h, m, day) / all);
    return Math.min(cents(item.amount), part);
  };
  if (item.kind === "boarding") return monthly(String(item.cycleKey || item.dueDate).slice(0, 7), item.billingPolicy === "per_day");
  if (item.kind === "service") {
    const date = chargeDates.get(item.id);
    if (date) return date < day ? cents(item.amount) : 0;
    const m = /_(\d{4}-\d{2})$/.exec(item.id)?.[1];
    // إسطبلي (D-124): خدمة تبدأ يوم النقل أو بعده للمالك الجديد كلها.
    if (item.startDate && item.startDate >= day) return 0;
    if (!m) return 0;
    // إسطبلي (D-126): في إسطبل يحسب بالأيام تتقسم الخدمة الشهرية بأيام تقديمها كالإيواء (بدؤها وإيقافها وأيام إيقافها المخصومة محسوبة)،
    // والباقي من مبلغ الشهر للمالك الجديد، فالمجموع هو الشهر بالهللة. كانت تبقى كلها على القديم. «الشهر كاملًا»: G-08 كما هو.
    const entry = m === month && day !== firstDay && boardingTerms(h, m).policy === "per_day" &&
      ((h.services || []) as Row[]).find((x) => x.serviceId === item.serviceId);
    if (entry) return Math.min(cents(item.amount), monthlyServiceCharge(stayBefore(h, day), entry, m, undatedFrom).cents);
    return monthly(m, false);
  }
  // ما نُسي ثم سُجّل يوم النقل نفسه: صاحبه من تاريخه الأصلي (T-109).
  const date = businessDay(item.originalDate || item.incurredAt || item.dueDate);
  return date && date < day ? cents(item.amount) : 0;
}

/** كم على الخيل للمالك الحالي (كل بند مسجل حتى آخر تاريخ، حلّ موعده أو لا) والحجوزات الجاية برسوم، وهل دفع شي قدّام بعد يوم النقل.
 *  الخادم (horse.save) ونموذج الخيل (السؤال والتنبيه T-036) يقرون نفس الدالة. */
export function ownerTransferNeed(s: State, old: Row, day: string, now = day + "T00:00:00+03:00") {
  if (isPrivateHorse(old)) return { amount: 0, bookings: 0, unsettled: 0, items: 0, prepaid: false, needed: false };
  const account = horseAccount(s, old, day, statementHorizon(s, old, day));
  const items = wholeItems(account.items);
  const amount = money(items.reduce((n, x) => n + x.remaining, 0));
  const kept = bookingsKeptByPrevious(s, old);
  // إسطبلي (T-153): القادم بوقت بداية موعده، كما ينتقل عند الحفظ. كان حجز فات موعده يُعدّ قادمًا ينتقل، وهو يبقى باسم صاحبه.
  const open = openFeeBookings(s, old.id).filter((b) => !kept.has(String(b.id))), bookings = open.filter((b) => bookingMovesWithHorse(b, now)).length, unsettled = open.length - bookings;
  const keep = keepSharesOf(s, old, items, day, statementHorizon(s, old, day));
  const prepaid = account.credit > 0 || items.some((x) => x.paid > 0 && cents(x.amount) > 0 &&
    keep.get(x.id)! < cents(x.amount));
  return { amount, bookings, unsettled, items: items.length, prepaid, needed: cents(amount) > 0 || open.length > 0 || prepaid };
}
/** إسطبلي (D-118، D-138 بند 6): رسوم الحجز تُسجَّل بعد موعده، فما وُجد منها وقت النقل سبقه ولو كان في يومه: ما سُدد منها يبقى مسددًا لصاحبه. كان يصير دفعة مقدّمة له وتُطلب كلها من الجديد. */
function chargeDatesOf(h: Row, horizon: string, day: string) {
  return new Map(recordedCharges(h, horizon).map((c) => [`service_charge_${c.id}`, c.source === "booking" ? dayBefore(day) : businessDay(c.originalDate || c.date)]));
}
/** حصة المالك الحالي في «keep» من بنده: حصة الخيل كله قبل يوم النقل ناقص اللي أخذه الملاك السابقين، وما تتجاوز بنده.
 *  كان: يحسب على بند المالك الحالي كأنه الخيل كله، فنقل ثاني بالأيام في نفس الشهر (أ←ب 15 نوفمبر ثم ب←ج 20 نوفمبر)
 *  يحمّل ب أيام ج كلها (533.33 بدل 166.67) وج ما عليه شي. */
function keepSharesOf(s: State, h: Row, items: AccountItem[], day: string, horizon: string) {
  // إسطبلي (D-126، مراجعة): الإقامة كما يقرؤها الكشف (من بداية الحسابات)، وإلا عُدّت على القديم أيام قبلها ليست في البند.
  h = accountingView(s).horses.find((x) => x.id === h.id) || h;
  const dates = chargeDatesOf(h, horizon, day), from = billingStartDay(h, s.income);
  const whole = new Map(wholeItems(horseAccount(s, h, day, horizon, ALL_OWNERS).items).map((x) => [x.id, x]));
  return new Map(items.map((x) => {
    const all = whole.get(x.id) || x;
    const taken = cents(all.amount) - cents(x.amount);
    return [x.id, Math.min(cents(x.amount), Math.max(0, keepShare(h, all, day, dates, from) - taken))];
  }));
}

/** فترة المالك القديم اللي تنحفظ على الخيل وقت النقل. `null`: ما له شي على الخيل (لا بند ولا حجز)، فما تنحفظ فترة. */
export function ownerTransferPeriod(s: State, old: Row, choice: OwnerTransferChoice, day: string, now: string, by: { uid: string; displayName?: string }, requestId: string,
  /** لم يُسأل أحد عن الاختيار (لا مبلغ ولا حجز): الموعد المعلّق قبل النقل يبقى على صاحب يومه. */
  unasked = false) {
  if (isPrivateHorse(old)) return null;
  const horizon = statementHorizon(s, old, day);
  const account = horseAccount(s, old, day, horizon), mine = wholeItems(account.items);
  const keep = keepSharesOf(s, old, mine, day, horizon);
  // إسطبلي (D-126، مراجعة): خيل رجع لمالك سابق في الشهر نفسه ثم نُقل منه: حصته المحفوظة من فترته الأولى لا تُحفظ مرة ثانية (كانت تُنقص المالك التالي).
  const saved = new Map<string, number>(), itemId = itemMatcher(mine.map((x) => x.id));
  for (const p of ownerPeriodsOf(s, old)) if (String(p.ownerId) === String(old.ownerId ?? ""))
    for (const x of (p.items || []) as Row[]) saved.set(itemId(x.id), (saved.get(itemId(x.id)) || 0) + cents(x.amount));
  const moving = new Map<string, DuePart[]>();
  let prepaid = 0;
  const items = mine.map((x) => {
    // إسطبلي (G-07 وG-09، قرار أمجد ٢١ ديسمبر): «ينتقل اللي عليه بس، والمسدد يبقى عند القديم»، ومقدّمة القديم «تبقى للقديم ويصفّيها
    // مالك الإسطبل». ففي «move» يبقى للقديم ما سدّده عن أيامه هو فقط (حتى حصته قبل يوم النقل)، وما دفعه عن أيام بعد النقل
    // يصير دفعة مقدّمة له، ولا يغطي أيام المالك الجديد. كان: كل المسدد على البند يبقى بند القديم، فتنتقل المقدّمة عمليًا للجديد.
    const share = choice === "keep" ? keep.get(x.id)! : Math.min(cents(x.amount), cents(x.paid), keep.get(x.id)!);
    if (choice === "move") {
      const left = movingParts(account.items.filter((i) => wholeItemId(i.id) === x.id), Math.max(share, saved.get(x.id) || 0), day);
      moving.set(x.id, left.parts); prepaid += left.prepaid;
    }
    return { id: x.id, kind: x.kind, dueDate: x.dueDate, name: x.name, amount: Math.max(0, share - (saved.get(x.id) || 0)) / 100,
      ...(x.expenseId ? { expenseId: x.expenseId } : {}), ...(x.cycleKey ? { cycleKey: x.cycleKey } : {}) };
  }).filter((x) => cents(x.amount) > 0);
  const kept = bookingsKeptByPrevious(s, old);
  // إسطبلي (مراجعة الجولة السادسة، حكم محمد): موعد خدمة مجدولة قبل يوم النقل لم يُحسم بعد (ينتظر التأكيد، أو «لم تتم» وقد يُصحَّح، أو يغطيه تسجيل يدوي قد يُلغى) بلا مبلغ اليوم، فلا بند له
  // يُحفظ: يُحفظ معرّفه مع الحجوزات الباقية، فرسومه على المالك القديم لما يتأكد. كانت تقع على الجديد.
  const appointments = choice === "keep" || unasked ? ((old.serviceCharges || []) as Row[]).filter((c) => c.source === "scheduled" && c.billing === "per_use" &&
    (c.pending || c.cancelled || (c.coveredBy && !cents(c.amount))) && String(c.scheduledFor || c.date) < day).map((c) => String(c.id)).concat(heldSessionIds(old, day)) : [];
  // حجز سدد مالك أسبق جزءًا من رسومه يُحفظ هنا كذلك: الحصص المحفوظة قبل المعرّف في الكشف (ownedPieces)، فلا يُطالب هذا بما سدده الأول (D-138، 6)، ولو أُلغي وسُجّل من جديد فهو عليه.
  const bookingIds = [...(choice === "keep" ? transferBookings(s, old.id).map((b) => String(b.id)) : []), ...appointments].filter((x) => !kept.has(x));
  const paidBefore = account.receipts.length > 0;
  // إسطبلي (D-132، مراجعة): «يبقى» على خيل عليه بنود يحفظ يومه ولو لم يبق للقديم منها شيء (أيامه أخذها تصحيح بداية الاحتساب)، وإلا صارت حصة الجديد بموعد قبل يومه.
  if (!items.length && !bookingIds.length && !paidBefore && !(choice === "keep" && mine.some((x) => cents(x.amount) > 0))) return null;
  const period = { ownerId: String(old.ownerId ?? ""), ownerName: String(old.ownerName || ""), until: dayBefore(day), from: day, choice,
    items, bookingIds, ...(prepaid ? { prepaid: prepaid / 100 } : {}), at: now, by: by.uid, byName: by.displayName || "", requestId };
  if (choice === "keep") return period;
  // إسطبلي (D-132): كل مبلغ ينتقل بالموعد الذي كان به على القديم. يُحفظ (`dues`) للبند الذي لا يطلع كذلك من حساب الحصص وحده: ما دُفع مقدّمًا، أو بند سُدّد جزؤه الأقدم.
  const { state, next } = afterTransfer(s, old, NEXT_OWNER, choice, period as unknown as Row), plain = new Map<string, DuePart[]>();
  for (const x of horseAccount(state, next, day, horizon).items) plain.set(wholeItemId(x.id), [...(plain.get(wholeItemId(x.id)) || []), { due: x.dueDate, amount: x.amount }]);
  const dues = [...moving].filter(([id, parts]) => parts.length && JSON.stringify(parts) !== JSON.stringify(plain.get(id))).map(([id, parts]) => ({ id, parts }));
  return { ...period, ...(dues.length ? { dues } : {}) };
}
type DuePart = { due: string; amount: number };
/** ما ينتقل من بند (أجزاؤه على المالك المنقول منه) بعد ما يبقى عليه منه (`stays`: من المسدد أولًا، والأقدم موعدًا أولًا): غير المسدد بموعده، وما دُفع مقدّمًا يُستحق يوم
 *  النقل إن كان موعده قبله. مثال: 1,240 مدفوعة ونُقل 24/12: 920 للقديم، و320 على الجديد موعدها 24/12. */
function movingParts(items: AccountItem[], stays: number, day: string) {
  const parts = new Map<string, number>(), sorted = [...items].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  let prepaid = 0;
  for (const paid of [true, false]) for (const x of sorted) {
    const amount = cents(paid ? x.paid : x.remaining), kept = Math.min(stays, amount), left = amount - kept;
    stays -= kept;
    if (!left) continue;
    if (paid) prepaid += left;
    const due = paid && x.dueDate < day ? day : x.dueDate;
    parts.set(due, (parts.get(due) || 0) + left);
  }
  return { prepaid, parts: [...parts].sort(([a], [b]) => a.localeCompare(b)).map(([due, amount]): DuePart => ({ due, amount: amount / 100 })) };
}
const NEXT_OWNER = "\u0000next";
/** الحالة بعد نقل الخيل إلى `nextOwnerId` وحفظ فترة القديم (`period`)، بلا أي تعديل آخر. */
function afterTransfer(s: State, old: Row, nextOwnerId: string, choice: OwnerTransferChoice, period: Row | null) {
  const next = { ...old, ownerId: nextOwnerId } as Row;
  return { next, state: { ...s, horses: s.horses.map((x) => (x.id === old.id ? next : x)),
    ownerPeriods: [...(s.ownerPeriods || []).filter((x) => x.id !== old.id), { id: old.id, periods: periodsAfter(s, old, choice, period) }] } as State };
}

/** أثر النقل من الحالتين قبل الحفظ وبعده (T-036): `kept` ما يبقى على المالك المنقول منه، و`moved` ما زاد على المالك الجديد من بنود الخيل المسجلة، ومنه `prepaid` ما كان القديم
 *  دافعه مقدّمًا عن أيام من يوم النقل (D-120: يبقى له دفعة مقدّمة، والأيام على الجديد)، و`covered` ما تغطيه منه دفعة مقدّمة للجديد من ملك سابق له على الخيل.
 *  إسطبلي (العطل 79): كان «ينتقل» يعرض المتبقي على القديم وحده: 85.75 وانتقل 985.75. */
export function transferOutcome(before: State, after: State, horseId: string, day: string) {
  const old = before.horses.find((x) => x.id === horseId)!, next = after.horses.find((x) => x.id === horseId)!, nextOwner = String(next.ownerId ?? "");
  const horizon = statementHorizon(after, next, day), was = horseAccount(before, old, day, horizon, nextOwner), now = horseAccount(after, next, day, horizon);
  const periods = ownerPeriodsOf(after, next), period = periods.length > ownerPeriodsOf(before, old).length ? periods.at(-1) : undefined;
  // خيل رجع لمالك سابق له: ما كان عليه من قبل ليس مما ينتقل اليوم.
  const moved = money(now.charged - was.charged);
  return { kept: period ? horseAccount(after, next, day, horizon, String(old.ownerId ?? "")).outstanding : 0, moved, prepaid: Number(period?.prepaid || 0),
    covered: money(Math.min(moved, Math.max(0, moved - (now.outstanding - was.outstanding)))) };
}
/** أثر الاختيار حين لا يُعاين الحفظ نفسه (نموذج لم يكتمل): تغيير المالك وحده. */
export const transferEffect = (s: State, old: Row, choice: OwnerTransferChoice, day: string, nextOwnerId = NEXT_OWNER) =>
  transferOutcome(s, afterTransfer(s, old, nextOwnerId, choice, ownerTransferPeriod(s, old, choice, day, day, { uid: "" }, "") as unknown as Row | null).state, old.id, day);

/** كشف المالك السابق لخيل منتقل (بنوده ودفعاته هو بس)، للحفظ في سجل نشاطه فيقراه من التطبيق بدون ما يشوف وثيقة الخيل. */
export function transferredAccountRecord(s: State, h: Row, ownerId: string, day: string, now: string) {
  const periods = ownerPeriodsOf(s, h).filter((p) => String(p.ownerId) === ownerId);
  const account = horseAccount(s, h, day, statementHorizon(s, h, day), ownerId);
  return {
    id: transferredAccountId(h.id, ownerId),
    action: TRANSFERRED_ACCOUNT,
    ownerId,
    horseId: h.id,
    horseName: String(h.name || ""),
    until: String(periods.at(-1)?.until || ""),
    choice: String(periods.at(-1)?.choice || ""),
    items: account.items.map((x) => ({ id: x.id, kind: x.kind, dueDate: x.dueDate, name: ownerItemName(s, h, x, ownerId), amount: x.amount, paid: x.paid, remaining: x.remaining,
      ...(x.incurredAt ? { incurredAt: x.incurredAt } : {}), ...(x.originalDate ? { originalDate: x.originalDate } : {}), ...(x.serviceId ? { serviceId: x.serviceId } : {}) })),
    outstanding: account.outstanding,
    credit: account.credit,
    paid: account.paid,
    createdAt: String(periods[0]?.at || now),
    updatedAt: now,
  };
}
/** معرّف ثابت فيه «.» (ما يقبله معرّف العملية) فما يتصادم مع إيصال أي أمر. */
export const transferredAccountId = (horseId: string, ownerId: string) => `${horseId}.transfer.${ownerId}`;

/** خيل رجع لنفس المالك (أ←ب←أ) ما يطلع له «خيل منتقل»: كشفه صار في الخيل نفسه، والسطر المحفوظ قديم (كان يطلع المبلغ مرتين). */
export const transferredAccounts = (s: Pick<State, "activities" | "horses">, ownerId: string) =>
  ((s.activities || []) as Row[]).filter((x) => x.action === TRANSFERRED_ACCOUNT && x.ownerId === ownerId &&
    !(s.horses || []).some((h) => h.id === x.horseId && String(h.ownerId) === String(ownerId)))
    .sort((a, b) => String(a.horseName).localeCompare(String(b.horseName)));

/** أوامر تحدد بداية الحسابات، فقد تغيّر كل كشف منقول. تقرأ الكشوف المحفوظة (index.ts) لتُقارن بالمحسوبة. */
export const ACCOUNTING_START_ACTIONS = ["finance.setup", "stable.setup"];
/** محتوى الكشف بلا وقتي حفظه، ومفاتيحه مرتبة: قاعدة البيانات لا تحفظ ترتيب الحقول. */
const statementText = (x: Row | undefined) => x && JSON.stringify({ ...x, createdAt: undefined, updatedAt: undefined }, (_key, v) =>
  v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
/** بعد أي أمر غيّر خيل له ملاك سابقين أو دفعاته: يتحدّث كشف كل مالك سابق المحفوظ في سجل نشاطه.
 *  `compareAll` (T-153): كل كشف محفوظ يُقارن بالمحسوب ويُكتب المختلف وحده. كان المحفوظ يبقى 1,100.00 بعد التهيئة والصحيح 1,000.00. */
export function refreshTransferredAccounts(before: State, s: State, day: string, now: string, compareAll = false) {
  for (const h of s.horses) {
    const periods = ownerPeriodsOf(s, h);
    if (!periods.length) continue;
    const old = before.horses.find((x) => x.id === h.id);
    // إسطبلي (G-10): ومصروفات الخيل وفترات ملاكه (مصروف وُضع على مالك سابق، أو تعدّل أو حُذف) تحدّث كشف المالك السابق كذلك.
    const receipts = (st: State) => JSON.stringify([st.income.filter((r) => r.horseId === h.id), st.expenses.filter((e) => e.allocations?.[h.id] !== undefined),
      (st.ownerPeriods || []).find((x) => x.id === h.id)?.periods]);
    if (!compareAll && old && JSON.stringify(old) === JSON.stringify(h) && receipts(before) === receipts(s)) continue;
    for (const ownerId of [...new Set(periods.map((p) => String(p.ownerId)))].filter((x) => x && x !== String(h.ownerId ?? ""))) {
      const record = transferredAccountRecord(s, h, ownerId, day, now);
      if (compareAll && statementText(s.activities.find((x) => x.id === record.id)) === statementText(record)) continue;
      s.activities = [...s.activities.filter((x) => x.id !== record.id), record];
    }
  }
}
export { ALL_OWNERS };
