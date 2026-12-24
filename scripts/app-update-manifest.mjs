// يجهّز تحديث تطبيق أندرويد المستقل للرفع مع الموقع (لا يرفع شيئاً بنفسه):
//   node scripts/app-update-manifest.mjs <مسار ملف APK الموقّع> [--notes "نص الملاحظات"] [--allow-debug]
// ملف التجربة (debug) يُرفض إلا بـ --allow-debug (لتجربة التحديث نفسه فقط، لا للمستخدمين).
// الناتج في ‎.live-app/ (خارج المستودع): istabli-<الإصدار>.apk و latest.json. عند رفع الاستضافة ينسخهما
// scripts/deploy-live.mjs إلى /app/ في الموقع، ومن هناك يقرأ التطبيق وصف آخر إصدار (src/updates.tsx).
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

export const PACKAGE_ID = "com.stablesplatform.app";
export const UPDATE_SITE = "https://istabli.web.app/app";
export const apkName = (versionName) => `istabli-${versionName}.apk`;

/** وصف الإصدار (latest.json) من بايتات الملف ورقم إصداره. يطابق ما يقبله src/update-manifest.ts. */
export function updateManifest(bytes, versionName, versionCode, notes = "", site = UPDATE_SITE) {
  if (!/^\d+\.\d+\.\d+$/.test(String(versionName))) throw new Error("رقم الإصدار يجب أن يكون بصيغة 1.2.3");
  if (!Number.isSafeInteger(versionCode) || versionCode < 1) throw new Error("nativeVersionCode يجب أن يكون عدداً صحيحاً موجباً");
  if (!bytes?.length || bytes.length > 150 * 1024 * 1024) throw new Error("حجم ملف التطبيق غير معقول");
  if (!/^https:\/\/[a-z0-9.-]+(\/[A-Za-z0-9._\/-]*)?$/.test(site)) throw new Error("عنوان موقع التحديث غير صحيح");
  return {
    packageId: PACKAGE_ID, versionName, versionCode,
    url: `${site.replace(/\/$/, "")}/${apkName(versionName)}`,
    size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), notes: String(notes).trim(),
  };
}

/** ملاحظات آخر إصدار: أول قسم في RELEASE_NOTES (src/release-notes.ts) سطراً سطراً. نص فارغ إن تعذرت قراءته. */
export function latestNotes(source, language="ar") {
  // إسطبلي (الجولة ٣٢): القاموس صار فيه أسطر تعليق كاملة (علامات مسارَي F وS)، فتُحذف قبل قراءته JSON.
  const catalog = JSON.parse(readFileSync(new URL(language==="en"?"../src/i18n/en.ts":"../src/i18n/ar.ts",import.meta.url),"utf8").split("export const "+language+" = ")[1].split(language==="en"?" satisfies":" as const;")[0].replace(/^[ \t]*\/\/.*$/gm,""));
  source=source.replace(/\bt\("([\w]+)"\)/g,(call,key)=>Object.hasOwn(catalog,key)?JSON.stringify(catalog[key]):call);
  const first = /RELEASE_NOTES\s*=\s*\[\s*\{([\s\S]*?)\]\s*,?\s*\}/.exec(source)?.[1] || "";
  const title = /title:\s*"((?:[^"\\]|\\.)*)"/.exec(first)?.[1] || "";
  const items = [...(first.split(/items:\s*\[/)[1] || "").matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
  const clean = (text) => text.replace(/\\(.)/g, "$1");
  return title && items.length ? [clean(title), ...items.map((item) => `- ${clean(item)}`)].join("\n") : "";
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
  const fail = (text) => { console.error(`✗ ${text}`); process.exit(1); };
  const args = process.argv.slice(2), at = args.indexOf("--notes");
  const given = at >= 0 ? args.splice(at, 2)[1] : undefined;
  const debugAt = args.indexOf("--allow-debug"), allowDebug = debugAt >= 0;
  if (allowDebug) args.splice(debugAt, 1);
  const apk = args[0];
  if (!apk || args.length !== 1 || (at >= 0 && !given)) fail('الاستخدام: node scripts/app-update-manifest.mjs <ملف APK> [--notes "نص"] [--allow-debug]');
  if (!existsSync(apk)) fail(`الملف غير موجود: ${apk}`);
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  // إن وُجدت أدوات أندرويد: الملف نفسه يجب أن يحمل اسم الحزمة ورقم الإصدار المكتوبين في package.json.
  const tools = [process.env.ANDROID_HOME, join(homedir(), ".local/android-sdk")].map((sdk) => sdk && join(sdk, "build-tools")).find((dir) => dir && existsSync(dir));
  const aapt = tools && readdirSync(tools).sort().reverse().map((v) => join(tools, v, "aapt")).find((bin) => existsSync(bin));
  if (aapt) {
    const badge = spawnSync(aapt, ["dump", "badging", apk], { encoding: "utf8" }).stdout || "";
    const found = /package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/.exec(badge);
    if (!found) fail("تعذرت قراءة بيانات ملف التطبيق");
    if (found[1] !== PACKAGE_ID || Number(found[2]) !== pkg.nativeVersionCode || found[3] !== pkg.version)
      fail(`الملف (${found[1]} ${found[3]} / ${found[2]}) لا يطابق package.json (${PACKAGE_ID} ${pkg.version} / ${pkg.nativeVersionCode})`);
    if (/application-debuggable/.test(badge)) {
      if (!allowDebug) fail("هذا ملف تجربة (debug) ولا يُنشر للمستخدمين. لتجربة التحديث نفسه فقط أضف --allow-debug");
      console.warn("⚠ ملف تجربة (debug): لتجربة التحديث فقط، لا يُنشر للمستخدمين.");
    }
  } else console.warn("⚠ لا توجد أدوات أندرويد لفحص الملف؛ يُفترض أنه يطابق package.json.");
  const notes = given ?? latestNotes(readFileSync(join(root, "src/release-notes.ts"), "utf8"));
  if (!notes) fail('تعذرت قراءة ملاحظات الإصدار من src/release-notes.ts؛ اكتبها بـ --notes "نص"');
  let manifest;
  try { manifest = updateManifest(readFileSync(apk), pkg.version, pkg.nativeVersionCode, notes); } catch (error) { fail(error.message); }
  if (!given) manifest.notesEn=latestNotes(readFileSync(join(root,"src/release-notes.ts"),"utf8"),"en");
  const out = join(root, ".live-app");
  mkdirSync(out, { recursive: true });
  copyFileSync(apk, join(out, apkName(pkg.version)));
  writeFileSync(join(out, "latest.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log(JSON.stringify(manifest, null, 2));
  console.log(`\n✓ جاهز في .live-app/ — يُرفع مع الموقع عند: ALLOW_LIVE_DEPLOY=1 node scripts/deploy-live.mjs hosting (بموافقة أمجد)`);
}
