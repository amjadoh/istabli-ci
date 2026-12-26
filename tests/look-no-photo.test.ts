// إسطبلي (D-137، D-144): خيل بلا صورة: أول حرف من اسمه ومعه «لا توجد صورة»، بلا رسمة.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HorsePhoto } from "../src/finance-ui";
import { ar } from "../src/i18n/ar";

const show = (horse: any) => renderToStaticMarkup(createElement(HorsePhoto, { horse }));
test("خيل بلا صورة: الحرف زخرفة لا تُقرأ، والنص هو المقروء، ولا رسمة خيل", () => {
  assert.equal(ar.noHorsePhoto, "لا توجد صورة");
  assert.match(show({ id: "1", name: "الهيفاء" }), /<b aria-hidden="true">هـ<\/b>لا توجد صورة/);
  assert.doesNotMatch(show({ id: "1", name: "شامخ" }), /<svg/);
});
test("خيل جديد لم يُكتب اسمه بعد، أو له صورة", () => {
  assert.match(show({ id: "1" }), /<span class="no-photo">لا توجد صورة<\/span>/);
  assert.doesNotMatch(show({ id: "1", name: "برق", photoURL: "https://x.test/a.webp" }), /no-photo/);
});
