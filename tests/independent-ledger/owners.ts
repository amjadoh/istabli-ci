// إسطبلي (T-153، مراجعة الدفعة 2): دفتر مستقل لكل مالك وحده: كم عليه من كل حجز ومصروف، وكم سدد، وما يراه. خيل واحد بلا رسوم إيواء ينتقل بين ثلاثة ملاك ويرجع إليهم.
// الدفتر يحسب من الأوامر والقواعد المكتوبة (D-021 وحكم 26 ديسمبر، D-118، D-120، D-121، D-138 بند 6، P-008، P-031)، ولا يستدعي أي حساب من التطبيق: يقرأ أرقامه وصفوفه ليقارنها.
// خارج الدفتر لأن قاعدته لم تُكتب بعد، فلا يولّده: «ينتقل» من مالك رجع إليه الخيل وعليه مبلغ غير مسدد بقي باسمه من ملكه الأول،
// ونقل في يوم سُجّل فيه مصروف بتاريخه.
import { A, D, SE, Sim, addDays, cents, isRefusal, rng, Mismatch, ROOT, type Outcome } from "./kit";
const C: any = await import(ROOT + "/src/booking-confirm.tsx"), PE: any = await import(ROOT + "/functions/src/push-events.ts");
const PEOPLE = ["fahd", "saad", "nasser"], NEUTRAL = "مصروف على الخيل قبل انتقاله إليك";
type Line = { key: string; booking?: string; day: string; at: string; c: number; shares: Record<string, number>; /** ما كان باسمه حين خرج الخيل من ملكه، أو سُجّل عليه وهو ليس مالكه. */ saved: Record<string, number>;
  gone?: boolean; name?: string; allowed?: string[] };
