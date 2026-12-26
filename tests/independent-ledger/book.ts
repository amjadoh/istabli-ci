// الدفتر المستقل: يُكتب من الأوامر نفسها، ولا يستعمل أي دالة حساب من المشروع. قواعده من القرارات (D-134 وD-138)، فتغييرها قرار لا إصلاح اختبار.
// يومية (month -> account -> هللات)، وتعريفات زمنية (إقامة، رسوم، خدمة شهرية، مصروف متكرر) تُجمد عند إقفال شهرها.
import { addDays, cents, lastDay, months, nextM, prevM } from "./kit";
export const mo = (day: string) => day.slice(0, 7);
export const dim = (m: string) => Number(lastDay(m).slice(8));
const round = Math.round;
type Horse = { id: string; name: string; priv: boolean; from: string; policy: string; fees: { m: string; c: number }[]; stays: { from: string; to: string }[]; late: Map<string, { r: string; c: number }>; override: Map<string, { keep?: number; walk?: { c: number; price: number; exit: string; least: number }; perDay?: boolean }>;
  spans: { from: string; until: string; prices: { m: string; c: number }[] }[]; pauses: { id: string; from: string; to: string; rule: string }[]; charges: { id: string; c: number; day: string; gone?: boolean; settled?: string }[]; opening: { c: number; day: string } | null; openShut: Set<string>; timing: string };
