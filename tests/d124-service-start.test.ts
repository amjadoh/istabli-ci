// إسطبلي (D-124، قرار أمجد ٢٢ ديسمبر ٢٠٢٦): «تحسب متى ما تقدم الخدمه». الخدمة الشهرية تُحتسب من تاريخ بدئها، ولا يُحتسب يوم قبله.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { horseFinance } from "../functions/src/finance";
import { horseStatement } from "../src/owner-statement";

const admin: Actor = { uid: "boss", role: "admin", displayName: "المدير" };
const fahad: Actor = { uid: "fahad_user", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const TODAY = "2026-12-22";
let seq = 0;
const at = (day: string) => day + "T09:00:00.000Z";
const run = (s: State, a: Actor, action: string, id: string | undefined, data: Record<string, unknown>, day = TODAY) =>
  applyCommand(s, a, { action, id, data, requestId: "d124_" + String(++seq).padStart(4, "0") }, at(day));
/** «ريح» دخل 11/12، والإيواء مقدّم أول الشهر (مثال أمجد). */
function stable(extra: Partial<Row> = {}): State {
  const s = emptyState();
  s.owners = [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }];
  s.horses = [{ id: "rih", name: "ريح", ownerId: "fahad", ownerName: "فهد", status: "boarding", entryDate: "2026-12-11", dueDate: "2026-12-11",
    paymentTiming: "start", billingPolicy: "per_day", boardingFee: 3100, feeding: [], ...extra }];
  s.services = [{ id: "walk", name: "تمشية آلية", kind: "horse", billing: "monthly", price: 620, active: true },
    { id: "swim", name: "مسبح", kind: "horse", billing: "monthly", price: 310, active: true }];
  return s;
}
const ask = (s: State) => run(s, fahad, "service.add.request", "rih", { serviceId: "walk", expectedPrice: 620 });
const request = (s: State) => s.registrationRequests.at(-1)!;
const approve = (s: State, startDate?: string, day = TODAY) => { const p = ask(s);
  return run(p, admin, "service.add.review", request(p).id, { decision: "approve", price: 620, ...(startDate ? { startDate } : {}) }, day); };
const add = (s: State, startDate?: string, price = 620, day = TODAY) =>
  run(s, admin, "horse.services.save", "rih", { services: [{ serviceId: "walk", price, ...(startDate ? { startDate } : {}) }] }, day);
const line = (s: State, month = "2026-12", day = TODAY, horizon?: string) =>
  horseAccount(s, s.horses[0], day, horizon).items.find((x) => x.id === "service_walk_" + month);

