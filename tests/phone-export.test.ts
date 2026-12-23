// إسطبلي (D-125، تجربة السامسونج ٢٢ ديسمبر ٢٠٢٦): تصدير Excel وPDF على أندرويد يُحفظ فعلًا، ورسالته تذكر مكان الملف.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deliverFile } from "../src/save-file";

const ok = async () => undefined, fail = async () => { throw new Error("Share canceled"); };
test("D-125: الملف يُكتب في المستندات قبل المشاركة، والرسالة تذكر مكانه ولو أُغلقت المشاركة", async () => {
  const steps: string[] = [];
  const text = await deliverFile("Stably-2026-12.xlsx", "Stably", { keep: async (p) => { steps.push(p); }, share: async () => { steps.push("share"); throw new Error("Share canceled"); } });
  assert.deepEqual(steps, ["Stably/Stably-2026-12.xlsx", "share"]);
  assert.match(text, /^حُفظ الملف في مجلد «المستندات»[\s\S]*Stably-2026-12\.xlsx$/);
});
test("D-125: اسم لا يُستبدل يُحفظ باسم فيه الوقت", async () => {
  const tried: string[] = [];
  const text = await deliverFile("a.pdf", "Stably", { keep: async (p) => { tried.push(p); if (tried.length === 1) throw new Error("EACCES"); }, share: ok }, () => "101500");
  assert.deepEqual(tried, ["Stably/a.pdf", "Stably/a-101500.pdf"]);
  assert.ok(text.endsWith("a-101500.pdf"));
});
test("D-125: بلا حفظ لا تقول «حُفظ»: مشاركة ناجحة لها رسالتها، ولا هذا ولا ذاك خطأ", async () => {
  assert.match(await deliverFile("a.pdf", "Stably", { keep: fail, share: ok }), /^أُرسل الملف/);
  await assert.rejects(deliverFile("a.pdf", "Stably", { keep: fail, share: fail }), /لم يُحفظ الملف/);
});
test("D-125: كل أزرار التصدير تعرض نتيجة الحفظ، والملف في المستندات", () => {
  const app = readFileSync("src/App.tsx", "utf8"), source = readFileSync("src/export.ts", "utf8");
  assert.equal([...app.matchAll(/runExport\(\(\) ?=> ?/g)].length, 4);
  assert.doesNotMatch(app, /void run\(\(\) ?=> ?(?:format==="PDF"\?)?export/);
  assert.match(source, /directory: Directory\.Documents, recursive: true/);
  assert.doesNotMatch(source, /^\s*await (?:save|writePdf)\(/m);
});
