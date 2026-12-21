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
