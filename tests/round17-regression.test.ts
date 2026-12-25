import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { arabicSource } from "./arabic-source";
import { countPhrase } from "../src/format";
import { pushMessage } from "../functions/src/push-events";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import lessons from "../src/help-lessons.json";

test("Arabic field and action labels retain their own meanings at the call site", () => {
  assert.match(arabicSource("src/App.tsx"), /MonthSelect label="شهر التقرير"|MonthSelect label=شهر التقرير/);
  assert.match(arabicSource("src/service-day.tsx"), /waiting\(r\)\?"تأكيد التنفيذ"/);
  assert.match(arabicSource("src/services-ui.tsx"), /\["none", "بدون رسوم"\]/);
  // إسطبلي (D-127): العدد مع معدوده من دالة واحدة (كانت الكلمة ثابتة لكل عدد: «2 مرات» و«5 يومًا»).
  for (const [noun, expected] of [["time", ["0 مرة","مرة واحدة","مرتان","5 مرات","11 مرة"]], ["day", ["0 يوم","يوم واحد","يومان","5 أيام","11 يومًا"]]] as const)
    assert.deepEqual([0,1,2,5,11].map((n) => countPhrase(n, noun).replace(/[\u2066-\u2069]/g, "")), [...expected]);
});

test("a rescheduled booking keeps the Saudi appointment and the original Arabic", () => {
  const event = {kind:"booking_moved" as const, stableId:"demo", slot:"2026-12-03 الساعة 17:00"};
  assert.equal(pushMessage(event,"user","test",1000,"en").notification.body,
    "Your new appointment is Thursday, Dec 3 at 5:00 PM.");
  // إسطبلي (الجولة ٣٣، مراجعة ١٠): التاريخ 03/12/2026 كما في التطبيق؛ كان 2026-12-03 الخام. الإنجليزي كما هو.
  assert.equal(pushMessage(event,"user","test",1000,"ar").notification.body,
    "موعدك الجديد يوم 03/12/2026 الساعة 17:00.");
});

test("server fallbacks retain Arabic detail and offer an English action", () => {
  for (const [ar, en] of [
    ["هذا الصنف مرتبط ببرامج تغذية الخيل: س. أزله منها أولًا، ثم غيّر التصنيف.",
      "This item is in the feeding plans for: س. Remove it from those plans before changing its category."],
    ["قيمة الكمية المعروضة غير صحيحة","The displayed quantity is invalid."],
    ["تعذر تجهيز البيانات التجريبية: خطأ","Unable to prepare sample data. Try again."],
  ]) {
    assert.equal(renderServerMessage(describeServerMessage(ar),"ar"),ar);
    assert.equal(renderServerMessage(describeServerMessage(ar),"en"),en);
  }
});

test("English lesson selectors retain the actual sample horse and item names", () => {
  // إسطبلي (الجولة ٢٥): صور التعليمات الإنجليزية صارت ببيانات إنجليزية (وضع helpShots)، فالتعليمة الإنجليزية تستهدف
  // الاسم الإنجليزي المقابل لاسم العينة العربي في HELP_SHOT_NAMES، لا الاسم العربي.
  const fixture = readFileSync("tests/ui/app-service.ts","utf8");
  for (const [name, english] of [["نجمة", "Najmah"], ["مركزات", "Concentrate feed"]]) {
    assert.ok(fixture.includes('name:"' + name + '"') || fixture.includes('name: "' + name + '"'));
    assert.ok(fixture.includes('"' + name + '": "' + english + '"'), name + " → " + english);
    assert.ok(lessons.some(lesson=>JSON.stringify(lesson.en).includes(english)));
    assert.ok(!lessons.some(lesson=>JSON.stringify(lesson.en).includes(name)), name);
  }
});
