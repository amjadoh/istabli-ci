// إسطبلي (T-153، مراجعة الدفعة 2): دفتر مستقل لكل مالك وحده: كم عليه من كل حجز ومصروف، وكم سدد، وما يراه. خيل واحد بلا رسوم إيواء ينتقل بين ثلاثة ملاك ويرجع إليهم.
// الدفتر يحسب من الأوامر والقواعد المكتوبة (D-021 وحكم 26 ديسمبر، D-118، D-120، D-121، D-138 بند 6، P-008، P-031)، ولا يستدعي أي حساب من التطبيق: يقرأ أرقامه وصفوفه ليقارنها.
// بند المرة الواحدة قبل البيع أو بعده بوقت تسجيله ولو كان في يومه، و«ينتقل» ينقل كل ما لم يسدده المالك ولو كان من ملك سابق له (D-021، حكم 26 ديسمبر، 5 و6).
// وتصحيح مبلغ البند بعد البيع على من اختاره البيع (بند 7): `fixed` ما ثبت لكل مالك باع، و`bears` من عليه الباقي؛ بلا قيمة: مالك الخيل الحالي.
import { fresh, ownershipNow } from "../ownership";
import { A, D, SE, Sim, addDays, cents, isRefusal, rng, Mismatch, ROOT, type Outcome } from "./kit";
const C: any = await import(ROOT + "/src/booking-confirm.tsx"), PE: any = await import(ROOT + "/functions/src/push-events.ts");
const PEOPLE = ["fahd", "saad", "nasser"], NEUTRAL = "مصروف على الخيل قبل انتقاله إليك";
type Line = { key: string; booking?: string; day: string; at: string; c: number; fixed: { o: string; c: number }[]; bears?: string; /** شهر استحقاقه إن سُجّل في شهر معاد فتحه؛ وإلا شهر تسجيله. */ due?: string; service?: boolean; boarding?: boolean; slot?: string;
  gone?: boolean; name?: string; allowed?: string[]; /** المصروف من أيامه: مالك يومه، أو مالكه وقت التسجيل إن سُجّل في يومه. */ from?: string; /** خُصّصت له دفعة، ولو أُلغيت بعده: لا يُعدَّل ولا يُحذف. */ touched?: boolean;
  /** إسطبلي (T-158، سؤال مفتوح): مقدّمة على الخيل كانت قائمة: التطبيق يحسبها على كل الملاك معًا، فقد يقفل مصروف مالك بمقدّمة غيره، أو لا يقفل ما غطّته مقدّمة صاحبه. يُقبل الرفض أو القبول هنا وحده، ويُعدّ. */ shadow?: boolean };
