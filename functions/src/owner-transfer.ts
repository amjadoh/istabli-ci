// إسطبلي (D-021، قرار أمجد ٢١ ديسمبر، T-091 وT-036): نقل ملكية الخيل لمالك جديد داخل نفس الإسطبل.
// لما يتغيّر المالك وعلى الخيل مبلغ أو حجز برسوم، مالك الإسطبل أو نائبه يختار:
//   «move»: المبلغ ينتقل للمالك الجديد (والحجوزات الجاية اللي عليها فلوس معه).
//   «keep»: المبلغ يبقى على المالك القديم، والجديد يبدأ معه من صفر من يوم النقل (والحجوزات الجاية تبقى باسم القديم).
// ما فيه خدمة نقل فلوس بين الملاك: مالك الإسطبل يصفّي مع المالك، والتطبيق يسجّل اختياره بس.
// التنفيذ: فترة للمالك القديم في مجموعة `ownerPeriods` (وثيقة بمعرّف الخيل) فيها حصته من كل بند وقت النقل، وكشف كل مالك يقرأ حصته (horseAccount).
import { ALL_OWNERS, horseAccount, ownerPeriodsOf, priorOwnerShares, type AccountItem } from "./accounts";
import { stayDays } from "./boarding";
import { businessDay } from "./dates";
import type { Row, State } from "./domain";
import { money, statementHorizon } from "./domain";
import { bookingFollowsHorse, isPrivateHorse, OPEN_BOOKING, recordedCharges } from "./services";

export type OwnerTransferChoice = "move" | "keep";
export const OWNER_TRANSFER_CHOICES: OwnerTransferChoice[] = ["move", "keep"];
/** نوع سجل النشاط اللي يشوف منه المالك القديم كشف خيله المنتقل (بنوده هو بس، بدون أي بيانات للمالك الجديد). */
export const TRANSFERRED_ACCOUNT = "horse.transfer.account";
export const OWNER_TRANSFER_REQUIRED = "على الخيل مبلغ أو حجز برسوم: اختر هل المبلغ ينتقل للمالك الجديد أو يبقى على المالك الحالي.";
export const OWNER_TRANSFER_ADMIN = "نقل ملكية خيل عليه مبلغ أو حجز برسوم لمالك الإسطبل أو نائبه.";
export const OWNER_TRANSFER_INVALID = "اختيار نقل الملكية غير صحيح.";
export const PREVIOUS_OWNER_UNKNOWN = "هذا المالك ليس مالكًا سابقًا لهذا الخيل.";

/** إسطبلي (G-10، قرار أمجد ٢١ ديسمبر): مصروف بتاريخ قبل نقل الملكية يُدخل بعده: «يبقى الخيار للموظف او مالك الاسطبل يختار يحطها على مين».
 *  «previous»: المالك الذي كان الخيل باسمه يوم المصروف. «current»: مالكه الحالي (وهو ما يحدث بلا اختيار). */
export const EXPENSE_OWNER_CHOICES = ["previous", "current"];
export const EXPENSE_OWNER_INVALID = "اختيار المالك الذي يتحمل المصروف غير صحيح.";
export const EXPENSE_OWNER_NO_PREVIOUS = "لا يوجد مالك سابق لهذا الخيل في تاريخ المصروف.";

