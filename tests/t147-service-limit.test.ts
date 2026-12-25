// إسطبلي (T-147): سجل الخدمات الكبير لا يوقف أوامر الإسطبل، ولا يغيّر رقمًا. كان 1,480 سجل خدمة في الإسطبل كله يتجاوز حد لقطة الشهر فيُرفض كل أمر
// مالي، وخيل بلغ 2,000 سجل يوقف كل الخيول. الأرقام المتوقعة باليد: خدمة يومية بـ10 ر.س × 20 خيلًا × أيام الشهر.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { recordDueServices } from "../functions/src/service-schedule";
import { MAX_SERVICE_CHARGES, serviceHistoryFull } from "../functions/src/services";
import { horseAccount } from "../functions/src/accounts";
import { monthState } from "../functions/src/month-state";
import { financialSummary } from "../functions/src/finance";
import { normalizeRecord } from "../functions/src/records";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import { jsonBytes, MAX_PACKED, packStored, PACK_FROM, storedRow } from "../functions/src/stored-pack";

const admin: Actor = { uid: "manager", role: "admin", displayName: "مالك الإسطبل" };
const DAY = "2026-12-29", NOW = DAY + "T12:00:00Z";
/** معرّف خدمة بطوله الحقيقي: هو نصف حجم السجل تقريبًا، وبمعرّف قصير لا تصل اللقطة إلى الحد القديم. */
const SVC = "3f2b1c9e-8a47-4d3e-9b1a-6f0c2d5e7a81";
const plain = (x: unknown) => JSON.parse(JSON.stringify(x));
/** إسطبل بخدمة يومية آلية بـ10 ر.س لكل خيل من 1 أكتوبر، وكل موعد حلّ حتى `now` مسجَّل. */
function stable(count: number, now = NOW): State {
  const s = emptyState();
  s.horses = Array.from({ length: count }, (_, i) => ({ id: "h" + i, name: "خيل " + i, status: "boarding", ownerId: "o" + i, entryDate: "2026-10-01", dueDate: "2026-10-01",
    boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "start",
    services: [{ serviceId: SVC, name: "تمشية يومية", billing: "per_use", unit: "session", history: [{ month: "2026-10", price: 10 }],
      schedule: { mode: "auto", days: [0, 1, 2, 3, 4, 5, 6], time: "07:00" }, nextServiceDay: "2026-10-01" }] })) as Row[];
  recordDueServices(s, now);
  return s;
}
const send = (s: State, action: string, data: Row | Record<string, unknown>, requestId: string, id?: string, now = NOW) =>
  applyCommand(s, admin, { action, requestId, data, ...(id ? { id } : {}) } as any, now);
/** الحالة كما تعود من Firestore: كل خيل وفترة تُكتب ثم تُقرأ. */
const throughStorage = (s: State): State => ({ ...s, ...Object.fromEntries((["horses", "financialPeriods"] as const).map((name) =>
  [name, s[name].map((row) => { const { id, ...value } = JSON.parse(JSON.stringify(row)); return normalizeRecord(name, id, packStored(name, value)); })])) } as State);

