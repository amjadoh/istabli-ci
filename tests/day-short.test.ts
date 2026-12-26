import test from "node:test";
import assert from "node:assert/strict";
import { shortDay } from "../src/service-copy";

// إسطبلي: شبكة أيام الحجز سبعة أعمدة؛ الاسم الإنجليزي الكامل كان يخرجها عن الشاشة.
test("اسم اليوم المختصر في شبكة الحجز: العربية كما كانت، والإنجليزية ثلاثة أحرف", () => {
  assert.equal(shortDay("الأربعاء", "ar"), "أربعاء");
  assert.equal(shortDay("السبت", "ar"), "سبت");
  for (const name of ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"])
    assert.equal(shortDay(name, "en").length, 3);
  assert.equal(shortDay("Wednesday", "en"), "Wed");
});
