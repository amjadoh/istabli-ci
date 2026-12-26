// إسطبلي (T-157): دفتر مستقل لمصروف على خيل واحد أو خيلين، وثلاثة ملاك، وبيوع ورجوع بينها: على من كل حصة، ومن يقرأ الاسم، وأي أمر يُقبل أو يُرفض. لا يستدعي أي حساب من التطبيق.
// القواعد المكتوبة: D-021 (البيع ينقل ما على البائع أو يبقيه، والتصحيح على من اختاره البيع)، وD-121 (المنسي باختيار)، وحكم 26 ديسمبر: تعديل لم يغيّر التاريخ ولا الخيل لا ينقل حصة، وأكثر من خيل له مالك سابق يُرفض،
// وتغيير التاريخ أو الخيل على مصروف لأكثر من خيل ولأحدها سابق يُرفض. وصاحب الاسم من عليه المبلغ كله إن كان المصروف من أيامه (P-008).
import { fresh } from "../ownership";
import { A, D, Sim, Mismatch, addDays, cents, isRefusal, rng, type Outcome } from "./kit";
const PEOPLE = ["fahd", "saad", "nasser"], NEUTRAL = "مصروف على الخيل قبل انتقاله إليك", SPLIT = /لكل خيل مصروفًا مستقلًا/;
type Share = { horse: string; c: number; bearer: string; /** من كان المصروف من أيامه: مالك يومه، أو مالكه وقت التسجيل إن سُجّل في يومه. */ from: string; reads: string; /** بيع الخيل مرة بعد تسجيله. */ sold?: boolean };
type Expense = { id: string; day: string; name: string; shares: Share[] };
export async function playPair(seed: number): Promise<Outcome & { reached: Record<string, number> }> {
  const r = rng(seed), k = new Sim("p" + seed), reached = { pair: 0, forgottenOne: 0, refusedTwo: 0, corrected: 0, correctedAfterSale: 0, renamed: 0, renamedForPrevious: 0, movedDay: 0, refusedDay: 0, returned: 0 };
  let day = "2026-12-01", hour = 6, tick = 0, compared = 0, steps = 0;
  const clock = () => [hour, Math.floor(tick / 60), tick % 60].map((n) => String(n).padStart(2, "0")).join(":"), go = (action: string, data: any, id?: string) => { tick++; return k.do(day, action, fresh(k.s, data), id, clock()); };
  const fail = (text: string): never => { throw new Mismatch(`بذرة ${seed}، ${day} ${clock()}: ${text}\n   ${k.log.slice(-14).join("\n   ")}`); };
  const same = (name: string, app: unknown, want: unknown) => { compared++; if (JSON.stringify(app) !== JSON.stringify(want)) fail(`${name}: التطبيق ${JSON.stringify(app)}، الدفتر ${JSON.stringify(want)}`); };
  const refused = (action: string, data: any, id?: string) => { const was = k.s; try { go(action, data, id); return ""; } catch (e) { if (!isRefusal(e)) throw e; k.s = was; return (e as Error).message; } };
  const horses = ["نجمة", "ريح"].map((name) => ({ id: go("horse.save", { name, ownerId: "fahd", status: "boarding", entryDate: day, dueDate: day, boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [] }), cur: "fahd", sales: [] as { day: string; to: string }[] }));
  const horse = (id: string) => horses.find((h) => h.id === id)!, ownerOn = (id: string, on: string) => horse(id).sales.filter((x) => x.day <= on).at(-1)?.to || "fahd", all: Expense[] = [], secrets: { text: string; reads: string[] }[] = [];
  /** قسمة بالهللة: الباقي على الأول. */
  const split = (c: number, n: number) => Array.from({ length: n }, (_, i) => Math.floor(c / n) + (i < c % n ? 1 : 0));
  const data = (e: { name: string; day: string; ids: string[]; c: number }, more: any = {}) => ({ name: e.name, cost: e.c / 100, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: e.ids, incurredAt: e.day, ...more });
  const place = (id: string, on: string, choice: string) => { const cur = horse(id).cur, then = ownerOn(id, on), late = on < day; return { bearer: then !== cur && choice === "previous" ? then : cur, from: late ? then : cur, reads: !late ? cur : then === cur || choice === "previous" ? then : "" }; };
  const record = () => {
    const ids = r.pick([[horses[0].id], [horses[1].id], horses.map((h) => h.id), horses.map((h) => h.id).reverse()]), on = r.chance(0.5) ? day : addDays("2026-12-01", Math.floor(r.next() * (Number(day.slice(8)) - 1))), c = r.pick([10000, 12001, 7681]), old = ids.filter((id) => ownerOn(id, on) !== horse(id).cur), choice = r.pick(["previous", "current"]);
    const name = `علاج-${tick}-`, error = refused("expense.save", data({ name, day: on, ids, c }, old.length ? { billedOwner: choice } : {}));
    if (old.length > 1) { reached.refusedTwo++; if (!SPLIT.test(error)) fail(`خيلان لهما مالك سابق في ${on}: ${error || "قُبل"}`); return; }
    if (error) fail(`رُفض تسجيل مصروف سليم: ${error}`);
    if (ids.length > 1) reached.pair++; if (old.length && ids.length > 1) reached.forgottenOne++;
    const parts = split(c, ids.length); all.push({ id: k.s.expenses.at(-1).id, day: on, name, shares: ids.map((id, i) => ({ horse: id, c: parts[i], ...place(id, on, choice) })) }); secrets.push({ text: name, reads: all.at(-1)!.shares.map((x) => x.reads) });
  };
  /** تصحيح المبلغ أو الاسم كما يرسله النموذج، ونسخة قديمة ترسل «المالك الحالي» لما لم تُسأل عنه. */
  const correct = () => {
    const e = r.pick(all); if (!e) return; const c = r.pick([12000, 5000, 9999]), rename = r.chance(0.5), name = rename ? `علاج-${tick}-` : e.name, saved = k.s.expenses.find((x: any) => x.id === e.id), ids = e.shares.map((x) => x.horse);
    const error = refused("expense.save", data({ name, day: e.day, ids, c }, r.chance(0.3) && saved.billedOwner ? { billedOwner: saved.billedOwner } : {}), e.id); if (error) fail(`رُفض تصحيح المبلغ أو الاسم وحده: ${error}`);
    const parts = split(c, ids.length); e.shares.forEach((x, i) => { x.c = parts[i]; if (rename) x.reads = x.bearer === x.from ? x.from : ""; }); reached.corrected++; if (e.shares.some((x) => x.sold)) reached.correctedAfterSale++;
    if (rename) { e.name = name; reached.renamed++; if (e.shares.some((x) => x.reads && x.reads !== horse(x.horse).cur)) reached.renamedForPrevious++; secrets.push({ text: name, reads: e.shares.map((x) => x.reads) }); }
  };
  const redate = () => {
    const e = r.pick(all.filter((x) => x.shares.length > 1)); if (!e) return; const to = addDays("2026-12-01", Math.floor(r.next() * Number(day.slice(8)))); if (to === e.day) return;
    const ids = e.shares.map((x) => x.horse), clean = ids.every((id) => ownerOn(id, e.day) === horse(id).cur && ownerOn(id, to) === horse(id).cur) && !e.shares.some((x) => x.sold), old = ids.some((id) => ownerOn(id, e.day) !== horse(id).cur || ownerOn(id, to) !== horse(id).cur); if (!clean && !old) return;
    const c = e.shares.reduce((n, x) => n + x.c, 0), error = refused("expense.save", data({ name: e.name, day: to, ids, c }, old ? { billedOwner: r.pick(["previous", "current"]) } : {}), e.id);
    if (old) { reached.refusedDay++; if (!SPLIT.test(error)) fail(`تاريخ مصروف لخيلين ولأحدهما مالك سابق: ${error || "قُبل"}`); return; }
    if (error) fail(`رُفض تغيير تاريخ سليم: ${error}`); e.day = to; reached.movedDay++;
  };
  const sell = () => {
    const h = r.pick(horses), to = r.pick(PEOPLE.filter((o) => o !== h.cur)), seller = h.cur, owes = all.some((e) => e.shares.some((x) => x.horse === h.id && x.bearer === seller)), choice = r.pick(["move", "keep"]);
    if (h.sales.some((x) => x.to === to) || to === "fahd") reached.returned++;
    go("horse.save", k.terms(h.id, { ownerId: to, ...(owes ? { ownerTransfer: choice } : {}) }), h.id);
    for (const e of all) for (const x of e.shares) if (x.horse === h.id) { x.sold = true; if (x.bearer === seller && choice === "move") x.bearer = to; }
    h.sales.push({ day, to }); h.cur = to;
  };
  const check = () => {
    for (const h of horses) for (const o of PEOPLE) {
      const rows = A.horseAccount(k.s, k.h(h.id), day, "2026-12-31", o).items.filter((x: any) => cents(x.amount) > 0).map((x: any) => [String(x.id).replace("expense_", ""), cents(x.amount)]).sort(), want = all.flatMap((e) => e.shares.filter((x) => x.horse === h.id && x.bearer === o).map((x) => [e.id, x.c])).sort();
      same(`ما على ${o} من ${k.h(h.id).name}`, rows, want);
      const kept = o === h.cur ? undefined : D.visibleState(k.s, { uid: "u_" + o, role: "owner", displayName: o, ownerRecordId: o }).activities.find((x: any) => String(x.id) === `${h.id}.transfer.${o}`);
      if (kept) for (const e of all) for (const x of e.shares) if (x.horse === h.id && x.bearer === o) same(`اسم ${e.id} في كشف ${o} المحفوظ`, kept.items.find((y: any) => String(y.id).includes(e.id))?.name?.startsWith(x.reads === o ? e.name : NEUTRAL), true);
    }
    for (const o of PEOPLE) { const his = D.visibleState(k.s, { uid: "u_" + o, role: "owner", displayName: o, ownerRecordId: o }), seen = JSON.stringify([his.activities, his.income, ...his.horses.map((h: any) => [h.careLog, h.accountExtras])]); for (const x of secrets) { compared++; if (!x.reads.includes(o) && seen.includes(x.text)) fail(`${o} يقرأ «${x.text}» وهو لغيره`); } }
  };
  const ops: [number, () => void][] = [[6, record], [5, correct], [3, redate], [4, sell]], total = ops.reduce((n, [w]) => n + w, 0);
  while (day < "2026-12-28" && steps < 60) {
    if (r.chance(0.45) || hour >= 18) { day = addDays(day, 1); hour = 6; } else hour += 1;
    steps++; let at = r.next() * total; for (const [w, op] of ops) { at -= w; if (at < 0) { op(); break; } } check();
  }
  return { steps, compared, differences: "", reached };
}
