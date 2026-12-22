// إسطبلي: نسخة سريعة من المحاكاة الضخمة (scripts/simulate.ts) ضمن الاختبارات العادية.
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyStats, runScenario } from "./sim/engine";

test("300 random booking and registration scenarios keep every rule", () => {
  const stats = emptyStats();
  for (let seed = 9001; seed < 9301; seed++) runScenario(seed, 60, stats);
  assert.ok((stats.successes["booking.create"] || 0) > 1000, "المحاكاة أنشأت حجوزات كافية");
  assert.ok((stats.successes["booking.move"] || 0) > 50, "المحاكاة غيّرت مواعيد");
  assert.ok((stats.successes["request.accept"] || 0) > 10, "المحاكاة قبلت طلبات تسجيل");
  // إسطبلي (المرحلة ٣): زوار طلبوا إيواء خيلهم، ومنهم من قُبل طلبه فصار مالكاً.
  assert.ok((stats.successes["request.create.visitor"] || 0) > 50, "زوار طلبوا الإيواء");
  assert.ok((stats.successes["request.accept.visitor"] || 0) > 3, "زوار رُقّوا لملاك بعد قبول طلبهم");
  // إسطبلي: الزائر بعد ترقيته لمالك ألغى زياراته السابقة وغيّر موعدها وحجز بخيله (وكل عملية فُحصت قواعدها).
  assert.ok((stats.successes["booking.cancel.promotedVisit"] || 0) > 20, "ملاك مُرقَّون ألغوا زياراتهم السابقة كزوار");
  assert.ok((stats.successes["booking.move.promotedVisit"] || 0) > 15, "ملاك مُرقَّون غيّروا موعد زياراتهم السابقة");
  // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل (ومنه الزائر المرقّى) لا ينشئ حجزًا؛ المحاكاة ما زالت تجرّبه فيُرفض كل مرة.
  // كان: «ملاك مُرقَّون حجزوا بخيلهم» (> 15 نجاحًا).
  assert.equal(stats.successes["booking.create.promoted"] || 0, 0, "لا ينجح حجز مالك مرقّى بخيله");
  const whatsapp = Object.entries(stats.errors).filter(([k]) => k.startsWith("booking.create: ينسّق مالك الخيل مواعيده")).reduce((n, [, v]) => n + v, 0);
  assert.ok(whatsapp > 100, "محاولات حجز الملاك رُفضت برسالة واتساب");
  assert.deepEqual(stats.violations.slice(0, 5), []);
});
