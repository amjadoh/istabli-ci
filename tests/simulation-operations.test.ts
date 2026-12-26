import { test } from "node:test";
import assert from "node:assert/strict";
import { actions, operationStats, runOperations } from "./sim/operations-engine";

test("محاكاة العمليات الإدارية والمالية عبر ٢٠٠ بذرة", () => {
  const stats = operationStats();
  for (let seed = 1; seed <= 200; seed++) runOperations(seed, 80, stats);

  assert.equal(stats.steps, 16_000);
  for (const action of actions) assert.ok(stats.attempts[action] > 100, "محاولات غير كافية: " + action);
  // إسطبلي (الجولة ٣١، قرار المدير): «income.collect» متوقف، فلا تنجح أي محاولة له (كان مطلوبًا أن تنجح واحدة على الأقل كبقية الأوامر).
  for (const action of actions.filter(action => action !== "stock.value" && action !== "income.collect"))
    assert.ok(stats.successes[action] > 0, "لم تنجح أي محاولة: " + action);
  assert.equal(stats.successes["income.collect"] ?? 0, 0, "الأمر المتوقف لا ينجح أبدًا");
  assert.equal(Object.keys(stats.actors).length, 7);
  assert.ok(stats.replays > 200 && stats.feedingMovements > 200 && stats.closedMonths > 100);

  // إسطبلي: أُصلح انهيار التاريخ المستحيل، وتقريب المبالغ للهللة، وضياع التحصيل القديم من كشف الحساب،
  // ورفض «مجموع الدفعات لا يطابق كمية المخزون» لتخطي وجبة أو خروج خيل أو تصحيح شراء والرصيد سالب
  // (tests/feed-shortage.test.ts)؛ فأي ظهور لها يفشل الاختبار. ويُسمح ببند واحد مقصود
  // (docs/مرجع-التشغيل/feed-batch-costs.md): تصحيح فاتورة الشراء يعيد تقييم حصص الاستهلاك الخام المسجلة
  // حتى في شهر مقفل، لكن ملخص الشهر المقفل يبقى مجمداً والفرق يُسجل مرة واحدة تسويةً في شهر التصحيح.
  // إعادة التقييم المقصودة لم تعد تُعد مخالفة في المحرك نفسه، فالمطلوب صفر ملاحظات.
  assert.deepEqual(Object.keys(stats.findings), []);
});
