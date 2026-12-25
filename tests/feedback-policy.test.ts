import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { feedbackManifest, FEEDBACK_LIMITS as L } from "../functions/src/feedback-policy";
// إسطبلي: أُبقيت اختبارات حدود البلاغ ومرفقاته كما هي، وحُذفت اختبارات جسر GitHub (التوقيع والمستودع)
// لأن البلاغ يبقى داخل التطبيق ولا يُرفع لأي مستودع.
const file = { name: "صورة.png", size: 24, mime: "image/png", sha256: "a".repeat(64) };
const data = { text: "ملاحظة", version: "1.10.1", files: [file] };
test("feedback supports text-only, files-only, Arabic filenames and explicit bounded file chunks",()=>{
  assert.equal(feedbackManifest({ ...data, files: [] }).text,"ملاحظة");
  assert.equal(feedbackManifest({ ...data, text: "" }).files.length,1);
  assert.equal(feedbackManifest(data).files[0].chunks,1);
  assert.equal(feedbackManifest({ ...data, files:[{...file,size:L.fileBytes}] }).files[0].chunks,27);
});
test("invalid and oversized attachments, path characters, empty notes and long text are handled",()=>{
  for(const input of [{...data,text:"",files:[]},{...data,text:"x".repeat(6001)}, {...data,files:Array(6).fill(file)}, {...data,files:[{...file,size:L.fileBytes+1}]}, {...data,files:[{...file,size:0}]}, {...data,files:[{...file,size:1.5}]}, {...data,files:[{...file,name:"attack.html"}]}, {...data,files:[{...file,sha256:"invalid"}]}, {...data,files:Array(3).fill({...file,size:L.fileBytes})}])assert.throws(()=>feedbackManifest(input));
  assert.equal(feedbackManifest({...data,files:[{...file,name:"../فحص.png"}]}).files[0].name,".._فحص.png");
});
test("title is the explicit title, else the first line, else a files-only label; the app version is required",()=>{
  assert.equal(feedbackManifest({ ...data, title: "  عنوان واضح " }).title,"عنوان واضح");
  assert.equal(feedbackManifest({ ...data, text: "السطر الأول\nالتفاصيل" }).title,"السطر الأول");
  assert.equal(feedbackManifest({ ...data, text: "" }).title,"بلاغ مرفقات");
  assert.equal(feedbackManifest({ ...data, title: "ع".repeat(200) }).title.length,160);
  for(const version of ["", "web", "1.2", "1.2.3-beta"])assert.throws(()=>feedbackManifest({ ...data, version }),/إصدار التطبيق/);
});
// إسطبلي: المدير الأساسي يُعرف بحقل primary في عضويته داخل الإسطبل، في القواعد كما في الخادم؛ لا بريد مكتوب في أي منهما.
test("reports are scoped to management membership and never grant access by email",()=>{
  const rules=readFileSync(new URL("../firestore.rules",import.meta.url),"utf8");
  const block=rules.slice(rules.indexOf("match /appFeedback/{feedbackId}"),rules.indexOf("match /feedbackUsage/"));
  // إسطبلي: تشمل الإدارة النائب داخل إسطبله وتبقى الكتابة عبر الخادم.
  assert.ok(block.includes("allow read: if isAdmin(sid) && memberSwitch(sid, 'messages', true);"));
  assert.ok(rules.includes("get(memberPath(sid)).data.get('primary', false) == true"));
  // لا عنوان بريد في القواعد كلها، ولا في كود الخادم والواجهة (لا صلاحية عامة لبريد).
  assert.equal(rules.match(/[\w.+-]+@[\w-]+\.[\w.]+/g),null);
  for(const dir of ["../functions/src/","../src/"])for(const name of readdirSync(new URL(dir,import.meta.url)).filter(n=>/\.tsx?$/.test(n))){
    const source=readFileSync(new URL(dir+name,import.meta.url),"utf8");
    assert.ok(!/FOUNDER_EMAIL|PRIMARY_ADMIN_EMAIL|isFounderEmail/.test(source),name);
    // حسابات العرض التجريبي (أزرار الدخول على المحاكي) هي العناوين الوحيدة المسموحة، ولا تمنح شيئاً.
    if(name!=="demo-accounts.ts")assert.equal(source.match(/[\w.+-]+@[\w-]+\.[\w.]+/g),null,name);
  }
});