test("D-124: مثال أمجد: 620 بدأت 22/12 = 200.00، وبدأت 25/12 = 140.00، بالموافقة وبإضافة الإسطبل، والتقرير بالرقم نفسه", () => {
  for (const make of [approve, add]) {
    for (const [start, amount] of [[undefined, 200], ["2026-12-22", 200], ["2026-12-25", 140]] as const) {
      const s = make(stable(), start);
      assert.equal(line(s)?.amount, amount, `${make.name} ${start}`);
      assert.equal(horseFinance(s, s.horses[0], "2026-12").serviceExpected, amount);
      assert.equal(line(s, "2027-01", TODAY, "2027-01-31")?.amount, 620, "الشهر التالي كامل");
    }
  }
});
test("D-124: لا تظهر متأخرة يوم الموافقة، ولو بدأت قبله", () => {
  for (const start of [undefined, "2026-12-15", "2026-12-25"]) {
    const s = approve(stable(), start);
    const before = horseStatement(stable(), stable().horses[0], TODAY).late, after = horseStatement(s, s.horses[0], TODAY).late;
    assert.equal(after, before, "المتأخر لم يزد: " + start);
  }
  assert.equal(line(approve(stable(), "2026-12-15"))?.amount, 340, "17 يومًا من 15/12");
  assert.equal(line(approve(stable(), "2026-12-15"))?.dueDate, TODAY);
  // شهر سابق مفتوح: بدأت 20/11 وسُجّلت 22/12، فلا نوفمبر ولا ديسمبر متأخر يوم الموافقة.
  const old = approve(stable({ entryDate: "2026-11-01", dueDate: "2026-11-01", paymentTiming: "end" }), "2026-11-20");
  assert.deepEqual([line(old, "2026-11")?.amount, line(old, "2026-11")?.dueDate, line(old)?.amount], [227.33, TODAY, 620]);
});
test("D-124 / D-013: «الشهر كاملًا» يُحتسب كاملًا من شهر بدء الخدمة وحده", () => {
  const s = add(stable({ billingPolicy: "full_month", entryDate: "2026-10-01", dueDate: "2026-10-01" }), "2026-12-25");
  assert.equal(line(s)?.amount, 620);
  assert.equal(line(s, "2026-11"), undefined);
});
test("D-124: الخادم يرفض تاريخًا قبل دخول الخيل، أو في شهر مقفل، أو قبل بداية الحسابات، أو غير صحيح", () => {
  for (const make of [approve, add]) {
    assert.throws(() => make(stable(), "2026-12-10"), /يسبق دخول الخيل/);
    assert.throws(() => make(stable(), "2026-13-40"), /حدد تاريخ بدء الخدمة/);
    assert.throws(() => make(stable(), "2027-02-01"), /نهاية الشهر القادم/);
    const closed = stable({ entryDate: "2026-11-01", dueDate: "2026-11-01" });
    closed.financialPeriods = [{ id: "2026-11", closed: true, summary: { horses: [] } }];
    assert.throws(() => make(closed, "2026-11-20"), /شهر مقفل/);
    const books = stable({ entryDate: "2026-11-01", dueDate: "2026-11-01" });
    books.settings = [{ id: "main", accountingStartDate: "2026-12-01" }];
    assert.throws(() => make(books, "2026-11-20"), /بداية الحسابات/);
    const away = stable({ stayPeriods: [{ entryDate: "2026-12-11", exitDate: "2026-12-14" }, { entryDate: "2026-12-18" }] });
    assert.throws(() => make(away, "2026-12-15"), /لم يكن في الإسطبل/);
  }
});
test("D-124: تعديل السعر يبقي تاريخ البدء، والإيقاف ثم الإضافة يبدآن من التاريخ الجديد", () => {
  let s = add(stable(), "2026-12-22");
  s = add(s, undefined, 310);
  assert.equal(line(s)?.amount, 100, "310 × 10 ÷ 31");
  s = run(s, admin, "horse.services.save", "rih", { services: [] });
  assert.equal(line(s), undefined);
  s = add(s, "2026-12-25");
  assert.equal(line(s)?.amount, 140);
  // خدمة تبدأ الشهر القادم: تعديل سعرها لا يقدّم بدأها، ولا تُطلب مرتين، وإيقافها يلغيها قبل أن تبدأ.
  let next = add(stable(), "2027-01-11");
  assert.equal(line(next), undefined);
  assert.throws(() => ask(next), /مفعّلة/);
  next = add(next, undefined, 310);
  assert.equal(line(next), undefined);
  assert.equal(line(next, "2027-01", TODAY, "2027-01-31")?.amount, 210, "310 × 21 ÷ 31");
  next = run(next, admin, "horse.services.save", "rih", { services: [] });
  assert.equal(line(next, "2027-01", TODAY, "2027-01-31"), undefined);
});
test("D-124: تصحيح دخول الخيل إلى ما بعد بدء الخدمة: من الدخول", () => {
  const s = add(stable(), "2026-12-15");
  s.horses[0].entryDate = "2026-12-22";
  assert.equal(line(s)?.amount, 200);
});
test("D-124 / D-010: أيام إيقاف قبل بدء الخدمة لا تُخصم منها", () => {
  const s = add(stable(), "2026-12-22");
  s.horses[0].services[0].pauses = [{ id: "p", from: "2026-12-20", to: "2026-12-24", reason: "", feeRule: "deduct" }];
  assert.equal(line(s)?.amount, 140, "10 أيام ناقص 3 أيام إيقاف");
});
test("D-124 / D-021: خدمة تبدأ بعد نقل الملكية على المالك الجديد وحده", () => {
  let s = add(stable(), "2026-12-25");
  const h = s.horses[0];
  s = run(s, admin, "horse.save", "rih", { ...h, ownerId: "saad", ownerTransfer: "keep" });
  assert.equal(line(s)?.amount, 140);
  assert.equal(horseAccount(s, s.horses[0], TODAY, "2026-12-31", "fahad").items.some((x) => x.kind === "service"), false);
});
test("D-124: العرض المعدّل يحمل تاريخ البدء، ولا يبدأ قبل موافقة المالك عليه", () => {
  const p = ask(stable());
  const offer = (startDate: string) => run(p, admin, "service.add.review", request(p).id, { decision: "offer", price: 310, startDate });
  const accept = (s: State, day: string) => run(s, fahad, "service.add.respond", request(s).id, { decision: "accept", expectedPrice: 310 }, day);
  assert.equal(request(offer("2026-12-28")).offeredStartDate, "2026-12-28");
  assert.equal(line(accept(offer("2026-12-28"), "2026-12-24"))?.amount, 40, "4 أيام من 28/12");
  assert.equal(line(accept(offer("2026-12-22"), "2026-12-24"))?.amount, 80, "وافق 24/12: 8 أيام");
});
test("D-124: السجل القديم بلا تاريخ يبقى على حسابه، وتعديل سعره لا يضيف تاريخًا", () => {
  const s = stable();
  s.horses[0].services = [{ serviceId: "walk", name: "تمشية آلية", billing: "monthly", history: [{ month: "2026-12", price: 620 }] }];
  assert.equal(line(s)?.amount, 420, "21 يوم إقامة كما كان");
  assert.equal(line(s)?.dueDate, "2026-12-11");
  assert.equal(line(add(s, "2026-12-25", 310))?.amount, 210);
});
test("D-124: تاريخ بدء محدد لا تحركه بداية احتساب الإيواء", () => {
  // الإيواء يبدأ من يناير، والخدمة قُدّمت من 22/12: تُحتسب أيام ديسمبر للخدمة وحدها.
  const s = add(stable({ dueDate: "2027-01-01" }), "2026-12-22");
  assert.deepEqual(horseAccount(s, s.horses[0], TODAY).items.map((x) => [x.id, x.amount]), [["service_walk_2026-12", 200]]);
});
