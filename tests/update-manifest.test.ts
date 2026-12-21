// تحديث تطبيق أندرويد من داخله: فحص وصف الإصدار ومقارنة الإصدارات (منطق خالص، بلا شبكة ولا جهاز).
import test from "node:test";
import assert from "node:assert/strict";
import { APP_PACKAGE_ID, MAX_APK_BYTES, checkUpdateManifest, checkUpdateManifestText, compareVersions } from "../src/update-manifest";

const URL_ = "https://updates.example.test/app/latest.json";
const good = {
  packageId: APP_PACKAGE_ID, versionName: "0.3.0", versionCode: 3,
  url: "https://updates.example.test/app/istabli-0.3.0.apk", size: 6_000_000, sha256: "a".repeat(64), notes: "تحسينات",
};
const problem = (change: Record<string, unknown>, installed = 2, source = URL_) => {
  const result = checkUpdateManifest({ ...good, ...change }, installed, source);
  return result.ok ? "ok" : result.problem;
};

test("وصف صحيح لإصدار أحدث يُقبل ويعيد حقوله فقط", () => {
  const result = checkUpdateManifest({ ...good, extra: "x" }, 2, URL_);
  assert.ok(result.ok);
  assert.deepEqual(result.release, good);
});

test("الإصدار المساوي للمثبت أو الأقدم منه ليس تحديثاً", () => {
  assert.equal(problem({}, 3), "not-newer");
  assert.equal(problem({}, 4), "not-newer");
  assert.equal(problem({}, 2), "ok");
  assert.equal(problem({}, Number.NaN), "not-newer");
});

test("اسم الحزمة يجب أن يكون تطبيقنا", () => {
  assert.equal(problem({ packageId: "com.other.app" }), "package");
  assert.equal(problem({ packageId: undefined }), "package");
});

test("رقم الإصدار عدد صحيح موجب واسمه بصيغة 1.2.3", () => {
  for (const versionCode of ["3", 3.5, 0, -1, null, Number.MAX_SAFE_INTEGER + 2]) assert.equal(problem({ versionCode }), "version-code");
  for (const versionName of ["0.3", "v0.3.0", "0.3.0-beta", "", 3]) assert.equal(problem({ versionName }), "version-name");
});

test("ملف التطبيق https وعلى موقع الوصف نفسه", () => {
  assert.equal(problem({ url: "http://updates.example.test/app/istabli-0.3.0.apk" }), "url");
  assert.equal(problem({ url: "https://evil.example.test/app/istabli-0.3.0.apk" }), "url");
  assert.equal(problem({ url: "https://updates.example.test.evil.test/app/istabli-0.3.0.apk" }), "url");
  assert.equal(problem({ url: "https://user:pass@updates.example.test/app/istabli-0.3.0.apk" }), "url");
  assert.equal(problem({ url: "https://updates.example.test:8443/app/istabli-0.3.0.apk" }), "url");
  assert.equal(problem({ url: "https://updates.example.test/app/istabli-0.3.0.zip" }), "url");
  assert.equal(problem({ url: "/app/istabli-0.3.0.apk" }), "url");
  assert.equal(problem({ url: 5 }), "url");
  assert.equal(problem({}, 2, "http://updates.example.test/app/latest.json"), "manifest-url");
  assert.equal(problem({}, 2, "ليس عنواناً"), "manifest-url");
});

test("البصمة 64 خانة ست عشرية صغيرة", () => {
  for (const sha256 of ["a".repeat(63), "a".repeat(65), "A".repeat(64), "g".repeat(64), "", null]) assert.equal(problem({ sha256 }), "sha256");
});

test("الحجم عدد صحيح معقول", () => {
  for (const size of [0, 10, -5, 1.5, "6000000", MAX_APK_BYTES + 1]) assert.equal(problem({ size }), "size");
  assert.equal(problem({ size: MAX_APK_BYTES }), "ok");
});

test("شكل غير صالح ونص غير صالح يُرفضان", () => {
  for (const value of [null, undefined, "x", 5, [], [good]]) {
    const result = checkUpdateManifest(value, 1, URL_);
    assert.deepEqual(result, { ok: false, problem: "shape" });
  }
  assert.deepEqual(checkUpdateManifestText("<html>", 1, URL_), { ok: false, problem: "shape" });
  assert.ok(checkUpdateManifestText(JSON.stringify(good), 1, URL_).ok);
});

