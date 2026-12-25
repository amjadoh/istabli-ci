// إسطبلي (D-127): مالك الخيل: اسم العلف ووحدته بلا تكلفة، وسحب طلبه وهو بانتظار المراجعة، ورفضه للعرض بصيغة غير رفض الإسطبل.
import test from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { accountRevision } from "../functions/src/accounts";
import { activityDetailText } from "../src/action-labels";
import { refreshFeedItemLabels, shownFeedItem } from "../functions/src/feeding";
import { serverMessageKey } from "../functions/src/server-messages";
import { boardingRequestStatus, serviceRequestStatus } from "../src/request-status";

const admin: Actor = { uid: "boss", role: "admin", displayName: "المالك" };
const fahd: Actor = { uid: "fahd", role: "owner", displayName: "فهد", ownerRecordId: "o1" };
const agent: Actor = { uid: "agent", role: "viewer", displayName: "وكيل", ownerRecordId: "o1" };
const saad: Actor = { uid: "saad", role: "owner", displayName: "سعد", ownerRecordId: "o2" };
let seq = 0;
const run = (s: State, a: Actor, action: string, id: string | undefined, data: any, day = "2026-12-22") =>
  applyCommand(s, a, { action, ...(id ? { id } : {}), requestId: "own_run_" + ++seq, data }, day + "T09:00:00Z");
function stable(): State {
  let s: State = emptyState();
  s.owners = [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }];
  s.services = [{ id: "shoe_1", name: "حدوة", kind: "horse", billing: "per_use", unit: "time", price: 250, active: true },
    { id: "walk_1", name: "تمشية", kind: "horse", billing: "monthly", price: 620, active: true }];
  s.mealTypes = [{ id: "barley", name: "شعير", unit: "كيس 40 كجم", itemKind: "feed", pricePerUnit: 60, currentStock: 9, minThreshold: 1 }];
  return applyCommand(s, admin, { action: "horse.save", requestId: "barq_horse", data: { name: "برق", ownerId: "o1", status: "boarding", entryDate: "2026-12-01",
    dueDate: "2026-12-01", boardingFee: 3000, billingPolicy: "full_month", paymentTiming: "end", feeding: [{ mealTypeId: "barley", quantity: 4 }] } }, "2026-12-01T09:00:00Z");
}
test("اسم العلف ووحدته يصلان مالك الخيل ووكيله بلا أي تكلفة، ويتبعان تغيير اسم الصنف", () => {
  let s = stable();
  for (const who of [fahd, agent]) {
    const mine = visibleState(s, who), h = mine.horses[0];
    assert.deepEqual(mine.mealTypes, [], "الأصناف نفسها لا تصله");
    assert.deepEqual(h.feedItems, [{ id: "barley", name: "شعير", unit: "كجم", itemKind: "feed" }]);
    assert.equal(shownFeedItem(h, mine.mealTypes, "barley")!.name, "شعير");
    assert.doesNotMatch(JSON.stringify(h), /price|cost|stock|batch/i);
  }
  s = run(s, admin, "meal.save", "barley", { name: "شعير حب", unit: "كيس 40 كجم", itemKind: "feed", minThreshold: 1 });
  assert.equal(visibleState(s, fahd).horses[0].feedItems[0].name, "شعير حب");
  // خيول محفوظة قبل القرار: تُكمل على دفعات (مزامنة التغذية)، والدفعة الواحدة محدودة.
  const old = [1, 2, 3].map((n) => ({ id: "h" + n, feeding: [{ mealTypeId: "barley", quantity: 1 }] })) as any[];
  assert.equal(refreshFeedItemLabels(old, s.mealTypes, 2), true);
  assert.deepEqual(old.map((h) => !!h.feedItems), [true, true, false]);
  assert.equal(refreshFeedItemLabels(old, s.mealTypes, 2), true);
  assert.equal(refreshFeedItemLabels(old, s.mealTypes, 2), false);
});

