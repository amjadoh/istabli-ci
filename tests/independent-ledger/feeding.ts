// دفتر المخزون المستقل: تغذية تلقائية كل يوم، وارد أول صادر أول، مع خروج بأثر سابق ورجوع وجرد وتصحيح شراء وفتح أشهر. يومية من الأوامر نفسها بلا دوال حساب من المشروع.
import { F, FS, Mismatch, Sim, addDays, cents, isRefusal, lastDay, months, prevM, rng, setNow, type Outcome } from "./kit";
const mo = (d: string) => d.slice(0, 7);
/** `gap`: كمية صُحّحت في الفاتورة بعد جرد، فلم تدخل المتوفر: فرق جرد في شهر الشراء (D-131). */
type Part = { kind: "feed" | "manual" | "count" | "gap"; day: string; qty: number; horse?: string; back?: boolean; posts?: Post[] };
type Post = { m: string; a: string; home: string; c: number };
type Lot = { id: string; month: string; qty: number; total: number; parts: Part[]; posts: Post[]; bought: boolean; counted?: boolean };
const p6 = (n: number) => Math.round(n * 1e6) / 1e6;
class Stock {
  lots: Lot[] = []; j: Record<string, Record<string, number>> = {}; closed = new Set<string>(); reopened = new Set<string>(); frozen = new Map<string, any>(); first = "";
  post(l: Lot, m: string, a: string, home: string, c: number, part?: Part) { if (!c) return; if (this.closed.has(m)) throw new Error("قيد في شهر مقفل " + m + " " + a); const x: Post = { m, a, home, c }; l.posts.push(x); if (part) (part.posts ||= []).push(x); this.add(m, a, c); }
  add(m: string, a: string, c: number) { (this.j[m] ||= {})[a] = ((this.j[m] || {})[a] || 0) + c; }
  at(m: string, a: string) { return this.j[m]?.[a] || 0; }
  free(l: Lot) { return p6(l.qty - l.parts.filter((p) => !p.back).reduce((n, p) => n + p.qty, 0)); }
  have() { return p6(this.lots.reduce((n, l) => n + this.free(l), 0)); }
  acct(p: Part) { return p.kind === "feed" ? "feed:" + p.horse : p.kind === "gap" ? "count" : p.kind; }
  value(l: Lot, q: number, total = l.total, qty = l.qty) { return Math.round((total * q) / qty); }
  take(kind: Part["kind"], day: string, qty: number, horse?: string) {
    let left = qty;
    for (const l of this.lots) { const q = Math.min(this.free(l), left); if (q <= 0) continue; const p: Part = { kind, day, qty: q, horse }; l.parts.push(p); this.post(l, mo(day), this.acct(p), mo(day), this.value(l, q), p); left = p6(left - q); if (!left) return; }
    throw new Error("نقص في الدفتر");
  }
  /** تغذية تُعاد: يزول كل قيد لها من شهره، ومنه تسوية سعرها. الخروج لا يُقبل وبعده شهر مقفل، فكلها في أشهر مفتوحة. */
  giveBack(horse: string, after: string, counted: string) { for (const l of this.lots) for (const p of l.parts) if (p.kind === "feed" && p.horse === horse && !p.back && p.day > after && p.day > counted) { p.back = true; for (const x of p.posts || []) { if (this.closed.has(x.m)) throw new Error("إعادة تغذية لها قيد في شهر مقفل " + x.m); this.add(x.m, x.a, -x.c); x.c = 0; } } }
  add_(id: string, qty: number, total: number, month: string, bought: boolean) { const l: Lot = { id, month, qty, total, parts: [], posts: [], bought }; this.lots.push(l); return l; }
  fix(id: string, qty: number, total: number, today: string) {
    const l = this.lots.find((x) => x.id === id)!, open = !this.closed.has(l.month), here = open ? l.month : mo(today);
    if (open) for (const x of l.posts) if (x.m !== x.home && !this.closed.has(x.m) && !this.closed.has(x.home)) { this.add(x.m, x.a, -x.c); this.add(x.home, x.a, x.c); x.m = x.home; }
    if (open) for (const x of this.qposts) if (x.id === id && x.m !== x.home && !this.closed.has(x.m)) x.m = x.home;
    this.post(l, here, "buy", l.month, total - l.total);
    // الجرد بعد الشراء يغلب: تصحيح الكمية لا يغيّر المتوفر.
    const gap = l.parts.find((p) => p.kind === "gap"), missing = p6((gap?.qty || 0) + qty - l.qty);
    if (!l.counted) this.qposts.push({ id, m: here, home: l.month, q: qty - l.qty });
    else if (missing || gap) { this.post(l, here, "count", l.month, this.value(l, missing, total, qty) - (gap ? this.value(l, gap.qty) : 0)); if (gap) gap.qty = missing; else l.parts.push({ kind: "gap", day: l.month + "-01", qty: missing }); }
    for (const p of l.parts) if (!p.back && p.kind !== "gap") { const m = mo(p.day), d = this.value(l, p.qty, total, qty) - this.value(l, p.qty); this.post(l, this.closed.has(m) ? mo(today) : m, this.acct(p), m, d, p); }
    l.qty = qty; l.total = total;
  }
  sum(m: string, a: string) { return Object.entries(this.j[m] || {}).filter(([k]) => k === a || (a === "feed" && k.startsWith("feed:"))).reduce((n, [, c]) => n + c, 0); }
  end(m: string) { return Object.keys(this.j).filter((x) => x <= m).reduce((n, x) => n + this.at(x, "buy") + this.at(x, "found") - this.sum(x, "feed") - this.at(x, "manual") - this.at(x, "count"), 0); }
  qposts: { id: string; m: string; home: string; q: number }[] = [];
  qtyEnd(m: string) { const E = lastDay(m); return p6(this.qposts.filter((x) => x.m <= m).reduce((n, x) => n + x.q, 0) - this.lots.reduce((n, l) => n + l.parts.filter((p) => !p.back && p.kind !== "gap" && p.day <= E).reduce((k, p) => k + p.qty, 0), 0)); }
  figures(m: string, horses: string[]) { return { feed: this.sum(m, "feed"), by: Object.fromEntries(horses.map((h) => [h, this.at(m, "feed:" + h)])), manual: this.at(m, "manual"), count: this.at(m, "count"), buy: this.at(m, "buy"), open: this.end(prevM(m)), end: this.end(m), qty: this.qtyEnd(m) }; }
}
export function playFeeding(seed: number, { days = 100, tail = 14 } = {}): Outcome {
  let steps = 0, compared = 0;
  const r = rng(seed), day0 = r.pick(["2026-10-01", "2027-12-01", "2028-01-10", "2026-11-20"]), k = new Sim("f" + seed), b = new Stock(); let day = day0, clock = 0, counted = "", through = "", from = "";
  const time = () => `${String(8 + Math.floor(clock / 60)).padStart(2, "0")}:${String(clock++ % 60).padStart(2, "0")}:00`;
  const horses: { id: string; q: number; since: string; stays: { from: string; to: string }[] }[] = [];
  const here = (h: (typeof horses)[0], d: string) => h.stays.some((s) => d >= s.from && (!s.to || d <= s.to));
 
  const close = (d: string) => { if (b.first) for (const m of months(b.first, prevM(mo(d)))) if (!b.closed.has(m) && !b.reopened.has(m)) { b.frozen.set(m, b.figures(m, horses.map((h) => h.id))); b.closed.add(m); } };
  /** الصرف الليلي لكل يوم انقضى، بمن كان موجودًا وقت التشغيل. */
  const nightly = (d: string) => { if (!from) return; let x = through ? addDays(through, 1) : from; if (x < from) x = from; for (; x < d; x = addDays(x, 1)) { for (const h of [...horses].sort((a, c) => a.id.localeCompare(c.id))) if (x >= h.since && here(h, x)) b.take("feed", x, h.q, h.id); through = x; } };
  const run = (action: string, data: any, id: string | undefined, effect: (rid: string) => void) => {
    const was = k.s; let rid = ""; try { rid = k.do(day, action, data, id, time()); } catch (e) { if (!isRefusal(e)) throw e; k.s = was; return false; }
    if (action !== "stock.move") close(day); effect(rid); if (action !== "stock.move" && !b.first) b.first = mo(day); steps++; check(action); return true;
  };
  function check(action: string) {
    const bad: string[] = [], same = (n: string, a: unknown, c: number) => { compared++; if ((a === null || a === undefined ? NaN : cents(a)) !== c) bad.push(`${n}: التطبيق ${a}، الدفتر ${c / 100}`); };
    let feedAll = 0;
    for (const m of months(mo(day0), mo(day))) {
      const x = b.closed.has(m) ? b.frozen.get(m) : b.figures(m, horses.map((h) => h.id)), f = F.financialSummary(k.s, m, day), c = f.consumption, st = b.closed.has(m) ? "مقفل" : b.reopened.has(m) ? "معاد فتحه" : "مفتوح", n = (t: string) => `${m} (${st}) ${t}`;
      same(n("تغذية"), c.feed, x.feed); same(n("يدوي"), c.manual, x.manual); same(n("فرق جرد"), c.countDifference, x.count); same(n("مشتريات"), f.invoicePurchases, x.buy); same(n("أول"), f.openingStockValue, x.open); same(n("آخر"), f.stockValue, x.end);
      if (f.stockQuantities) same(n("كمية"), Object.values(f.stockQuantities)[0] || 0, cents(x.qty));
      for (const h of horses) { same(n(`${k.h(h.id).name} تغذية`), (c.horseCents[h.id] || 0) / 100, x.by[h.id] || 0); const row = f.horses.find((y: any) => y.id === h.id); same(n(`${k.h(h.id).name} صف التقرير`), row?.food ?? 0, x.by[h.id] || 0); same(n(`${k.h(h.id).name} بنود التغذية`), (row?.foodItems || []).reduce((t: number, y: any) => t + cents(y.amount), 0) / 100, x.by[h.id] || 0); }
      feedAll += x.feed; if (bad.length) break;
    }
    if (bad.length) throw new Mismatch(`مخزون، بذرة ${seed} بعد «${action}» يوم ${day}\n` + bad.slice(0, 12).join("\n") + "\n   " + k.log.slice(-tail).join("\n   "));
  }
  const BILL: [number, number][] = [[40, 400], [40, 600], [40, 480], [60, 600], [60, 720], [50, 650]];
  const horse = (name: string, entry: string) => { const q = r.pick([0.25, 0.5, 1]); return run("horse.save", { name, ownerId: "fahd", status: "boarding", entryDate: entry, dueDate: entry, boardingFee: 1000, billingPolicy: "per_day", paymentTiming: "end", feeding: [{ mealTypeId: meal, quantity: q, frequency: "daily" }] }, undefined, (rid) => { horses.push({ id: rid, q, since: from ? day : "0000", stays: [{ from: entry, to: "" }] }); }); };
  run("meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }, undefined, () => {}); const meal = k.s.mealTypes[0].id;
  const purchase = (paidAt: string) => { const [q, t] = r.pick(BILL); run("stock.purchase", { amount: q, total: t, paidAt, method: "cash", confirmSimilar: true }, meal, (rid) => { const l = b.add_(rid, q, cents(t), mo(paidAt), true); b.qposts.push({ id: rid, m: mo(paidAt), home: mo(paidAt), q }); b.post(l, l.month, "buy", l.month, l.total); }); };
  purchase(day); purchase(day); horse("برق", day); horse("ريح", day);
  run("stock.reconcile", { actualQuantity: b.have(), reason: "تفعيل", activate: true }, meal, () => { from = addDays(day, 1); through = day; counted = day; for (const l of b.lots) l.counted = true; });
  /** بعد كل جرد: ما قبله لا يُعاد إلى المخزون، ولا يغيّره تصحيح كمية شراء. */
  const recount = () => { counted = day; through = day; for (const l of b.lots) l.counted = true; };
  const past = () => { const p = addDays(day, -r.pick([0, 1, 3, 10, 25, 38])); return p < day0 ? day0 : p; };
  const ops: [number, () => void][] = [
    [5, () => purchase(past())],
    [7, () => { const l = r.pick(b.lots.filter((x) => x.bought)), [q, t] = r.pick(BILL), src = k.s.inventoryTransactions.find((x: any) => x.id === l.id); run("stock.purchase.correct", { amount: q, total: t, reason: "فاتورة", expectedCorrectionId: src.latestCorrectionId || l.id }, l.id, () => b.fix(l.id, q, cents(t), day)); }],
    [3, () => { const q = r.pick([1, 2.5]); if (q > b.have()) return; run("stock.move", { type: "remove", amount: q, reason: "صرف" }, meal, () => b.take("manual", day, q)); }],
    [3, () => { const less = r.pick([1, 2, 0.5]); if (b.have() < less + 5) return; run("stock.reconcile", { actualQuantity: p6(b.have() - less), reason: "جرد", activate: true }, meal, () => { b.take("count", day, less); recount(); }); }],
    [2, () => { const more = r.pick([1, 3, 0.5]), price = r.pick([10, 12]); run("stock.reconcile", { actualQuantity: p6(b.have() + more), reason: "جرد", activate: true, costMode: "price", unitPrice: price }, meal, (rid) => { const l = b.add_(rid, more, price * more * 100, mo(day), false); b.qposts.push({ id: rid, m: mo(day), home: mo(day), q: more }); b.post(l, mo(day), "count", mo(day), -l.total); recount(); }); }],
    [6, () => { const h = r.pick(horses.filter((x) => k.h(x.id).status === "boarding")); if (!h) return; const at = r.pick([day, past(), past()]); if (at < h.stays.at(-1)!.from) return; run("horse.checkout", { exitDate: at, exitReason: "customer_request" }, h.id, () => { h.stays.at(-1)!.to = at; b.giveBack(h.id, at, counted); }); }],
    [6, () => { const h = r.pick(horses.filter((x) => k.h(x.id).status === "archived")); if (!h) return; const at = r.pick([day, h.stays.at(-1)!.to]); run("horse.restore", { entryDate: at }, h.id, () => { h.stays.push({ from: at, to: "" }); }); }],
    [2, () => { if (horses.length < 5) horse("خيل" + k.n, r.pick([day, past()])); }],
    [7, () => { const m = r.pick([...b.closed]); if (m) run("finance.reopen", { month: m, reason: "تصحيح" }, undefined, () => { b.closed.delete(m); b.reopened.add(m); }); }],
    [4, () => { const m = r.pick([...b.reopened]); if (m) run("finance.reclose", { month: m }, undefined, () => { b.frozen.set(m, b.figures(m, horses.map((h) => h.id))); b.reopened.delete(m); b.closed.add(m); }); }],
  ];
  const all = ops.reduce((n, [w]) => n + w, 0), last = addDays(day0, days);
  while (day < last) {
    const to = addDays(day, r.pick([0, 0, 1, 1, 2, 4]));
    while (day < to) { day = addDays(day, 1); clock = 0; setNow(day); if (b.have() < 25) { nightly(day); k.s = FS.consumeScheduledFeeding(k.s, addDays(day, -1), day + "T00:05:00Z"); purchase(day); } nightly(day); k.s = FS.consumeScheduledFeeding(k.s, addDays(day, -1), day + "T00:05:00Z"); }
    let x = r.next() * all; for (const [w, op] of ops) if ((x -= w) < 0) { op(); break; }
  }
  return { steps, compared, differences: "" };
}
