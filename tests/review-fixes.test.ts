// إسطبلي: اختبارات منطق خالص لإصلاحات مراجعة المنطق (ترتيب القوائم، صيغ الأعداد، نموذج الطلب بعد الدخول، البيانات التجريبية).
import { test } from "node:test";
import assert from "node:assert/strict";
import { newestFirst, countText } from "../src/list-order";
import { displayNumber } from "../src/format";
import { applyCommand, emptyState, type Actor } from "../functions/src/domain";
import { editedSampleKeys, fillState, sampleCommands, SAMPLE_PREFIX } from "../functions/src/sample-data";

test("«سجل العمليات» and requests are newest first by creation time, not by random id", () => {
  const rows = [{ id: "zz", createdAt: "2026-11-01T10:00:00.000Z" }, { id: "aa", createdAt: "2026-11-18T09:00:00.000Z" }, { id: "mm", createdAt: "2026-11-10T00:00:00.000Z" }];
  assert.deepEqual(newestFirst(rows).map((r) => r.id), ["aa", "mm", "zz"]);
  // أكثر من ١٠٠ نشاط: أول مئة هي الأحدث فعلاً.
  const many = Array.from({ length: 150 }, (_, i) => ({ id: `id${(i * 7919) % 150}`, createdAt: new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString() }));
  const shown = newestFirst(many).slice(0, 100);
  assert.equal(shown[0].createdAt, many[149].createdAt);
  assert.ok(shown.every((r) => r.createdAt >= many[50].createdAt));
  assert.deepEqual(rows.map((r) => r.id), ["zz", "aa", "mm"], "لا يغيّر الأصل");
});

test("counts read naturally in Arabic: one, two, many", () => {
  assert.equal(countText(1, "طلب ينتظر", "طلبان ينتظران", "طلبات تنتظر"), "طلب ينتظر");
  assert.equal(countText(2, "طلب ينتظر", "طلبان ينتظران", "طلبات تنتظر"), "طلبان ينتظران");
  assert.equal(countText(3, "طلب ينتظر", "طلبان ينتظران", "طلبات تنتظر"), `${displayNumber(3)} طلبات تنتظر`);
});

test("the boarding-request form after entering is tied to the stable it was asked from", async () => {
  const store = new Map<string, string>();
  (globalThis as any).sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } };
  const { afterEnter } = await import("../src/router");
  afterEnter.set("request", "st_aaaaaa");
  assert.equal(afterEnter.get("st_aaaaaa"), "request");
  assert.equal(afterEnter.get("st_bbbbbb"), "", "إسطبل آخر لا يفتح النموذج");
  assert.equal(afterEnter.get(null), "");
  afterEnter.set("");
  assert.equal(afterEnter.get("st_aaaaaa"), "");
  afterEnter.set("request");
  assert.equal(afterEnter.get(""), "", "بلا إسطبل لا شيء");
});

test("sample data runs through the real commands, every record is labelled, and only user edits are kept", () => {
  const admin: Actor = { uid: "boss", role: "admin", displayName: "المدير" };
  const s = emptyState();
  s.users = [{ id: "boss", role: "admin", primary: true, displayName: "المدير" }];
  s.settings = [{ id: "main", stableName: "إسطبل التجربة" }];
  const now = new Date().toISOString();
  const filled = fillState(s, admin, 1, now);
  assert.equal(filled.horses.length, 6);
  assert.ok(filled.horses.every((h) => h.name.includes("تجريبي") && h.id.startsWith(SAMPLE_PREFIX + "1-")));
  assert.ok(filled.owners.every((o) => o.displayName.includes("تجريبي")));
  assert.ok(filled.mealTypes.every((m) => m.name.includes("تجريبي")));
  assert.equal(filled.bookings.length, 3);
  assert.ok(filled.services.some((x) => x.kind === "booking" && x.visitorVisible === true));
  assert.ok(filled.activities.every((a) => a.id.startsWith(SAMPLE_PREFIX)), "كل الإيصالات بمعرّفات البيانات التجريبية");
  // الجيل الثاني بمعرّفات أخرى، فلا يتصادم مع إيصالات جيل سابق.
  assert.notDeepEqual(sampleCommands(2, "2026-11-18", () => [])[0]().requestId, sampleCommands(1, "2026-11-18", () => [])[0]().requestId);
  // تعديل المستخدم يُعلَّم؛ أوامر البيانات التجريبية نفسها لا.
  const record = { active: true, created: [{ c: "horses", id: "sample-1-horse-x" }, { c: "owners", id: "sample-1-owner-y" }], edited: ["owners/sample-1-owner-y"] };
  assert.deepEqual(editedSampleKeys(record, "user-request-1", ["horses/sample-1-horse-x", "horses/real", "owners/sample-1-owner-y"]), ["horses/sample-1-horse-x"]);
  assert.deepEqual(editedSampleKeys(record, "sample-1-horse-x", ["horses/sample-1-horse-x"]), []);
  assert.deepEqual(editedSampleKeys({ ...record, active: false }, "user-request-1", ["horses/sample-1-horse-x"]), []);
  assert.deepEqual(editedSampleKeys(undefined, "user-request-1", ["horses/sample-1-horse-x"]), []);
  // إسطبلي: رسالة الحجوزات التي لا تناسب جدولاً جديداً بصيغة الجمع (كانت «يوجد 3 حجز قائم»).
  const ride = filled.services.find((x) => x.kind === "booking")!;
  assert.throws(() => applyCommand(filled, admin, { action: "service.save", id: ride.id, requestId: "plural_check_1", data: { ...ride, duration: 30 } }, now),
    /يوجد 3 حجوزات قائمة لا تناسب الجدول الجديد/);
  // البيانات تمر بنفس التحقق: إعادة أمر بنفس الإيصال لا تكرر شيئاً.
  const again = applyCommand(filled, admin, sampleCommands(1, now.slice(0, 10), () => filled.services)[0](), now);
  assert.equal(again.owners.length, filled.owners.length);
});

test("every operate command and member action has its own name in the activity log", async () => {
  const { actionLabel } = await import("../src/action-labels");
  const { needs } = await import("../functions/src/operate-needs");
  const missing = [...Object.keys(needs), "member.join", "member.visit", "member.leave", "member.create", "member.update", "member.disable", "member.enable", "member.delete"]
    .filter((action) => actionLabel(action) === "تحديث سجل");
  // أوامر الصيانة الداخلية التي لا يطلقها المستخدم تبقى بالاسم العام.
  assert.deepEqual(missing.filter((x) => !["finance.freeze-history", "expense.start", "expense.salary.settle-history"].includes(x)), []);
});
