import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {deploySettings} from "../scripts/deploy-settings.mjs";

test("يتوقف إعداد النشر قبل أي أمر خارجي عند غياب الملف أو المنطقة المعتمدة", t=>{
  const root=mkdtempSync(join(tmpdir(),"stable-config-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const app=join(root,".env.live"), server=join(root,"functions",".env.istabli");
  mkdirSync(join(root,"functions"));
  assert.throws(()=>deploySettings(root),/\.env\.live/);
  writeFileSync(app,"VITE_PROJECT_ID=istabli\nVITE_FUNCTIONS_REGION=me-central1");
  assert.throws(()=>deploySettings(root),/functions\/\.env/);
  writeFileSync(server,"OTHER=fixture");
  assert.throws(()=>deploySettings(root),/FUNCTIONS_REGION/);
  writeFileSync(server,"FUNCTIONS_REGION=fixture-value");
  assert.throws(()=>deploySettings(root),e=>e instanceof Error && !e.message.includes("fixture-value"));
  writeFileSync(app,"VITE_PROJECT_ID=istabli");
  writeFileSync(server,"FUNCTIONS_REGION=us-central1");
  assert.throws(()=>deploySettings(root),/غير معتمدة/);
  writeFileSync(server,"FUNCTIONS_REGION=me-central1");
  assert.equal(deploySettings(root).region,"me-central1");
});

test("كل بيئة مربوطة بمشروعها: الحي istabli بس، والتجربة istabli-qa بس", t=>{
  const root=mkdtempSync(join(tmpdir(),"stable-config-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(join(root,"functions"));
  writeFileSync(join(root,"functions",".env.istabli"),"FUNCTIONS_REGION=me-central1");
  writeFileSync(join(root,"functions",".env.istabli-qa"),"FUNCTIONS_REGION=me-central1");
  // إعداد الحي يشير لمشروع التجربة (أو أي مشروع ثاني) = يتوقف
  writeFileSync(join(root,".env.live"),"VITE_PROJECT_ID=istabli-qa");
  assert.throws(()=>deploySettings(root),/istabli/);
  writeFileSync(join(root,".env.live"),"VITE_PROJECT_ID=other-project");
  assert.throws(()=>deploySettings(root,"live"));
  // إعداد التجربة يشير للحي = يتوقف
  assert.throws(()=>deploySettings(root,"qa"),/\.env\.qa/);
  writeFileSync(join(root,".env.qa"),"VITE_PROJECT_ID=istabli");
  assert.throws(()=>deploySettings(root,"qa"),/istabli-qa/);
  writeFileSync(join(root,".env.qa"),"VITE_PROJECT_ID=istabli-qa\nVITE_FUNCTIONS_REGION=me-central1");
  assert.deepEqual([deploySettings(root,"qa").project,deploySettings(root,"qa").region],["istabli-qa","me-central1"]);
  writeFileSync(join(root,"functions",".env.istabli-qa"),"FUNCTIONS_REGION=us-central1");
  writeFileSync(join(root,".env.qa"),"VITE_PROJECT_ID=istabli-qa");
  assert.throws(()=>deploySettings(root,"qa"),/غير معتمدة/);
  assert.throws(()=>deploySettings(root,"staging"),/بيئة غير معروفة/);
});
