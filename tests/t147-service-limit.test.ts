// إسطبلي (T-147): سجل الخدمات الكبير لا يوقف أوامر الإسطبل، ولا يغيّر رقمًا. كان 1,480 سجل خدمة في الإسطبل كله يتجاوز حد لقطة الشهر فيُرفض كل أمر
// مالي، وخيل بلغ 2,000 سجل يوقف كل الخيول. الأرقام المتوقعة باليد: خدمة يومية بـ10 ر.س × 20 خيلًا × أيام الشهر.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { recordDueServices } from "../functions/src/service-schedule";
import { MAX_SERVICE_CHARGES, serviceHistoryFull } from "../functions/src/services";
import { horseAccount } from "../functions/src/accounts";
import { redactNames } from "../functions/src/account-deletion";
import { financialSummary } from "../functions/src/finance";
import { normalizeRecord } from "../functions/src/records";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import { fitsStored, jsonBytes, MAX_PACKED, packStored, PACK_FROM, unpackStored } from "../functions/src/stored-pack";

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

test("20 خيلًا بخدمة يومية 90 يومًا (1,800 سجل): الأمر المالي يُحفظ، واللقطة أصغر من حد Firestore", () => {
  const s = stable(20);
  assert.equal(s.horses.reduce((n, h) => n + h.serviceCharges.length, 0), 20 * 90);
  const next = send(s, "finance.rollover", {}, "rollover_1");
  const period = next.financialPeriods.find((p) => p.id === "2026-12")!;
  assert.ok(jsonBytes(period.basis) > 600000, "الحد القديم كان يرفضها");
  const stored = packStored("financialPeriods", period);
  assert.deepEqual(Object.keys(stored.basis), ["packed"]);
  assert.ok(jsonBytes(stored) < 100000, String(jsonBytes(stored)));
  assert.ok(fitsStored("financialPeriods", period));
});

test("القراءة بعد الحفظ = الأصل حرفًا بحرف، والأرقام لا تتغير هللة", () => {
  const next = send(stable(20), "finance.rollover", {}, "rollover_1"), back = throughStorage(next);
  assert.equal(JSON.stringify(back.financialPeriods.map(({ id, basis }) => [id, basis])), JSON.stringify(next.financialPeriods.map(({ id, basis }) => [id, basis])));
  for (const [month, days] of [["2026-10", 31], ["2026-11", 30], ["2026-12", 29]] as const) {
    assert.equal(financialSummary(next, month, DAY).services, 20 * days * 10);
    assert.deepEqual(plain(financialSummary(back, month, DAY)), plain(financialSummary(next, month, DAY)));
  }
  for (const h of next.horses) {
    const own = horseAccount(next, h, DAY);
    // إيواء ثلاثة أشهر 3,000 + 90 موعدًا × 10.
    assert.equal(own.outstanding, 3900);
    assert.deepEqual(plain(horseAccount(back, back.horses.find((x) => x.id === h.id)!, DAY)), plain(own));
  }
});

test("إقفال ديسمبر على إسطبل بـ1,840 سجلًا (20 خيلًا × 92 يومًا): يُقفل من لقطته المضغوطة، وخدماته 6,200.00", () => {
  let s = throughStorage(send(stable(20), "finance.rollover", {}, "rollover_1"));
  s = throughStorage(send(s, "finance.rollover", {}, "rollover_2", undefined, "2027-01-01T00:10:00+03:00"));
  const closed = s.financialPeriods.find((p) => p.id === "2026-12")!;
  assert.equal(closed.closed, true);
  assert.equal(closed.summary.services, 20 * 31 * 10);
  assert.ok(jsonBytes(packStored("financialPeriods", closed)) < MAX_PACKED);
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

test("حذف حساب مالك الخيل يحجب اسمه داخل لقطة الشهر المضغوطة، ولا يغيّر غيره", () => {
  const { id, ...value } = send(stable(20), "finance.rollover", {}, "rollover_1").financialPeriods.find((p) => p.id === "2026-12")!;
  value.basis.horses[0].ownerName = "مالك التجربة";
  const stored = plain(packStored("financialPeriods", value));
  assert.deepEqual(Object.keys(stored.basis), ["packed"]);
  // الأسطر نفسها في finishDeletion (account-deletion.ts): فك، ثم حجب، ثم ضغط.
  const hidden = redactNames(unpackStored("financialPeriods", stored), "deleted-user", new Set(["o0"]), new Set(["h0"]), new Set(["مالك التجربة"]), true);
  const back = normalizeRecord("financialPeriods", id, packStored("financialPeriods", hidden));
  assert.equal(back.basis.horses[0].ownerName, "مالك التجربة (حساب محذوف)");
  assert.equal(back.basis.horses[0].serviceCharges.length, 90);
  assert.deepEqual(back.basis.horses.slice(1), plain(value.basis.horses.slice(1)));
});

test("رسالة اكتمال السجل باسم الخيل، بالعربي والإنجليزي", () => {
  const message = serviceHistoryFull("البرق"), found = describeServerMessage(message);
  assert.equal(message, "اكتمل سجل خدمات «البرق». تواصل مع الدعم.");
  assert.equal(renderServerMessage(found, "ar"), message);
  assert.equal(renderServerMessage(found, "en"), "The service history of “البرق” is full. Contact support.");
});

test("كل كتابة لوثائق الإسطبل تمر على الضغط، وكل قراءة على الفك", () => {
  const code = (file: string) => readFileSync("functions/src/" + file, "utf8");
  assert.ok(code("index.ts").includes("${id}`), packStored(name, value));"));
  assert.ok(code("notification-server.ts").includes("${id}`), packStored(name, data));"));
  assert.ok(code("sample-data.ts").includes("return packStored(name, value);"));
  assert.ok(code("sample-data.ts").includes("JSON.stringify(unpackStored(t.c, docs[i].data() || {}))"));
  assert.ok(code("sample-data.ts").includes('normalizeRecord("financialPeriods", d.id, d.data())'));
  assert.ok(code("account-deletion.ts").includes("unpackStored(name, snap.data())") && code("account-deletion.ts").includes("snap.ref.update(packStored(name, after)"));
  assert.ok(code("records.ts").includes("unpackStored(name, data)"));
  assert.ok(code("service-commands.ts").includes("ensure(charges.length < MAX_SERVICE_CHARGES, serviceHistoryFull(h.name));"));
  // الخادم يركّب مكتباته من هذا الملف وحده.
  assert.ok(JSON.parse(readFileSync("functions/package.json", "utf8")).dependencies.fflate);
});
