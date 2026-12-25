// دفتر المواعيد المجدولة المستقل (D-012 وD-138، 9): خدمة بالمرة لها أيام وساعة تُحتسب بمرور موعدها ما دام الخيل موجودًا (ويوم خروجه منها)، ما لم يقل الفريق إنها لم تتم.
// والعدد (D-142، نص أمجد: «خدمة محسوبه بعدد معين بالشهر اذا خرج بعد مرتين يدفع حقها»): لا يُحتسب في شهر أكثر من العدد المتفق عليه له، و«لم تتم» والملغى ليسا منه، فيعوّضهما
// موعد لاحق في الشهر نفسه. ومن بطاقة الخيل ينقص ولا يزيد، وعدد شهر لا يغيّر شهرًا قبله.
// ومع خروج بأثر سابق ورجوع يلغي خروجًا خاطئًا وإيقاف الخدمة وإعادتها وتغيير سعرها وفتح الأشهر: مبلغ كل شهر، وبنود كشف المالك، وما يقوله النموذجان قبل الحفظ.
import { A, F, Mismatch, SD, Sim, addDays, at as instantOf, cents, isRefusal, lastDay, months, prevM, rng, type Outcome } from "./kit";
const mo = (d: string) => d.slice(0, 7), weekday = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();
type Session = { day: string; month: string; c: number; state: "due" | "done" | "skip" | "left" };
type Horse = { id: string; stays: { from: string; to: string }[]; price: number; since: string; next: string; sessions: Session[]; /** العدد المتفق عليه من كل شهر تغيّر فيه؛ 0 = كل المواعيد. */ times: Record<string, number> };
export function playSessions(seed: number, { days = 110, tail = 14 } = {}): Outcome {
  let steps = 0, compared = 0;
  const r = rng(seed), day0 = r.pick(["2026-10-01", "2027-12-05", "2028-01-20", "2026-11-12"]), k = new Sim("m" + seed), hour = r.pick([5, 12, 20]), on = r.pick([[0, 1, 2, 3, 4, 5, 6], [0, 2, 4], [1, 5]]);
  const closed = new Set<string>(), reopened = new Set<string>(), frozen = new Map<string, Record<string, number>>(), horses: Horse[] = [];
  let day = day0, clock = 0, first = "";
  // أوامر اليوم تبدأ بين 11:30 و15:30 بتوقيت الرياض: موعد الخامسة مضى، وموعد الثانية عشرة مضى في أيام دون أيام، وموعد الثامنة مساءً لم يأت.
  const start = () => 8 + (Number(day.slice(8)) % 5), stamp = () => `${String(start() + Math.floor((clock + 30) / 60)).padStart(2, "0")}:${String((clock + 30) % 60).padStart(2, "0")}:00`;
  const passed = (d: string) => d < day || (d === day && hour <= start() + 3);
  const here = (h: Horse, d: string) => h.stays.some((s) => d >= s.from && (!s.to || d <= s.to));
  const agreed = (h: Horse, m: string) => h.times[Object.keys(h.times).filter((x) => x <= m).sort().at(-1) || ""] || 0;
  /** في شهر الموعد متسع لمرة أخرى؟ */
  const room = (h: Horse, d: string) => !agreed(h, mo(d)) || h.sessions.filter((x) => mo(x.day) === mo(d) && live(x)).length < agreed(h, mo(d));
  /** كل ما مضى موعده والخيل موجود: يدخل شهره، أو الشهر الحالي إن كان شهره مقفلًا. خيل خرج: حتى يوم خروجه، وما بعده ينتظر رجوعه. */
  const due = () => { for (const h of horses) if (h.price) { const out = h.stays.at(-1)!.to; for (; passed(h.next) && (!out || h.next <= out); h.next = addDays(h.next, 1)) if (h.next >= h.since && on.includes(weekday(h.next)) && here(h, h.next) && !h.sessions.some((x) => x.day === h.next) && room(h, h.next)) h.sessions.push({ day: h.next, month: closed.has(mo(h.next)) ? mo(day) : mo(h.next), c: h.price, state: "due" }); } };
  const live = (x: Session) => x.state === "due" || x.state === "done", total = (h: Horse, m: string) => h.sessions.filter((x) => x.month === m && live(x)).reduce((n, x) => n + x.c, 0);
  const figures = (m: string) => Object.fromEntries(horses.map((h) => [h.id, total(h, m)]));
  const close = () => { if (first) for (const m of months(first, prevM(mo(day)))) if (!closed.has(m) && !reopened.has(m)) { frozen.set(m, figures(m)); closed.add(m); } };
  const fail = (text: string) => { throw new Mismatch(`مواعيد مجدولة، بذرة ${seed} يوم ${day} (كل ${on.length} أيام، الساعة ${hour})\n${text}\n   ` + k.log.slice(-tail).join("\n   ")); };
  const same = (name: string, app: unknown, book: number) => { compared++; if (cents(app) !== book) fail(`${name}: التطبيق ${app}، الدفتر ${book / 100}`); };
  const run = (action: string, data: any, id: string | undefined, effect: (rid: string) => void) => {
    const was = k.s, at = stamp(); clock++; let rid = "";
    try { rid = k.do(day, action, data, id, at); } catch (e) { if (!isRefusal(e)) throw e; k.s = was; return; }
    due(); close(); effect(rid); due(); if (!first) first = mo(day); steps++;
    for (const m of months(mo(day0), mo(day))) {
      const x = closed.has(m) ? frozen.get(m)! : figures(m), f = F.financialSummary(k.s, m, day);
      for (const h of horses) {
        same(`${m} «${k.h(h.id).name}» خدمات التقرير بعد «${action}»`, f.horses.find((y: any) => y.id === h.id)?.serviceExpected ?? 0, x[h.id] || 0);
        const items = A.horseAccount(k.s, k.h(h.id), day, lastDay(m), A.ALL_OWNERS).items.filter((i: any) => i.id.startsWith("service_charge_") && i.month === m);
        same(`${m} «${k.h(h.id).name}» بنود الكشف بعد «${action}»`, items.reduce((n: number, i: any) => n + cents(i.amount), 0) / 100, total(h, m));
      }
    }
  };
  run("service.save", { kind: "horse", name: "سباحة", billing: "per_use", unit: "session", price: 50, schedule: { mode: "auto", days: on, time: `${String(hour).padStart(2, "0")}:00` } }, undefined, () => {});
  const service = k.s.services[0].id;
  const horse = (name: string) => run("horse.save", { name, ownerId: "fahd", status: "boarding", entryDate: day, dueDate: day, boardingFee: 3100, billingPolicy: "per_day", paymentTiming: "end", feeding: [] }, undefined, (id) => { horses.push({ id, stays: [{ from: day, to: "" }], price: 0, since: "", next: day, sessions: [], times: {} }); });
  horse("برق"); horse("ريح");
  const past = (from: string) => { const p = addDays(day, -r.pick([0, 0, 1, 2, 5, 9, 20])); return p < from ? from : p; };
  // الاختيار بعد عدد قائم: هو أو أقل، ومعهما زيادة و«كل المواعيد» لا يقبلهما الخادم.
  const subscribe = (h: Horse) => { const price = r.pick([50, 62.5]), was = h.price ? agreed(h, mo(day)) : 0, times = was ? r.pick([was, was, Math.min(was, 2), was + 1, 0]) : r.pick([0, 0, 2, 3, 4]); run("horse.services.save", { services: [{ serviceId: service, price, times: times || null }] }, h.id, () => {
    if (was && (!times || times > was)) fail(`زاد العدد من ${was} إلى ${times || "كل المواعيد"} من بطاقة الخيل`);
    h.times[mo(day)] = times; if (!h.price) { h.since = passed(day) ? addDays(day, 1) : day; h.next = h.since; } h.price = cents(price); }); };
  const ops: [number, () => void][] = [
    [5, () => { const h = r.pick(horses.filter((x) => !x.stays.at(-1)!.to)); if (h) subscribe(h); }],
    [2, () => { const h = r.pick(horses.filter((x) => x.price && !x.stays.at(-1)!.to)); if (h) run("horse.services.save", { services: [] }, h.id, () => { h.price = 0; }); }],
    [8, () => { const h = r.pick(horses.filter((x) => !x.stays.at(-1)!.to)); if (!h) return; let i = h.stays.length - 1; while (i > 0 && h.stays[i - 1].to === h.stays[i].from) i--; const at = past(h.stays[i].from), after = (state: string) => h.sessions.filter((x) => x.state === state && x.day > at), said = SD.sessionsAtExit(k.s, k.h(h.id), at, instantOf(day, stamp())); due();
      // ما يقوله نموذج الإخراج قبل الحفظ: ما يُلغى، وما أكّده الفريق فيبقى.
      for (const [name, x, list] of [["يُلغى", said.scheduled, after("due")], ["يبقى", said.recorded, after("done")]] as const) { same(`نموذج الإخراج يوم ${at}: عدد ما ${name}`, x.count / 100, list.length); same(`نموذج الإخراج يوم ${at}: مبلغ ما ${name}`, x.amount, list.reduce((n, y) => n + y.c, 0)); }
      run("horse.checkout", { exitDate: at, exitReason: "customer_request" }, h.id, () => { for (const x of after("due")) x.state = "left"; h.stays = h.stays.filter((s, j) => j <= i || s.from < at); h.stays.at(-1)!.to = at; }); }],
    [9, () => { const h = r.pick(horses.filter((x) => x.stays.at(-1)!.to)); if (!h) return; const out = h.stays.at(-1)!.to, at = r.pick([out, day, past(out)]);
      const shown = SD.sessionsOnReturn(k.s, k.h(h.id), at, instantOf(day, stamp())); due(); const before = h.sessions.filter(live).length, n = steps;
      run("horse.restore", { entryDate: at }, h.id, () => { h.stays.push({ from: at, to: "" }); for (const x of h.sessions) if (x.state === "left" && x.day >= at && room(h, x.day)) x.state = "due"; });
      if (steps > n) same(`نموذج الاستعادة من ${out} يوم ${at}: عدد المواعيد`, shown.count / 100, h.sessions.filter(live).length - before); }],
    [5, () => { const h = r.pick(horses), row = h && r.pick((k.h(h.id).serviceCharges || []).filter((x: any) => x.source === "scheduled")) as any; if (!row) return; const skip = r.chance(0.6);
      run("service.performance", { chargeId: row.id, decision: skip ? "skip" : "done", quantity: 1, version: row.version, reason: "تصحيح" }, h.id, () => {
        const x = h.sessions.find((x) => x.day === row.scheduledFor)!; if (!skip && !live(x) && !room(h, x.day)) fail(`«تمت» يوم ${x.day} فوق عدد الشهر`);
        h.sessions.find((x) => x.day === row.scheduledFor)!.state = skip ? "skip" : "done"; }); }],
    [4, () => { const m = r.pick([...closed]); if (m) run("finance.reopen", { month: m, reason: "تصحيح" }, undefined, () => { closed.delete(m); reopened.add(m); }); }],
    [3, () => { const m = r.pick([...reopened]); if (m) run("finance.reclose", { month: m }, undefined, () => { frozen.set(m, figures(m)); reopened.delete(m); closed.add(m); }); }],
    [6, () => run("finance.rollover", {}, undefined, () => {})],
  ];
  const all = ops.reduce((n, [w]) => n + w, 0), last = addDays(day0, days);
  while (day < last) {
    const next = addDays(day, r.pick([0, 0, 1, 1, 2, 4, 9])); if (next > day) { day = next; clock = 0; }
    let x = r.next() * all; for (const [w, op] of ops) if ((x -= w) < 0) { op(); break; }
  }
  return { steps, compared, differences: "" };
}