test("20 خيلًا بخدمة يومية 90 يومًا: اللقطة بلا سجل خدمات ولا سداد، وحجمها لا يكبر بمرور الأيام", () => {
  const at = (now: string) => jsonBytes(send(stable(20, now), "finance.rollover", {}, "rollover_1", undefined, now).financialPeriods.find((p) => p.id === now.slice(0, 7))!);
  const next = send(stable(20), "finance.rollover", {}, "rollover_1"), basis = next.financialPeriods.find((p) => p.id === "2026-12")!.basis;
  assert.ok(basis.horses.every((h: Row) => !("serviceCharges" in h)) && !("expensePayments" in basis));
  assert.ok(Math.abs(at("2026-10-05T12:00:00Z") - at(NOW)) < 3000, "أسبوع وثلاثة أشهر: الحجم نفسه");
});
test("القراءة بعد الحفظ، والإقفال: الأرقام نفسها هللة بهللة", () => {
  const next = send(stable(20), "finance.rollover", {}, "rollover_1"), back = throughStorage(next);
  for (const [month, days] of [["2026-10", 31], ["2026-11", 30], ["2026-12", 29]] as const) {
    assert.equal(financialSummary(next, month, DAY).services, 20 * days * 10);
    assert.deepEqual(plain(financialSummary(back, month, DAY)), plain(financialSummary(next, month, DAY)));
  }
  // إيواء ثلاثة أشهر 3,000 + 90 موعدًا × 10.
  for (const h of back.horses) assert.equal(horseAccount(back, h, DAY).outstanding, 3900);
  const closed = throughStorage(send(back, "finance.rollover", {}, "rollover_2", undefined, "2027-01-01T00:10:00+03:00"));
  assert.equal(closed.financialPeriods.find((p) => p.id === "2026-12")!.summary.services, 20 * 31 * 10);
  assert.equal(financialSummary(closed, "2026-12", "2027-01-01").services, 6200);
});
test("100 خيل بخدمة يومية خمس سنوات بتأكيد الفريق: كل لقطة شهر أصغر من 400 ألف بايت بلا ضغط", () => {
  const s = stable(100, "2026-10-02T12:00:00Z"), rows = Array.from({ length: 1826 }, (_, i) => ({ id: "schedule_" + SVC + "_" + i, source: "scheduled", serviceId: SVC, name: "تمشية يومية", billing: "per_use", date: "2026-10-01", quantity: 1, unitPrice: 10, amount: 10, version: 1,
    history: [{ version: 0, pending: true, at: new Date(1.7e12 + i * 7919e4).toISOString(), by: "user_" + (i * 7919) % 9973 }] }));
  for (const h of s.horses) h.serviceCharges = rows;
  assert.ok(jsonBytes(send(s, "finance.rollover", {}, "rollover_1", undefined, "2026-10-02T12:00:00Z").financialPeriods[0]) < 400000);
  assert.ok(jsonBytes(storedRow("horses", s.horses[0])) < MAX_PACKED);
});
test("وثيقة لا يقبلها Firestore تُرفض باسم الخيل قبل الكتابة، وملخص صغير مع أساس كبير يُضغط كله", () => {
  const noise = (n: number) => Array.from({ length: n }, () => String.fromCharCode(33 + Math.floor(Math.random() * 90))).join("");
  assert.throws(() => storedRow("horses", { name: "البرق", photoURL: noise(259000), serviceCharges: [{ notes: noise(900000) }] }), /اكتمل سجل خدمات «البرق»/);
  const period = packStored("financialPeriods", { basis: "أ".repeat(60000), summary: { a: "ب".repeat(40000) }, more: "ج".repeat(420000) });
  assert.deepEqual(Object.keys(period.summary), ["packed"]);
});
test("اكتمل السجل وحلّ موعد لم يُسجَّل: تعديل الخدمات أو إيقافها يُرفض، فلا يُمحى الموعد", () => {
  const s = stable(2, "2026-10-10T12:00:00Z"), full = s.horses[0];
  full.serviceCharges = Array.from({ length: MAX_SERVICE_CHARGES }, (_, i) => ({ id: "old_" + i, source: "record", serviceId: SVC, name: "تمشية", date: "2026-10-01", quantity: 1, unitPrice: 0, amount: 0, cancelled: true }));
  assert.throws(() => send(s, "horse.services.save", { services: [] }, "stop_0001", "h0", "2026-10-12T12:00:00Z"), /اكتمل سجل خدمات «خيل 0»/);
  assert.doesNotThrow(() => send(s, "horse.services.save", { services: [] }, "stop_0002", "h1", "2026-10-12T12:00:00Z"));
});
test("شهر فُتح للتعديل وبعده شهر مقفل: خدماته لا تُعدَّل حتى يُفتح الذي بعده، فلا يتغير رقم مقفل", () => {
  let s = stable(1, "2026-10-20T12:00:00Z"); s = send(s, "finance.rollover", {}, "roll_0001", undefined, "2026-10-20T12:00:00Z");
  s = send(s, "finance.rollover", {}, "roll_0002", undefined, "2026-11-02T12:00:00Z"); s = send(s, "finance.rollover", {}, "roll_0003", undefined, "2026-12-02T12:00:00Z");
  s = send(s, "finance.reopen", { month: "2026-10", reason: "تصحيح" }, "open_0001", undefined, "2026-12-03T12:00:00Z");
  const c = s.horses[0].serviceCharges[0], skip = (id: string) => send(s, "service.performance", { chargeId: c.id, version: c.version, decision: "skip", reason: "لم تتم" }, id, "h0", "2026-12-03T13:00:00Z");
  const november = () => horseAccount(monthState(s, "2026-11"), s.horses[0], "2026-11-30").outstanding, before = november();
  assert.throws(() => skip("skip_0001"), /شهر 11\/2026/);
  s = send(s, "finance.reopen", { month: "2026-11", reason: "تصحيح" }, "open_0002", undefined, "2026-12-03T12:30:00Z"); s = skip("skip_0002");
  assert.equal(november(), before - 10);
});

