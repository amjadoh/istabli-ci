import { arabicSource } from "./arabic-source";
// إسطبلي: تحقق من النص العربي الذي يستعمله العنصر بعد نقل النصوص إلى القاموس.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guidesForRole } from "../src/help-content";

test("only typing an address binds the invitation to an email", () => {
  const form = arabicSource("src/stable-admin-ui.tsx");
  const selector = form.slice(form.indexOf("<select value={ownerRecordId}"),form.indexOf("مالك جديد بلا سجل"));
  assert.ok(selector.includes("setOwnerRecordId"));
  assert.doesNotMatch(selector,/setRecipientEmail/);
  assert.match(form,/عند إدخال البريد، يقبل الدعوة هذا الحساب فقط/);
});
test("management badge and help describe both managers and reserve deputy management for the founder", () => {
  // إسطبلي: قرار أمجد ٢٠٢٦-١١-٢٨: «نائب مالك الإسطبل» بدل «نائب المدير»، و«وكيل المالك» بدل «مشاهد».
  assert.match(arabicSource("src/notifications.tsx"),/ShieldCheck[^\n]*مالك الإسطبل ونائبه/);
});
test("sample-data instructions include the deputy",()=>{
  for (const primary of [false,true]) {
    const topics = guidesForRole("admin",primary).flatMap(s=>s.topics);
    assert.match(topics.find(t=>t.title.includes("ببيانات تجريبية"))!.note!,/لمالك الإسطبل ونائبه/);
  }
});
test("the distinction between the founder and deputy is visible only to managers",()=>{
  for (const primary of [false,true]) {
    assert.ok(guidesForRole("admin",primary).flatMap(s=>s.topics).some(t=>t.title.includes("مالك الإسطبل ونائب")));
  }
  for (const role of ["owner","visitor","viewer","employee"] as const)
    assert.ok(guidesForRole(role).every(s=>s.topics.every(t=>!t.title.includes("مالك الإسطبل ونائب"))));
});
