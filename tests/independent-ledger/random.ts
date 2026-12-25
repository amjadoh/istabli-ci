// تسلسل عشوائي من أوامر الإسطبل، وبعد كل أمر يُقارَن كل رقم يعرضه التطبيق لكل شهر بالدفتر المستقل.
import { A, CH, D, F, FU, HS, MB, Mismatch, OS, PC, R, SE, SV, Sim, XH, addDays, cents, isRefusal, lastDay, months, nextM, prevM, rng, setNow, type Outcome } from "./kit";
import { Book, mo } from "./book";
import { book } from "./files";
const FIN = new Set("stock.purchase stock.purchase.correct finance.rollover finance.snapshot finance.reopen finance.reclose horse.save horse.checkout horse.restore meal.save meal.delete expense.save expense.delete expense.pay expense.payment.void income.pay income.correct income.void horse.services.save horse.service.pause horse.service.resume service.record service.record.cancel booking.cancel booking.attendance booking.fee.waive".split(" "));
export type Options = { days?: number; /** أوزان تُكثر فتح الأشهر والإقامات والنقل */ heavy?: boolean; /** تُرجع بداية الحسابات أثناء التسلسل */ moveStart?: boolean; /** احتمال قراءة ملف Excel بعد كل أمر */ files?: number; tail?: number };
export async function playRandom(seed: number, { days = 130, heavy = false, moveStart = false, files: fileChance = 0, tail = 14 }: Options = {}): Promise<Outcome> {
  let steps = 0, compared = 0;
  const r = rng(seed), STARTS = ["2026-10-01", "2026-10-01", "2027-11-01", "2027-12-10", "2026-11-15"], day0 = r.pick(STARTS), S = r.chance(0.5) ? mo(day0) + "-01" : "";
  const k = new Sim("r" + seed, ["fahd:فهد", "saad:سعد", "nasser:ناصر"], S), b = new Book(S), policy = r.pick(["per_day", "full_month"]), timing = r.pick(["start", "end"]);
  let day = day0, clock = 0; const time = () => `${String(8 + Math.floor(clock / 60)).padStart(2, "0")}:${String(clock++ % 60).padStart(2, "0")}:00`;
  /** `verdict`: حكم الدفتر على الأمر من نص القاعدة، مكتوب قبل ندائه. بلا حكم: ما يرفضه التطبيق لا يُقيَّد. */
  const run = (action: string, data: any, id: string | undefined, effect: (rid: string) => void, verdict?: boolean) => {
    const was = k.s; let rid = "";
    try { rid = k.do(day, action, data, id, time()); } catch (e) { if (!isRefusal(e)) throw e; k.s = was; if (verdict) throw new Mismatch(`بذرة ${seed} «${action}» يوم ${day}: الدفتر يقبله والتطبيق رفضه (${(e as Error).message})\n   ` + JSON.stringify(data)); return; }
    if (verdict === false) throw new Mismatch(`بذرة ${seed} «${action}» يوم ${day}: الدفتر يرفضه والتطبيق قبله\n   ` + JSON.stringify(data));
    if (FIN.has(action)) b.before(day);
    effect(rid);
    if (FIN.has(action)) b.after(day);
    steps++;
    check(action);
  };
  const H = () => [...b.horses.values()], boarders = () => H().filter((h) => !h.priv), res = () => boarders().filter((h) => k.h(h.id).status === "boarding");
  const past = () => { const p = addDays(day, -r.pick([0, 0, 1, 4, 12, 25, 40])); return p < mo(day0) + "-01" ? mo(day0) + "-01" : p; };
  const owner = (h: string) => k.h(h).ownerId;
  /** ملاك كل خيل من أوامر النقل نفسها (لا من سجل التطبيق): كان لـ`o` قبل يوم `until`. */
  const held = new Map<string, { o: string; until: string }[]>(), ownerThen = (h: string, at: string) => (held.get(h) || []).find((x) => at < x.until)?.o ?? owner(h);
  /** كان الخيل يوم `at` على مالك غير الحالي؟ خيل رجع لمالكه الأول: يومها هو مالكه الحالي، فلا مالك سابق يُختار (البذرة 114058). */
  const priorOwner = (h: string, at: string) => ownerThen(h, at) !== owner(h);
  /** سعر «قص حوافر» في الدليل، كما كُتب في أوامره: من يوم كل تغيير، وقبل الأول: الأول. */
  const list: { from: string; c: number }[] = [], priceOn = (at: string) => (list.filter((x) => x.from <= at).at(-1) || list[0]).c;
  // اختيارات قواعد مراجعة D-148 (سعر الدليل، والاختيار الناقص، وشهر احتساب غير الفعلي)، مستقلة كذلك عن تسلسل البذرة.
  const r3 = rng(seed ^ 0x2545f491);
  /** المبلغ على من كان الخيل باسمه يومها إن اختير السابق، وإلا على مالكه الحالي، وليس على غيرهما. */
  const billedTo = (h: string, item: string, at: string, previous: boolean) => { const who = previous ? ownerThen(h, at) : owner(h); for (const o of ["fahd", "saad", "nasser"]) { compared++; const has = A.horseAccount(k.s, k.h(h), day, "9999-12-31", o).items.some((i: any) => A.wholeItemId(i.id) === item); if (has !== (o === who)) throw new Mismatch(`بذرة ${seed} يوم ${day}: ${item} وقع ${at}: ${has ? "على" : "ليس على"} ${o}، والدفتر على ${who}`); } };
  // D-112: ما نُسي وتاريخه في شهر مقفل يُحتسب في الشهر المفتوح يوم تسجيله، ومعه تاريخه الأصلي؛ ويُقبل فقط لمن عُرض عليه شهر الاحتساب. والمصروف بشهره وحده، وبند الخدمة أي شهر
  // مقفل من شهره إلى اليوم. اختيارات مستقلة عن تسلسل البذرة، فتبقى البذور السابقة كما هي.
  const r2 = rng(seed ^ 0x5bd1e995), shut = (m: string) => b.closed.has(m) || (!!b.first && m >= b.first && m < mo(day) && !b.reopened.has(m));
  const forgotten = (at: string, later: boolean) => { const late = later ? months(mo(at), prevM(mo(day))).some(shut) : shut(mo(at)), told = late && r2.chance(0.7), wrong = !late && r3.chance(0.06); return { late, told, wrong, on: late ? day : at, send: told ? { countedMonth: mo(day) } : wrong ? { countedMonth: nextM(mo(at)) } : {}, start: !S || at >= S }; };
  const original = (row: any, at: string, f: { late: boolean; on: string }) => { const on = String(row.incurredAt || row.date).slice(0, 10); compared++; if (row.originalDate !== (f.late ? at : undefined) || on !== f.on) throw new Mismatch(`بذرة ${seed} يوم ${day}: «${row.name}» وقع ${at}: التطبيق ${on} وأصلي ${row.originalDate}، الدفتر ${f.on}`); };
  /** متبقي البنود التي تخص الشهر أو ما قبله ناقص المقدّمة، لمالك واحد، من حالة الشهر التي تعرضها البطاقة. */
  function appNet(m: string, id: string, o: string) {
    if (!MB.monthView) { const c = OS.horseMonthBalance(k.s, k.h(id), m, day, o); return cents(c.total) + cents(c.later || 0) - cents(c.credit); }
    const view = MB.monthView(k.s, m), h = view.horses.find((x: any) => x.id === id); if (!h) return 0;
    const a = A.horseAccount(view, h, [day, lastDay(m)].sort()[0], lastDay(m), o);
    // كشف مالك سابق يُقرأ إلى ما بعد نهاية الشهر، و«رصيد سابق» بلا شهر: يُعدّ من شهر تاريخه.
    return a.items.filter((i: any) => i.month ? i.month <= m : i.dueDate <= lastDay(m) || i.kind !== "opening").reduce((n: number, i: any) => n + cents(i.remaining), 0) - cents(a.credit);
  }
  // ---------- المقارنة
  function check(action: string) {
    const bad: string[] = [], same = (name: string, app: unknown, book: number) => { compared++; const a = app === null || app === undefined ? NaN : cents(app); if (a !== book) { bad.push(`${name}: التطبيق ${app}، الدفتر ${book / 100}`); } };
    const from = [...b.horses.values()].filter((h) => !h.priv).map((h) => h.from).concat(mo(day0)).sort()[0];
    let income = 0, profit = 0;
    for (const m of months(from, mo(day))) {
      const x = b.of(m, day), f = F.financialSummary(k.s, m, day), v = F.monthMovement(k.s, m, f), st = b.closed.has(m) ? "مقفل" : b.reopened.has(m) ? "معاد فتحه" : "مفتوح", n = (t: string) => `${m} (${st}) ${t}`;
      const p = k.s.financialPeriods.find((y: any) => y.id === m); if (!!p?.closed !== b.closed.has(m)) bad.push(n("حالة الشهر"));
      same(n("إيواء"), f.expected, x.boarding); same(n("أشهر سابقة"), f.priorBoarding, x.prior); same(n("خدمات"), f.services + (f.priorServices || 0), x.services); same(n("على المالك"), f.recoveries, x.billed);
      same(n("إيراد الزوار"), v.visitors, x.visitors); same(n("نقد الزوار"), v.visitorCash, x.vcash); same(n("المقبوض"), f.collected, x.collected); same(n("مصروفات"), f.other, x.other); same(n("رواتب"), f.salary, x.salary);
      same(n("مشتريات الفواتير"), f.invoicePurchases, x.purchases); same(n("مشتريات"), f.purchases, x.purchases); same(n("صرف يدوي"), f.consumption.manual, x.manual); same(n("المدفوع"), f.paid, x.paid); same(n("أول المخزون"), f.openingStockValue, x.opening); same(n("آخر المخزون"), f.stockValue, x.stock); if (f.stockQuantities) same(n("كمية المخزون"), Object.values(f.stockQuantities).reduce((t: number, q: any) => t + q, 0), cents(x.qty));
      same(n("عدد غير المسدد"), f.unpaidExpenseCount / 100, x.unpaid); same(n("الإيرادات"), v.revenue, x.revenue); same(n("التكاليف"), v.cost, x.cost); same(n("الصافي"), v.net, x.profit);
      const rec = R.monthReceipts?.(k.s, m); if (rec) { same(n("عنوان الدفعات"), rec.total, x.collected + x.vcash); same(n("قائمة الدفعات"), rec.owners.reduce((t: number, y: any) => t + cents(y.amount), 0) / 100, x.collected); }
      const pur = PC.monthPurchases?.(k.s, m); if (pur) same(n("قائمة المشتريات"), (pur.bills.reduce((t: number, y: any) => t + cents(y.amount), 0) + pur.settlements.reduce((t: number, y: any) => t + cents(y.cashDelta), 0)) / 100, x.purchases);
      let cards = 0;
      const sheet = XH.horseSheet(k.s, m)[1] as any[][];
      for (const h of H()) {
        const y = x.rows[h.id] || { boarding: 0, prior: 0, services: 0, billed: 0, cash: 0, other: 0, net: 0, revenue: 0 }, row = f.horses.find((z: any) => z.id === h.id) || {}, q = (t: string) => n(`«${h.name}» ${t}`), z = (c: any): number => c ?? 0;
        same(q("إيواء"), z(row.expected), y.boarding); same(q("سابقة"), z(row.priorBoarding), y.prior); same(q("خدمات"), z(row.serviceExpected) + z(row.priorServices), y.services); same(q("على المالك"), z(row.recoveredExpected), y.billed); same(q("مقبوض"), z(row.cash), y.cash); same(q("حصة المصروف"), z(row.other), y.other); same(q("صافي الخيل"), z(row.margin), y.revenue - y.other);
        let net = 0, total = 0;
        if (!h.priv) for (const o of ["fahd", "saad", "nasser"]) { const c = OS.horseMonthBalance(k.s, k.h(h.id), m, day, o); net += appNet(m, h.id, o); total += cents(c.total); if (c.total < 0 || c.credit < 0 || c.late < 0 || c.due < 0 || c.later < 0) bad.push(q("سالب " + JSON.stringify(c))); if (c.total > 0 && c.credit > 0) bad.push(q("متبقٍ ومقدّمة معًا " + JSON.stringify(c))); }
        same(q("صافي المتبقي عند الملاك"), net / 100, y.net); cards += total;
        same(q("تقرير المتبقي = بطاقات الملاك"), z(row.outstanding) + (row.previousOwners || []).reduce((t: number, w: any) => t + w.outstanding, 0), total);
        const lines = sheet.filter((l) => l[0] === h.name); if (row.id && lines.length) same(q("ورقة إكسل: المتبقي"), lines.reduce((t, l) => t + cents(l[9] || 0), 0) / 100, total);
      }
      same(n("متبقي التقرير"), f.outstanding, cards);
      income += x.revenue; profit += x.profit;
      if (bad.length) break;
    }
    if (!bad.length) {
      const st = HS.incomeStatement(k.s, from, mo(day)); same("قائمة الدخل: الإيراد", st.revenue, income); same("قائمة الدخل: الصافي", st.net, profit);
      // الكشف اليوم: كل المطالبات حتى نهاية الشهر ناقص الدفعات القائمة، وبنود كل شهر = مطالباته
      const cur = mo(day), far = lastDay(nextM(nextM(cur)));
      for (const h of H()) if (!h.priv) {
        let net = 0; for (const o of ["fahd", "saad", "nasser"]) { const a = A.horseAccount(k.s, k.h(h.id), day, undefined, o); net += cents(a.outstanding) - cents(a.credit); }
        same(`كشف «${h.name}» اليوم`, net / 100, b.net(h, cur, day));
        const items = A.horseAccount(k.s, k.h(h.id), "9999-12-31", far, A.ALL_OWNERS).items;
        for (const m of months(from, cur)) {
          const kind = (t: string, only: (x: any) => boolean = () => true) => items.filter((i: any) => i.kind === t && i.month === m && only(i)).reduce((n: number, i: any) => n + cents(i.amount), 0) / 100;
          same(`بنود كشف «${h.name}» ${m} إيواء`, kind("boarding"), b.boarding(h, m)); same(`بنود كشف «${h.name}» ${m} خدمة شهرية`, kind("service", (i) => !i.id.startsWith("service_charge_")), b.walk(h, m));
          same(`بنود كشف «${h.name}» ${m} خدمات مسجلة`, kind("service", (i) => i.id.startsWith("service_charge_")), h.charges.filter((c) => !c.gone && mo(c.day) === m).reduce((n, c) => n + c.c, 0));
        }
        const sums: Record<string, number> = {}; for (const o of ["fahd", "saad", "nasser"]) for (const i of A.horseAccount(k.s, k.h(h.id), "9999-12-31", far, o).items) sums[A.wholeItemId(i.id)] = (sums[A.wholeItemId(i.id)] || 0) + cents(i.amount);
        const whole: Record<string, number> = {}; for (const i of items) whole[A.wholeItemId(i.id)] = (whole[A.wholeItemId(i.id)] || 0) + cents(i.amount);
        for (const id of new Set([...Object.keys(whole), ...Object.keys(sums)])) same(`حصص الملاك من ${id} «${h.name}»`, (sums[id] || 0) / 100, whole[id] || 0);
      }
      // بطاقة مالك الخيل، ولوحة الملاك، وكشف المالك السابق المحفوظ في سجله
      { let ring = 0;
        for (const h of H()) if (!h.priv) for (const o of ["fahd", "saad", "nasser"]) {
          const x = k.h(h.id), st = OS.horseStatement(k.s, x, day, undefined, o), c = OS.horseMonthBalance(k.s, x, mo(day), day, o); ring += cents(st.due);
          same(`بطاقة مالك الخيل ${o} «${h.name}» = بطاقة الخيل`, st.monthCard.total, cents(c.total));
          same(`مكونات بطاقة ${o} «${h.name}»`, st.monthCard.components.reduce((n: number, y: any) => n + cents(y.amount), 0) / 100, cents(st.monthCard.total));
          const rec = o !== x.ownerId && k.s.activities.find((y: any) => y.id === `${h.id}.transfer.${o}`);
          if (rec) { const a = A.horseAccount(k.s, x, day, D.statementHorizon(k.s, x, day), o); same(`كشف ${o} المحفوظ «${h.name}» متبقٍ`, rec.outstanding, cents(a.outstanding)); same(`كشف ${o} المحفوظ «${h.name}» مقدّمة`, rec.credit, cents(a.credit)); }
        }
        // ما يراه مالك الخيل من حسابه هو (بلا مصروفات ولا فترات ملاك) = ما تراه الإدارة
        for (const o of ["fahd", "saad", "nasser"]) { const mine = D.visibleState(k.s, { uid: "u_" + o, role: "owner", displayName: o, ownerRecordId: o });
          for (const h of mine.horses) if (!b.horses.get(h.id)!.priv) { const a = A.horseAccount(mine, h, day), z = A.horseAccount(k.s, k.h(h.id), day); same(`عين المالك ${o} «${h.name}» متبقٍ`, a.outstanding, cents(z.outstanding)); same(`عين المالك ${o} «${h.name}» مقدّمة`, a.credit, cents(z.credit)); same(`عين المالك ${o} «${h.name}» عدد البنود`, a.items.length / 100, z.items.length);
            const u = OS.horseStatement(mine, h, day), w = OS.horseStatement(k.s, k.h(h.id), day); same(`عين المالك ${o} «${h.name}» بطاقته`, u.monthCard.total, cents(w.monthCard.total)); same(`عين المالك ${o} «${h.name}» متأخر`, u.monthCard.late, cents(w.monthCard.late)); }
          for (const t of OS.transferredStatements(mine, o, day)) { const id = String(t.horse.id).split(".transfer.")[0], w = OS.horseStatement(k.s, k.h(id), day, undefined, o); same(`عين المالك السابق ${o} «${t.horse.name}» بطاقته`, t.monthCard.total, cents(w.monthCard.total)); same(`عين المالك السابق ${o} «${t.horse.name}» متأخر`, t.monthCard.late, cents(w.monthCard.late)); }
          const paid = R.monthReceipts?.(mine, mo(day), o); if (paid) same(`عين المالك ${o} دفعات الشهر`, paid.total, k.s.income.length ? R.monthReceipts(k.s, mo(day)).owners.filter((y: any) => y.ownerId === o).reduce((n: number, y: any) => n + cents(y.amount), 0) : 0); }
        // ملف كشف المالك: بنوده ومقدّماته وسنداته لكل الملاك = الدفتر
        { let left = 0, credit = 0, got = 0; for (const o of ["fahd", "saad", "nasser"]) for (const row of SE.statementRows(k.s, o, day) as any[][]) { if (row.length === 7) { if (row[6] === "مسجلة") got += cents(row[3]); } else if (row.length === 6) left += cents(row[5]); else if (row[1] === "دفعة مقدّمة") credit += cents(row[3]); }
          same("ملف الكشف: المتبقي − المقدّمة", (left - credit) / 100, H().filter((h) => !h.priv).reduce((n, h) => n + b.net(h, mo(day), day), 0));
          const shown = new Set(["fahd", "saad", "nasser"].flatMap((o) => (SE.statementRows(k.s, o, day) as any[][]).filter((x) => x.length === 7).map((x) => String(x[1]).split(" ").pop()))); same("ملف الكشف: السندات القائمة", got / 100, b.receipts.filter((x) => !x.gone && shown.has(x.id)).reduce((n, x) => n + x.c, 0)); }
        same("لوحة مستحقات الملاك: المتبقي", HS.ownerReceivablesToDate(k.s, day).outstanding, ring);
        const list = OS.collectionStatements(k.s, day).reduce((n: number, y: any) => n + cents(y.due), 0); same("قائمة المستحقات = اللوحة", list / 100, ring); }
      if (b.first) same("توقع النقد: غير مسدد", FU.operationalFollowUp(k.s, day).forecast.payables.total, b.payables(day));
      { const g = FU.operationalFollowUp(k.s, day).forecast, x = b.of(mo(day), day); same("توقع: مقبوض الشهر", g.actual.collected, x.collected + x.vcash); same("توقع: مدفوع الشهر", g.actual.paid, x.paid);
        let due = 0; for (const h of H()) if (!h.priv) for (const o of ["fahd", "saad", "nasser"]) due += cents(OS.horseMonthBalance(k.s, k.h(h.id), mo(day), day, o).total); same("توقع: متبقي الملاك", g.receivables.total, due);
        const sums = [g.receivables.priorMonthArrears, g.receivables.overdueThisMonth, g.receivables.dueToday, g.receivables.upcoming, g.receivables.incurred].reduce((n: number, v: any) => n + cents(v), 0); same("توقع: أسطر المتبقي", sums / 100, due);
        same("توقع: على الزوار", g.visitorsDue, Math.max(0, b.visitors.filter((v) => !v.gone).reduce((n, v) => n + v.c, 0) - b.vpays.filter((v) => !v.gone).reduce((n, v) => n + v.c, 0))); }
      for (const y of CH.collectionHistory(k.s, day + "T09:00:00Z")) if (y.m >= from) { const x = b.of(y.m, day); same("رسم الدفعات " + y.m, y.v, x.collected + x.vcash); }
    }
    if (bad.length) throw new Mismatch(`بذرة ${seed} بعد «${action}» يوم ${day} (${policy}, ${timing}, بداية ${S || "بلا"})\n` + bad.slice(0, 12).join("\n") + "\n  آخر الأوامر:\n   " + k.log.slice(-tail).join("\n   "));
  }
  // ---------- التجهيز
  run("meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }, undefined, () => {});
  const meal = k.s.mealTypes[0].id; let price = 0;
  const newHorse = (name: string, data: any, more: any = {}) => run("horse.save", { name, ownerId: r.pick(["fahd", "saad"]), status: "boarding", boardingFee: r.pick([1000, 1550.5, 3100]), billingPolicy: policy, paymentTiming: timing, feeding: [], ...data }, undefined, (rid) => {
    const h = k.h(rid); b.addHorse({ id: rid, name, from: mo(data.dueDate), policy, fees: [{ m: mo(day), c: cents(h.boardingFee) }], stays: [{ from: data.entryDate, to: "" }], timing, opening: data.openingAmount ? { c: cents(data.openingAmount), day: addDays(data.dueDate, -1) } : null, ...more }, day); });
  const early = moveStart && !!S, before = early ? addDays(mo(day) + "-01", -r.pick([3, 20, 40])) : day;
  newHorse("برق", { entryDate: before, dueDate: before }); newHorse("ريح", { entryDate: day, dueDate: day });
  run("service.save", { kind: "horse", name: "قص حوافر", billing: "per_use", unit: "time", price: 85.75 }, undefined, () => { list.push({ from: day, c: 8575 }); });
  run("service.save", { kind: "horse", name: "تمشية", billing: "monthly", price: 620 }, undefined, () => {});
  run("service.save", { kind: "booking", name: "تدريب", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "07:00", to: "21:00", capacity: 9, visitorPrice: 200, visitorVisible: true, ownerFree: false, ownerPrice: 150, policy: { freeHours: 0, noShow: "full" } }, undefined, () => {});
  const [hoof, walk, ride] = k.s.services;
  const terms = (id: string, more: any) => k.terms(id, more);
  const BILL: [number, number][] = [[20, 200], [20, 300], [20, 260], [25, 250], [25, 300], [10, 100], [10, 150], [40, 400]];
  const expList = () => [...b.exps.values()].filter((e) => !e.gone), free = (e: any) => !b.pays.some((p) => p.exp === e.id);
  const exp = (rid: string, d: any, now = false) => { const h = d.horseIds || [], c = cents(d.cost), base = h.length ? Math.floor(c / h.length) : 0; b.setExp({ id: rid, c, freq: d.frequency, start: d.startMonth || "", day: d.incurredAt || "", owner: d.chargedTo === "owner", horses: h, shares: Object.fromEntries(h.map((id: string, i: number) => [id, base + (i < c % h.length ? 1 : 0)])), salary: d.expenseCategory === "salary", saved: b.exps.get(rid)?.saved || new Map(), gone: false, made: b.exps.get(rid)?.made || mo(day), alone: b.exps.get(rid)?.alone || new Set() }, now); };
  /** تعديل متكرر لم يُسدد. الداخل في شهر مفتوح للتعديل أولًا: عنده وحده يُختار «هذا الشهر وحده» أو «من الآن». */
  const edit = () => { const edits = expList().filter((x) => free(x) && !x.owner && x.freq !== "once"), inOpen = edits.filter((x) => [...b.reopened].some((m) => (x.saved.get(m) || 0) > 0)), e = r.pick(inOpen.length ? inOpen : edits); if (!e) return; const src = k.s.expenses.find((x: any) => x.id === e.id), cost = r.pick([450, 900]); const open = [...b.reopened].filter((m) => (e.saved.get(m) || 0) > 0), scope = open.length ? r.pick(["", "now", "month", "month"]) : "", m = r.pick(open);
      if (scope === "month") { run("expense.save", { monthScope: "month", month: m, cost }, e.id, () => b.onlyIn(e, m, cents(cost)));
        // ثم تعديل من صفحة شهر آخر بلا اختيار: لا يكتب فوقه. والحفظ بالمبلغ نفسه (510) ليس تعديلًا، فلا يدخل شهرًا لم يكن فيه: الدفتر يقارن الشروط (setExp).
        if (r.chance(0.5)) { const next = r.pick([510, 610]); run("expense.save", { ...src, cost: next }, e.id, () => exp(e.id, { ...src, cost: next })); }
        return; }
      if (cost === src.cost) return; run("expense.save", { ...src, cost, ...(scope ? { monthScope: scope } : {}) }, e.id, () => exp(e.id, { ...src, cost }, scope === "now")); };
  /** كل أمر: وزنه، ووزنه حين نُكثر فتح الأشهر والإقامات والنقل (`heavy`)، ومعه أثره في الدفتر إن قبله التطبيق. */
  const ops: [number, number, () => void][] = [
    [14, 12, () => { const h = r.pick(boarders()); if (!h) return; const paidAt = past(), amount = r.pick([500, 1234.56, 1000, 3100, 6200]); let extra = {}; if (r.chance(0.15)) { const it = A.horseAccount(k.s, k.h(h.id), day).items.filter((i: any) => i.remaining > 0); if (it.length) { const one = r.pick(it) as any; return run("income.pay", { paymentType: "partial", periods: [], itemIds: [one.id], amount: one.remaining, paidAt, method: "cash", expectedRevision: k.rev(h.id) }, h.id, (rid) => b.receive(rid, h.id, owner(h.id), cents(one.remaining), paidAt, day)); } }
      run("income.pay", { paymentType: "partial", periods: [], amount, paidAt, method: "cash", expectedRevision: k.rev(h.id), ...extra }, h.id, (rid) => b.receive(rid, h.id, owner(h.id), cents(amount), paidAt, day)); }],
    [6, 5, () => { const x = r.pick(b.receipts.filter((y) => !y.gone)); if (x) run("income.void", { reason: "خطأ", expectedRevision: k.rev(x.horse) }, x.id, () => { b.drop(x.id, day); }); }],
    [6, 6, () => { const x = r.pick(b.receipts.filter((y) => !y.gone)); if (!x) return; const amount = r.pick([700, x.c / 100, 1500]), src = k.s.income.find((y: any) => y.id === x.id), paidAt = r.pick([src.paidAt, past()]); run("income.correct", { paymentType: "partial", periods: [], amount, paidAt, method: "bank", reason: "مبلغ", expectedRevision: k.rev(x.horse) }, x.id, (rid) => { const chain = b.drop(x.id, day); b.receive(rid, x.horse, x.owner, cents(amount), paidAt, day, chain); }); }],
    [6, 3, () => { const [q, t] = r.pick(BILL), paidAt = past(); run("stock.purchase", { amount: q, total: t, paidAt, method: "cash", confirmSimilar: true }, meal, (rid) => b.buy(rid, q, cents(t), paidAt)); }],
    // شراء آجل (D-139): المخزون والمشتريات كالمدفوع، ولا نقد إلا بسداد المورد.
    [3, 2, () => { const [q, t] = r.pick(BILL), paidAt = past(); run("stock.purchase", { amount: q, total: t, paidAt, payment: "later", supplier: "م", confirmSimilar: true }, meal, (rid) => b.buy(rid, q, cents(t), paidAt, true)); }],
    [5, 3, () => { const l = r.pick(b.lots.filter((x) => x.later && b.billDue(x) > 0)); if (!l) return; const left = b.billDue(l), c = r.pick([left, Math.min(left, 5000)]), paidAt = past(); run("expense.pay", { period: l.month, expectedRemaining: left / 100, amount: c / 100, paidAt }, l.id + "_purchase", (rid) => { b.pays.push({ id: rid, exp: l.id + "_purchase", period: l.month, c, day: paidAt, gone: false }); b.post(mo(paidAt), "paid", c); }); }],
    [8, 5, () => { const l = r.pick(b.lots.filter((x) => x.priced)); if (!l) return; const [q, t] = r.pick(BILL), src = k.s.inventoryTransactions.find((x: any) => x.id === l.id); run("stock.purchase.correct", { amount: q, total: t, reason: "فاتورة", expectedCorrectionId: src.latestCorrectionId || l.id }, l.id, () => { if (l.later && cents(t) < b.billPaid(l)) throw new Mismatch(`بذرة ${seed}: قُبل تصحيح شراء آجل إلى ${t} والمسدد ${b.billPaid(l) / 100}`); b.fix(l.id, q, cents(t), day); }); }],
    [8, 4, () => { const q = r.pick([5, 2.5, 1, 10]); run("stock.move", { type: "remove", amount: q, reason: "صرف" }, meal, (rid) => b.issue(rid, q, day)); }],
    [2, 1, () => { if (!b.lots.length) return; const u = r.pick([8, 12]); run("stock.move", { type: "add", amount: 4, reason: "وُجد", costMode: "price", unitPrice: u }, meal, (rid) => { const l: any = { id: rid, month: mo(day), qty: 4, total: u * 400, parts: [], posts: [], priced: false }; b.lots.push(l); b.qposts.push({ id: rid, m: mo(day), home: mo(day), q: 4 }); b.postLot(l, mo(day), "buy", mo(day), u * 400); }); }],
    [6, 4, () => { const h = r.pick(res()); if (!h) return; const at = past(), q = r.pick([1, 2]), f = forgotten(at, true), prior = priorOwner(h.id, at), asked = prior && r2.chance(0.5), silent = prior && !asked && r3.chance(0.3), c = priceOn(at);
      run("service.record", { serviceId: hoof.id, horseId: h.id, date: at, quantity: q, expectedUnitPrice: c / 100, ...f.send, ...(prior && !silent ? { billedOwner: asked ? "previous" : "current" } : {}) }, undefined, (rid) => { h.charges.push({ id: rid, c: c * q, day: f.on }); b.post(mo(f.on), "charge:" + h.id, c * q); original(k.h(h.id).serviceCharges.at(-1), at, f); if (c) billedTo(h.id, "service_charge_" + rid, at, asked); },
        (f.late && !f.told) || f.wrong || silent ? false : f.late && f.start && b.here(h, at) ? true : undefined); }],
    [2, 2, () => { const h = r.pick(boarders()), c = h && r.pick(h.charges.filter((x) => !x.gone && !x.id.startsWith("bk"))); if (c) run("service.record.cancel", { chargeId: c.id, reason: "خطأ" }, h.id, () => { c.gone = true; b.post(mo(c.day), "charge:" + h.id, -c.c); }); }],
    [4, 5, () => { const h = r.pick(res()); if (!h) return; const p = r.pick([620, 310, 0]), from = r.pick([day, mo(day) + "-01"]); run("horse.services.save", { services: p ? [{ serviceId: walk.id, price: p, startDate: from }] : [] }, h.id, () => {
      const m = mo(day), live = h.spans.filter((s) => !s.until).at(-1);
      if (!p) { if (live) { if (live.from >= day) h.spans = h.spans.filter((s) => s !== live); else live.until = day; } }
      else if (!live) h.spans.push({ from, until: "", prices: [{ m: mo(from), c: p * 100 }] });
      else if (live.prices.at(-1)!.c !== p * 100) { live.prices = live.prices.filter((x) => x.m < m); live.prices.push({ m, c: p * 100 }); } }); }],
    [5, 2, () => { const h = r.pick(res()); if (h) run("booking.create", { who: "owner", horseId: h.id, serviceId: ride.id, date: addDays(day, r.pick([0, 1, 2])), time: r.pick(["18:00", "19:00", "20:00"]), acceptPolicy: true, expectedPrice: 150, expectedPolicy: SV.bookingPolicy(ride, 150, "owner").text }, undefined, () => {}); }],
    [4, 1, () => run("booking.create", { who: "visitor", visitorName: "ليان", visitorPhone: "0512345678", serviceId: ride.id, date: addDays(day, r.pick([0, 1, 2])), time: r.pick(["18:00", "19:00", "20:00"]), acceptPolicy: true, expectedPrice: 200, expectedPolicy: SV.bookingPolicy(ride, 200, "visitor").text }, undefined, () => {})],
    [9, 5, () => { const x = r.pick(k.s.bookings.filter((y: any) => y.status === "confirmed" && y.date < day)) as any; if (!x) return; const attended = r.chance(0.5); run("booking.attendance", { attended }, x.id, () => {
      const at = b.settled(mo(x.date)) ? day : x.date;
      if (x.who === "owner") { b.horses.get(x.horseId)!.charges.push({ id: "bk" + x.id, c: 15000, day: at }); b.post(mo(at), "charge:" + x.horseId, 15000); } else { b.visitors.push({ id: x.id, c: 20000, day: at }); b.post(mo(at), "visitors", 20000); } }); }],
    [4, 3, () => { const x = r.pick(k.s.bookings.filter((y: any) => y.status === "no_show" && !y.feeWaiver)) as any; if (!x) return; run("booking.fee.waive", { reason: "عذر" }, x.id, () => {
      const list = x.who === "owner" ? b.horses.get(x.horseId)!.charges : b.visitors, c = list.find((y) => y.id === (x.who === "owner" ? "bk" + x.id : x.id))!, a = x.who === "owner" ? "charge:" + x.horseId : "visitors"; c.gone = true; if (b.settled(mo(c.day))) { c.settled = day; b.post(mo(day), a, -c.c); } else b.post(mo(c.day), a, -c.c); }); }],
    [3, 1, () => { const v = k.s.visitorAccounts[0]; if (!v) return; const at = past(), c = r.pick([100, 200]); run("visitor.payment", { amount: c, method: "cash", paidAt: at }, v.id, (rid) => { b.vpays.push({ id: rid, c: c * 100, day: at }); b.post(mo(at), "vcash", c * 100); }); }],
    [2, 1, () => { const v = k.s.visitorAccounts[0], x = r.pick(b.vpays.filter((y) => !y.gone)); if (v && x) run("visitor.payment.void", { paymentId: x.id, reason: "خطأ" }, v.id, () => { x.gone = true; if (b.closed.has(mo(x.day))) b.post(mo(day), "vcash", -x.c); else b.post(mo(x.day), "vcash", -x.c); }); }],
    [4, 9, () => { const h = r.pick(res()); if (!h) return; const at = r.pick([day, mo(day) + "-01", past()]), choice = r.pick(["keep", "credit"]); const was = b.boarding(h, mo(at)), walk = b.walkKept(h, at), snap = b.snap(h), prior = b.claims(h), first = b.earliest(h); run("horse.checkout", { exitDate: at, exitReason: "customer_request", prepaidExit: choice }, h.id, () => {
      if (at < first) throw new Mismatch(`بذرة ${seed}: قُبل خروج «${h.name}» يوم ${at} قبل رجوعه ${first}`);
      b.leave(h, at); const p = k.h(h.id).prepaidExit; if (p && p.month === mo(at) && p.at === k.instant && !h.override.has(mo(at) + "#" + day)) { h.override.set(mo(at), choice === "keep" ? { keep: was, walk } : { perDay: true }); }
      b.touch(h, snap); b.relate(h, prior); }); }],
    [4, 9, () => { const h = r.pick(boarders().filter((x) => k.h(x.id).status === "archived")); if (!h) return; const at = r.pick([day, past(), h.stays.at(-1)!.to]);
      const snap = b.snap(h), prior = b.claims(h); run("horse.restore", { entryDate: at }, h.id, () => { h.stays.push({ from: at, to: "" }); b.touch(h, snap); b.relate(h, prior); }); }],
    [6, 7, () => { const h = r.pick(res()); if (!h) return; const was = owner(h.id), to = r.pick(["fahd", "saad", "nasser"].filter((o) => o !== was)); run("horse.save", terms(h.id, { ownerId: to, ownerTransfer: r.pick(["keep", "move"]) }), h.id, () => { b.moved.add(h.id); held.set(h.id, [...(held.get(h.id) || []), { o: was, until: day }]); }); }],
    [2, 3, () => { const h = r.pick(res()); if (!h) return; const fee = r.pick([1000, 1200, 3100]); if (cents(fee) === cents(k.h(h.id).boardingFee)) return; run("horse.save", terms(h.id, { boardingFee: fee }), h.id, () => { h.fees = h.fees.filter((f) => f.m <= mo(day)); h.fees.push({ m: nextM(mo(day)), c: cents(fee) }); }); }],
    [3, 6, () => { if (H().length > 6) return; const entry = r.pick([day, mo(day) + "-01", addDays(mo(day) + "-01", -20), addDays(mo(day) + "-01", -45)]); if (entry < mo(day0) + "-01" ) return; const due = r.pick([entry, mo(day) + "-01" >= entry ? mo(day) + "-01" : entry]), opening = mo(entry) < mo(due) && r.chance(0.5) ? { openingAmount: 450 } : {}; newHorse("خيل" + k.n, { entryDate: entry, dueDate: due, ...opening }); }],
    [1, 1, () => { if (H().length > 6) return; const entry = r.pick([day, mo(day) + "-01"]), name = "ملك" + k.n; run("horse.save", { name, status: "private", entryDate: entry, feeding: [] }, undefined, (rid) => b.addHorse({ id: rid, name, priv: true, stays: [{ from: entry, to: "" }], fees: [{ m: mo(day), c: 0 }] }, day)); }],
    [5, 4, () => { const freq = r.pick(["once", "once", "monthly", "weekly", "daily"]), at = past(), some = r.chance(0.25) ? [...new Set([r.pick(H()).id, r.pick(H()).id])] : [], d = { name: "مصروف" + k.n, cost: r.pick([100, 333.33, 1000, 70]), frequency: freq, startMonth: freq === "once" ? "" : r.pick([mo(day), mo(at), ""]), expenseKind: "operating", expenseCategory: r.pick(["other", "salary"]), chargedTo: "stable", allocationScope: some.length ? "selected" : "all_active", horseIds: some, incurredAt: at };
      if (freq !== "once") return run("expense.save", d, undefined, (rid) => exp(rid, d));
      const f = forgotten(at, false); run("expense.save", { ...d, ...f.send }, undefined, (rid) => { exp(rid, { ...d, incurredAt: f.on }); original(k.s.expenses.find((x: any) => x.id === rid), at, f); }, !f.start || f.wrong ? false : f.late ? f.told : undefined); }],
    [3, 4, () => { const h = [...new Set([r.pick(boarders())?.id, r.pick(boarders())?.id].filter(Boolean))] as string[]; if (!h.length) return; const at = r.pick([past(), addDays(day, 3)]), d = { name: "علاج" + k.n, cost: r.pick([120, 400.41]), frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: h, incurredAt: at, ...(r.chance(0.4) && h.some((x) => priorOwner(x, at)) ? { billedOwner: "previous" } : {}) } as any; if (h.some((x) => at < b.horses.get(x)!.stays[0].from)) return; const f = forgotten(at, false), silent = !d.billedOwner && h.some((x) => priorOwner(x, at)) && r3.chance(0.3); if (!d.billedOwner && !silent && h.some((x) => priorOwner(x, at))) d.billedOwner = "current";
      run("expense.save", { ...d, ...f.send }, undefined, (rid) => { exp(rid, { ...d, incurredAt: f.on }); original(k.s.expenses.find((x: any) => x.id === rid), at, f); for (const [x, c] of Object.entries(b.exps.get(rid)!.shares)) { b.post(mo(f.on), "billed:" + x, c); if (c) billedTo(x, "expense_" + rid, at, d.billedOwner === "previous"); } }, !f.start || f.wrong || silent ? false : f.late ? f.told : undefined); }],
    [3, 6, () => edit()],
    [2, 2, () => { const e = r.pick(expList()); if (!e) return; run("expense.delete", {}, e.id, () => { if (e.owner) for (const [x, c] of Object.entries(e.shares)) b.post(mo(e.day), "billed:" + x, -c); e.gone = true; b.setExp(e); }); }],
    [6, 3, () => { const e = r.pick([...b.exps.values()]); if (!e) return; const period = r.pick([mo(day), prevM(mo(day)), mo(past())]), left = b.amount(e, period) - b.pays.filter((p) => p.exp === e.id && p.period === period && !p.gone).reduce((n, p) => n + p.c, 0); if (left <= 0) return; const c = r.pick([left, Math.min(left, 5000)]), at = past(); run("expense.pay", { period, expectedRemaining: left / 100, amount: c / 100, paidAt: at }, e.id, (rid) => { b.pays.push({ id: rid, exp: e.id, period, c, day: at, gone: false }); b.post(mo(at), "paid", c); }); }],
    [2, 1, () => { const p = r.pick(b.pays.filter((x) => !x.gone)); if (p) run("expense.payment.void", { reason: "خطأ" }, p.id, () => { p.gone = true; b.post(mo(p.day), "paid", -p.c); }); }],
    [6, 13, () => { const m = r.pick([...b.closed]); if (m) run("finance.reopen", { month: m, reason: "تصحيح" }, undefined, () => b.reopen(m)); if (b.reopened.size && r.chance(0.5)) edit(); }],
    [4, 6, () => { const m = r.pick([...b.reopened]); if (m) run("finance.reclose", { month: m }, undefined, () => b.close(m, day)); }],
    [3, 3, () => { const h = r.pick(boarders().filter((x) => b.moved.has(x.id))); if (!h) return; const prev = r.pick([...new Set((k.s.ownerPeriods.find((x: any) => x.id === h.id)?.periods || []).map((x: any) => x.ownerId))].filter((o) => o !== owner(h.id))) as string; if (!prev) return; const due = A.horseAccount(k.s, k.h(h.id), day, undefined, prev).outstanding; if (!(due > 0)) return; const c = r.pick([due, Math.min(due, 300)]), at = past(); run("income.pay", { paymentType: "partial", periods: [], amount: c, paidAt: at, method: "cash", payerId: prev, expectedRevision: k.rev(h.id) }, h.id, (rid) => b.receive(rid, h.id, prev, cents(c), at, day)); }],
    [3, 3, () => { const h = r.pick(res()); if (!h || h.stays.length > 1 || k.h(h.id).stayPeriods?.length) return; const to = addDays(h.stays[0].from, r.pick([-3, 2, 5])); if (to > day || to < mo(day0) + "-01") return; const was = b.claims(h), snap = b.snap(h); run("horse.save", terms(h.id, { entryDate: to }), h.id, () => { h.stays[0].from = to; b.touch(h, snap); b.relate(h, was); }); }],
    [3, 3, () => { const h = r.pick(res()), live = h?.spans.filter((x) => !x.until).at(-1); if (!live) return; const from = r.pick([day, mo(day) + "-01", addDays(day, 3)]), to = addDays(from, r.pick([2, 9, 25])), feeRule = r.pick(["full", "deduct", "deduct"]); run("horse.service.pause", { serviceId: walk.id, reason: "إصابة", from, to, feeRule }, h.id, (rid) => { h.pauses.push({ id: rid, from, to, rule: feeRule }); }); }],
    [2, 2, () => { const h = r.pick(boarders().filter((x) => x.pauses.some((p) => p.to >= day))); if (!h) return; const p = r.pick(h.pauses.filter((x) => x.to >= day)); run("horse.service.resume", { serviceId: walk.id, pauseId: p.id }, h.id, () => { if (p.from >= day) h.pauses = h.pauses.filter((x) => x !== p); else p.to = addDays(day, -1); if (p.rule === "deduct") b.resumed(h); }); }],
  ];
  ops.push([7, 7, () => { const h = r.pick(boarders()); if (!h) return; const paidAt = past(), left = A.horseAccount(k.s, k.h(h.id), day).items.filter((i: any) => i.remaining > 0 && mo(i.dueDate) <= mo(paidAt)); if (!left.length) return; const ms = [...new Set(left.map((i: any) => mo(i.dueDate)))] as string[], monthly = ms.length === 1 && ms[0] === mo(paidAt), pickM = monthly ? ms : ms.slice(0, r.pick([1, 2])), sum = left.filter((i: any) => pickM.includes(mo(i.dueDate))).reduce((n: number, i: any) => n + cents(i.remaining), 0) / 100, amount = monthly || r.chance(0.5) ? sum : Math.min(sum, 300);
      run("income.pay", { paymentType: monthly ? "monthly" : "arrears", periods: monthly ? [] : pickM, amount, paidAt, method: "cash", expectedRevision: k.rev(h.id) }, h.id, (rid) => b.receive(rid, h.id, owner(h.id), cents(amount), paidAt, day)); }]);
  let moved = 0;
  if (early) ops.push([4, 4, () => { if (moved++ > 1) return; const to = prevM(mo(b.start)); run("stable.setup", { boardingDueTiming: timing, boardingBasis: policy, accountingStartMonth: to }, undefined, () => { b.start = to + "-01"; }); }],
    [4, 4, () => { if (H().length > 6) return; const entry = addDays(mo(b.start) + "-01", -r.pick([5, 30])); newHorse("قديم" + k.n, { entryDate: entry, dueDate: r.chance(0.5) ? entry : mo(day) + "-01" }); }]);
  const weights = ops.map(([w, more]) => heavy ? more : w), all = weights.reduce((n, w) => n + w, 0), last = addDays(day0, days);
  while (day < last) {
    const next = addDays(day, r.next() < 0.02 ? 38 : r.pick([0, 0, 1, 1, 2, 3, 5]));
    if (mo(next) > mo(day) && r.chance(0.7)) { day = nextM(mo(day)) + "-01"; clock = 0; setNow(day); run("finance.rollover", {}, undefined, () => {}); }
    if (next > day) { day = next; clock = 0; }
    let x = r.next() * all; for (const [i, w] of weights.entries()) if ((x -= w) < 0) { ops[i][2](); break; }
    if (r3.chance(0.04)) { const c = r3.pick([8575, 10025, 9000, 0]); run("service.save", { kind: "horse", name: "قص حوافر", billing: "per_use", unit: "time", price: c / 100 }, hoof.id, () => { list.push({ from: day, c }); }); }
    if (fileChance && r.chance(fileChance)) await files();
  }
  async function files() {
    for (const m of months(mo(day0), mo(day))) {
      const x = b.of(m, day), sheets = await book(k.s, m), bad: string[] = [], st = b.closed.has(m) ? "مقفل" : b.reopened.has(m) ? "معاد فتحه" : "مفتوح", same = (name: string, app: unknown, want: number) => { compared++; if (cents(app) !== want) bad.push(`ملف ${m} (${st}) ${name}: الملف ${app}، الدفتر ${want / 100}`); };
      const rows = (name: string) => (sheets[name] || []).slice(1) as any[][], total = (name: string, col: number, only: (r: any[]) => boolean = () => true) => rows(name).filter(only).reduce((n, r) => n + cents(r[col] || 0), 0) / 100, line = (name: string) => rows("الملخص المالي").find((r) => r[0] === name)?.[1];
      const buy = (r: any[]) => String(r[4]).startsWith("شراء مخزون");
      same("ورقة الدفعات", total("الدفعات المستلمة", 2), x.collected + x.vcash); same("ورقة الدفعات والتسويات (متراكم)", total("الدفعات المستلمة والتسويات", 4), x.cum);
      same("ورقة المصروفات: تشغيل ورواتب وعلى المالك", total("المصروفات", 5, (r) => !buy(r)), x.other + x.billed); same("ورقة المصروفات: مشتريات", total("المصروفات", 5, buy), x.purchases);
      same("ورقة السداد", total("سداد المصروفات", 1, (r) => r[4] === "تم السداد" && String(r[2]).startsWith(m)), x.paid); same("ورقة سداد حسب الفترة: غير مسدد", total("سداد حسب الفترة", 3), b.unpaidFor(m));
      same("ورقة المخزون: الكمية", total("المخزون", 2), cents(x.qty)); same("الملخص: الدفعات", line("الدفعات المستلمة"), x.collected + x.vcash); same("الملخص: المدفوعات", line("المدفوعات"), x.paid); same("الملخص: صافي النقد", line("صافي النقد"), x.collected + x.vcash - x.paid); same("الملخص: صافي الشهر", line("صافي الشهر"), x.profit); same("الملخص: بقي", line("بقي في المخزن"), x.stock);
      const sheet = rows("الخيل"), col = (c: number) => sheet.reduce((n, r) => n + cents(typeof r[c] === "number" ? r[c] : 0), 0) / 100; same("ورقة الخيل: إيواء", col(4), x.boarding); same("ورقة الخيل: خدمات", col(5) + col(7), x.services); same("ورقة الخيل: مقبوض", col(8), x.collected);
      if (bad.length) throw new Mismatch(`بذرة ${seed} يوم ${day}\n` + bad.join("\n") + "\n   " + k.log.slice(-tail).join("\n   "));
    }
  }
  return { steps, compared, differences: "" };
}
