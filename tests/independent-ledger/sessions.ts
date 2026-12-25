// دفتر مواعيد الخدمة بالمرة المستقل (D-012 وD-138، 9، وD-142): موعد له أيام وساعة يُحتسب بمرور موعده، أو بعد تأكيد الفريق، ما دام الخيل موجودًا (ويوم خروجه منها)، ما لم يقل الفريق إنه لم يتم.
// والعدد من نص الأحكام (D-142): ما وافق عليه مالك الخيل حد شهري، محفوظ هنا لحاله (`limit`) لا يعرف السعر ولا الإيقاف. لا يزيد إلا بطلبه، ولا يتعداه موعد ولا «تمت» ولا تسجيل يدوي،
// ومرة تمت ضمنه لا تضيع: موعد تخطاه الحد يعود بانتظار التأكيد لو تحرر مكان. وعدد أقل مما مضى من مواعيد الشهر يسري من الشهر التالي.
// وكل أمر له حكم مكتوب قبل نداء التطبيق (يُقبل أو يُرفض، `allowed`) يُقارن بما فعله. ثم: مبلغ كل شهر، وبنود الكشف، وما ينتظر التأكيد، وما يقوله النموذجان قبل الحفظ.
import { A, F, Mismatch, SD, Sim, addDays, admin, at as instantOf, cents, isRefusal, lastDay, months, nextM, prevM, rng, type Outcome } from "./kit";
const mo = (d: string) => d.slice(0, 7), weekday = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();
type Manual = { id: string; day: string; month: string; q: number; c: number; live: boolean };
/** due: احتُسب بمرور موعده. wait: ينتظر التأكيد. done/skip: قرار الفريق. left: ألغاه الخروج (`was` حالته قبله، و`back`: رجع الخيل ولم يتسع له العدد). */
type Session = { day: string; month: string; c: number; q: number; state: "due" | "wait" | "done" | "skip" | "left"; was: "due" | "wait"; cover?: Manual; back: boolean };
type Horse = { id: string; stays: { from: string; to: string }[]; price: number; days: number[]; next: string; sessions: Session[]; manual: Manual[]; held: { day: string; c: number }[]; limit: { month: string; times: number }[]; /** سعر هذا الخيل من كل شهر، كما كُتب في أوامره. null: أُوقفت الخدمة. */ prices: { m: string; c: number | null }[] };
export function playSessions(seed: number, { days = 110, tail = 14 } = {}): Outcome & { reached: Record<string, number> } {
  let steps = 0, compared = 0;
  const reached: Record<string, number> = { refused: 0, requeued: 0, covered: 0, manual: 0, deferred: 0, again: 0, confirmed: 0, forgotten: 0 };
  const r2 = rng(seed ^ 0x5bd1e995), r = rng(seed), day0 = r.pick(["2026-10-01", "2027-12-05", "2028-01-20", "2026-11-12"]), k = new Sim("m" + seed), hour = r.pick([5, 12, 20]), on = r.pick([[0, 1, 2, 3, 4, 5, 6], [0, 2, 4], [1, 5]]), mode = r.pick(["auto", "auto", "confirm"]);
  const closed = new Set<string>(), reopened = new Set<string>(), frozen = new Map<string, Record<string, number>>(), horses: Horse[] = [];
  let day = day0, clock = 0, first = "";
  // أوامر اليوم تبدأ بين 11:30 و15:30 بتوقيت الرياض: موعد الخامسة مضى، وموعد الثانية عشرة مضى في أيام دون أيام، وموعد الثامنة مساءً لم يأت.
  const start = () => 8 + (Number(day.slice(8)) % 5), stamp = () => `${String(start() + Math.floor((clock + 30) / 60)).padStart(2, "0")}:${String((clock + 30) % 60).padStart(2, "0")}:00`;
  const passed = (d: string) => d < day || (d === day && hour <= start() + 3);
  const here = (h: Horse, d: string) => h.stays.some((s) => d >= s.from && (!s.to || d <= s.to)), gone = (h: Horse) => !!h.stays.at(-1)!.to;
  // ---------- حد مالك الخيل
  const latest = (h: Horse) => h.limit.at(-1)?.times || 0, limitOf = (h: Horse, m: string) => h.limit.filter((x) => x.month <= m).at(-1)?.times || 0;
  const setLimit = (h: Horse, month: string, times: number) => { h.limit = [...h.limit.filter((x) => x.month < month), { month, times }]; };
  const covers = (x: Session) => x.cover?.live ? x.cover.q : 0, net = (x: Session) => Math.max(0, x.q - covers(x));
  const counted = (x: Session) => x.state === "due" || x.state === "done", live = (x: Session) => counted(x) || x.state === "wait";
  const inMonth = (h: Horse, m: string) => h.sessions.filter((x) => mo(x.day) === m);
  const done = (h: Horse, m: string, but?: Session) => inMonth(h, m).filter((x) => x !== but && counted(x)).reduce((n, x) => n + net(x), 0) + h.manual.filter((x) => x.live && mo(x.day) === m).reduce((n, x) => n + x.q, 0);
  const used = (h: Horse, m: string) => done(h, m) + inMonth(h, m).filter((x) => x.state === "wait").reduce((n, x) => n + net(x), 0);
  const room = (h: Horse, m: string) => limitOf(h, m) ? Math.max(0, limitOf(h, m) - used(h, m)) : Infinity;
  const manualOn = (h: Horse, d: string) => h.manual.find((x) => x.live && x.day === d), bookMonth = (d: string) => [...closed].some((m) => m >= mo(d)) ? mo(day) : mo(d);
  /** ما تخطاه الحد أو لم يتسع له عند الرجوع، وتحرر له مكان: الأقدم أولًا، بانتظار التأكيد دائمًا. */
  const recall = (h: Horse) => {
    const list = [...h.sessions.filter((x) => x.back && x.state === "left").map((s) => ({ day: s.day, s, c: 0 })), ...h.held.filter((x) => !h.sessions.some((s) => s.day === x.day)).map((x) => ({ day: x.day, s: undefined, c: x.c }))].sort((a, b) => a.day.localeCompare(b.day));
    for (const { day: d, s, c } of list) {
      if (room(h, mo(d)) < 1 || !here(h, d) || (!s && manualOn(h, d))) continue;
      reached.requeued++;
      if (s) Object.assign(s, { state: "wait", was: "wait", back: false, q: 1 }); else h.sessions.push({ day: d, month: bookMonth(d), c, q: 1, state: "wait", was: "wait", back: false });
    }
  };
  /** كل ما مضى موعده والخيل موجود: يدخل شهره، أو الشهر الحالي إن كان شهره مقفلًا. خيل خرج: حتى يوم خروجه، وما بعده ينتظر رجوعه. */
  const due = () => { for (const h of horses) { recall(h); if (!h.price) continue; const out = h.stays.at(-1)!.to;
    for (; passed(h.next) && (!out || h.next <= out); h.next = addDays(h.next, 1)) { const d = h.next; if (!h.days.includes(weekday(d)) || !here(h, d) || h.sessions.some((x) => x.day === d)) continue;
      const cover = manualOn(h, d), state = mode === "confirm" && !cover ? "wait" : "due"; if (cover) reached.covered++;
      if (!cover && !room(h, mo(d))) h.held.push({ day: d, c: h.price }); else h.sessions.push({ day: d, month: bookMonth(d), c: h.price, q: 1, state, was: state, cover, back: false }); } } };
  const total = (h: Horse, m: string) => h.sessions.filter((x) => x.month === m && counted(x)).reduce((n, x) => n + x.c * net(x), 0) + h.manual.filter((x) => x.live && x.month === m).reduce((n, x) => n + x.c * x.q, 0);
  const figures = (m: string) => Object.fromEntries(horses.map((h) => [h.id, total(h, m)]));
  const close = () => { if (first) for (const m of months(first, prevM(mo(day)))) if (!closed.has(m) && !reopened.has(m)) { frozen.set(m, figures(m)); closed.add(m); } };
  const fail = (text: string) => { throw new Mismatch(`مواعيد مجدولة، بذرة ${seed} يوم ${day} (${mode}، كل ${on.length} أيام، الساعة ${hour})\n${text}\n   ` + k.log.slice(-tail).join("\n   ")); };
  const same = (name: string, app: unknown, book: number) => { compared++; if (cents(app) !== book) fail(`${name}: التطبيق ${app}، الدفتر ${book / 100}`); };
  /** `allowed`: حكم الأمر من نص القواعد، يُحسب بعد تجهيز اليوم وقبل النداء. بلا حكم: أمر لا يخص هذا الدفتر. */
  const run = (action: string, data: any, id: string | undefined, effect: (rid: string) => void, allowed?: () => boolean, actor: any = admin) => {
    const was = k.s, at = stamp(); clock++; due(); close(); const expected = allowed?.(); let rid = "", refusal = "";
    try { rid = k.do(day, action, data, id, at, actor); } catch (e) { if (!isRefusal(e)) throw e; k.s = was; refusal = (e as Error).message; k.log.push(`${day} رُفض ${action} ${JSON.stringify(data).slice(0, 140)}: ${refusal}`); }
    if (expected !== undefined) { compared++; if (expected === !!refusal) fail(`«${action}» ${JSON.stringify(data)}: ${expected ? "يُقبل بنص القاعدة، ورفضه التطبيق: " + refusal : "يُرفض بنص القاعدة، وقبله التطبيق"}`); }
    if (refusal) { if (expected === false) reached.refused++; return false; }
    effect(rid); due(); if (!first) first = mo(day); steps++;
    for (const h of horses) { const waiting = (k.h(h.id).serviceCharges || []).filter((x: any) => x.source === "scheduled" && x.pending && !x.cancelled).map((x: any) => x.scheduledFor).sort().join(), book = h.sessions.filter((x) => x.state === "wait").map((x) => x.day).sort().join();
      compared++; if (waiting !== book) fail(`«${k.h(h.id).name}» ما ينتظر التأكيد بعد «${action}»: التطبيق ${waiting || "-"}، الدفتر ${book || "-"}`);
      for (const m of new Set(h.sessions.map((x) => mo(x.day)))) if (limitOf(h, m) && done(h, m) > limitOf(h, m)) fail(`«${k.h(h.id).name}» ${m}: ${done(h, m)} مرة والحد ${limitOf(h, m)}`); }
    for (const m of months(mo(day0), mo(day))) {
      const x = closed.has(m) ? frozen.get(m)! : figures(m), f = F.financialSummary(k.s, m, day);
      for (const h of horses) {
        same(`${m} «${k.h(h.id).name}» خدمات التقرير بعد «${action}»`, f.horses.find((y: any) => y.id === h.id)?.serviceExpected ?? 0, x[h.id] || 0);
        const items = A.horseAccount(k.s, k.h(h.id), day, lastDay(m), A.ALL_OWNERS).items.filter((i: any) => i.id.startsWith("service_charge_") && i.month === m);
        same(`${m} «${k.h(h.id).name}» بنود الكشف بعد «${action}»`, items.reduce((n: number, i: any) => n + cents(i.amount), 0) / 100, total(h, m));
      }
    }
    return true;
  };
  run("service.save", { kind: "horse", name: "سباحة", billing: "per_use", unit: "session", price: 50, schedule: { mode, days: on, time: `${String(hour).padStart(2, "0")}:00` } }, undefined, () => {});
  const service = k.s.services[0].id, owner = { uid: "fahd", role: "owner", displayName: "فهد", ownerRecordId: "fahd" }, staff = { uid: "st", role: "employee", displayName: "سالم" };
  const horse = (name: string) => run("horse.save", { name, ownerId: "fahd", status: "boarding", entryDate: day, dueDate: day, boardingFee: 3100, billingPolicy: "per_day", paymentTiming: "end", feeding: [] }, undefined, (id) => { horses.push({ id, stays: [{ from: day, to: "" }], price: 0, days: on, next: day, sessions: [], manual: [], held: [], limit: [], prices: [] }); });
  horse("برق"); horse("ريح");
  /** سعر المرة لتسجيل بيد يوم `d`: سعر الخيل في شهره، وإلا سعر الدليل (50.00 من أول أمر، لا يتغيّر هنا). */
  const setPrice = (h: Horse, c: number | null) => { h.prices = [...h.prices.filter((x) => x.m < mo(day)), { m: mo(day), c }]; }, priceOn = (h: Horse, d: string) => h.prices.filter((x) => x.m <= mo(d)).at(-1)?.c ?? 5000;
  const past = (from: string) => { const p = addDays(day, -r.pick([0, 0, 1, 2, 5, 9, 20])); return p < from ? from : p; };
  const someDays = () => on.length > 1 && r.chance(0.4) ? on.slice(0, r.pick([1, on.length - 1])) : on, begin = (h: Horse, price: number, list: number[]) => { h.next = passed(day) ? addDays(day, 1) : day; h.price = price; h.days = list; };
  /** من بطاقة الخيل: السعر والأيام، والعدد هو أو أقل. ومعهما زيادة و«كل المواعيد» وأيام لا تكفي: تُرفض. خدمة أُوقفت تعود بحدها. */
  const save = (h: Horse) => { const price = r.pick([50, 62.5]), list = someDays(), was = latest(h), times = r.chance(0.3) ? undefined : was ? r.pick([was, Math.max(1, was - 1), 1, was + 1, null]) : r.pick([null, 1, 2, 3, 4]), next = times === undefined ? was : times || 0;
    const allowed = !(was && (!next || next > was)) && (!next || list.length * 4 >= next);
    run("horse.services.save", { services: [{ serviceId: service, price, days: list, ...(times === undefined ? {} : { times }) }] }, h.id, () => {
      if (next !== was) { const late = next < used(h, mo(day)); if (late) reached.deferred++; setLimit(h, late ? nextM(mo(day)) : mo(day), next); }
      setPrice(h, cents(price)); if (h.price) { h.price = cents(price); h.days = list; } else { if (was) reached.again++; begin(h, cents(price), list); } }, () => allowed); };
  /** طلب مالك الخيل لخدمة ليست على خيله: عدده هو الحد من هذا الشهر، زاد أو نقص، وما مضى فوقه لا يُلغى ولا يُزاد عليه. */
  const request = (h: Horse) => { const times = r.pick([0, 1, 2, 3, 4]), list = times > 4 ? on : someDays(); 
    // الطلب نفسه لا يمس الحسابات، فلا يُقارن بعده؛ والموافقة عليه تُقارن.
    const id = k.do(day, "service.add.request", { serviceId: service, expectedPrice: 50, expectedSchedule: k.s.services[0].schedule, ...(times ? { times } : {}) }, h.id, stamp(), owner); clock++;
    run("service.add.review", { decision: "approve", price: 50, days: list }, id, () => { const m = mo(day), gone = used(h, m); setLimit(h, m, times && Math.max(times, gone)); if (times && gone > times) setLimit(h, nextM(m), times);
      h.held = h.held.filter((x) => mo(x.day) < m); begin(h, 5000, list); setPrice(h, 5000); }, () => true); };
  const openFrom = (m: string, books: Set<string>) => ![...books].some((x) => x >= m);
  const scheduled = (h: Horse) => (k.h(h.id).serviceCharges || []).filter((x: any) => x.source === "scheduled") as any[];
  /** قرار الفريق: «لم تتم» ولو متأخرًا، و«تمت» بكمية. مالك الإسطبل، والموظف في تسجيل أول قرار وفي تصحيح لا يغيّر مبلغًا. */
  const decide = (h: Horse, row: any, skip: boolean, times: number) => { const q = skip ? 0 : times, who = r.chance(0.3) ? staff : admin, x = () => h.sessions.find((y) => y.day === row.scheduledFor)!;
    const before = () => counted(x()) ? x().c * net(x()) : 0, after = () => skip ? 0 : x().c * Math.max(0, q - covers(x()));
    run("service.performance", { chargeId: row.id, decision: skip ? "skip" : "done", quantity: q || 1, version: row.version, reason: "تصحيح" }, h.id, () => Object.assign(x(), { state: skip ? "skip" : "done", q, back: false }), () => {
      const books = who === staff ? new Set([...closed, ...reopened]) : closed, limit = limitOf(h, mo(x().day)); if (books.has(x().month)) return false;
      if (!skip && limit && q > covers(x()) + Math.max(0, limit - done(h, mo(x().day), x()))) return false;
      if (before() === after()) return true;
      return openFrom(x().month, books) && !(who === staff && x().state !== "wait"); }, who); };
  const ops: [number, () => void][] = [
    [5, () => { const h = r.pick(horses.filter((x) => !gone(x))); if (h) save(h); }],
    [2, () => { const h = r.pick(horses.filter((x) => !gone(x) && !x.price)); if (h) request(h); }],
    [2, () => { const h = r.pick(horses.filter((x) => x.price && !gone(x))); if (h) run("horse.services.save", { services: [] }, h.id, () => { h.price = 0; setPrice(h, null); }, () => true); }],
    // تسجيل يدوي لخيل لا جدول عليه: بحده، ولو أُوقفت الخدمة. ويغطي موعد يومه إن رُبط الجدول بعده.
    [5, () => { const h = r.pick(horses.filter((x) => !x.price && !gone(x))); if (!h) return; const free = room(h, mo(day)), d = r.pick([day, day, day, past(h.stays.at(-1)!.from)]), q = free > 0 && free < 4 && r.chance(0.5) ? free : r.pick([1, 1, 2]), price = priceOn(h, d) / 100;
      // والشهر المرسل غير الذي يُحتسب فيه (شهره أُعيد فتحه والمعروض شهر اليوم): يُرفض (D-148، حكم 8؛ البذرة 123042).
      // D-112: شهره مقفل، أو بعده شهر مقفل: مبلغه في شهر تسجيله، وعدده في شهر الموعد. ويُقبل لمن عُرض عليه شهر الاحتساب. البذرة 2 كما كانت.
      const told = seed !== 2 && r2.chance(0.7), late = () => !openFrom(mo(d), closed);
      run("service.record", { horseId: h.id, serviceId: service, quantity: q, date: d, expectedUnitPrice: price, ...(told ? { countedMonth: mo(day) } : {}) }, undefined, (id) => { reached.manual++; if (late()) reached.forgotten++; h.manual.push({ id, day: d, month: late() ? mo(day) : mo(d), q, c: cents(price), live: true }); }, () => (told ? late() || mo(d) === mo(day) : !late()) && q <= room(h, mo(d)));
      if (r.chance(0.8) && h.manual.at(-1)?.day === day) save(h); }],
    [4, () => { const h = r.pick(horses.filter((x) => x.manual.some((y) => y.live))); if (!h) return; const over = h.sessions.filter((x) => x.cover?.live).map((x) => x.cover!), m = r.pick(over.length && r.chance(0.7) ? over : h.manual.filter((x) => x.live));
      // موعد أكّده الفريق فوق ما غطّاه اليدوي: إلغاء اليدوي يعيد مبلغه كاملًا.
      const slot = scheduled(h).find((x) => x.coveredBy === m.id); if (slot && r.chance(0.6)) { decide(h, slot, false, r.pick([1, 2])); reached.confirmed++; }
      run("service.record.cancel", { chargeId: m.id, reason: "تكرار" }, h.id, () => { m.live = false; for (const x of h.sessions) if (x.cover === m) { x.cover = undefined; if (x.state === "due") Object.assign(x, { state: "wait", was: "wait" }); else if (x.state === "left") x.was = "wait"; } }, () => openFrom(m.month, closed)); }],
    [8, () => { const h = r.pick(horses.filter((x) => !gone(x))); if (!h) return; let i = h.stays.length - 1; while (i > 0 && h.stays[i - 1].to === h.stays[i].from) i--; const at = past(h.stays[i].from), said = SD.sessionsAtExit(k.s, k.h(h.id), at, instantOf(day, stamp())); due();
      const after = h.sessions.filter((x) => x.day > at && (x.state === "due" || x.state === "wait")), kept = h.sessions.filter((x) => x.day > at && x.state === "done" && !(x.cover && !net(x))), money = (x: Session) => counted(x) ? x.c * net(x) : 0;
      // ما يقوله نموذج الإخراج قبل الحفظ: ما يُلغى، وما سجّله الفريق فيبقى. موعد يغطيه تسجيل يدوي يُذكر بتسجيله.
      const shown = after.filter((x) => !x.cover), byHand = h.manual.filter((x) => x.live && x.day > at);
      same(`نموذج الإخراج يوم ${at}: عدد ما يُلغى`, said.scheduled.count / 100, shown.length); same(`نموذج الإخراج يوم ${at}: مبلغ ما يُلغى`, said.scheduled.amount, shown.reduce((n, y) => n + money(y), 0));
      same(`نموذج الإخراج يوم ${at}: عدد ما يبقى`, said.recorded.count / 100, kept.length + byHand.length); same(`نموذج الإخراج يوم ${at}: مبلغ ما يبقى`, said.recorded.amount, kept.reduce((n, y) => n + money(y), 0) + byHand.reduce((n, y) => n + y.c * y.q, 0));
      run("horse.checkout", { exitDate: at, exitReason: "customer_request" }, h.id, () => { for (const x of after) Object.assign(x, { was: x.state, state: "left", back: false }); h.stays = h.stays.filter((s, j) => j <= i || s.from < at); h.stays.at(-1)!.to = at; }); }],
    [9, () => { const h = r.pick(horses.filter(gone)); if (!h) return; const out = h.stays.at(-1)!.to, at = r.pick([out, day, past(out)]);
      const shown = SD.sessionsOnReturn(k.s, k.h(h.id), at, instantOf(day, stamp())); due(); const had = new Set(h.sessions.filter(live));
      if (run("horse.restore", { entryDate: at }, h.id, () => { h.stays.push({ from: at, to: "" }); for (const x of h.sessions.filter((x) => x.state === "left" && x.day >= at).sort((a, b) => a.day.localeCompare(b.day))) if (!x.cover && room(h, mo(x.day)) < 1) x.back = true; else Object.assign(x, { state: x.was, back: false }); })) {
        const added = h.sessions.filter((x) => live(x) && !had.has(x)); same(`نموذج الاستعادة من ${out} يوم ${at}: عدد المواعيد`, shown.count / 100, added.filter(counted).length); same(`نموذج الاستعادة من ${out} يوم ${at}: ما ينتظر`, shown.waiting / 100, added.filter((x) => x.state === "wait").length); } }],
    [14, () => { const h = r.pick(horses), rows = h ? scheduled(h) : [], over = rows.filter((x) => x.coveredBy), row = r.pick(over.length && r.chance(0.4) ? over : rows); if (row) decide(h, row, r.chance(0.45), r.pick([1, 1, 1, 2, 3])); }],
    [4, () => { const m = r.pick([...closed]); if (m) run("finance.reopen", { month: m, reason: "تصحيح" }, undefined, () => { closed.delete(m); reopened.add(m); }); }],
    [3, () => { const m = r.pick([...reopened]); if (m) run("finance.reclose", { month: m }, undefined, () => { frozen.set(m, figures(m)); reopened.delete(m); closed.add(m); }); }],
    [6, () => run("finance.rollover", {}, undefined, () => {})],
  ];
  const all = ops.reduce((n, [w]) => n + w, 0), last = addDays(day0, days);
  while (day < last) {
    const next = addDays(day, r.pick([0, 0, 1, 1, 2, 4, 9])); if (next > day) { day = next; clock = 0; }
    let x = r.next() * all; for (const [w, op] of ops) if ((x -= w) < 0) { op(); break; }
  }
  return { steps, compared, differences: "", reached };
}