test("خيل اكتمل سجله يقف وحده: باقي الخيول تُسجَّل مواعيدها، وموعده لا يضيع", () => {
  const s = stable(2, "2026-10-10T12:00:00Z"), [full, other] = s.horses, kept = full.serviceCharges;
  full.serviceCharges = Array.from({ length: MAX_SERVICE_CHARGES }, (_, i) => ({ id: "old_" + i, source: "record", serviceId: SVC, name: "تمشية", date: "2026-10-01", quantity: 1, unitPrice: 0, amount: 0, cancelled: true }));
  recordDueServices(s, "2026-10-12T12:00:00Z");
  assert.equal(full.serviceCharges.length, MAX_SERVICE_CHARGES);
  // وسجله الكامل يُحفظ في وثيقته ويُقرأ كما هو (بلا ضغط 1.9 مليون بايت، وحد Firestore‏ 1,048,576).
  const stored = packStored("horses", full);
  assert.deepEqual(Object.keys(stored.serviceCharges), ["packed"]);
  assert.ok(jsonBytes(stored) < MAX_PACKED / 2, String(jsonBytes(stored)));
  assert.deepEqual(normalizeRecord("horses", full.id, stored).serviceCharges, full.serviceCharges);
  assert.deepEqual(other.serviceCharges.slice(-2).map((c: Row) => c.scheduledFor), ["2026-10-11", "2026-10-12"]);
  full.serviceCharges = kept;
  recordDueServices(s, "2026-10-12T12:00:00Z");
  assert.deepEqual(full.serviceCharges.slice(-2).map((c: Row) => c.scheduledFor), ["2026-10-11", "2026-10-12"]);
});

test("إسطبل عادي: وثائقه تُحفظ كما هي بلا ضغط، والوثيقة القديمة تُقرأ كما كانت", () => {
  const s = send(stable(3, "2026-10-20T12:00:00Z"), "finance.rollover", {}, "rollover_1", undefined, "2026-10-20T12:00:00Z");
  for (const name of ["horses", "financialPeriods"] as const) for (const row of s[name]) {
    assert.ok(jsonBytes(row) < PACK_FROM);
    assert.equal(packStored(name, row), row);
    assert.deepEqual(normalizeRecord(name, row.id, row).basis, row.basis);
  }
});

test("رسالة اكتمال السجل باسم الخيل، بالعربي والإنجليزي", () => {
  const message = serviceHistoryFull("البرق"), found = describeServerMessage(message);
  assert.equal(message, "اكتمل سجل خدمات «البرق». تواصل مع الدعم.");
  assert.equal(renderServerMessage(found, "ar"), message);
  assert.equal(renderServerMessage(found, "en"), "The service history of “البرق” is full. Contact support.");
});

test("كل كتابة لوثائق الإسطبل تمر على الضغط، وكل قراءة على الفك", () => {
  const code = (file: string) => readFileSync("functions/src/" + file, "utf8");
  assert.ok(code("index.ts").includes("${id}`), storedRow(name, value));"));
  assert.ok(code("notification-server.ts").includes("${id}`), storedRow(name, data));"));
  assert.ok(code("sample-data.ts").includes("return storedRow(name, value);"));
  assert.ok(code("sample-data.ts").includes("JSON.stringify(unpackStored(t.c, docs[i].data() || {}))"));
  assert.ok(code("sample-data.ts").includes('normalizeRecord("financialPeriods", d.id, d.data())'));
  assert.ok(code("account-deletion.ts").includes("unpackStored(name, snap.data())") && code("account-deletion.ts").includes("snap.ref.update(packStored(name, after)"));
  assert.ok(code("records.ts").includes("unpackStored(name, data)"));
  assert.ok(code("service-commands.ts").includes("ensure(charges.length < MAX_SERVICE_CHARGES, serviceHistoryFull(h.name));"));
  // الخادم يركّب مكتباته من هذا الملف وحده.
  assert.ok(JSON.parse(readFileSync("functions/package.json", "utf8")).dependencies.fflate);
});
