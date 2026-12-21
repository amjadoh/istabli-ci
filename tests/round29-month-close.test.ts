// إسطبلي (الجولة ٢٩، البند ٦): إغلاق الشهر الآلي لا يُرفض إن تأخر الصرف المجدول لصنف أكثر من سبعة أيام.
// قبل: معاملة الإغلاق تسجل سبعة أيام فقط من الصرف المتأخر ثم يرفضها hasPendingFeeding، فلا يُحفظ تقرير الشهر لذلك الإسطبل.
// بعد: الإغلاق يكرر مزامنة التغذية (كل معاملة سبعة أيام) حتى يكتمل الصرف حتى أمس، ثم يحفظ التقرير في معاملته.
import test from "node:test";
import assert from "node:assert/strict";
import { notificationFunctions, FEEDING_CATCH_UP_ROUNDS } from "../functions/src/notification-server";
import { applyCommand, emptyState } from "../functions/src/domain";
import { consumeScheduledFeeding, hasPendingFeeding } from "../functions/src/feeding-stock";

function stable(lastRecorded: string) {
  const sid = "test-stable", base = "stables/" + sid, rows = new Map<string, any>();
  let transactions = 0;
  const ref = (path: string): any => ({ path, id: path.split("/").at(-1), get: async () => ({ exists: rows.has(path), data: () => rows.get(path), ref: ref(path) }) });
  function collection(path: string) {
    const q: any = { orderBy: () => q, limit: () => q, startAfter: () => q, where: () => q, get: async () => {
      const docs = [...rows.keys()].filter(p => p.slice(0, p.lastIndexOf("/")) === path).map(p => ({ ...ref(p), ref: ref(p), data: () => rows.get(p) }));
      return { docs, size: docs.length };
    } };
    return q;
  }
  const db: any = { doc: ref, collection, runTransaction: async (fn: any) => {
    // كالخادم الحقيقي: الكتابة تُحفظ فقط إذا نجحت المعاملة كلها.
    transactions++;
    const pending = new Map<string, any>(), removed = new Set<string>();
    const result = await fn({
      get: (r: any) => r.get(),
      set: (r: any, v: any) => { pending.set(r.path, v); },
      create: (r: any, v: any) => { assert.ok(!rows.has(r.path)); pending.set(r.path, v); },
      delete: (r: any) => { removed.add(r.path); },
    });
    for (const [path, value] of pending) rows.set(path, value);
    for (const path of removed) rows.delete(path);
    return result;
  } };
  rows.set("stables/" + sid, {});
  rows.set(base + "/horses/h", { name: "خيل", status: "private", entryDate: "2026-09-01", feeding: [{ mealTypeId: "feed", quantity: 2, frequency: "daily" }] });
  // صنف بدأ صرفه الآلي في سبتمبر، وآخر يوم سُجّل صرفه قبل نهاية أكتوبر بأكثر من سبعة أيام.
  rows.set(base + "/mealTypes/feed", { name: "رودس", unit: "كجم", pricePerUnit: 5, currentStock: 500, minThreshold: 20,
    autoFeedingFrom: "2026-09-01", autoFeedingThrough: lastRecorded });
  rows.set(base + "/settings/main", { expectedStartDate: "2026-09-01" });
  const functions = notificationFunctions(db, "(default)", { region: "us-central1", maxInstances: 1 }, async () => ({}));
  return {
    rows, base, transactions: () => transactions,
    async close(now: string) {
      const clock = test.mock.timers;
      clock.enable({ apis: ["Date"], now: new Date(now) });
      try { await (functions.closeMonthlyReports as any).run({ scheduleTime: now }); }
      finally { clock.reset(); }
    },
  };
}