type Booking = { id: string; day: string; start: number; price: number; owner: string; state: "open" | "attended" | "no_show" | "done"; /** من يتحمل رسومه إن سُجّلت؛ بلا قيمة: مالك الخيل وقتها. */ bears?: string; undone?: boolean };
export type Checks = "amount" | "name" | "log" | "notice" | "stale";
const ALL: Checks[] = ["amount", "name", "log", "notice", "stale"];
export async function playOwners(seed: number, checks: readonly Checks[] = ALL): Promise<Outcome & { reached: Record<string, number> }> {
  const r = rng(seed), k = new Sim("o" + seed), on = (x: Checks) => checks.includes(x);
  const reached = { thirdSaleWithBooking: 0, recordedAgainAfterSale: 0, splitUndone: 0, partPaidOnSaleDay: 0, staleRefused: 0, staleAccepted: 0, forgotten: 0 };
  let day = "2026-11-01", hour = 6, tick = 0, compared = 0, steps = 0, cur = "fahd";
  const lines: Line[] = [], bookings: Booking[] = [], receipts: { id: string; owner: string; c: number; day: string; to: Record<string, number>; gone?: boolean }[] = [], sales: { day: string; to: string; at: string }[] = [];
  const secrets: { text: string; allowed: string[] }[] = [], stale: { b: Booking; data: any; seen: string; action: "undo" | "waive" }[] = [];
  const clock = () => `${String(hour).padStart(2, "0")}:${String(tick % 60).padStart(2, "0")}:00`, now = () => Date.parse(`${day}T${clock()}Z`);
  const fail = (text: string): never => { throw new Mismatch(`بذرة ${seed}، ${day} ${clock()}: ${text}\n  آخر الأوامر:\n   ${k.log.slice(-14).join("\n   ")}`); };
  const same = (name: string, app: unknown, want: unknown) => { compared++; if (JSON.stringify(app) !== JSON.stringify(want)) fail(`${name}: التطبيق ${JSON.stringify(app)}، الدفتر ${JSON.stringify(want)}`); };
  const go = (action: string, data: any, id?: string, actor?: any) => { tick++; return k.do(day, action, data, id, clock(), actor); };
  const refused = (action: string, data: any, id?: string, actor?: any) => { const was = k.s; try { go(action, data, id, actor); return ""; } catch (e) { if (!isRefusal(e)) throw e; k.s = was; return (e as Error).message; } };
  const eye = (o: string) => ({ uid: "u_" + o, role: "owner", displayName: o, ownerRecordId: o });
  const ownerOn = (d: string) => sales.filter((x) => x.day <= d).at(-1)?.to || "fahd";
  const live = () => lines.filter((x) => !x.gone);
  /** كشف مالك واحد: كل دفعة على ما سُجّلت عليه بقدر ما بقي باسمه، وما زاد مقدّمة تغطي الأقدم تسجيلًا. */
  function account(o: string) {
    const mine = live().filter((x) => x.shares[o] > 0).sort((a, b) => a.at.localeCompare(b.at)), paid: Record<string, number> = {};
    let credit = 0;
    for (const x of receipts) if (x.owner === o && !x.gone) { credit += x.c; for (const [key, c] of Object.entries(x.to)) paid[key] = (paid[key] || 0) + c; }
    for (const x of mine) { paid[x.key] = Math.min(paid[x.key] || 0, x.shares[o]); credit -= paid[x.key]; }
    for (const x of mine) { const use = Math.min(credit, x.shares[o] - paid[x.key]); paid[x.key] += use; credit -= use; }
    return { mine, paid, credit, left: mine.reduce((n, x) => n + x.shares[o] - paid[x.key], 0) };
  }
  const holders = (x: Line) => PEOPLE.filter((o) => x.shares[o] > 0), paidOn = (x: Line) => PEOPLE.reduce((n, o) => n + (account(o).paid[x.key] || 0), 0);
  const lineOf = (b: Booking) => live().find((x) => x.booking === b.id);
  const H = go("horse.save", { name: "نجمة", ownerId: "fahd", status: "boarding", entryDate: day, dueDate: day, boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [] });
  const price = r.pick([200, 215.59]), noShow = r.pick([37, 100]), late = r.pick([23, 100]), part = (p: number) => Math.round(cents(price) * p / 100);
  go("service.save", { kind: "booking", name: "ركوب", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "14:00", to: "20:00", capacity: 9, visitorPrice: 200, visitorVisible: true, ownerFree: false, ownerPrice: price,
    policy: { freeHours: 12, noShow: "percent", percent: noShow, late: { noShow: "percent", percent: late } } });
  const ride = k.s.services[0], keyOf = (id: string) => { const b = bookings.find((x) => id.includes(x.id)); return b ? b.id : id.replace("expense_", ""); };
  const rowsOf = (items: any[]) => items.filter((x) => cents(x.amount) > 0).map((x) => [keyOf(String(x.id)), cents(x.amount), cents(x.paid), cents(x.remaining)]).sort();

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
        if (o === cur) for (const x of want.mine.filter((y) => y.name)) same(`اسم المصروف في ملف ${o}`, file.some((row: any) => String(row[1]).startsWith(x.allowed!.includes(o) ? x.name! : NEUTRAL) && cents(row[3]) === x.shares[o]), true);
      }
    }
    for (const x of live()) same(`مجموع ${x.key}`, PEOPLE.reduce((n, o) => n + (x.shares[o] || 0), 0), x.c);
  }
  const book = () => { const date = addDays(day, r.pick([0, 1, 1, 2, 3])), time = r.pick(["14:00", "16:00", "18:00", "19:00"]), start = Date.parse(`${date}T${time}:00+03:00`);
    if (start <= now() || date > "2026-11-29" || bookings.some((b) => b.state === "open" && b.start === start)) return;
    const { bookingPolicy } = SVC; const id = go("booking.create", { who: "owner", horseId: H, serviceId: ride.id, date, time, acceptPolicy: true, expectedPrice: price, expectedPolicy: bookingPolicy(ride, price, "owner").text });
    bookings.push({ id, day: date, start, price: cents(price), owner: cur, state: "open" }); };
  /** سطر رسوم جديد على من يتحمل الحجز، وسطر السجل له بمبلغه. */
  const charge = (b: Booking, c: number) => { const who = b.bears || cur;
    if (b.undone && sales.length) reached.recordedAgainAfterSale++;
    lines.push({ key: b.id + "#" + tick, booking: b.id, day, at: k.instant, c, shares: { [who]: c }, saved: who === cur ? {} : { [who]: c } });
    const log = k.s.activities.at(-1); if (on("log")) same("سجل الحجز: لمن وبكم", [log.ownerId, cents(log.amount)], [who, c]); };
  const attendance = () => { const b = r.pick(bookings.filter((x) => x.state === "open" && x.start <= now())); if (!b) return; const attended = r.chance(0.6);
    go("booking.attendance", { attended }, b.id); b.state = attended ? "attended" : "no_show"; charge(b, attended ? b.price : part(noShow)); };
  const cancel = () => { const b = r.pick(bookings.filter((x) => x.state === "open" && x.start > now())); if (!b) return; const fee = b.start - now() < 12 * 3600000 ? part(late) : 0;
    go("booking.cancel", { expectedFee: fee / 100 }, b.id, eye(b.owner)); b.state = "done"; if (fee) charge(b, fee); };
  /** ما يرسله زر التأكيد في بطاقة الموظف الآن. */
  const opened = async (b: Booking) => { let data: any; const buttons: any[] = [], undo = b.state === "attended", walk = (x: any): void => { if (Array.isArray(x)) x.forEach(walk); else if (x?.props) { if (x.type === "button") buttons.push(x); walk(x.props.children); } };
    const x = lineOf(b)!, who = holders(x), reason = `سبب-${b.id}-${tick}-`;
    walk((undo ? C.UndoAttendanceBox : C.WaiveFeeBox)({ b: k.s.bookings.find((y: any) => y.id === b.id), state: k.s, today: day, reason, onReason() {}, onClose() {}, act: async (_a: string, _id: string, sent: any) => { data = sent; return false; } }));
    await buttons.at(-1).props.onClick(); return { b, data, seen: JSON.stringify([x.key, who.map((o) => [o, x.shares[o]])]), action: undo ? "undo" as const : "waive" as const }; };
  const canClear = () => bookings.filter((b) => (b.state === "attended" || b.state === "no_show") && lineOf(b));
  const clear = (req: Awaited<ReturnType<typeof opened>>, old: boolean) => {
    const { b } = req, x = lineOf(b), before = k.s.bookings.find((y: any) => y.id === b.id), seen = x && JSON.stringify([x.key, holders(x).map((o) => [o, x.shares[o]])]), who = x ? holders(x) : [];
    const stateFits = req.action === "undo" ? b.state === "attended" : b.state === "no_show", allowed = !!x && stateFits && seen === req.seen && !paidOn(x);
    if (old && !on("stale") && seen !== req.seen) return;
    const error = refused("booking.fee.waive", req.data, b.id);
    if (old && x && stateFits && !paidOn(x)) reached[allowed ? "staleAccepted" : "staleRefused"]++;
    if (!!error === allowed) fail(`${old ? "طلب قديم" : "طلب"} ${req.action} على ${b.id}: ${error || "قُبل"}، والدفتر ${allowed ? "يقبله" : `يرفضه (فُتح على ${req.seen}، والآن ${seen})`}`);
    if (error) return;
    const c = x!.c; x!.gone = true; if (who.length > 1) reached.splitUndone++;
    if (req.action === "undo") { b.state = "open"; b.undone = true; } else b.state = "done";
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
  const expense = () => { const on = r.chance(0.6) || day === "2026-11-01" ? day : addDays("2026-11-01", Math.floor(r.next() * (Number(day.slice(8)) - 1))), then = ownerOn(on), previous = then !== cur && r.chance(0.5), who = previous ? then : cur, c = r.pick([10000, 7681, 40041]);
    if (on === day && sales.some((x) => x.day === day)) return;
    const name = `علاج-${who}-${tick}-`; if (on < day) reached.forgotten++;
    const id = go("expense.save", { name, cost: c / 100, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: on, ...(then !== cur ? { billedOwner: previous ? "previous" : "current" } : {}) });
    const allowed = on === day ? [cur] : previous ? [then] : then === cur ? [cur] : [];
    lines.push({ key: id, day: on, at: k.instant, c, shares: { [who]: c }, saved: who === cur ? {} : { [who]: c }, name, allowed }); secrets.push({ text: name, allowed }); };
  const sell = (wanted?: string) => { if (live().some((x) => x.name && x.day === day)) return;
    const to = r.pick(PEOPLE.filter((o) => o !== cur)), was = account(cur), stuck = was.mine.some((x) => (x.saved[cur] || 0) > was.paid[x.key]), choice = stuck ? "keep" : wanted || r.pick(["move", "move", "keep"]);
    const coming = bookings.filter((b) => b.state === "open" && b.start > now() && (!b.bears || b.bears === cur));
    if (choice === "move" && coming.length && sales.some((x) => x.to === cur) && cur === "fahd") reached.thirdSaleWithBooking++;
    if (choice === "move" && receipts.some((x) => !x.gone && x.day === day && x.owner === cur && Object.entries(x.to).some(([key, c]) => { const y = live().find((z) => z.key === key); return y?.day === day && c < y.c; }))) reached.partPaidOnSaleDay++;
    go("horse.save", k.terms(H, { ownerId: to, ownerTransfer: choice }), H);
    for (const b of bookings) if (!b.bears || b.bears === cur) {
      if (choice === "keep") b.bears = cur;
      else if (b.state === "open") { delete b.bears; if (b.start > now()) b.owner = to; }
      // سُجّلت رسومه في ملكه الحالي: تتبع اختيار اليوم. وما سُجّل قبله يبقى على من حُفظ باسمه (سؤال مفتوح، أعلى الملف).
      else if (lineOf(b) && lineOf(b)!.at > (sales.at(-1)?.at || "")) delete b.bears; }
    for (const x of was.mine) { const stays = choice === "keep" ? x.shares[cur] : was.paid[x.key], rest = x.shares[cur] - stays; x.shares[cur] = stays; x.saved[cur] = Math.max(x.saved[cur] || 0, stays); if (rest) x.shares[to] = (x.shares[to] || 0) + rest; }
    sales.push({ day, to, at: k.instant }); cur = to; };
  const ops: [number, () => void | Promise<void>][] = [[7, book], [9, attendance], [2, cancel], [6, () => pay()], [2, () => voidPay()], [3, expense], [6, () => sell()],
    // حالات المراجعة مقصودة، فلا تُترك للمصادفة: سداد جزئي يوم التسجيل ثم بيع، ومقسوم أُلغيت دفعاته ثم حضوره، وطلب فُتح قبل البيع ووصل بعده.
    [3, () => { const own = live().filter((x) => x.booking && x.day === day && x.shares[cur] === x.c); if (own.length && account(cur).left > 1842 && !account(cur).credit) { pay(1842); sell("move"); } }],
    [3, async () => { const x = r.pick(live().filter((y) => y.booking && holders(y).length > 1)), b = x && bookings.find((y) => y.id === x.booking)!; if (!b || b.state === "done") return;
      for (const y of receipts.filter((z) => !z.gone && (z.to[x.key] || holders(x).includes(z.owner)))) voidPay(y); if (!paidOn(x)) clear(await opened(b), false); }],
    [3, async () => { const b = r.pick(canClear().filter((y) => !paidOn(lineOf(y)!))); if (!b) return; const old = await opened(b); sell(); clear(old, true); }],
    [5, async () => { const b = r.pick(canClear()); if (b) clear(await opened(b), false); }], [4, async () => { const b = r.pick(canClear()); if (b) stale.push(await opened(b)); }], [4, () => { if (stale.length) clear(stale.splice(Math.floor(r.next() * stale.length), 1)[0], true); }]];
  const total = ops.reduce((n, [w]) => n + w, 0);
  while (day < "2026-11-29" && steps < 90) {
    if (r.chance(0.3) || hour >= 19) { day = addDays(day, 1); hour = 6; } else hour = Math.min(19, hour + r.pick([1, 2, 4]));
    tick++; steps++;
    let at = r.next() * total; for (const [w, op] of ops) { at -= w; if (at < 0) { await op(); break; } }
    check();
  }
  return { steps, compared, differences: "", reached };
}
const SVC: any = await import(ROOT + "/functions/src/services.ts");
