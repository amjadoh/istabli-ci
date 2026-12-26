// دفتر المواعيد المستقل: كل بند بموعده وتاريخ إنشائه، والدفعة للأقدم أول. أحداث بترتيبها الزمني، ومقارنة المتأخر والمستحق واللاحق والمقدّمة لكل شهر وللكشف اليوم.
import { Mismatch, OS, Sim, addDays, cents, isRefusal, lastDay, months, nextM, rng, setNow, type Outcome } from "./kit";
const mo = (d: string) => d.slice(0, 7), dim = (m: string) => Number(lastDay(m).slice(8));
type Item = { kind: string; c: number; due: string; at: string; day: string };
export function playDue(seed: number, { events = 60, tail = 14 } = {}): Outcome {
  let compared = 0, steps = 0;
  const r = rng(seed), day0 = r.pick(["2026-10-01", "2026-11-12", "2027-12-05", "2028-01-20"]), timing = r.pick(["start", "end"]), policy = r.pick(["full_month", "per_day"]), fee = r.pick([1000, 3100, 1550.5]);
  const k = new Sim("d" + seed), opening = r.chance(0.4) ? 450 : 0, entry = opening ? addDays(mo(day0) + "-01", -10) : day0, first = opening ? mo(day0) + "-01" : day0;
  let day = day0, clock = 0; const time = () => `${String(8 + Math.floor(clock / 60)).padStart(2, "0")}:${String(clock++ % 60).padStart(2, "0")}:00`;
  const h = k.do(day, "horse.save", { name: "برق", ownerId: "fahd", status: "boarding", entryDate: entry, dueDate: first, boardingFee: fee, billingPolicy: policy, paymentTiming: timing, feeding: [], ...(opening ? { openingAmount: opening } : {}) }, undefined, time());
  k.do(day, "service.save", { kind: "horse", name: "قص حوافر", billing: "per_use", unit: "time", price: 85.75 }, undefined, time());
  // D-112: ما نُسي وتاريخه في شهر مقفل: مبلغه وموعده كأنه وقع يوم تسجيله. اختيار مستقل عن تسلسل البذرة، فتبقى مواعيد البذور السابقة.
  const r2 = rng(seed ^ 0x5bd1e995), dated = () => { const p = addDays(day, -r2.pick([12, 25, 40])); return r2.chance(0.35) && mo(p) < mo(day) && p >= first ? { date: p, countedMonth: mo(day) } : { date: day }; };
  const items: Item[] = [], pays: { c: number; day: string }[] = [];
  if (opening) items.push({ kind: "opening", c: 45000, due: addDays(first, -1), at: addDays(first, -1), day: addDays(first, -1) });
  // موعد بند سُجّل بتاريخ: آخر الشهر، أو (مقدّمًا) أول الشهر التالي؛ وما تاريخه أول الشهر موعده يومه
  const chargeDue = (d: string) => timing === "end" ? lastDay(mo(d)) : d.endsWith("-01") ? d : nextM(mo(d)) + "-01";
  const boardingTo = (m: string): Item[] => months(mo(first), m).map((x) => { const days = x === mo(entry) ? dim(x) - Number(entry.slice(8)) + 1 : dim(x); return { kind: "boarding", c: policy === "per_day" ? Math.round((fee * 100 * days) / dim(x)) : fee * 100, due: timing === "end" ? lastDay(x) : x === mo(entry) && entry > x + "-01" ? entry : x + "-01", at: x + "-01", day: x + "-01" }; });
  /** الحال كما كان يوم `d` وأفقه نهاية الشهر `m`. */
  const at = (d: string, m: string) => {
    const E = lastDay(m), list = [...boardingTo(m), ...items.filter((i) => i.day <= E)].sort((a, b) => a.due.localeCompare(b.due) || a.at.localeCompare(b.at)); let left = pays.filter((p) => p.day <= d).reduce((n, p) => n + p.c, 0);
    const rest = list.map((i) => { const use = Math.min(left, i.c); left -= use; return { ...i, rem: i.c - use }; }), sum = (f: (i: (typeof rest)[0]) => boolean) => rest.filter(f).reduce((n, i) => n + i.rem, 0), inside = (i: Item) => i.due <= E || (i.kind === "expense" && i.day <= d);
    return { late: sum((i) => i.due < d && inside(i)), due: sum((i) => i.due >= d && inside(i)), later: sum((i) => !inside(i)), credit: left, boarding: sum((i) => i.kind === "boarding" && inside(i)), services: sum((i) => i.kind === "service" && inside(i)), expenses: sum((i) => i.kind === "expense" && inside(i)), opening: sum((i) => i.kind === "opening"),
      now: sum((i) => i.due <= d), today: sum((i) => i.due === d), incurred: sum((i) => i.kind === "expense" && i.day <= d && i.due > d) };
  };
  const frozen = new Map<string, any>(); let lastClose = mo(day0);
  const check = (action: string) => {
    const bad: string[] = [], same = (n: string, a: number, c: number) => { compared++; if (cents(a) !== c) bad.push(`${n}: التطبيق ${a}، الدفتر ${c / 100}`); };
    for (const m of months(mo(first), mo(day))) { const x = m === mo(day) ? at(day, m) : frozen.get(m) || at(lastDay(m), m), c = OS.horseMonthBalance(k.s, k.h(h), m, day); for (const f of ["late", "due", "later", "credit", "boarding", "services", "expenses", "opening"]) same(`${m} ${f}`, c[f], (x as any)[f]); same(`${m} total`, c.total, x.late + x.due); }
    const s = OS.horseStatement(k.s, k.h(h), day), x = at(day, mo(day)); same("كشف: المستحق", s.due, x.now); same("كشف: متأخر", s.late, x.late); same("كشف: مستحق اليوم", s.dueToday, x.today); same("كشف: وقع ولم يحل", s.incurred, x.incurred); same("بطاقة المالك: الإجمالي", s.monthCard.total, x.late + x.due); same("بطاقة المالك: متأخر", s.monthCard.late, x.late);
    // «القادم» في بطاقة المالك: كل ما موعده الشهر التالي
    { const n = nextM(mo(day)), E = lastDay(n), list = [...boardingTo(n), ...items].sort((a, b) => a.due.localeCompare(b.due) || a.at.localeCompare(b.at)); let left = pays.reduce((t, p) => t + p.c, 0), up = 0; for (const i of list) { const use = Math.min(left, i.c); left -= use; if (i.due > lastDay(mo(day)) && i.due <= E && !(i.kind === "expense" && i.day <= day)) up += i.c - use; } same("بطاقة المالك: القادم", s.monthCard.upcoming.reduce((t: number, y: any) => t + cents(y.amount), 0) / 100, up); }
    if (bad.length) throw new Mismatch(`مواعيد، بذرة ${seed} بعد «${action}» يوم ${day} (${policy}, ${timing}, ${fee})\n` + bad.slice(0, 14).join("\n") + "\n   " + k.log.slice(-tail).join("\n   "));
  };
  const run = (action: string, data: any, id: string | undefined, effect: (rid: string) => void) => { let rid = ""; try { rid = k.do(day, action, data, id, time()); } catch (e) { if (!isRefusal(e)) throw e; return; } for (const m of months(lastClose, mo(day))) if (m < mo(day) && !frozen.has(m)) frozen.set(m, at(lastDay(m), m)); effect(rid); steps++; check(action); };
  for (let i = 0; i < events; i++) {
    const to = addDays(day, r.pick([0, 1, 1, 2, 3, 6])); if (mo(to) > mo(day)) { day = nextM(mo(day)) + "-01"; clock = 0; setNow(day); run("finance.rollover", {}, undefined, () => {}); } if (to > day) { day = to; clock = 0; }
    const x = r.next();
    if (x < 0.35) { const c = r.pick([500, 1000, 85.75, 2345.67]); run("income.pay", { paymentType: "partial", periods: [], amount: c, paidAt: day, method: "cash", expectedRevision: k.rev(h) }, h, () => pays.push({ c: cents(c), day })); }
    else if (x < 0.6) run("service.record", { serviceId: k.s.services[0].id, horseId: h, quantity: 1, expectedUnitPrice: 85.75, ...dated() }, undefined, () => items.push({ kind: "service", c: 8575, due: chargeDue(day), at: `${day}T${String(8).padStart(2, "0")}:${String(clock).padStart(2, "0")}`, day }));
    else if (x < 0.8) { const c = r.pick([120, 400.41]), { date: incurredAt, ...told } = dated(); run("expense.save", { name: "علاج" + k.n, cost: c, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [h], incurredAt, ...told }, undefined, () => items.push({ kind: "expense", c: cents(c), due: chargeDue(day), at: `${day}T${String(8).padStart(2, "0")}:${String(clock).padStart(2, "0")}`, day })); }
  }
  return { steps, compared, differences: "" };
}
