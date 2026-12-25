// إسطبلي (D-010، T-106، قرار أمجد ٢١ ديسمبر): إنهاء الإيقاف المخصوم بدري: المالك يدفع الأيام اللي استفاد منها فعلاً.
// مثال القرار: خدمة 310 بالشهر (10 باليوم)، انوقفت من يوم 11، ورجعت يوم 21 = 10 أيام قبل الإيقاف + 11 يوم بعده = 210.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { resumeEffect } from "../src/service-pause-ui";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };

function stable(): State {
  const s = emptyState();
  s.owners = [{ id: "o", displayName: "سعد" }];
  (s as any).services = [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 310, unit: "" }];
  s.horses = [{ id: "h", name: "برق", ownerId: "o", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01",
    boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [], boardingHistory: [{ month: "0000-00", fee: 1000, policy: "full_month" }],
    services: [{ serviceId: "pool", name: "المسبح", billing: "monthly", unit: "", history: [{ month: "2026-12", price: 310 }] }] }];
  return s;
}
const pool = (s: State, day: string) => horseAccount(s, s.horses[0], day).items.find((x) => x.id === "service_pool_2026-12")!;

test("D-010: 310 بالشهر، إيقاف مخصوم من 11 ديسمبر لآخر الشهر، ورجع يوم 21 = 210", () => {
  let s = applyCommand(stable(), admin, { action: "horse.service.pause", id: "h", requestId: "d010_p",
    data: { serviceId: "pool", reason: "إصابة", from: "2026-12-11", to: "2026-12-31", feeRule: "deduct" } }, "2026-12-05T09:00:00Z");
  // أثناء الإيقاف المخطط (11–31 = 21 يوم مخصومة): 10 أيام × 10 = 100.
  assert.equal(pool(s, "2026-12-05").amount, 100);
  const entry = s.horses[0].services[0];
  // المعاينة قبل الإنهاء تقول نفس الرقم اللي يحسبه الخادم.
  const preview = resumeEffect(s.horses[0], entry, "d010_p", "2026-12-21");
  assert.deepEqual(preview.map((x) => [x.month, x.before, x.after]), [["2026-12", 100, 210]]);
  s = applyCommand(s, admin, { action: "horse.service.resume", id: "h", requestId: "d010_r",
    data: { serviceId: "pool", pauseId: "d010_p" } }, "2026-12-21T09:00:00Z");
  const line = pool(s, "2026-12-21");
  assert.equal(line.amount, 210);
  // أيام الإيقاف الفعلية 11–20 = 10 أيام.
  assert.deepEqual(line.pause, { days: 10, deducted: 10, rule: "deduct" });
});
