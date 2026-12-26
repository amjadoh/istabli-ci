import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

// إسطبلي: فحوص الواجهة تقيس بخط الواجهة الحقيقي. في شجرة عمل node_modules فيها وصلة كان خادم الفحص يرد 403 على ملفات
// «Noto Sans Arabic» (خارج قائمة الخدمة)، فيرسم المتصفح بخط بديل أضيق وتنجح فحوص التجاوز والقص وهي معيبة.
const MAIN_WEIGHTS = [...readFileSync("src/main.tsx", "utf8").matchAll(/@fontsource\/noto-sans-arabic\/(\d+)\.css/g)].map((m) => m[1]);

test("خادم الفحص يخدم ملفات الخط من مكانها الحقيقي", () => {
  const config = readFileSync("vite.qa.config.ts", "utf8");
  assert.match(config, /fs: \{ allow: \[searchForWorkspaceRoot\(process\.cwd\(\)\)/);
  for (const font of ["noto-sans-arabic", "readex-pro", "markazi-text"]) assert.ok(config.includes(`"${font}"`), font);
});

test("كل صفحة فحص تنتظر خط الواجهة وتفشل إن لم يُحمَّل", () => {
  const harness = readFileSync("scripts/ui-harness.cjs", "utf8");
  assert.deepEqual(MAIN_WEIGHTS, ["400", "600", "800"]);
  // إسطبلي (T-141): خط الواجهة صار Readex Pro، وNoto باقٍ احتياطًا.
  assert.match(harness, /const UI_FONT = "Readex Pro";/);
  assert.match(harness, /const UI_FONT_WEIGHTS = \[400, 500, 600\];/);
  assert.match(harness, /await document\.fonts\.load\(spec, sample\)/);
  assert.match(harness, /if \(!document\.fonts\.check\(spec, sample\)\) failed\.push/);
  assert.match(harness, /if \(result\.length\) throw new Error\(`خط الواجهة/);
  assert.match(harness, /for \(const name of \["goto", "reload"\]\)/);
  // كل سياق (التطبيق والموقع) يمر من الحارس.
  assert.match(harness, /context\.newPage = async \(\) => guardFonts\(await newPage\(\)\)/);
  assert.doesNotMatch(harness, /if \(view !== "app"\) return browser;/);
});

test("صفحات الفحص تستورد أوزان الخط نفسها التي يستوردها التطبيق", () => {
  const pages = readdirSync("tests/ui").filter((file) => file.endsWith(".tsx"));
  assert.ok(pages.length >= 5);
  for (const file of pages) {
    const source = readFileSync(`tests/ui/${file}`, "utf8");
    if (!source.includes("createRoot")) continue;
    for (const weight of MAIN_WEIGHTS) assert.ok(source.includes(`@fontsource/noto-sans-arabic/${weight}.css`), `${file}: الوزن ${weight}`);
    for (const weight of ["400", "500", "600"]) assert.ok(source.includes(`@fontsource/readex-pro/${weight}.css`), `${file}: Readex ${weight}`);
  }
});