type Booking = { id: string; day: string; start: number; price: number; owner: string; state: "open" | "attended" | "no_show" | "done"; /** من يتحمل رسومه إن سُجّلت؛ بلا قيمة: مالك الخيل وقتها. */ bears?: string; /** أُلغي حضوره: هل كان مبلغه مقسومًا، وكم بيعًا سبقه. */ undone?: { split: boolean; sales: number } };
export type Checks = "amount" | "name" | "log" | "notice" | "stale";
const ALL: Checks[] = ["amount", "name", "log", "notice", "stale"];
export async function playOwners(seed: number, checks: readonly Checks[] = ALL): Promise<Outcome & { reached: Record<string, number> }> {
  const r = rng(seed), k = new Sim("o" + seed), on = (x: Checks) => checks.includes(x);
  const reached = { thirdSaleWithBooking: 0, recordedAgainAfterSale: 0, splitUndone: 0, partPaidOnSaleDay: 0, staleRefused: 0, staleAccepted: 0, forgotten: 0,
    sameDayUnpaid: 0, sameDayPart: 0, sameDayFull: 0, sameDayAfter: 0, returnedUnpaid: 0, returnedPart: 0, returnedFull: 0, returnedKept: 0, twoSalesOneDay: 0,
    noQuestion: 0, slotDone: 0, slotAgain: 0, raised: 0, lowered: 0, raisedAfterSale: 0, loweredAfterSale: 0, reopened: 0, lateCommand: 0, renamed: 0, boardingMoved: 0 };
  let day = "2026-11-01", hour = 6, tick = 0, compared = 0, steps = 0, cur = "fahd";
  let reopenedMonth = "", lockedByCredit = 0;
  const lines: Line[] = [], bookings: Booking[] = [], receipts: { id: string; owner: string; c: number; day: string; to: Record<string, number>; gone?: boolean }[] = [], sales: { day: string; to: string; at: string }[] = [];
  const secrets: { text: string; allowed: string[] }[] = [], stale: { b: Booking; data: any; seen: string; action: "undo" | "waive"; sales: number }[] = [];
  const clock = () => [hour, Math.floor(tick / 60), tick % 60].map((n) => String(n).padStart(2, "0")).join(":"), now = () => Date.parse(`${day}T${clock()}Z`);
  const fail = (text: string): never => { throw new Mismatch(`بذرة ${seed}، ${day} ${clock()}: ${text}\n  آخر الأوامر:\n   ${k.log.slice(-14).join("\n   ")}`); };
  const same = (name: string, app: unknown, want: unknown) => { compared++; if (JSON.stringify(app) !== JSON.stringify(want)) fail(`${name}: التطبيق ${JSON.stringify(app)}، الدفتر ${JSON.stringify(want)}`); };
  const go = (action: string, data: any, id?: string, actor?: any) => { const credit = PEOPLE.some((o) => account(o).credit > 0); for (const x of live()) { if (receipts.some((y) => !y.gone && y.to[x.key])) x.touched = true; if (credit || paidOn(x)) x.shadow = true; } tick++; return k.do(day, action, fresh(k.s, data), id, clock(), actor); };
  const refused = (action: string, data: any, id?: string, actor?: any) => { const was = k.s; try { go(action, data, id, actor); return ""; } catch (e) { if (!isRefusal(e)) throw e; k.s = was; return (e as Error).message; } };
  const eye = (o: string) => ({ uid: "u_" + o, role: "owner", displayName: o, ownerRecordId: o });
  const ownerOn = (d: string) => sales.filter((x) => x.day <= d).at(-1)?.to || "fahd";
  const live = () => lines.filter((x) => !x.gone);
  /** حصة كل مالك من البند الآن: ما ثبت لمن باع بالترتيب، والباقي على من يتحمله. */
  const sharesOf = (x: Line) => { const who = x.bears || cur, out: Record<string, number> = {}; let left = x.c;
    for (const f of x.fixed) if (f.o !== who) { const c = Math.min(left, f.c); if (c) out[f.o] = (out[f.o] || 0) + c; left -= c; }
    if (left) out[who] = (out[who] || 0) + left; return out; };
  /** كشف مالك واحد: كل دفعة على ما سُجّلت عليه بقدر ما بقي باسمه، وما زاد مقدّمة تغطي الأقدم تسجيلًا. */
  function account(o: string) {
    const mine = live().map((x) => ({ ...x, shares: sharesOf(x) })).filter((x) => x.shares[o] > 0).sort((a, b) => (a.due || a.at.slice(0, 7)).localeCompare(b.due || b.at.slice(0, 7)) || a.at.localeCompare(b.at)), paid: Record<string, number> = {};
    let credit = 0;
    for (const x of receipts) if (x.owner === o && !x.gone) { credit += x.c; for (const [key, c] of Object.entries(x.to)) paid[key] = (paid[key] || 0) + c; }
    for (const x of mine) { paid[x.key] = Math.min(paid[x.key] || 0, x.shares[o]); credit -= paid[x.key]; }
    for (const x of mine) { const use = Math.min(credit, x.shares[o] - paid[x.key]); paid[x.key] += use; credit -= use; }
    return { mine, paid, credit, left: mine.reduce((n, x) => n + x.shares[o] - paid[x.key], 0) };
  }
  const holders = (x: Line) => PEOPLE.filter((o) => sharesOf(x)[o] > 0), paidOn = (x: Line) => PEOPLE.reduce((n, o) => n + (account(o).paid[x.key] || 0), 0);
  const lineOf = (b: Booking) => live().find((x) => x.booking === b.id);
  // ربع البذور بإيواء «الشهر كاملًا» 310.00: شهر النقل كله على القديم (D-119)، ونقل أول يوم في الشهر كله للجديد وما دُفع منه مقدّمة لدافعه (D-120).
  const boarding = seed % 4 ? 0 : 31000, stay = () => { if (boarding) lines.push({ key: `boarding_${day}`, day, at: `${day}`, c: boarding, fixed: [], boarding: true }); };
  const H = go("horse.save", { name: "نجمة", ownerId: "fahd", status: "boarding", entryDate: day, dueDate: day, boardingFee: boarding / 100, billingPolicy: "full_month", paymentTiming: "end", feeding: [] });
  stay();
  const price = r.pick([200, 215.59]), noShow = r.pick([37, 100]), late = r.pick([23, 100]), part = (p: number) => Math.round(cents(price) * p / 100);
  go("service.save", { kind: "booking", name: "ركوب", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "14:00", to: "20:00", capacity: 9, visitorPrice: 200, visitorVisible: true, ownerFree: false, ownerPrice: price,
    policy: { freeHours: 12, noShow: "percent", percent: noShow, late: { noShow: "percent", percent: late } } });
  go("finance.rollover", {});
  go("service.save", { kind: "horse", name: "قص حوافر", billing: "per_use", unit: "time", price: 85.75 });
  go("service.save", { kind: "horse", name: "تمشية", billing: "per_use", unit: "time", price: 10, schedule: { mode: "confirm", days: [0, 3], time: "07:00" } });
  const [ride, hoof, walk] = k.s.services;
  go("horse.services.save", { services: [{ serviceId: walk.id, price: 10 }] }, H);
  const keyOf = (id: string) => { const b = bookings.find((x) => id.includes(x.id)); return b ? b.id : id.replace(/^expense_|^service_charge_/, ""); };
  const rowsOf = (items: any[]) => items.filter((x) => cents(x.amount) > 0).map((x) => [keyOf(String(x.id)), cents(x.amount), cents(x.paid), cents(x.remaining)]).sort();

  /** مجموع ما في كشوف الملاك من البند، من التطبيق. */
  const rowsAll = (x: Line) => PEOPLE.reduce((n, o) => n + rowsOf(A.horseAccount(k.s, k.h(H), day, undefined, o).items).filter((y) => y[0] === (x.booking || x.key)).reduce((m, y) => m + (y[1] as number), 0), 0);
  function check() {
    const horse = k.h(H);
    for (const o of PEOPLE) {
      const want = account(o), rows = want.mine.map((x) => [x.booking || x.key, x.shares[o], want.paid[x.key], x.shares[o] - want.paid[x.key]]).sort(), his = D.visibleState(k.s, eye(o)), record = his.activities.find((x: any) => String(x.id) === `${H}.transfer.${o}`);
      if (on("amount")) {
        const app = A.horseAccount(k.s, horse, day, undefined, o); same(`ما على ${o}`, rowsOf(app.items), rows); same(`مقدّمة ${o}`, cents(app.credit), want.credit);
        if (o === cur) { const mine = A.horseAccount(his, his.horses[0], day); same(`جهاز ${o}`, [rowsOf(mine.items), cents(mine.credit)], [rows, want.credit]); }
        else if (record || rows.length || want.credit) same(`كشف ${o} المحفوظ`, record && [rowsOf(record.items), cents(record.outstanding), cents(record.credit)], [rows, want.left, want.credit]);
      }
      if (on("name")) {
        // كل ما يصل المالك: شاشته وملفه وسنداته وسجله وسجل العلاج وكشفه المحفوظ. وثيقة الخيل نفسها (serviceCharges) مهمة الدفعة 3.
        const file = SE.statementRows(his, o, day), seen = JSON.stringify([file, his.income, his.bookings, his.activities, ...his.horses.map((h: any) => [h.careLog, h.accountExtras, A.horseAccount(his, h, day).items])]);
        for (const x of secrets) { compared++; if (!x.allowed.includes(o) && seen.includes(x.text)) fail(`${o} يرى «${x.text}» وهو لغيره`); }
        if (o !== cur && record) for (const x of want.mine.filter((y) => y.name)) same(`اسم المصروف في كشف ${o} المحفوظ`, String(record.items.find((y: any) => keyOf(String(y.id)) === x.key)?.name || "").startsWith(x.allowed!.includes(o) ? x.name! : NEUTRAL), true);
        if (o === cur) for (const x of want.mine.filter((y) => y.name)) same(`اسم المصروف في ملف ${o}`, file.some((row: any) => String(row[1]).startsWith(x.allowed!.includes(o) ? x.name! : NEUTRAL) && cents(row[3]) === x.shares[o]), true);
      }
    }
    for (const x of live()) if (on("amount")) same(`مجموع ${x.key}`, rowsAll(x), x.c);
  }
  const book = () => { const date = addDays(day, r.pick([0, 1, 1, 2, 3])), time = r.pick(["14:00", "16:00", "18:00", "19:00"]), start = Date.parse(`${date}T${time}:00+03:00`);
    if (start <= now() || date > "2026-12-20" || bookings.some((b) => b.state === "open" && b.start === start)) return;
    const { bookingPolicy } = SVC; const id = go("booking.create", { who: "owner", horseId: H, serviceId: ride.id, date, time, acceptPolicy: true, expectedPrice: price, expectedPolicy: bookingPolicy(ride, price, "owner").text });
    bookings.push({ id, day: date, start, price: cents(price), owner: cur, state: "open" }); };
  /** سطر رسوم جديد على من يتحمل الحجز، وسطر السجل له بمبلغه. */
  const charge = (b: Booking, c: number) => { const who = b.bears || cur;
    if (b.undone?.split && sales.length > b.undone.sales) reached.recordedAgainAfterSale++;
    lines.push({ key: b.id + "#" + tick, booking: b.id, day, at: k.instant, c, fixed: [], bears: b.bears, ...(reopenedMonth && b.day.slice(0, 7) === reopenedMonth ? { due: reopenedMonth } : {}) });
    const log = k.s.activities.at(-1); if (on("log")) same("سجل الحجز: لمن وبكم", [log.ownerId, cents(log.amount)], [who, c]); };
  const attendance = () => { const b = r.pick(bookings.filter((x) => x.state === "open" && x.start <= now())); if (!b) return; const attended = r.chance(0.6);
    go("booking.attendance", { attended }, b.id); b.state = attended ? "attended" : "no_show"; charge(b, attended ? b.price : part(noShow)); };
  const cancel = () => { const b = r.pick(bookings.filter((x) => x.state === "open" && x.start > now())); if (!b) return; const fee = b.start - now() < 12 * 3600000 ? part(late) : 0;
    go("booking.cancel", { expectedFee: fee / 100 }, b.id, eye(b.owner)); b.state = "done"; if (fee) charge(b, fee); };
  /** ما يرسله زر التأكيد في بطاقة الموظف الآن. */
  const opened = async (b: Booking) => { let data: any; const buttons: any[] = [], undo = b.state === "attended", walk = (x: any): void => { if (Array.isArray(x)) x.forEach(walk); else if (x?.props) { if (x.type === "button") buttons.push(x); walk(x.props.children); } };
    const x = lineOf(b)!, who = holders(x), reason = `سبب-${b.id}-${tick}-`;
    walk((undo ? C.UndoAttendanceBox : C.WaiveFeeBox)({ b: k.s.bookings.find((y: any) => y.id === b.id), state: k.s, today: day, seen: C.bookingSeen?.(k.s, k.s.bookings.find((y: any) => y.id === b.id), day), reason, onReason() {}, onClose() {}, act: async (_a: string, _id: string, sent: any) => { data = sent; return false; } }));
    await buttons.at(-1).props.onClick(); return { b, data, seen: JSON.stringify([x.key, who.map((o) => [o, sharesOf(x)[o]])]), action: undo ? "undo" as const : "waive" as const, sales: sales.length }; };
  const canClear = () => bookings.filter((b) => (b.state === "attended" || b.state === "no_show") && lineOf(b));
  const clear = (req: Awaited<ReturnType<typeof opened>>, old: boolean) => {
    const { b } = req, x = lineOf(b), before = k.s.bookings.find((y: any) => y.id === b.id), seen = x && JSON.stringify([x.key, holders(x).map((o) => [o, sharesOf(x)[o]])]), who = x ? holders(x) : [];
    const stateFits = req.action === "undo" ? b.state === "attended" : b.state === "no_show", allowed = !!x && stateFits && seen === req.seen && req.sales === sales.length && !paidOn(x);
    if (old && !on("stale") && (seen !== req.seen || req.sales !== sales.length)) return;
    const error = refused("booking.fee.waive", req.data, b.id);
    if (old && x && stateFits && !paidOn(x)) reached[allowed ? "staleAccepted" : "staleRefused"]++;
    if (!!error === allowed) fail(`${old ? "طلب قديم" : "طلب"} ${req.action} على ${b.id}: ${error || "قُبل"}، والدفتر ${allowed ? "يقبله" : `يرفضه (فُتح على ${req.seen}، والآن ${seen})`}`);
    if (error) return;
    const c = x!.c; x!.gone = true; if (who.length > 1) reached.splitUndone++;
    if (req.action === "undo") { b.state = "open"; b.undone = { split: who.length > 1, sales: sales.length }; } else b.state = "done";
    const alone = who.length === 1 && who[0] === b.owner; secrets.push({ text: req.data.reason, allowed: alone ? [b.owner] : [] });
    const log = k.s.activities.at(-1), after = k.s.bookings.find((y: any) => y.id === b.id), kind = PE.bookingTransition(before, after), event = kind && PE.bookingEvent(kind, "st", b.id, after);
    if (on("log")) same("سجل الإلغاء: لمن وبكم", [log.ownerId ?? "", log.amount === undefined ? -1 : cents(log.amount)], who.length > 1 ? [who.includes(cur) ? cur : "", -1] : [who[0], c]);
    if (on("notice")) same("إشعار الإلغاء", event ? [event.ownerId, cents(event.amount), event.reason] : [], alone ? [b.owner, c, req.data.reason] : []);
  };
  const pay = (some = 0) => { const o = some || r.chance(0.7) ? cur : r.pick(PEOPLE), was = account(o); if (o !== cur && !was.left) return;
    const amount = some || (o === cur ? r.pick([8014, 1842, 4567, 12491, was.left || 5000]) : r.pick([Math.min(was.left, 3107), was.left]));
    const id = go("income.pay", { paymentType: "partial", periods: [], amount: amount / 100, paidAt: day, method: "cash", expectedRevision: k.rev(H), ...(o !== cur ? { payerId: o } : {}) }, H);
    let left = amount; const to: Record<string, number> = {}; for (const x of was.mine) { const c = Math.min(left, x.shares[o] - was.paid[x.key]); if (c) to[x.key] = c; left -= c; }
    receipts.push({ id, owner: o, c: amount, day, to }); };
  const voidPay = (x = r.pick(receipts.filter((y) => !y.gone))) => { if (!x) return; k.log.push("void"); go("income.void", { reason: "شيك مرتجع", expectedRevision: k.rev(H) }, x.id); x.gone = true; };
  /** يوم في شهر أُقفل: يُحتسب في شهر اليوم ومعه تاريخه (D-112). */
  const bookIn = (on: string) => on.slice(0, 7) < day.slice(0, 7) ? { countedMonth: day.slice(0, 7) } : {}, back = () => addDays("2026-11-01", Math.floor(r.next() * (Math.round((Date.parse(day) - Date.parse("2026-11-01")) / 86400000) || 1)));
  const expense = () => { const on = r.chance(0.6) || day === "2026-11-01" ? day : back(), then = ownerOn(on), previous = then !== cur && r.chance(0.5), who = previous ? then : cur, c = r.pick([10000, 7681, 40041]);
    const name = `علاج-${who}-${tick}-`; if (on < day) reached.forgotten++; else if (sales.some((x) => x.day === day)) reached.sameDayAfter++;
    const id = go("expense.save", { name, cost: c / 100, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: on, ...bookIn(on), ...(then !== cur ? { billedOwner: previous ? "previous" : "current" } : {}) });
    const allowed = on === day ? [cur] : previous ? [then] : then === cur ? [cur] : [];
    lines.push({ key: id, day: on, at: k.instant, c, fixed: [], ...(who !== cur ? { bears: who } : {}), name, allowed, from: on === day ? cur : then }); secrets.push({ text: name, allowed }); };
  /** خدمة بالمرة بيد الفريق: اليوم، أو بتاريخ مضى ومعه من يتحملها (D-121). وإلغاؤها ما لم يُسدد منها شيء. */
  const service = () => { const on = r.chance(0.7) ? day : back(), then = ownerOn(on), previous = then !== cur && r.chance(0.5), who = previous ? then : cur;
    const id = go("service.record", { serviceId: hoof.id, horseId: H, date: on, quantity: 1, expectedUnitPrice: 85.75, ...bookIn(on), ...(then !== cur ? { billedOwner: previous ? "previous" : "current" } : {}) });
    if (on === day && sales.some((x) => x.day === day)) reached.sameDayAfter++;
    lines.push({ key: id, day: on, at: k.instant, c: 8575, fixed: [], ...(who !== cur ? { bears: who } : {}), service: true }); };
  /** موعد الخدمة المجدولة (كل أحد وأربعاء، 10.00 للمرة): ينتظر تأكيد الفريق بعدده، ويُصحَّح عدده ولو سُدّد منه، و«لم تتم» تزيل مبلغه. */
  const slots: { day: string; id: string; at: string; state: "wait" | "done" | "skip"; bears?: string; line?: Line }[] = [];
  const openDay = () => { const months = day.slice(8) === "01"; if (months) { tick++; k.do(day, "finance.rollover", {}, undefined, clock()); stay(); }
    const known = new Set((k.h(H).serviceCharges || []).map((c: any) => c.id)); k.s = structuredClone(k.s); SS.recordDueServices(k.s, `${day}T05:00:00Z`);
    for (const c of k.h(H).serviceCharges || []) if (!known.has(c.id)) { compared++; if (c.source !== "scheduled" || !c.pending) fail("موعد مجدول بلا انتظار"); slots.push({ day: String(c.scheduledFor), id: String(c.id), at: String(c.createdAt), state: "wait" }); } };
  const perform = () => { const x = r.pick(slots.filter((y) => y.day.slice(0, 7) === day.slice(0, 7))); if (!x) return; const skip = x.state !== "skip" && r.chance(0.2), q = r.pick([10, 13, 8, 5]), record = k.h(H).serviceCharges.find((c: any) => c.id === x.id);
    if (refused("service.performance", { chargeId: x.id, version: record.version, decision: skip ? "skip" : "done", quantity: q, reason: "تصحيح" }, H)) return fail("رُفض تأكيد موعد أو تصحيحه");
    if (skip) { x.state = "skip"; if (x.line) x.line.gone = true; if (x.line && x.line.bears) x.bears = x.line.bears; return; }
    if (!x.line) { x.line = { key: x.id, day: x.day, at: x.at, c: q * 1000, fixed: [], bears: x.bears, service: true, slot: x.id }; lines.push(x.line); reached.slotDone++; }
    else { const was = x.line.gone ? 0 : x.line.c; if (x.line.gone) { reached.slotAgain++; x.line.bears = x.bears; } counted(was, q * 1000, x.line); x.line.c = q * 1000; x.line.gone = false; }
    x.state = "done"; };
  const counted = (was: number, c: number, x: Line) => { if (c > was) reached.raised++; if (c < was) reached.lowered++; if (sales.some((y) => y.at > x.at)) { if (c > was) reached.raisedAfterSale++; if (c < was) reached.loweredAfterSale++; } };
  /** تعديل مبلغ مصروف بلا دفعة. ما خُصّصت له دفعة يُرفض، كما كان. */
  const correct = () => { const x = r.pick(live().filter((y) => y.name && !paidOn(y) && y.day.slice(0, 7) === day.slice(0, 7))); if (!x) return; const c = r.pick([13000, 8000, 5000, 25050]);
    // تغيير الاسم يغيّر من يراه، وتصحيح المبلغ وحده لا يغيّره (P-008).
    const rename = r.chance(0.4), own = holders(x), name = rename ? `علاج-${cur}-${tick}-` : x.name!, allowed = !rename ? x.allowed! : own.length === 1 && own[0] === x.from ? own : [];
    const error = refused("expense.save", { name, cost: c / 100, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: x.day }, x.key);
    if (error && !x.touched && x.shadow && /استُلم جزء منه/.test(error)) { lockedByCredit++; return; }
    if (!!error !== !!x.touched) fail(`تصحيح مصروف ${x.key}: ${error || "قُبل"}، والدفتر ${x.touched ? "يرفضه (خُصّصت له دفعة)" : "يقبله"}`);
    if (!error) { counted(x.c, c, x); x.c = c; if (rename) { x.name = name; x.allowed = allowed; secrets.push({ text: name, allowed }); reached.renamed++; } } };
  /** شهر أُقفل ثم فُتح، فيه حضور منسي، ثم بيع، ثم إقفال: البيع لا يغيّر على من كان مبلغ ذلك الشهر، ولا تقريره. */
  const month = () => { if (day < "2026-12-02" || reached.reopened > 1) return; const m = "2026-11", view = () => { const then = A.monthOwnership(k.s, m); return PEOPLE.map((o) => rowsOf(A.horseAccount(then, then.horses[0], "2026-11-30", undefined, o).items).map((x) => [x[0], x[1]])); };
    go("finance.reopen", { month: m, reason: "تصحيح" }); reopenedMonth = m; attendance(); reopenedMonth = ""; const before = view(), total = k.s.financialPeriods.find((p: any) => p.id === m)?.summary; sell(); reached.reopened++;
    if (on("amount")) { same("على من مبلغ الشهر المفتوح بعد البيع", view(), before); same("ملخصه بعد البيع", k.s.financialPeriods.find((p: any) => p.id === m)?.summary, total); }
    go("finance.reclose", { month: m }); };
  /** طلب جُهّز من شاشة مفتوحة قبل البيع ووصل بعده: مصروف أو خدمة أو إلغاء حجز قادم. يُرفض، ولا يتغيّر شيء. */
  const lateCommand = () => { const ownership = ownershipNow(k.s), coming = bookings.find((b) => b.state === "open" && b.start > now() && !b.bears), kind = r.pick(["expense", "service", "cancel"]);
    if (kind === "cancel" && !coming) return; const was = cur; sell(); if (cur === was) return; if (!on("stale")) return; reached.lateCommand++;
    const [action, data, id] = kind === "expense" ? ["expense.save", { name: `علاج-${was}-${tick}-`, cost: 100, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: day, ownership }]
      : kind === "service" ? ["service.record", { serviceId: hoof.id, horseId: H, date: day, quantity: 1, expectedUnitPrice: 85.75, ownership }] : ["booking.cancel", { expectedFee: 0, reason: `سبب-${was}-${tick}-`, ownership }, coming!.id];
    if (coming && kind === "cancel" && coming.start <= now()) return;
    if (!refused(action as string, data, id as string | undefined)) fail(`طلب ${action} جُهّز و«${was}» مالكه ووصل بعد البيع: قُبل`); };
  const drop = () => { const x = r.pick(live().filter((y) => !y.booking && !y.slot && !y.boarding && !paidOn(y))); if (!x) return; // مصروف خُصّصت له دفعة ثم أُلغيت لا يُحذف: قفل المراجعة.
    const error = x.service ? refused("service.record.cancel", { chargeId: x.key, reason: "خطأ" }, H) : refused("expense.delete", {}, x.key), shut = x.at.slice(0, 7) < day.slice(0, 7), // المنسي يُحتسب في شهر تسجيله.
      locked = shut || (!x.service && !!x.touched);
    if (error && !locked && x.shadow && /مرتبط بدفعة مستلمة/.test(error)) { lockedByCredit++; return; }
    if (!!error !== locked) fail(`حذف ${x.key} (${x.day}): ${error || "قُبل"}، والدفتر ${locked ? "يرفضه" : "يقبله"}`); if (!error) x.gone = true; };
  const sell = (wanted?: string, buyer?: string) => {
    const to = buyer || r.pick(PEOPLE.filter((o) => o !== cur)), was = account(cur), asks = was.left > 0 || was.credit > 0 || was.mine.some((x) => x.boarding && x.day === day) || bookings.some((b) => b.state === "open" && (!b.bears || b.bears === cur));
    // بلا مبلغ ولا مقدّمة ولا حجز برسوم لا يسأل النموذج، ولا يصل اختيار: ما سدده له وعليه ما يتغيّر منه.
    const choice = asks ? wanted || r.pick(["move", "move", "keep"]) : "none", stays = choice !== "move", since = sales.at(-1)?.at || "";
    if (!asks) reached.noQuestion++;
    for (const x of was.mine) { const paid = was.paid[x.key], size = !paid ? "Unpaid" : paid < x.shares[cur] ? "Part" : "Full" as const;
      if (x.day === day && !x.booking) reached[`sameDay${size}`]++;
      if (sales.some((y) => y.to === cur) && x.at < since) { if (stays) reached.returnedKept++; else reached[`returned${size}`]++; } }
    if (sales.some((x) => x.day === day)) reached.twoSalesOneDay++;
    const coming = bookings.filter((b) => b.state === "open" && b.start > now() && (!b.bears || b.bears === cur));
    if (choice === "move" && coming.length && sales.some((x) => x.to === cur) && cur === "fahd") reached.thirdSaleWithBooking++;
    if (choice === "move" && receipts.some((x) => !x.gone && x.day === day && x.owner === cur && Object.entries(x.to).some(([key, c]) => { const y = live().find((z) => z.key === key); return y?.day === day && c < y.c; }))) reached.partPaidOnSaleDay++;
    go("horse.save", k.terms(H, { ownerId: to, ...(asks ? { ownerTransfer: choice } : {}) }), H);
    for (const b of bookings) if (!b.bears || b.bears === cur) {
      if (stays) { if (asks || b.state !== "open") b.bears = cur; }
      else { delete b.bears; if (b.state === "open" && b.start > now()) b.owner = to; } }
    for (const x of slots) if (!x.bears || x.bears === cur) { if (!stays) delete x.bears; else if (x.state !== "done" && x.day < day) x.bears = cur; }
    for (const x of lines) {
      if (x.boarding && x.day === day) { if (sharesOf(x)[cur]) reached.boardingMoved++; continue; }
      const mine = x.gone ? 0 : sharesOf(x)[cur] || 0, keeps = stays ? mine : Math.min(mine, was.paid[x.key] || 0), other = !!x.bears && x.bears !== cur;
      let had = x.fixed.filter((f) => f.o === cur).reduce((n, f) => n + f.c, 0);
      if (keeps > had) x.fixed.push({ o: cur, c: keeps - had });
      else if (!stays) for (const f of [...x.fixed].reverse()) if (f.o === cur && had > keeps) { const cut = Math.min(f.c, had - keeps); f.c -= cut; had -= cut; }
      // باقي البند على مالك ثالث: ما لم يسدده البائع ثابت على المشتري وحده.
      if (!stays && other && mine > keeps) x.fixed.push({ o: to, c: mine - keeps });
      x.fixed = x.fixed.filter((f) => f.c > 0);
      if (!other) { if (!stays) delete x.bears; else if (!x.gone || (x.slot && x.day < day)) x.bears = cur; } }
    sales.push({ day, to, at: k.instant }); cur = to; };
  const ops: [number, () => void | Promise<void>][] = [[7, book], [9, attendance], [2, cancel], [6, () => pay()], [2, () => voidPay()], [4, expense], [4, service], [1, drop], [6, perform], [3, correct], [1, month], [3, lateCommand], [6, () => sell()],
    // حالات المراجعة مقصودة، فلا تُترك للمصادفة: سداد جزئي يوم التسجيل ثم بيع، ومقسوم أُلغيت دفعاته ثم حضوره، وطلب فُتح قبل البيع ووصل بعده.
    [3, () => { const own = live().filter((x) => x.booking && x.day === day && sharesOf(x)[cur] === x.c); if (own.length && account(cur).left > 1842 && !account(cur).credit) { pay(1842); sell("move"); } }],
    // بند اليوم ثم بيع في يومه، بلا سداد أو بجزء أو كامل؛ وبيع ورجوع وبيع لثالث.
    [4, () => { const was = account(cur); if (was.left || was.credit) return; (r.chance(0.5) ? expense : service)(); const left = account(cur).left; if (left > 1842) { const some = r.pick([0, 1842, left]); if (some) pay(some); sell(); } }],
    [3, () => { const first = cur; sell("keep"); sell(r.pick(["move", "keep"]), first); if (cur !== first) return; const left = account(cur).left; if (left && r.chance(0.6)) pay(r.pick([Math.min(3000, left), left])); sell(); }],
    [3, async () => { const x = r.pick(live().filter((y) => y.booking && holders(y).length > 1)), b = x && bookings.find((y) => y.id === x.booking)!; if (!b || b.state === "done") return;
      for (const y of receipts.filter((z) => !z.gone && (z.to[x.key] || holders(x).includes(z.owner)))) voidPay(y); if (!paidOn(x)) clear(await opened(b), false); }],
    [3, async () => { const b = r.pick(canClear().filter((y) => !paidOn(lineOf(y)!))); if (!b) return; const old = await opened(b); sell(); clear(old, true); }],
    [5, async () => { const b = r.pick(canClear()); if (b) clear(await opened(b), false); }], [4, async () => { const b = r.pick(canClear()); if (b) stale.push(await opened(b)); }], [4, () => { if (stale.length) clear(stale.splice(Math.floor(r.next() * stale.length), 1)[0], true); }]];
  const total = ops.reduce((n, [w]) => n + w, 0);
  while (day < "2026-12-12" && steps < 130) {
    if (r.chance(0.3) || hour >= 19) { day = addDays(day, 1); hour = 6; openDay(); } else hour = Math.min(19, hour + r.pick([1, 2, 4]));
    tick++; steps++;
    let at = r.next() * total; for (const [w, op] of ops) { at -= w; if (at < 0) { await op(); break; } }
    check();
  }
  return { steps, compared, differences: "", reached };
}
const SS: any = await import(ROOT + "/functions/src/service-schedule.ts");
const SVC: any = await import(ROOT + "/functions/src/services.ts");