const cents = (n: unknown) => Math.round(Number(n || 0) * 100);
/** المالك السابق الذي كان الخيل باسمه يوم `day`، أو null إن كان يومها باسم مالكه الحالي (أو بلا نقل ملكية بعده). */
export function ownerOnDate(s: Pick<State, "ownerPeriods">, h: Row, day: string) {
  const p = ownerPeriodsOf(s, h).find((p) => !!day && day < String(p.from || ""));
  return p && String(p.ownerId) !== String(h.ownerId ?? "") ? { id: String(p.ownerId), name: String(p.ownerName || "") } : null;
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
      const previous = h && ownerOnDate(s, h, String(expense.incurredAt || ""));
      if (!h || !previous || !(amount > 0)) continue;
      let row = (s.ownerPeriods || []).find((x) => x.id === horseId);
      if (!row) {
        // وثيقة قديمة: الفترات على الخيل؛ تُنقل للمجموعة مع هذا التعديل.
        row = { id: horseId, periods: structuredClone(ownerPeriodsOf(s, h)) };
        s.ownerPeriods = [...(s.ownerPeriods || []), row];
        delete h.ownerPeriods;
      }
      const period = (row.periods as Row[]).find((p) => String(expense.incurredAt) < String(p.from || ""))!;
      period.items = [...(period.items || []).filter((x: Row) => x.id !== key), { id: key, kind: "expense", dueDate: String(expense.incurredAt), name: String(expense.name || ""),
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
const dayBefore = (day: string) => new Date(Date.parse(day + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
const daysInMonth = (month: string) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };

/** حجوزات الخيل اللي أموالها على كشفه أو بتصير عليه (نفس قاعدة «الحجز يتبع الخيل»)، والمعلّق برسوم لحساب السؤال. */
export const transferBookings = (s: Pick<State, "bookings">, horseId: string) =>
  ((s.bookings || []) as Row[]).filter((b) => b.horseId === horseId && b.who === "owner" && bookingFollowsHorse(b));
/** الحجوزات الجاية اللي عليها فلوس (مؤكد أو معلّق برسوم، ما انسجل حضوره). هي اللي تتبع الاختيار وتنعد في التنبيه. */
export const upcomingFeeBookings = (s: Pick<State, "bookings">, horseId: string) =>
  ((s.bookings || []) as Row[]).filter((b) => b.horseId === horseId && b.who === "owner" && OPEN_BOOKING.includes(b.status) && cents(b.price) > 0);

/** أيام إقامة الخيل في الشهر قبل يوم النقل (يوم النقل للمالك الجديد، مثل يوم الخروج D-106). */
function daysBefore(h: Row, month: string, day: string) {
  const cut = (exit: unknown) => { const e = businessDay(exit); return e && e < day ? e : day; };
  const clipped = h.stayPeriods?.length
    ? { ...h, stayPeriods: (h.stayPeriods as Row[]).map((p) => ({ ...p, exitDate: cut(p.exitDate) })) }
    : { ...h, exitDate: cut(h.exitDate) };
  return stayDays(clipped, month);
}

/** حصة المالك القديم من بند في «keep»: كل اللي قبل يوم النقل. شهر النقل: بالأيام لو الإيواء بالأيام، وكامل لو الشهر كامل
 *  (ما يتكرر الشهر على الاثنين؛ الجديد يبدأ من الشهر اللي بعده)، وصفر لو النقل أول يوم في الشهر. */
function keepShare(h: Row, item: AccountItem, day: string, chargeDates: Map<string, string>) {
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
    return m ? monthly(m, false) : 0;
  }
  const date = businessDay(item.incurredAt || item.dueDate);
  return date && date < day ? cents(item.amount) : 0;
}

/** كم على الخيل للمالك الحالي (كل بند مسجل حتى آخر تاريخ، حلّ موعده أو لا) والحجوزات الجاية برسوم، وهل دفع شي قدّام بعد يوم النقل.
 *  الخادم (horse.save) ونموذج الخيل (السؤال والتنبيه T-036) يقرون نفس الدالة. */
export function ownerTransferNeed(s: State, old: Row, day: string) {
  if (isPrivateHorse(old)) return { amount: 0, bookings: 0, items: 0, prepaid: false, needed: false };
  const account = horseAccount(s, old, day, statementHorizon(s, old, day));
  const amount = money(account.items.reduce((n, x) => n + x.remaining, 0));
  const bookings = upcomingFeeBookings(s, old.id).length;
  const keep = keepSharesOf(s, old, account.items, day, statementHorizon(s, old, day));
  const prepaid = account.credit > 0 || account.items.some((x) => x.paid > 0 && cents(x.amount) > 0 &&
    keep.get(x.id)! < cents(x.amount));
  return { amount, bookings, items: account.items.length, prepaid, needed: cents(amount) > 0 || bookings > 0 || prepaid };
}
function chargeDatesOf(h: Row, horizon: string) {
  return new Map(recordedCharges(h, horizon).map((c) => [`service_charge_${c.id}`, businessDay(c.date)]));
}
/** حصة المالك الحالي في «keep» من بنده: حصة الخيل كله قبل يوم النقل ناقص اللي أخذه الملاك السابقين، وما تتجاوز بنده.
 *  كان: يحسب على بند المالك الحالي كأنه الخيل كله، فنقل ثاني بالأيام في نفس الشهر (أ←ب 15 نوفمبر ثم ب←ج 20 نوفمبر)
 *  يحمّل ب أيام ج كلها (533.33 بدل 166.67) وج ما عليه شي. */
function keepSharesOf(s: State, h: Row, items: AccountItem[], day: string, horizon: string) {
  const dates = chargeDatesOf(h, horizon);
  const whole = new Map(horseAccount(s, h, day, horizon, ALL_OWNERS).items.map((x) => [x.id, x]));
  return new Map(items.map((x) => {
    const all = whole.get(x.id) || x;
    const taken = cents(all.amount) - cents(x.amount);
    return [x.id, Math.min(cents(x.amount), Math.max(0, keepShare(h, all, day, dates) - taken))];
  }));
}

/** فترة المالك القديم اللي تنحفظ على الخيل وقت النقل. `null`: ما له شي على الخيل (لا بند ولا حجز)، فما تنحفظ فترة. */
export function ownerTransferPeriod(s: State, old: Row, choice: OwnerTransferChoice, day: string, now: string, by: { uid: string; displayName?: string }, requestId: string) {
  if (isPrivateHorse(old)) return null;
  const horizon = statementHorizon(s, old, day);
  const account = horseAccount(s, old, day, horizon);
  const keep = keepSharesOf(s, old, account.items, day, horizon);
  const items = account.items.map((x) => {
    // إسطبلي (G-07 وG-09، قرار أمجد ٢١ ديسمبر): «ينتقل اللي عليه بس، والمسدد يبقى عند القديم»، ومقدّمة القديم «تبقى للقديم ويصفّيها
    // مالك الإسطبل». ففي «move» يبقى للقديم ما سدّده عن أيامه هو فقط (حتى حصته قبل يوم النقل)، وما دفعه عن أيام بعد النقل
    // يصير دفعة مقدّمة له، ولا يغطي أيام المالك الجديد. كان: كل المسدد على البند يبقى بند القديم، فتنتقل المقدّمة عمليًا للجديد.
    const share = choice === "keep" ? keep.get(x.id)! : Math.min(cents(x.amount), cents(x.paid), keep.get(x.id)!);
    return { id: x.id, kind: x.kind, dueDate: x.dueDate, name: x.name, amount: share / 100,
      ...(x.expenseId ? { expenseId: x.expenseId } : {}), ...(x.cycleKey ? { cycleKey: x.cycleKey } : {}) };
  }).filter((x) => cents(x.amount) > 0);
  const bookingIds = choice === "keep" ? transferBookings(s, old.id).map((b) => String(b.id)) : [];
  const paidBefore = account.receipts.length > 0;
  if (!items.length && !bookingIds.length && !paidBefore) return null;
  return { ownerId: String(old.ownerId ?? ""), ownerName: String(old.ownerName || ""), until: dayBefore(day), from: day, choice,
    items, bookingIds, at: now, by: by.uid, byName: by.displayName || "", requestId };
}

/** كم يبقى على المالك الحالي لو اختار مالك الإسطبل «keep» اليوم (فترته المحفوظة ودفعاته)، لنص التنبيه قبل الحفظ (T-036).
 *  كان التنبيه يعرض كل المتبقي على الخيل، وبالأيام أو نقل أول الشهر جزء منه للجديد (نقل 15 نوفمبر بالأيام: 1,466.67 لا 2,000). */
export function keepRemaining(s: State, old: Row, day: string) {
  const period = ownerTransferPeriod(s, old, "keep", day, day, { uid: "" }, "");
  if (!period) return 0;
  const next = { ...old, ownerId: "\u0000next" };
  const state = { ...s, horses: s.horses.map((x) => (x.id === old.id ? next : x)),
    ownerPeriods: [...(s.ownerPeriods || []).filter((x) => x.id !== old.id), { id: old.id, periods: [...ownerPeriodsOf(s, old), period] }] };
  return horseAccount(state, next, day, statementHorizon(state, next, day), String(old.ownerId ?? "")).outstanding;
}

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
    items: account.items.map((x) => ({ id: x.id, kind: x.kind, dueDate: x.dueDate, name: x.name, amount: x.amount, paid: x.paid, remaining: x.remaining })),
    outstanding: account.outstanding,
    credit: account.credit,
    paid: account.paid,
    createdAt: String(periods[0]?.at || now),
    updatedAt: now,
  };
}
/** معرّف ثابت فيه «.» (ما يقبله معرّف العملية) فما يتصادم مع إيصال أي أمر. */
export const transferredAccountId = (horseId: string, ownerId: string) => `${horseId}.transfer.${ownerId}`;

/** بعد أي أمر غيّر خيل له ملاك سابقين أو دفعاته: يتحدّث كشف كل مالك سابق المحفوظ في سجل نشاطه. */
export function refreshTransferredAccounts(before: State, s: State, day: string, now: string) {
  for (const h of s.horses) {
    const periods = ownerPeriodsOf(s, h);
    if (!periods.length) continue;
    const old = before.horses.find((x) => x.id === h.id);
    // إسطبلي (G-10): ومصروفات الخيل وفترات ملاكه (مصروف وُضع على مالك سابق، أو تعدّل أو حُذف) تحدّث كشف المالك السابق كذلك.
    const receipts = (st: State) => JSON.stringify([st.income.filter((r) => r.horseId === h.id), st.expenses.filter((e) => e.allocations?.[h.id] !== undefined),
      (st.ownerPeriods || []).find((x) => x.id === h.id)?.periods]);
    if (old && JSON.stringify(old) === JSON.stringify(h) && receipts(before) === receipts(s)) continue;
    for (const ownerId of [...new Set(periods.map((p) => String(p.ownerId)))].filter((x) => x && x !== String(h.ownerId ?? ""))) {
      const record = transferredAccountRecord(s, h, ownerId, day, now);
      s.activities = [...s.activities.filter((x) => x.id !== record.id), record];
    }
  }
}
export { ALL_OWNERS };
