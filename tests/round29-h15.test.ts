// إسطبلي (الجولة ٢٩، ح-15): خيل جديد تاريخ دخوله في شهر مقفل يُقبل، فالتاريخ يُحفظ في سجل الخيل ولا يغيّر حساب الشهر المقفل
// (decisions-register.md:256 بند ٢). قبل: «هذا الشهر محفوظ ومقفل؛ اختر تاريخًا في شهر مفتوح».
// ويبقى المنع على بداية احتساب رسوم الإيواء (ق-1)، ولا تُسجَّل تغذية آلية في الأشهر المقفلة ولا يتغير تقريرها.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { consumeScheduledFeeding } from "../functions/src/feeding-stock";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };
const NOW = "2026-11-27T09:00:00Z", TODAY = "2026-11-27";

function closedOctober(): State {
  const s = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  s.mealTypes = [{ id: "feed", name: "رودس", unit: "كجم", pricePerUnit: 5, currentStock: 500, minThreshold: 20,
    autoFeedingFrom: "2026-09-01", autoFeedingThrough: "2026-11-26" }];
  s.financialPeriods = [{ id: "2026-10", closed: true, closedAt: "2026-11-01T00:00:00+03:00", summary: { horses: [], revenue: 0, expenses: 0 } }];
  return s;
}
const save = (s: State, data: Record<string, unknown>, requestId = "r29_h15_new") => applyCommand(s, admin, { action: "horse.save", requestId, data: {
  name: "غيمة", ownerId: "o", status: "boarding", entryDate: "2026-10-10", dueDate: "2026-11-01", boardingFee: 1000, billingPolicy: "full_month",
  paymentTiming: "end", feeding: [{ mealTypeId: "feed", quantity: 2, frequency: "daily" }], ...data } }, NOW);

test("ح-15: خيل جديد دخل في أكتوبر المقفل يُقبل، ورسوم إيوائه تبدأ من نوفمبر، وأكتوبر المحفوظ كما هو", () => {
  const before = closedOctober();
  const s = save(before, {});
  const h = s.horses.find((x) => x.id === "r29_h15_new")!;
  assert.equal(h.entryDate, "2026-10-10");
  assert.equal(h.dueDate, "2026-11-01");
  assert.deepEqual(horseAccount(s, h, TODAY).items.filter((x) => x.kind === "boarding").map((x) => [x.cycleKey, x.amount]), [["2026-11-01", 1000]]);
  assert.deepEqual(s.financialPeriods.find((p) => p.id === "2026-10"), before.financialPeriods[0]);
  // وخيل ملك الإسطبل كذلك.
  assert.equal(save(before, { status: "private", dueDate: "" }, "r29_h15_private").horses[0].entryDate, "2026-10-10");
});

// إسطبلي (الجولة ٣٠، ق-1، قرار أمجد ٢ ديسمبر): أُعيد كتابة هذا الاختبار عمدًا. كانت بداية الاحتساب في شهر مقفل مرفوضة إلى أن يقرر أمجد ق-1،
// وقرر «أ»: تُقبل، والتقرير المقفل كما هو، ورسوم الشهر المقفل تُعترف في الشهر الحالي سطرًا مستقلًا. ما بقي كما هو: أكتوبر المحفوظ لا يتغير.
test("ح-15: بداية احتساب رسوم الإيواء في الشهر المقفل تُقبل الآن (ق-1)، وأكتوبر المحفوظ كما هو، ورسومه في دخل نوفمبر", () => {
  const before = closedOctober();
  const s = save(before, { dueDate: "2026-10-10" });
  const h = s.horses.find((x) => x.id === "r29_h15_new")!;
  assert.equal(h.dueDate, "2026-10-10");
  // إسطبلي (الجولة ٣١، ح-1، حكم المدير): سجل «أشهر سابقة» يحفظ ما اعتُرف به لكل نوع (الإيواء والخدمات الشهرية)، فيُفحص المبلغان أيضًا.
  assert.deepEqual(h.priorBoarding, [{ month: "2026-10", recognizedIn: "2026-11", boarding: 1000, services: 0 }]);
  assert.deepEqual(s.financialPeriods.find((p) => p.id === "2026-10"), before.financialPeriods[0]);
  const early = save(closedOctober(), { dueDate: "2026-10-01", entryDate: "2026-09-15" }, "r29_h15_early");
  assert.deepEqual(early.horses[0].priorBoarding, [{ month: "2026-10", recognizedIn: "2026-11", boarding: 1000, services: 0 }]);
});

test("ح-15: التغذية الآلية لا تعود إلى أيام الدخول في الشهر المقفل؛ تبدأ من اليوم الذي لم يُسجَّل بعد", () => {
  const s = save(closedOctober(), {});
  const after = consumeScheduledFeeding(s, TODAY, NOW);
  const feeding = after.inventoryTransactions.filter((t) => t.movementKind === "feeding");
  assert.deepEqual(feeding.map((t) => t.feedingDate), ["2026-11-27"]);
  assert.ok(feeding.every((t) => !String(t.feedingDate).startsWith("2026-10")));
  assert.equal(after.mealTypes[0].currentStock, 498);
});

// إسطبلي (الجولة ٣١، م١٣ / ن-2، قرار المدير «قاعدة واحدة للاتجاهين»): أُعيد كتابة هذا الاختبار عمدًا. كان تصحيح تاريخ دخول خيل قائم
// من شهر مقفل مرفوضًا («هذا الشهر محفوظ ومقفل») بينما النقل إليه مقبول. الآن «تاريخ دخول الخيل» حقل سجل يُصحَّح في الاتجاهين ولو وقع في
// شهر مقفل، بشرط ألا يتغير تقرير مقفل؛ ويبقى التحقق أن أكتوبر المحفوظ لا يتغير بأي من الاتجاهين. رفض التصحيح الذي يغيّر رسوم شهر
// مقفل في periods.test.ts وround31-codex-findings.test.ts (م١٣، الحالة د).
test("ح-15: تصحيح تاريخ دخول خيل قائم من شهر مقفل وإليه يُقبل، وأكتوبر المحفوظ كما هو", () => {
  let s = closedOctober();
  s.horses = [{ id: "old", name: "برق", ownerId: "o", ownerName: "مالك", status: "boarding", entryDate: "2026-10-05", dueDate: "2026-11-01",
    boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] }];
  const october = structuredClone(s.financialPeriods[0]);
  const out = applyCommand(s, admin, { action: "horse.save", id: "old", requestId: "r29_h15_edit", data: { ...s.horses[0], entryDate: "2026-11-05" } }, NOW);
  assert.equal(out.horses[0].entryDate, "2026-11-05");
  assert.deepEqual(out.financialPeriods.find((p) => p.id === "2026-10"), october);
  const back = applyCommand(out, admin, { action: "horse.save", id: "old", requestId: "r29_h15_back", data: { ...out.horses[0], entryDate: "2026-10-05" } }, NOW);
  assert.equal(back.horses[0].entryDate, "2026-10-05");
  assert.deepEqual(back.financialPeriods.find((p) => p.id === "2026-10"), october);
});