test("الملاحظات اختيارية ونصية ومحدودة الطول", () => {
  const none = checkUpdateManifest({ ...good, notes: 7 }, 1, URL_), long = checkUpdateManifest({ ...good, notes: "س".repeat(5000) }, 1, URL_);
  assert.ok(none.ok && none.release.notes === "");
  assert.ok(long.ok && long.release.notes.length === 2000);
});

test("العنوان الافتراضي لوصف التحديث يقبل ملفاً على موقعه", () => {
  const result = checkUpdateManifest({ ...good, url: "https://istabli.web.app/app/istabli-0.3.0.apk" }, 1);
  assert.ok(result.ok);
});

test("مقارنة الإصدارات رقمية لا نصية", () => {
  assert.equal(compareVersions("0.2.0", "0.1.0"), 1);
  assert.equal(compareVersions("0.10.0", "0.9.9"), 1);
  assert.equal(compareVersions("1.0.0", "0.99.99"), 1);
  assert.equal(compareVersions("0.2.0", "0.2.0"), 0);
  assert.equal(compareVersions("0.2", "0.2.0"), 0);
  assert.equal(compareVersions("0.1.9", "0.2.0"), -1);
  assert.equal(compareVersions("web", "0.0.1"), -1);
});

test("رقم الإصدار واحد في package.json وملاحظات الإصدار", async () => {
  const { readFileSync } = await import("node:fs");
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const notes = await import("../src/release-notes");
  assert.equal(notes.RELEASE_VERSION, pkg.version);
  assert.equal(notes.RELEASE_VERSION_CODE, pkg.nativeVersionCode);
  assert.ok(Number.isSafeInteger(pkg.nativeVersionCode) && pkg.nativeVersionCode >= 1);
  assert.ok(notes.RELEASE_NOTES[0].items.length > 0);
});

test("الوصف الذي يكتبه سكربت التجهيز يقبله فحص التطبيق", async () => {
  // @ts-expect-error ملف سكربت بلا تعريف أنواع
  const { updateManifest, latestNotes, UPDATE_SITE, PACKAGE_ID } = await import("../scripts/app-update-manifest.mjs");
  const { readFileSync } = await import("node:fs");
  const bytes = Buffer.alloc(200_000, 7);
  const manifest = updateManifest(bytes, "0.3.0", 3, " ملاحظات ");
  assert.equal(PACKAGE_ID, APP_PACKAGE_ID);
  assert.deepEqual([manifest.url, manifest.size, manifest.notes], [`${UPDATE_SITE}/istabli-0.3.0.apk`, 200_000, "ملاحظات"]);
  const result = checkUpdateManifest(JSON.parse(JSON.stringify(manifest)), 2);
  assert.ok(result.ok && result.release.sha256 === manifest.sha256);
  assert.throws(() => updateManifest(bytes, "0.3", 3), /الإصدار/);
  assert.throws(() => updateManifest(bytes, "0.3.0", 0), /nativeVersionCode/);
  assert.throws(() => updateManifest(Buffer.alloc(0), "0.3.0", 3), /حجم/);
  assert.throws(() => updateManifest(bytes, "0.3.0", 3, "", "http://example.test/app"), /موقع/);
  // ملاحظات آخر إصدار تُقرأ من أول قسم في ملف ملاحظات الإصدار الحقيقي.
  const notes = await import("../src/release-notes");
  const text = latestNotes(readFileSync(new URL("../src/release-notes.ts", import.meta.url), "utf8"));
  assert.equal(text, [notes.RELEASE_NOTES[0].title, ...notes.RELEASE_NOTES[0].items.map((item) => `- ${item}`)].join("\n"));
  assert.equal(latestNotes("export const X = 1;"), "");
});

test("the update manifest includes the four store highlights in both languages", async () => {
  const {readFileSync} = await import("node:fs");
  const {latestNotes} = await import(new URL("../scripts/app-update-manifest.mjs",import.meta.url).href);
  const source = readFileSync(new URL("../src/release-notes.ts",import.meta.url),"utf8");
  for (const [locale, words] of Object.entries({ar:["الدفعة المقدّمة","التعليمات المصورة","الإنجليزية","شروط استخدام التطبيق"],en:["advance payment","illustrated guides","English","terms of use"]})) {
    const lines = latestNotes(source,locale).split("\n");
    assert.equal(lines.length,5);
    words.forEach((word,index) => assert.ok(lines[index+1].includes(word), word));
  }
});
