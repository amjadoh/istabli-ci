import { checkLoginBuild } from "./check-login-build.mjs";
// رفع إسطبلي إلى مشروع Firebase حقيقي: الحي (scripts/deploy-live.mjs) أو التجربة (scripts/deploy-qa.mjs). الخطوات نفسها
// للبيئتين، والفرق اسم البيئة بس: ملف الإعداد ‎.env.<البيئة>، ومجلد البناء، وملف إعداد Firebase، ومعرّف تطبيق أندرويد.
// الإعداد المحلي (خارج المستودع): ‎.env.<البيئة> للواجهة و functions/.env.<المشروع> للخادم (المنطقة).
// لا بريد مؤسس في الكود ولا في القواعد: المدير الأساسي لكل إسطبل هو منشئه (حقل primary في عضويته).
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { root, step } from "./env.mjs";
import { deploySettings } from "./deploy-settings.mjs";
import { liveConfig } from "./live-config.mjs";
import { appEnv } from "./app-env.mjs";

// الحي يبقى بأسمائه القديمة بالضبط (‎.live و firebase.live.json و ‎.live-app).
const PATHS = {
  live: { out: ".live", config: "firebase.live.json", appUpdate: ".live-app" },
  qa: { out: ".qa-deploy", config: "firebase.qa-deploy.json", appUpdate: ".qa-app" },
};

export function deployEnv(name, parts) {
  const { appId } = appEnv(name), paths = PATHS[name], file = `.env.${name}`;
  let env, project, region;
  try { ({ env, project, region } = deploySettings(root, name)); }
  catch (error) { console.error(error.message); process.exit(1); }
  const only = parts.length ? parts : ["auth", "firestore", "functions", "hosting"];
  // بريد الدعم الظاهر في شاشة موافقة Google فقط (لا يمنح أي صلاحية): SUPPORT_EMAIL في ملف الإعداد،
  // والاسم القديم VITE_FOUNDER_EMAIL مقبول للملفات المحلية السابقة. يلزم عند رفع إعداد الدخول (auth) فقط.
  const supportEmail = (env.SUPPORT_EMAIL || env.VITE_FOUNDER_EMAIL || "").toLowerCase();
  if (only.includes("auth") && !/^[^\s@']+@[^\s@']+\.[^\s@']+$/.test(supportEmail)) { console.error(`✗ ${file} ناقص: SUPPORT_EMAIL (بريد الدعم لشاشة دخول Google)`); process.exit(1); }

  // القواعد المرفوعة هي قواعد المستودع كما هي (لا استبدال لأي بريد).
  const out = join(root, paths.out), dist = join(out, "dist");
  mkdirSync(out, { recursive: true });
  const config = liveConfig({ project, region, supportEmail });
  config.hosting.public = `${paths.out}/dist`;
  writeFileSync(join(root, paths.config), JSON.stringify(config, null, 2) + "\n");

  if (only.includes("functions")) step("بناء وظائف الخادم", "npm", ["run", "build", "-w", "functions"]);
  if (only.includes("hosting")) {
    step("فحص أنواع التطبيق", "tsc", ["--noEmit"]);
    step(`بناء التطبيق للمشروع ${project}`, "vite", ["build", "--mode", name, "--outDir", `${paths.out}/dist`, "--emptyOutDir"]);
    checkLoginBuild(dist);
    // الحزمة المبنية لازم تشير لمشروع البيئة (authDomain في إعداد Firebase المبني)، وإلا يتوقف الرفع.
    const bundle = readdirSync(join(dist, "assets")).filter((f) => f.endsWith(".js")).map((f) => readFileSync(join(dist, "assets", f), "utf8")).join("\n");
    if (!bundle.includes(`"${project}.firebaseapp.com"`)) { console.error(`✗ الحزمة المبنية ما تشير للمشروع ${project}`); process.exit(1); }
  }
  // ربط تطبيق أندرويد بالموقع ليفتح بملء الشاشة: بصمة مفتاح التوقيع من ملف الإعداد (ANDROID_SHA256).
  if (only.includes("hosting") && env.ANDROID_SHA256) {
    mkdirSync(join(dist, ".well-known"), { recursive: true });
    writeFileSync(join(dist, ".well-known/assetlinks.json"), JSON.stringify([{
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: appId, sha256_cert_fingerprints: [env.ANDROID_SHA256] },
    }], null, 2) + "\n");
  }
  // نسخة أندرويد التجريبية القديمة (الغلاف، live بس): إن كانت مبنية على السيرفر تُرفع مع الموقع على /istabli.apk.
  const liveApk = join(root, "android/app/build/outputs/apk/live/debug/app-live-debug.apk");
  if (name === "live" && only.includes("hosting") && existsSync(liveApk)) { copyFileSync(liveApk, join(dist, "istabli.apk")); console.log("✓ نسخة أندرويد مرفقة: /istabli.apk"); }
  // تطبيق أندرويد المستقل: ملف التحديث ووصفه (من scripts/app-update-manifest.mjs) يُرفعان تحت /app/،
  // ومن /app/latest.json يتحقق التطبيق من التحديث. الملف المذكور في الوصف يجب أن يكون موجوداً وإلا يتوقف الرفع.
  const appUpdate = join(root, paths.appUpdate);
  if (only.includes("hosting") && existsSync(join(appUpdate, "latest.json"))) {
    const latest = JSON.parse(readFileSync(join(appUpdate, "latest.json"), "utf8"));
    const apk = String(latest.url || "").split("/").pop();
    if (!apk || !existsSync(join(appUpdate, apk))) { console.error(`✗ ${paths.appUpdate}/latest.json يشير إلى ملف غير موجود: ${apk}`); process.exit(1); }
    mkdirSync(join(dist, "app"), { recursive: true });
    for (const n of readdirSync(appUpdate).filter((n) => n === "latest.json" || /^istabli-\d+\.\d+\.\d+\.apk$/.test(n))) copyFileSync(join(appUpdate, n), join(dist, "app", n));
    // رابط التحميل المباشر الثابت /istabli.apk يشير لآخر نسخة من التطبيق المستقل.
    copyFileSync(join(appUpdate, apk), join(dist, "istabli.apk"));
    console.log(`✓ تحديث تطبيق أندرويد مرفق: /app/latest.json (${latest.versionName})`);
  }
  step(`الرفع إلى ${project}: ${only.join("، ")}`, "firebase", ["deploy", "--project", project, "--config", paths.config, "--only", only.join(","), "--non-interactive", "--force"]);
  console.log(`\n✓ تم. التطبيق: https://${project}.web.app`);
}
