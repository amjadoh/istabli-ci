// إسطبلي (الجولة الخامسة، البند 16): الشريط الأحمر لعملية مرفوضة يزول مع نافذته، ولا ينتقل إلى نموذج آخر، ولا يغطي الجرس والقائمة.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as rules from "../src/app-rules";

const app = readFileSync("src/App.tsx", "utf8"), css = readFileSync("src/style.css", "utf8");
test("16: إغلاق النافذة أو فتح أخرى يزيل خطأ العملية، ويبقى خطأ الاتصال ما بقي سببه", () => {
  const refused = "هذا التعديل يغيّر مبلغًا مسجّلًا في كشف الحساب (1,161.29 ر.س)", offline = "تعذّر الاتصال";
  assert.equal(rules.errorAfterWindowChange(refused, ""), "", "رفض إخراج شهاب لا يظهر في نموذج ريح");
  assert.equal(rules.errorAfterWindowChange(refused, offline), "");
  assert.equal(rules.errorAfterWindowChange(offline, offline), offline);
  assert.equal(rules.errorAfterWindowChange("", ""), "");
});
test("16: يُطبَّق قبل رسم النافذة الجديدة عند تغيّر النموذج أو التفاصيل أو الكشف أو الصنف أو الصفحة", () => {
  assert.match(app, /useLayoutEffect\(\(\) => \{ setError\(\(shown\) => errorAfterWindowChange\(shown, syncIssue\.current\)\); \}, \[form, detail, accountHorseId, stockItem, tab\]\);/);
});
test("16: الخطأ يُرى قبل زواله: داخل كل نافذة ويُمرَّر إليه، والشريط حين لا نافذة تعرضه", () => {
  assert.match(app, /\{error && !errorInWindow && \(\s*<TopLayerStatus key="error" className="error-banner" role="alert">/);
  assert.equal(app.split("ref={windowErrorRef}").length - 1, 2, "التفاصيل والكشف");
  assert.match(app, /<p ref=\{formErrorRef\} className="notice error" role="alert">/);
  // نافذة خيل حُذف من الحالة لا تُرسم، فلا يضيع خطؤها: الشريط يعرضه.
  assert.match(app, /!detail\.horseId \|\| s\.horses\.some\(\(h\) => h\.id === detail\.horseId\)/);
});
test("16: الشريط تحت الرأس وشريط حالة الجهاز", () => {
  const rule = css.slice(css.indexOf("\n.error-banner {\n  background"), css.indexOf(".error-banner > span"));
  const top = Number(/top: calc\(var\(--inset-top\) \+ (\d+)px\);/.exec(rule)?.[1]);
  // إسطبلي (العطل 36، D-131): ارتفاع الرأس يزيد مع شريط الحالة: 73 + الأكبر من 10 وهامشه.
  const header = Number(/height: calc\((\d+)px \+ max\(10px, var\(--inset-top\)\)\);/.exec(css)![1]) + 10;
  assert.ok(top > header, `${top} تحت رأس ارتفاعه ${header}`);
});
