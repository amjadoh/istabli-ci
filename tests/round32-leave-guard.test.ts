// إسطبلي (الجولة ٣٢، B-27 وA-30 وE-26، الصف 102: «تأكيد قبل ترك مدخلات»): النموذج المعدّل يسأل «تجاهل ما كتبته؟» قبل الإغلاق
// (زر الرجوع وEscape ورجوع المتصفح وأندرويد)، وغير المعدّل يُغلق مباشرة، ولا إغلاق أثناء الحفظ، وزر النماذج «حفظ».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { formDirty } from "../src/app-rules";
import { LeaveAsk } from "../src/account-ui";

const app = readFileSync("src/App.tsx", "utf8");

test("B-27: «معدّل» = القيم الحالية تختلف عن قيم الفتح", () => {
  const initial = { name: "", cost: 0, horseIds: ["h1"], notes: undefined };
  assert.equal(formDirty({ ...initial }, initial), false);
  assert.equal(formDirty(structuredClone(initial), initial), false, "نسخة مطابقة");
  assert.equal(formDirty({ ...initial, name: "زيارة" }, initial), true);
  assert.equal(formDirty({ ...initial, horseIds: ["h1", "h2"] }, initial), true);
  assert.equal(formDirty({ ...initial, name: "زيارة" }, initial) && formDirty({ ...initial, name: "" }, initial), false, "الرجوع للقيمة الأولى");
  assert.equal(formDirty({ ...initial, notes: "" }, initial), false, "حقل فارغ لم يُكتب فيه");
  assert.equal(formDirty({ ...initial, extra: "x" }, initial), true, "حقل جديد بقيمة");
});

test("B-27: الإغلاق يمر بدالة واحدة: لا أثناء الحفظ، والمعدّل يسأل، و«تجاهل» يغلق", () => {
  const close = app.slice(app.indexOf("function closeForm"), app.indexOf("useEffect(() => { setFormIsDirty(false)"));
  assert.match(close, /if \(busy\) return false;/);
  assert.match(close, /if \(formIsDirty && !discard\) \{ setFormLeave\(true\); return false; \}/);
  assert.match(close, /setForm\(null\);\s*return true;/);
  // زر الرجوع وEscape (onCancel في ReportDialog يستدعي close) ورجوع المتصفح.
  assert.match(app, /<Modal title=\{form\.title\} close=\{\(\) => \{ closeForm\(\); \}\}>/);
  assert.match(app, /else if \(form\) return closeForm\(\);/);
  assert.doesNotMatch(app, /close=\{\(\) => !busy && setForm\(null\)\}/);
  // السؤال بزرين «تجاهل» و«متابعة الكتابة».
  assert.match(app, /\{formLeave && <LeaveAsk onKeep=\{\(\) => setFormLeave\(false\)\} onDiscard=\{\(\) => \{ closeForm\(true\); \}\} \/>\}/);
  const ask = renderToStaticMarkup(createElement(LeaveAsk, { onKeep: () => {}, onDiscard: () => {} }));
  assert.match(ask, /تجاهل ما كتبته؟/);
  assert.match(ask, />تجاهل</);
  assert.match(ask, />متابعة الكتابة</);
  // النموذج يبلغ App بحالته، وكل نموذج جديد يبدأ غير معدّل.
  assert.match(app, /const dirty = formDirty\(v, form\.values\);\s*useEffect\(\(\) => \{ onDirty\?\.\(dirty\); \}, \[dirty\]\);/);
  assert.match(app, /onDirty=\{setFormIsDirty\}/);
  assert.match(app, /useEffect\(\(\) => \{ setFormIsDirty\(false\); setFormLeave\(false\); \}, \[form\]\);/);
});

test("E-26: رجوع أندرويد لا يغلق النموذج ولا الكشف أثناء الحفظ", () => {
  const handler = app.slice(app.indexOf('NativeApp.addListener("backButton"'), app.indexOf("return () => {", app.indexOf('NativeApp.addListener("backButton"')));
  assert.match(handler, /else if \(form\) \{ if \(busy\) return; closeForm\(\); \}/);
  assert.match(handler, /else if \(accountHorseId\) closeAccount\(\);/);
  assert.doesNotMatch(handler, /setForm\(null\)/);
  assert.doesNotMatch(handler, /setAccountHorseId\(null\)/);
  const closeAccount = app.slice(app.indexOf("function closeAccount"), app.indexOf("function closeForm"));
  assert.match(closeAccount, /if \(busy\) return false;/);
});

test("A-30: زر النماذج «حفظ» بدل «حفظ ومتابعة»", () => {
  assert.match(app, /\{busy \? message\("saving"\) : message\("save"\)\}/);
  assert.doesNotMatch(app, /saveAndContinue/);
});
