// إسطبلي (D-089، T-100، قرار أمجد ٢١ ديسمبر): «حد أدنى للإصدار، والتطبيق يطلب من المستخدم يحدّث لو نسخته أقل».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { APP_PACKAGE_ID, checkUpdateManifest, updateRequired } from "../src/update-manifest";

const URL_ = "https://updates.example.test/app/latest.json";
const good = { packageId: APP_PACKAGE_ID, versionName: "0.6.0", versionCode: 60,
  url: "https://updates.example.test/app/istabli-0.6.0.apk", size: 6_000_000, sha256: "a".repeat(64), notes: "" };
const release = (change: Record<string, unknown>, installed: number) => {
  const r = checkUpdateManifest({ ...good, ...change }, installed, URL_);
  return r.ok ? r.release : r.problem;
};

test("D-089: نسخة 50 والحد الأدنى 55 = تحديث إجباري، ونسخة 56 = اختياري، وبدون حد أدنى = اختياري", () => {
  const forced = release({ minVersionCode: 55 }, 50);
  assert.ok(typeof forced === "object" && forced.minVersionCode === 55);
  assert.equal(updateRequired(forced as any, 50), true);
  assert.equal(updateRequired(release({ minVersionCode: 55 }, 56) as any, 56), false);
  assert.equal(updateRequired(release({}, 50) as any, 50), false);
  assert.equal(updateRequired(null, 1), false);
});

test("D-089: حد أدنى غلط أو أكبر من الإصدار المنشور يُرفض الوصف كله", () => {
  for (const minVersionCode of [0, 61, 1.5, "55"]) assert.equal(release({ minVersionCode }, 50), "min-version", String(minVersionCode));
});

test("D-089: لما التحديث إجباري التطبيق يعرض شاشة التحديث بدل محتواه", () => {
  const src = readFileSync("src/updates.tsx", "utf8");
  assert.match(src, /\{updateRequired\(release, installed\?\.versionCode\) \? <ForcedUpdate \/> : children\}/);
  assert.match(src, /export function ForcedUpdate\(\)[\s\S]{0,400}<UpdateButton \/>/);
});