const ask = (s: State) => run(s, fahd, "service.add.request", "barq_horse", { serviceId: "shoe_1", expectedPrice: 250, expectedSchedule: null });
const last = (s: State) => s.registrationRequests.at(-1)!;
test("مالك الخيل ووكيله يسحبان طلب الخدمة وهو بانتظار المراجعة، ثم يُرسل من جديد", () => {
  for (const who of [fahd, agent]) {
    let s = ask(stable());
    s = run(s, who, "request.withdraw", last(s).id, {});
    assert.deepEqual([last(s).status, last(s).withdrawnByOwner], ["cancelled", true]);
    assert.equal(serviceRequestStatus(last(s), true), "سُحب الطلب");
    assert.equal(serviceRequestStatus(last(s), false), "سحب مالك الخيل طلبه");
    assert.throws(() => run(s, admin, "service.add.review", last(s).id, { decision: "approve", price: 250 }), /تغيرت حالة الطلب/);
    assert.equal(last(ask(s)).status, "pending");
  }
});
test("سحب الطلب: لا يسحب طلب غيره، ولا بعد المراجعة، ولا الإدارة، ولا طلب موعد الدفع", () => {
  const s = ask(stable()), id = last(s).id;
  assert.throws(() => run(s, saad, "request.withdraw", id, {}), /غير موجود ضمن طلباتك/);
  assert.throws(() => run(s, admin, "request.withdraw", id, {}), /سحب الطلب لصاحبه/);
  // D-147: الزائر يسحب طلب إيوائه هو (في permissions-matrix)، ولا يصل إلى طلب غيره.
  assert.throws(() => run(s, { ...fahd, uid: "visitor_x", ownerRecordId: undefined, role: "visitor" as const }, "request.withdraw", id, {}), /غير موجود ضمن طلباتك/);
  // خرج وعاد زائرًا بالحساب نفسه: طلب خدمته السابق ليس طلب إيواء، فلا يسحبه.
  assert.throws(() => run(s, { ...fahd, uid: s.registrationRequests.find((r) => r.id === id)!.ownerId, ownerRecordId: undefined, role: "visitor" as const }, "request.withdraw", id, {}), /طلب الإيواء الذي أرسلته فقط/);
  const offered = run(s, admin, "service.add.review", id, { decision: "offer", price: 300 });
  assert.throws(() => run(offered, fahd, "request.withdraw", id, {}), /بعد مراجعته/);
  const timing = structuredClone(s); last(timing).requestType = "timing_change";
  assert.throws(() => run(timing, fahd, "request.withdraw", id, {}), /تغيير موعد الدفع/);
  for (const text of ["الطلب غير موجود ضمن طلباتك", "لا يمكن سحب الطلب بعد مراجعته. راجع آخر تحديث", "افتح طلب تغيير موعد الدفع لإلغائه", "اكتب الرد على السؤال"]) assert.ok(serverMessageKey(text), text);
});
test("طلب الإيواء يُسحب كذلك، ولا يُضاف خيل", () => {
  let s = run(stable(), saad, "request.create", undefined, { requestType: "boarding", horseName: "نجمة", age: "5", services: [] });
  s = run(s, saad, "request.withdraw", last(s).id, {});
  assert.equal(boardingRequestStatus(last(s), true), "سُحب الطلب");
  assert.throws(() => run(s, admin, "request.review", last(s).id, { status: "awaiting_owner_approval", boardingFee: 1000 }), /تمت مراجعة الطلب/);
  assert.equal(s.horses.length, 1);
});
test("رفض المالك للعرض غير رفض الإسطبل للطلب، ولا يصله إشعار بقراره", () => {
  const s = ask(stable()), id = last(s).id;
  const byStable = run(s, admin, "service.add.review", id, { decision: "reject" });
  const byOwner = run(run(s, admin, "service.add.review", id, { decision: "offer", price: 300 }), fahd, "service.add.respond", id, { decision: "reject" });
  assert.deepEqual([serviceRequestStatus(last(byStable), true), serviceRequestStatus(last(byStable), false)], ["رفض الإسطبل الطلب", "رفض الإسطبل الطلب"]);
  assert.deepEqual([serviceRequestStatus(last(byOwner), true), serviceRequestStatus(last(byOwner), false)], ["رفضتَ عرض الإسطبل", "رفض مالك الخيل العرض"]);
  assert.equal(last(byOwner).declinedByOwner, true, "المشغّل boardingStatusPush يتجاوزه");
  assert.equal(last(byStable).declinedByOwner, undefined);
});

test("سجل العمليات يذكر الخيل والخدمة والمبلغ، ولا مبلغ لمصروف أو راتب (يقرؤه الموظف)", () => {
  const line = (s: State) => activityDetailText(s.activities.at(-1)!).replace(/[\u2066-\u2069]/g, "");
  let s = stable();
  assert.equal(line(s), "برق");
  s = ask(s);
  assert.equal(line(s), "برق · حدوة · 250.00 ر.س");
  s = run(s, admin, "service.add.review", last(s).id, { decision: "approve", price: 250 });
  s = run(s, admin, "service.record", undefined, { serviceId: "shoe_1", horseId: "barq_horse", date: "2026-12-22", quantity: 2, expectedUnitPrice: 250 });
  assert.equal(line(s), "برق · حدوة · 500.00 ر.س");
  s = run(s, admin, "income.pay", "barq_horse", { paymentType: "partial", amount: 1000.5, paidAt: "2026-12-22", method: "cash", periods: [], expectedRevision: accountRevision(s, s.horses[0]) });
  assert.equal(line(s), "برق · 1,000.50 ر.س");
  const mine = visibleState(s, fahd).activities.at(-1)!;
  assert.equal(mine.horseName, "برق");
  assert.equal(visibleState(s, saad).activities.length, 0);
  s = run(s, admin, "expense.save", undefined, { name: "راتب سالم", cost: 3000, frequency: "once", category: "salary", chargedTo: "stable", horseIds: [], incurredAt: "2026-12-22" });
  assert.equal(line(s), "");
  assert.doesNotMatch(JSON.stringify(s.activities.at(-1)), /3000|سالم/);
});
