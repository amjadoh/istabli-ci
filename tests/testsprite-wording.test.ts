// إسطبلي (فحص TestSprite ٥ ديسمبر، D13): نصوص صغيرة مؤكدة، بلا تغيير معنى.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { arabicCount } from "../functions/src/arabic-count";
import { translate } from "../src/i18n";

test("D13-ب: أرقام الأقسام في الشروط والخصوصية بالعربية لاتينية (قرار: الأرقام لاتينية)", () => {
  const legal = (Object.keys(ar) as (keyof typeof ar)[]).filter((key) => /^(privacyCopy|termsCopy)\d+$/.test(key));
  assert.ok(legal.length > 100);
  for (const key of legal) assert.doesNotMatch(ar[key], /[٠-٩]/, key);
  assert.equal(ar.privacyCopy2, "1. من نحن");
  assert.equal(ar.termsCopy50, "12. التواصل");
});

test("D13-د: الساعات بالعربية بحسب العدد والموضع، والإنجليزية كما هي", () => {
  assert.deepEqual([2, 6, 12, 24, 48].map((n) => arabicCount(n, "hour", { genitive: true })), ["ساعتين", "6 ساعات", "12 ساعة", "24 ساعة", "48 ساعة"]);
  assert.equal(arabicCount(2, "hour"), "ساعتان");
  assert.equal(translate("ar", "freeCancellationHours", { hours: 2 }), "إلغاء مجاني قبل ساعتين");
  assert.equal(translate("ar", "freeCancellationHours", { hours: 6 }), "إلغاء مجاني قبل 6 ساعات");
  assert.equal(translate("ar", "freeCancellationHours", { hours: 24 }), "إلغاء مجاني قبل 24 ساعة");
  assert.equal(translate("ar", "servicesuiText10", { value1: 2 }), "الإلغاء مجاني، لأنه يسبق الموعد بـ ساعتين أو أكثر.");
  assert.equal(translate("ar", "moveDeadline", { hours: 2 }), "يمكنك تعديل الحجز المؤكد إذا بقي على الموعد ساعتان أو أكثر.");
  assert.equal(translate("ar", "cancelDeadline", { hours: 6 }), "الإلغاء مجاني قبل الموعد بـ 6 ساعات.");
  assert.equal(translate("ar", "timeHours", { hours: 1 }), "ساعة واحدة");
  assert.equal(translate("en", "freeCancellationHours", { hours: 2 }), "Free cancellation until 2 hours before");
  assert.equal(translate("en", "timeHours", { hours: 6 }), "6 h");
  // خيارات «الإلغاء مجاني قبل الموعد بـ» في نموذج الخدمة.
  assert.match(readFileSync("src/services-ui.tsx", "utf8"), /FREE_HOURS_OPTIONS\.map\(\(n\) => <option key=\{n\} value=\{n\}>\{countPhrase\(n, "hour", true\)\}/);
});

test("D13-و: زر تأكيد البريد بالإنجليزية «I’ve verified my email» وتعليماته تذكره باسمه", () => {
  assert.equal(en.iVerifiedMyEmail, "I’ve verified my email");
  assert.match(en.openTheLinkInYourEmailReturn, /“I’ve verified my email”/);
  assert.match(en.openTheVerificationLinkInYourEmail, /I’ve verified my email/);
});