test("قبل: الصرف المتأخر أكثر من سبعة أيام يرفض أمر الإغلاق في معاملته وحدها", () => {
  const s = emptyState();
  s.horses = [{ id: "h", name: "خيل", status: "private", entryDate: "2026-09-01", feeding: [{ mealTypeId: "feed", quantity: 2, frequency: "daily" }] }];
  s.mealTypes = [{ id: "feed", name: "رودس", unit: "كجم", pricePerUnit: 5, currentStock: 500, minThreshold: 20, autoFeedingFrom: "2026-09-01", autoFeedingThrough: "2026-10-10" }];
  s.settings = [{ id: "main", expectedStartDate: "2026-09-01" }];
  assert.throws(() => applyCommand(s, { uid: "monthly-scheduler", role: "admin", displayName: "إغلاق الشهر" },
    { action: "finance.snapshot", requestId: "close-month-2026-10", data: { month: "2026-10" } }, "2026-11-01T00:00:00+03:00"),
    /جارٍ تحديث استهلاك المخزون/);
  // ومزامنة واحدة (سبعة أيام) لا تكفي؛ ثلاث مزامنات تكمل الصرف حتى أمس (31 أكتوبر).
  let synced = consumeScheduledFeeding(s, "2026-10-31");
  assert.equal(hasPendingFeeding(synced, "2026-10-31"), true);
  synced = consumeScheduledFeeding(consumeScheduledFeeding(synced, "2026-10-31"), "2026-10-31");
  assert.equal(hasPendingFeeding(synced, "2026-10-31"), false);
});

test("بعد: الإغلاق الآلي يكمل الصرف المتأخر ثم يحفظ تقرير الشهر", async () => {
  const f = stable("2026-10-10");
  await f.close("2026-10-31T21:00:00.000Z"); // منتصف ليل 1 نوفمبر بتوقيت الرياض
  const report = f.rows.get(f.base + "/financialReports/2026-10");
  assert.ok(report, "حُفظ تقرير أكتوبر");
  assert.equal(f.rows.get(f.base + "/mealTypes/feed").autoFeedingThrough, "2026-10-31");
  // كل يوم من 11 إلى 31 أكتوبر سُجّل مرة واحدة (21 يومًا × 2 كجم).
  const feeding = [...f.rows.keys()].filter(p => p.startsWith(f.base + "/inventoryTransactions/feeding_feed_"));
  assert.equal(feeding.length, 21);
  assert.equal(f.rows.get(f.base + "/mealTypes/feed").currentStock, 500 - 42);
});

test("بعد: الصرف المكتمل لا يضيف معاملات مزامنة، وتكرار الإغلاق لا يكرر شيئًا", async () => {
  const f = stable("2026-10-31");
  await f.close("2026-10-31T21:00:00.000Z");
  assert.ok(f.rows.get(f.base + "/financialReports/2026-10"));
  // مزامنة واحدة (لا شيء متأخر) ثم معاملة الإغلاق.
  assert.equal(f.transactions(), 2);
  const before = f.transactions();
  await f.close("2026-10-31T21:00:00.000Z");
  assert.equal(f.transactions(), before, "التقرير محفوظ؛ لا مزامنة ولا معاملة جديدة");
});

test("الحلقة محدودة: صرف متأخر أكثر من حدها يُرفض إغلاقه برسالته ولا تدور بلا نهاية", async () => {
  // الصرف متوقف منذ أكثر من ٦٠ × ٧ يومًا.
  const f = stable("2025-06-01");
  f.rows.set(f.base + "/mealTypes/feed", { ...f.rows.get(f.base + "/mealTypes/feed"), autoFeedingFrom: "2025-06-01" });
  f.rows.set(f.base + "/horses/h", { ...f.rows.get(f.base + "/horses/h"), entryDate: "2025-06-01" });
  await assert.rejects(f.close("2026-10-31T21:00:00.000Z"), /closeMonthlyReports/);
  assert.equal(f.rows.has(f.base + "/financialReports/2026-10"), false);
  assert.equal(f.transactions(), FEEDING_CATCH_UP_ROUNDS + 1);
});
