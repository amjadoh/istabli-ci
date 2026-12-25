// D-147: خيل دفع شهره وخرج مع «لا يُسترد شيء»، ثم رجوع وإيقاف وإعادة بسعر آخر وإيقاف مؤقت وإنهاؤه ونقل ملكية وخروج ثانٍ، كلها في شهر واحد وبترتيب عشوائي.
// مبلغ الخدمة الشهرية بعد كل أمر = الدفتر (Book.walk)، ومعاينة بدء الخدمة = ما يُحفظ، وحصص الملاك = البند، وتقرير الشهر مثله بعد إقفاله.
import { A, F, Mismatch, Sim, addDays, cents, isRefusal, rng, type Outcome } from "./kit";
import { Book } from "./book";
import { serviceStartPreview } from "../../src/service-start-ui";
const M = "2026-12", FAR = "2026-12-31";
/** عدد التسلسلات التي بلغت كل حالة: تسلسل لا يخرج ولا يعود لا يختبر القاعدة. */
export const reached = { kept: 0, again: 0, twice: 0, resumed: 0 };
export function playKept(seed: number): Outcome {
  const r = rng(seed), k = new Sim("q" + seed), b = new Book(""), policy = r.pick(["per_day", "per_day", "full_month"]);
  let day = "2026-12-01", clock = 0, steps = 0, compared = 0;
  const fail = (text: string) => { throw new Mismatch(`«لا يُسترد شيء»، بذرة ${seed} يوم ${day} (${policy})\n${text}\n   ` + k.log.join("\n   ")); };
  const same = (name: string, app: unknown, book: number) => { compared++; if (cents(app) !== book) fail(`${name}: التطبيق ${app}، الدفتر ${book / 100}`); };
  const id = k.horse(day, "برق", "fahd", { boardingFee: 3100, billingPolicy: policy });
  b.addHorse({ id, name: "برق", from: M, policy, fees: [{ m: M, c: 310000 }], stays: [{ from: day, to: "" }] } as any, day);
  k.do(day, "service.save", { kind: "horse", name: "تدريب", billing: "monthly", price: 620 }, undefined, "09:10:00");
  const h = b.horses.get(id)!, svc = k.s.services[0].id, away = () => k.h(id).status === "archived", live = () => h.spans.filter((s) => !s.until).at(-1);
  const service = (owner: any = A.ALL_OWNERS) => A.horseAccount(k.s, k.h(id), FAR, FAR, owner).items.filter((x: any) => x.kind === "service" && x.month === M).reduce((n: number, x: any) => n + cents(x.amount), 0) / 100;
  const run = (action: string, data: any, effect: (rid: string) => void) => {
    const was = k.s, time = `${String(10 + Math.floor(clock / 60)).padStart(2, "0")}:${String(clock++ % 60).padStart(2, "0")}:00`; let rid = "";
    try { rid = k.do(day, action, data, id, time); } catch (e) { if (!isRefusal(e)) throw e; k.s = was; k.log.push(`   رُفض ${action}: ${(e as Error).message}`); return false; }
    effect(rid); steps++;
    same(`الخدمة الشهرية بعد «${action}»`, service(), b.walk(h, M));
    same(`حصص الملاك بعد «${action}»`, ["fahd", "saad"].reduce((n, o) => n + cents(service(o)), 0) / 100, cents(service()));
    return true;
  };
  const start = (price: number, from: string) => { const shown = live() ? null : serviceStartPreview(k.h(id), price, from, day, svc);
    if (run("horse.services.save", { services: [{ serviceId: svc, price, startDate: from }] }, () => {
      const on = live(); if (!on) h.spans.push({ from, until: "", prices: [{ m: M, c: price * 100 }] }); else on.prices = [{ m: M, c: price * 100 }]; }) && shown !== null) same("معاينة بدء الخدمة", shown, cents(service())); };
  const stop = () => run("horse.services.save", { services: [] }, () => { const on = live()!; if (on.from >= day) h.spans = h.spans.filter((s) => s !== on); else on.until = day; });
  const pause = () => { const from = r.pick([day, addDays(day, 2), addDays(day, 9)]), to = addDays(from, r.pick([1, 4, 9])), feeRule = r.pick(["full", "deduct", "deduct"]);
    run("horse.service.pause", { serviceId: svc, reason: "إصابة", from, to, feeRule }, (rid) => { h.pauses.push({ id: rid, from, to, rule: feeRule }); }); };
  const resume = () => { const p = r.pick(h.pauses.filter((x) => x.to >= day)); if (p) run("horse.service.resume", { serviceId: svc, pauseId: p.id }, () => { if (p.from >= day) h.pauses = h.pauses.filter((x) => x !== p); else p.to = addDays(day, -1); if (p.rule === "deduct") b.resumed(h); if (h.override.get(M)?.walk) reached.resumed++; }); };
  const pay = () => { const due = A.horseAccount(k.s, k.h(id), day).outstanding; if (due > 0) run("income.pay", { paymentType: "partial", periods: [], amount: due, paidAt: day, method: "cash", expectedRevision: k.rev(id) }, () => {}); };
  const leave = () => { const at = r.chance(0.8) ? day : addDays(day, -1), choice = r.chance(0.8) ? "keep" : "credit", was = b.boarding(h, M), walk = b.walkKept(h, at);
    run("horse.checkout", { exitDate: at, exitReason: "customer_request", prepaidExit: choice }, () => { b.leave(h, at); const p = k.h(id).prepaidExit;
      if (p && p.at === k.instant) { if (choice === "keep") reached[h.override.get(M)?.walk ? "twice" : "kept"]++; h.override.set(M, choice === "keep" ? { keep: was, walk } : { perDay: true }); } }); };
  const back = () => run("horse.restore", { entryDate: r.chance(0.3) ? h.stays.at(-1)!.to : day }, () => { h.stays.push({ from: JSON.parse(k.log.at(-1)!.split("horse.restore ")[1]).entryDate, to: "" }); });
  const move = () => run("horse.save", k.terms(id, { ownerId: k.h(id).ownerId === "fahd" ? "saad" : "fahd", ownerTransfer: r.pick(["keep", "move"]) }), () => {});
  if (r.chance(0.85)) start(r.pick([620, 620, 0]), r.pick([day, day, "2026-12-05"]));
  if (live() && r.chance(0.5)) pause();
  pay();
  for (day = addDays(day, r.pick([0, 4, 7])); day <= "2026-12-30"; day = addDays(day, r.pick([0, 1, 1, 2, 3]))) {
    if (away()) { r.pick([back, back, pay])(); continue; }
    r.pick([leave, leave, pay, resume, ...(live() ? [stop, stop, pause, move] : [() => { if (h.override.get(M)?.walk) reached.again++; start(r.pick([620, 930, 310]), [r.pick([day, addDays(day, 2)]), FAR].sort()[0]); }])])();
  }
  const last = b.walk(h, M); day = "2027-01-01"; k.do(day, "finance.rollover", {}, undefined, "00:30:00");
  same("تقرير الشهر المقفل", F.financialSummary(k.s, M, day).horses.find((x: any) => x.id === id)?.serviceExpected ?? 0, last);
  return { steps, compared, differences: "" };
}
