import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isQaProject } from "../src/qa-env";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
const { appEnv, updateManifestUrl } = await import(new URL("../scripts/app-env.mjs", import.meta.url).href);

test("شريط «بيئة تجربة» لمشروع istabli-qa بس", () => {
  assert.equal(isQaProject("istabli-qa"), true);
  for (const id of ["istabli", "demo-stables", "", undefined]) assert.equal(isQaProject(id), false);
  assert.equal(ar.qaEnvironment, "بيئة تجربة");
  assert.ok(en.qaEnvironment);
});

test("البيئة الافتراضية الحي، ونسخة التجربة بمعرّف أندرويد مختلف", () => {
  assert.deepEqual(appEnv(undefined), appEnv("live"));
  assert.equal(appEnv("live").project, "istabli");
  assert.equal(appEnv("live").appId, "com.stablesplatform.app");
  assert.equal(appEnv("qa").project, "istabli-qa");
  assert.equal(appEnv("qa").appId, "com.stablesplatform.app.qa");
  assert.throws(() => appEnv("staging"), /بيئة غير معروفة/);
});

test("تحديث نسخة التجربة من داخلها ما يكلم الحي أبداً", () => {
  assert.equal(updateManifestUrl("qa"), "https://istabli-qa.web.app/app/latest.json");
  assert.throws(() => updateManifestUrl("qa", "https://istabli.web.app/app/latest.json"), /istabli-qa/);
  assert.equal(updateManifestUrl("live"), "https://istabli.web.app/app/latest.json");
});

test("فحص الواجهة (WebView debugging) مفعّل في نسخة التجربة، ومطفي في الحي إلا بطلب صريح", () => {
  const config = readFileSync("capacitor.config.ts", "utf8");
  assert.match(config, /webContentsDebuggingEnabled: process\.env\.ISTABLI_WEBVIEW_DEBUG === "1" \|\| process\.env\.ISTABLI_ENV === "qa"/);
  const gradle = readFileSync("android-native/app/build.gradle", "utf8");
  assert.match(gradle, /appEnv == 'qa' \? "com\.stablesplatform\.app\.qa" : "com\.stablesplatform\.app"/);
});
