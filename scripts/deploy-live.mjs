// رفع إسطبلي إلى مشروع Firebase الحقيقي (تجربة حقيقية ببيانات تُمسح قبل الإطلاق).
// يحتاج موافقة أمجد في كل مرة:  ALLOW_LIVE_DEPLOY=1 node scripts/deploy-live.mjs [auth] [firestore] [functions] [hosting]
// الإعداد المحلي (خارج المستودع): .env.live للواجهة و functions/.env.<المشروع> للخادم (المنطقة).
// لا بريد مؤسس في الكود ولا في القواعد: المدير الأساسي لكل إسطبل هو منشئه (حقل primary في عضويته).
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { root, step } from "./env.mjs";
import { functionsRegion, liveConfig, parseEnv } from "./live-config.mjs";

if (process.env.ALLOW_LIVE_DEPLOY !== "1") {
  console.error("⛔ الرفع للمشروع الحقيقي يحتاج موافقة أمجد: ALLOW_LIVE_DEPLOY=1 node scripts/deploy-live.mjs");
  process.exit(1);
}
const envFile = join(root, ".env.live");
if (!existsSync(envFile)) { console.error("✗ لا يوجد .env.live (إعداد المشروع الحقيقي)"); process.exit(1); }
const env = Object.fromEntries(readFileSync(envFile, "utf8").split("\n").filter((l) => /^[A-Z0-9_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
const project = env.VITE_PROJECT_ID;
if (!project || project.startsWith("demo-")) { console.error("✗ .env.live ناقص (معرّف المشروع الحقيقي)"); process.exit(1); }
const only = process.argv.slice(2).length ? process.argv.slice(2) : ["auth", "firestore", "functions", "hosting"];
// بريد الدعم الظاهر في شاشة موافقة Google فقط (لا يمنح أي صلاحية): SUPPORT_EMAIL في .env.live،
// والاسم القديم VITE_FOUNDER_EMAIL مقبول للملفات المحلية السابقة. يلزم عند رفع إعداد الدخول (auth) فقط.
const supportEmail = (env.SUPPORT_EMAIL || env.VITE_FOUNDER_EMAIL || "").toLowerCase();
if (only.includes("auth") && !/^[^\s@']+@[^\s@']+\.[^\s@']+$/.test(supportEmail)) { console.error("✗ .env.live ناقص: SUPPORT_EMAIL (بريد الدعم لشاشة دخول Google)"); process.exit(1); }

// منطقة الوظائف من إعداد الخادم المحلي (functions/.env.<المشروع>) أو إعداد الواجهة: الاستضافة توجّه مساري
// معاينة الرابط (/s/** و /og/**) لوظيفة stablePreview في منطقتها، قبل القاعدة العامة (scripts/live-config.mjs).
const functionsEnvFile = join(root, "functions", `.env.${project}`);
let region;
try { region = functionsRegion(existsSync(functionsEnvFile) ? parseEnv(readFileSync(functionsEnvFile, "utf8")) : {}, env); }
catch (error) { console.error(`✗ ${error.message}`); process.exit(1); }

// القواعد المرفوعة هي قواعد المستودع كما هي (لا استبدال لأي بريد).
mkdirSync(join(root, ".live"), { recursive: true });
writeFileSync(join(root, "firebase.live.json"), JSON.stringify(liveConfig({ project, region, supportEmail }), null, 2) + "\n");

if (only.includes("functions")) step("بناء وظائف الخادم", "npm", ["run", "build", "-w", "functions"]);
if (only.includes("hosting")) {
  step("فحص أنواع التطبيق", "tsc", ["--noEmit"]);
  step("بناء التطبيق للمشروع الحقيقي", "vite", ["build", "--mode", "live", "--outDir", ".live/dist", "--emptyOutDir"]);
}
// ربط تطبيق أندرويد (النسخة live) بالموقع ليفتح بملء الشاشة: بصمة مفتاح التوقيع من .env.live (ANDROID_SHA256).
if (only.includes("hosting") && env.ANDROID_SHA256) {
  mkdirSync(join(root, ".live/dist/.well-known"), { recursive: true });
  writeFileSync(join(root, ".live/dist/.well-known/assetlinks.json"), JSON.stringify([{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: "com.stablesplatform.app", sha256_cert_fingerprints: [env.ANDROID_SHA256] },
  }], null, 2) + "\n");
}
// نسخة أندرويد التجريبية (live): إن كانت مبنية على السيرفر تُرفع مع الموقع ليحمّلها أمجد مباشرة من /istabli.apk.
const liveApk = join(root, "android/app/build/outputs/apk/live/debug/app-live-debug.apk");
if (only.includes("hosting") && existsSync(liveApk)) { copyFileSync(liveApk, join(root, ".live/dist/istabli.apk")); console.log("✓ نسخة أندرويد مرفقة: /istabli.apk"); }
// تطبيق أندرويد المستقل: ملف التحديث ووصفه (‎.live-app/ من scripts/app-update-manifest.mjs) يُرفعان تحت /app/،
// ومن /app/latest.json يتحقق التطبيق من التحديث. الملف المذكور في الوصف يجب أن يكون موجوداً وإلا يتوقف الرفع.
const appUpdate = join(root, ".live-app");
if (only.includes("hosting") && existsSync(join(appUpdate, "latest.json"))) {
  const latest = JSON.parse(readFileSync(join(appUpdate, "latest.json"), "utf8"));
  const file = String(latest.url || "").split("/").pop();
  if (!file || !existsSync(join(appUpdate, file))) { console.error(`✗ ‎.live-app/latest.json يشير إلى ملف غير موجود: ${file}`); process.exit(1); }
  mkdirSync(join(root, ".live/dist/app"), { recursive: true });
  for (const name of readdirSync(appUpdate).filter((n) => n === "latest.json" || /^istabli-\d+\.\d+\.\d+\.apk$/.test(n))) copyFileSync(join(appUpdate, name), join(root, ".live/dist/app", name));
  // رابط التحميل المباشر الثابت /istabli.apk يشير لآخر نسخة من التطبيق المستقل (بدل الغلاف القديم).
  copyFileSync(join(appUpdate, file), join(root, ".live/dist/istabli.apk"));
  console.log(`✓ تحديث تطبيق أندرويد مرفق: /app/latest.json (${latest.versionName})`);
}
step(`الرفع إلى ${project}: ${only.join("، ")}`, "firebase", ["deploy", "--project", project, "--config", "firebase.live.json", "--only", only.join(","), "--non-interactive", "--force"]);
console.log(`\n✓ تم. التطبيق: https://${project}.web.app`);