type Exp = { id: string; c: number; freq: string; start: string; day: string; owner: boolean; horses: string[]; shares: Record<string, number>; salary: boolean; saved: Map<string, number>; gone: boolean; /** شهر تسجيله. */ made: string; /** أشهر اختير مبلغها وحدها. */ alone: Set<string> };
type Lot = { id: string; month: string; qty: number; total: number; parts: { id: string; qty: number; day: string }[]; posts: { m: string; kind: "buy" | "use"; useMonth: string; c: number }[]; priced: boolean; later?: boolean };
export class Book {
  first = ""; closed = new Set<string>(); reopened = new Set<string>(); j: Record<string, Record<string, number>> = {};
  horses = new Map<string, Horse>(); exps = new Map<string, Exp>(); pays: { id: string; exp: string; period: string; c: number; day: string; gone: boolean }[] = [];
  /** `home` تاريخ استلامها، و`day` يوم احتسابها: يوم التصحيح إن كان شهر استلامها مقفلًا وقته. */
  receipts: { id: string; root: string; horse: string; owner: string; c: number; home: string; day: string; gone: boolean; settled?: string }[] = [];
  visitors: { id: string; c: number; day: string; gone?: boolean; settled?: string }[] = [];
  vpays: { id: string; c: number; day: string; gone?: boolean; settled?: string }[] = [];
  lots: Lot[] = []; presence = new Map<string, Map<string, number>>(); frozen = new Map<string, any>(); moved = new Set<string>();
  constructor(public start = "") {}
  post(m: string, a: string, c: number) { if (!c) return; if (this.closed.has(m)) throw new Error("قيد في شهر مقفل " + m + " " + a); (this.j[m] ||= {})[a] = ((this.j[m] || {})[a] || 0) + c; }
  at(m: string, a: string) { return this.j[m]?.[a] || 0; }
  /** قبل كل أمر مالي في يوم `day`: تُقفل الأشهر المنقضية. */
  before(day: string) {
    if (!this.first) return;
    for (const m of months(this.first, prevM(mo(day)))) if (!this.closed.has(m) && !this.reopened.has(m)) this.close(m, day);
  }
  after(day: string) { if (!this.first) this.first = mo(day); }
  close(m: string, day: string) {
    if (!this.frozen.has(m)) for (const e of this.exps.values()) { const c = this.def(e, m); if (c) e.saved.set(m, c); }
    if (!this.presence.has(m)) this.presence.set(m, new Map([...this.horses.values()].map((h) => [h.id, this.days(h, m)])));
    this.frozen.set(m, this.figures(m, day));
    this.reopened.delete(m); this.closed.add(m);
  }
  reopen(m: string) { this.closed.delete(m); this.reopened.add(m); }
  // ---------- إقامة وإيواء
  /** مبلغ حجز في شهر مقفل، أو مفتوح للتعديل وبعده شهر مقفل: يُسجَّل اليوم (D-140). */
  settled(m: string) { return [...this.closed].some((x) => x >= m); }
  days(h: Horse, m: string) { let n = 0; for (let d = m + "-01"; d <= lastDay(m); d = addDays(d, 1)) if (this.here(h, d)) n++; return n; }
  here(h: Horse, d: string) { return (!this.start || d >= this.start) && h.stays.some((s) => d >= s.from && (!s.to || d < s.to)); }
  fee(h: Horse, m: string) { return [...h.fees].filter((f) => f.m <= m).at(-1)?.c ?? h.fees[0].c; }
  boarding(h: Horse, m: string) {
    if (h.priv || m < h.from || (this.start && m < mo(this.start))) return 0;
    const o = h.override.get(m), days = this.days(h, m);
    if (o?.keep !== undefined) return o.keep;
    if (!days) return 0;
    return h.policy === "per_day" || o?.perDay ? round((this.fee(h, m) * days) / dim(m)) : this.fee(h, m);
  }
  /** D-147: «لا يُسترد شيء» يُبقي الخدمة السارية يوم الخروج بمبلغها قبله. `undefined` إن لم تكن سارية يومها. */
  walkKept(h: Horse, at: string) {
    const m = mo(at), end = lastDay(m);
    const ran = h.spans.some((s) => (s.from <= m + "-01" || s.from < at) && s.from <= end && (!s.until || s.until > at));
    const was = h.override.get(m)?.walk; if (!ran) return was;
    if (was) return { ...was, least: this.walk(h, m) };
    const last = h.spans.filter((s) => s.from <= end && (!s.until || s.until > m + "-01")).at(-1)!;
    return { c: this.walk(h, m), least: this.walk(h, m), price: last.prices.filter((p) => p.m <= m).at(-1)?.c ?? 0, exit: at };
  }
  walk(h: Horse, m: string) {
    if (h.priv) return 0;
    const fixed = h.override.get(m)?.walk; if (!fixed) return this.walkBy(h, m);
    const late = (from: string) => this.late(h, m, from), full = h.policy !== "per_day";
    // المحفوظ لا ينقص؛ ويزيد لو خفّ خصم الإيقاف كأن الخيل ما خرج؛ وفترة بدأت بعد الخروج عليها فرق السعر وحده.
    return Math.max(fixed.least, Math.max(fixed.c, this.stayed(h, m)) + (full ? 0 : this.walkBy(h, m, undefined, (s) => late(s.from), fixed.price)));
  }
  late(h: Horse, m: string, from: string) { return from > m + "-01" && from >= h.override.get(m)!.walk!.exit; }
  /** ما قُدّم قبل الخروج، كأن الخيل ما خرج. */
  stayed(h: Horse, m: string) { const exit = h.override.get(m)!.walk!.exit; return this.walkBy(h, m, (d) => this.here(h, d) || d >= exit, (s) => h.policy !== "per_day" || !this.late(h, m, s.from)); }
  /** إنهاء إيقاف مخصوم مبكر يرفع المحفوظ. */
  resumed(h: Horse) { for (const [m, o] of h.override) if (o.walk) o.walk.c = Math.max(o.walk.c, this.stayed(h, m)); }
  walkBy(h: Horse, m: string, here = (d: string) => this.here(h, d), only = (_: { from: string }) => true, paid = 0) {
    const off = (d: string) => h.pauses.some((p) => p.rule === "deduct" && p.from <= d && d <= p.to);
    const used = h.spans.filter(only).map((s) => { let n = 0, x = 0; for (let d = m + "-01"; d <= lastDay(m); d = addDays(d, 1)) if (d >= s.from && (!s.until || d < s.until) && here(d)) { n++; if (off(d)) x++; } return { n, x, from: s.from, c: Math.max(0, (s.prices.filter((p) => p.m <= m).at(-1)?.c ?? 0) - paid) }; }).filter((x) => x.n);
    if (!used.length) return 0;
    if (h.policy !== "per_day") {
      // «الشهر كاملًا»: الشهر مرة واحدة بآخر سعر، ناقص أيام الإيقاف المخصومة منذ بدء الخدمة؛ وصفر إن غطى الخصم كل أيامها.
      const served = used.reduce((n, u) => n + u.n, 0), cut = used.reduce((n, u) => n + u.x, 0); if (cut >= served) return 0;
      let all = 0; for (let d = m + "-01"; d <= lastDay(m); d = addDays(d, 1)) if (d >= used[0].from && here(d) && off(d)) all++;
      return round((used.at(-1)!.c * (dim(m) - all)) / dim(m));
    }
    const by = new Map<number, { n: number; x: number }>(); for (const u of used) { const y = by.get(u.c) || { n: 0, x: 0 }; by.set(u.c, { n: y.n + u.n, x: y.x + u.x }); }
    return [...by].reduce((n, [c, k]) => n + round((c * (k.n - k.x)) / dim(m)), 0);
  }
  addHorse(h: Partial<Horse> & { id: string; name: string }, day: string) {
    const x: Horse = { priv: false, from: "", policy: "full_month", fees: [], stays: [], late: new Map(), override: new Map(), spans: [], pauses: [], charges: [], opening: null, openShut: new Set(this.closed), timing: "start", ...h } as Horse;
    this.horses.set(x.id, x);
    if (!x.priv) for (const m of months(x.from, prevM(mo(day)))) if (this.closed.has(m)) x.late.set(m, { r: mo(day), c: this.boarding(x, m) });
    this.touch(x);
  }
  // ---------- خروج ورجوع
  /** أول يوم يُقبل فيه الخروج: دخوله، أو آخر رجوع بعد غياب. ورجوع في يوم الخروج نفسه يكمّل الإقامة (D-138، 8). */
  earliest(h: Horse) { let i = h.stays.length - 1; while (i > 0 && h.stays[i - 1].to === h.stays[i].from) i--; return h.stays[i].from; }
  leave(h: Horse, day: string) { while (h.stays.length > 1 && h.stays.at(-1)!.from >= day && h.stays.at(-2)!.to === h.stays.at(-1)!.from) h.stays.pop(); h.stays.at(-1)!.to = day; }
  /** تغيّرت مطالبة شهر اعتُرف به في شهر لاحق («أشهر سابقة»): يعود إلى شهره إن كان الشهران مفتوحين، ويتغير مبلغه مكانه إن كان شهره مقفلًا، ويبقى ما اعتُرف به في شهر مقفل (D-138، 2). */
  claims(h: Horse) { return [...h.late.keys()].map((m) => [m, this.boarding(h, m)] as [string, number]); }
  relate(h: Horse, was: [string, number][]) { for (const [m, c] of was) { const e = h.late.get(m)!, now = this.boarding(h, m); if (now === c || this.closed.has(e.r)) continue; if (this.closed.has(m)) e.c = now; else h.late.delete(m); } }
  /** تغيّرت إقامة الخيل والشهر مفتوح للتعديل: يدخل حصص ذلك الشهر. */
  snap(h: Horse) { return new Map([...this.reopened].map((m) => [m, this.days(h, m)])); }
  touch(h: Horse, was?: Map<string, number>) { for (const m of this.reopened) if (!was || was.get(m) !== this.days(h, m)) this.presence.get(m)?.set(h.id, this.days(h, m)); }
  // ---------- مصروفات
  def(e: Exp, m: string) {
    if (e.gone || (this.start && m < mo(this.start))) return 0;
    if (e.freq === "once") return mo(e.day) === m ? e.c : 0;
    if (e.start && e.start > m) return 0;
    return e.freq === "monthly" ? e.c : e.freq === "daily" ? e.c * dim(m) : round((e.c * dim(m)) / 7);
  }
  amount(e: Exp, m: string) { return this.closed.has(m) || this.reopened.has(m) ? e.saved.get(m) || 0 : this.def(e, m); }
  /** D-141، الحكم 2: «من الآن» لا يلمس شهرًا محفوظًا، وتعديل بلا اختيار يدخل الشهر المفتوح للتعديل إلا شهرًا اختير مبلغه وحده. والحذف يشملها. وحفظ بلا تغيير في شروطه
   *  (المبلغ، والتكرار، والبداية، واليوم، ومن يتحمله) ليس تعديلًا، فلا يمس شهرًا مفتوحًا. */
  setExp(e: Exp, now = false) {
    const terms = (x?: Exp) => x && JSON.stringify([x.c, x.freq, x.start, x.day, x.owner, x.horses, x.gone]), was = this.exps.get(e.id), same = !!was && was !== e && terms(was) === terms(e);
    this.exps.set(e.id, e); if (!now && !same) for (const m of this.reopened) if (e.gone || !e.alone.has(m)) { const c = this.def(e, m); if (c) e.saved.set(m, c); else e.saved.delete(m); } }
  /** «هذا الشهر وحده»: مبلغه في شهر واحد مفتوح للتعديل، والسجل وبقية الأشهر كما هي. */
  onlyIn(e: Exp, m: string, cost: number) { e.saved.set(m, this.def({ ...e, c: cost }, m)); e.alone.add(m); }
  shares(m: string) {
    const out: Record<string, number> = {}, here = this.closed.has(m) || this.reopened.has(m) ? this.presence.get(m)! : new Map([...this.horses.values()].map((h) => [h.id, this.days(h, m)]));
    for (const e of this.exps.values()) {
      const c = this.amount(e, m);
      if (!c || (e.owner && e.horses.length)) continue;
      const w: [string, number][] = e.horses.length ? [...e.horses].sort().map((id) => [id, 1]) : [...here].filter(([, d]) => d > 0).sort(([a], [b]) => a.localeCompare(b));
      const all = w.reduce((n, [, d]) => n + d, 0);
      if (!all) continue;
      const parts = w.map(([id, d]) => ({ id, base: Math.floor((c * d) / all), rest: (c * d) % all })); let left = c - parts.reduce((n, p) => n + p.base, 0);
      for (const p of [...parts].sort((a, b) => b.rest - a.rest)) { if (left-- <= 0) break; p.base++; }
      for (const p of parts) out[p.id] = (out[p.id] || 0) + p.base;
    }
    return out;
  }
  // ---------- دفعات الملاك
  /** تصحيح دفعة (`fixes`: ما أعاده drop): في شهرها، أو يوم التصحيح إن كان شهرها مقفلًا أو سُوّي تصحيح سابق لها في شهر مقفل (D-138، 1). */
  receive(id: string, horse: string, owner: string, c: number, day: string, today: string, fixes?: { root: string; settledBefore: boolean }) {
    const on = fixes && (this.closed.has(mo(day)) || fixes.settledBefore) ? today : day;
    this.receipts.push({ id, root: fixes?.root || id, horse, owner, c, home: day, day: on, gone: false }); this.post(mo(on), "cash:" + horse, c);
  }
  /** إلغاء دفعة أو تصحيحها: من شهرها، أو تسوية يوم الإلغاء إن كان مقفلًا. وتسوية تصحيح سابق لها (عكس القديمة، واحتساب المصححة) ما زالت في شهر مفتوح ترجع إلى شهرها
   *  المفتوح، كل طرف لحاله. وما بقي في شهر مقفل يجعل الفرق كله في الشهر الحالي. */
  drop(id: string, today: string) {
    const r = this.receipts.find((x) => x.id === id)!, take = (x: typeof r, on: string, c: number) => this.post(mo(on), "cash:" + x.horse, c), shut = (day: string) => this.closed.has(mo(day)); let settledBefore = r.day !== r.home && shut(r.day);
    r.gone = true;
    if (this.closed.has(mo(r.day))) { r.settled = today; take(r, today, -r.c); } else take(r, r.day, -r.c);
    for (const x of this.receipts) if (x !== r && x.root === r.root) {
      if (x.day !== x.home && shut(x.day)) settledBefore = true;
      else if (x.day !== x.home && !shut(x.home)) { if (!x.gone || x.settled) { take(x, x.day, -x.c); take(x, x.home, x.c); } x.day = x.home; }
      if (!x.settled) continue;
      if (shut(x.settled) || shut(x.day)) { settledBefore = true; continue; }
      take(x, x.settled, x.c); take(x, x.day, -x.c); delete x.settled;
    }
    return { root: r.root, settledBefore };
  }
  // ---------- مخزون: وارد أول صادر أول بترتيب التسجيل
  buy(id: string, qty: number, c: number, day: string, later = false) { const l: Lot = { id, month: mo(day), qty, total: c, parts: [], posts: [], priced: true, later }; this.lots.push(l); this.qposts.push({ id, m: l.month, home: l.month, q: qty }); this.postLot(l, l.month, "buy", l.month, c); }
  postLot(l: Lot, m: string, kind: "buy" | "use", useMonth: string, c: number) { if (!c) return; l.posts.push({ m, kind, useMonth, c }); this.post(m, kind === "buy" ? (l.priced ? "purchases" : "adds") : "manual", c); if (kind === "buy" && l.later) this.post(m, "later", c); }
  /** شراء آجل (D-139): ما دُفع للمورد من فاتورته حتى `until`، والباقي له. السداد في `pays` بمعرّف مصروف الشراء. */
  billPaid(l: Lot, until = "9999-12-31") { return this.pays.filter((p) => p.exp === l.id + "_purchase" && !p.gone && p.day <= until).reduce((n, p) => n + p.c, 0); }
  billDue(l: Lot, until?: string) { return l.total - this.billPaid(l, until); }
  qposts: { id: string; m: string; home: string; q: number }[] = [];
  qtyEnd(m: string) { const E = lastDay(m); return Math.round((this.qposts.filter((x) => x.m <= m).reduce((n, x) => n + x.q, 0) - this.lots.reduce((n, l) => n + l.parts.filter((p) => p.day <= E).reduce((k, p) => k + p.qty, 0), 0)) * 1e6) / 1e6; }
  issue(id: string, qty: number, day: string) {
    let left = qty;
    for (const l of this.lots) {
      const free = Math.round((l.qty - l.parts.reduce((n, p) => n + p.qty, 0)) * 1e6) / 1e6, take = Math.min(free, left);
      if (take <= 0) continue;
      l.parts.push({ id, qty: take, day }); left = Math.round((left - take) * 1e6) / 1e6;
      this.postLot(l, mo(day), "use", mo(day), round((l.total * take) / l.qty));
      if (!left) break;
    }
    if (left > 0) throw new Error("نقص في الدفتر");
  }
  /** تصحيح شراء. الحكم 3: شهره مفتوح = ما في الأشهر المفتوحة من تسوياته يعود إلى شهره، وما في شهر مقفل يبقى. */
  fix(id: string, qty: number, c: number, today: string) {
    const l = this.lots.find((x) => x.id === id)!, open = !this.closed.has(l.month);
    if (open) for (const p of l.posts) {
      if (this.closed.has(p.m)) continue;
      const home = p.kind === "buy" ? l.month : p.useMonth;
      if (p.m !== home && !this.closed.has(home)) { const a = p.kind === "buy" ? (l.priced ? "purchases" : "adds") : "manual"; this.post(p.m, a, -p.c); this.post(home, a, p.c); if (p.kind === "buy" && l.later) { this.post(p.m, "later", -p.c); this.post(home, "later", p.c); } p.m = home; }
    }
    if (open) for (const x of this.qposts) if (x.id === id && x.m !== x.home && !this.closed.has(x.m)) x.m = x.home;
    this.qposts.push({ id, m: open ? l.month : mo(today), home: l.month, q: qty - l.qty });
    const old = l.total, oldQty = l.qty;
    this.postLot(l, open ? l.month : mo(today), "buy", l.month, c - old);
    for (const p of l.parts) { const m = mo(p.day), d = round((c * p.qty) / qty) - round((old * p.qty) / oldQty); this.postLot(l, this.closed.has(m) ? mo(today) : m, "use", m, d); }
    l.qty = qty; l.total = c;
  }
  // ---------- الأرقام
  figures(m: string, today: string): any {
    const end = lastDay(m), day = [today, end].sort()[0], share = this.shares(m), rows: Record<string, any> = {};
    for (const h of this.horses.values()) {
      const own = this.boarding(h, m) - (h.late.get(m)?.c || 0), prior = [...h.late.values()].filter((e) => e.r === m).reduce((n, e) => n + e.c, 0);
      const services = this.walk(h, m) + this.at(m, "charge:" + h.id), billed = this.at(m, "billed:" + h.id);
      rows[h.id] = { days: this.closed.has(m) || this.reopened.has(m) ? this.presence.get(m)?.get(h.id) || 0 : this.days(h, m), boarding: own, prior, services, billed, cash: this.at(m, "cash:" + h.id), other: share[h.id] || 0, net: this.net(h, m, day), revenue: own + prior + services };
    }
    const sum = (k: string) => Object.values(rows).reduce((n, r: any) => n + r[k], 0) as number;
    const other = [...this.exps.values()].filter((e) => !e.owner).reduce((n, e) => n + this.amount(e, m), 0), salary = [...this.exps.values()].filter((e) => e.salary && !e.owner).reduce((n, e) => n + this.amount(e, m), 0);
    const stock = (x: string) => Object.keys(this.j).filter((k) => k <= x).reduce((n, k) => n + this.at(k, "purchases") + this.at(k, "adds") - this.at(k, "manual"), 0);
    const paidFor = (e: Exp) => this.pays.filter((p) => p.exp === e.id && p.period === m && !p.gone && p.day <= end).reduce((n, p) => n + p.c, 0);
    const bills = this.lots.filter((l) => l.later && l.month === m && this.billDue(l, end) > 0).length;
    const unpaid = [...this.exps.values()].filter((e) => this.amount(e, m) > paidFor(e)).length + bills;
    const visitors = this.at(m, "visitors"), manual = this.at(m, "manual"), collected = sum("cash"), vcash = this.at(m, "vcash"), paid = this.at(m, "paid") + this.at(m, "purchases") - this.at(m, "later");
    const revenue = sum("revenue") + visitors + sum("billed"), cost = other + sum("billed") + manual;
    return { rows, boarding: sum("boarding"), prior: sum("prior"), services: sum("services"), billed: sum("billed"), visitors, vcash, collected, other, salary, purchases: this.at(m, "purchases"), manual, paid, opening: stock(prevM(m)), stock: stock(m), qty: this.qtyEnd(m), cum: Object.keys(this.j).filter((k) => k <= m).reduce((n, k) => n + Object.entries(this.j[k]).filter(([a]) => a.startsWith("cash:")).reduce((x, [, c]) => x + c, 0), 0), unpaid, revenue, cost, profit: revenue - cost };
  }
  /** المتبقي الصافي (متبقٍ − مقدّمة) على الخيل عند كل ملاكه حتى نهاية الشهر: كل مطالبة تاريخها حتى نهايته ناقص كل دفعة قائمة حتى `day`. */
  net(h: Horse, m: string, day: string) {
    if (h.priv) return 0;
    const end = lastDay(m); let n = 0;
    for (const x of months(h.from || "9999-12", m)) { const e = h.late.get(x), c = this.boarding(h, x); n += c - (e && e.r > m ? Math.min(e.c, c) : 0); }
    const firstWalk = h.spans.map((s) => mo(s.from)).sort()[0]; if (firstWalk) for (const x of months(firstWalk, m)) n += this.walk(h, x);
    for (const c of h.charges) if (c.day <= end && (!c.gone || (c.settled && c.settled > day))) n += c.c;
    for (const e of this.exps.values()) if (e.owner && !e.gone && e.day <= end) n += e.shares[h.id] || 0;
    if (h.opening && h.opening.day <= end && !h.openShut.has(m)) n += h.opening.c;
    for (const r of this.receipts) if (r.horse === h.id && r.day <= day && (!r.gone || (r.settled && r.settled > day))) n -= r.c;
    return n;
  }
  of(m: string, today: string) { return this.closed.has(m) ? this.frozen.get(m) : this.figures(m, today); }
  unpaidFor(m: string) { return [...this.exps.values()].reduce((k, e) => k + Math.max(0, this.amount(e, m) - this.pays.filter((p) => p.exp === e.id && p.period === m && !p.gone).reduce((a, p) => a + p.c, 0)), 0) + this.lots.filter((l) => l.later && l.month === m).reduce((n, l) => n + this.billDue(l), 0); }
  // D-141، الحكم 4، من نص القاعدة: كل شهر، حُفظ أو لم يُحفظ، من أول شهر للمصروف إلى اليوم. أول شهره: بدايته، وإلا بداية الحسابات، وإلا شهر تسجيله. ولمرة واحدة: شهر تاريخه.
  // وفاتورة المورد في شهر شرائها: ما بعد الشهر المطلوب، وما قبل بداية الحسابات، ليس منه.
  payables(today: string) {
    const until = mo(today), books = this.start ? mo(this.start) : "", since = (e: Exp) => e.freq === "once" ? mo(e.day) : e.start || books || e.made;
    let sum = 0;
    for (const e of this.exps.values()) for (const m of months(since(e), until)) {
      const paid = this.pays.filter((p) => p.exp === e.id && p.period === m && !p.gone && p.day <= today).reduce((n, p) => n + p.c, 0);
      sum += Math.max(0, this.amount(e, m) - paid);
    }
    for (const l of this.lots) if (l.later && l.month <= until && l.month >= books) sum += this.billDue(l, today);
    return sum;
  }
}
export { cents, nextM, prevM };
