import { checkLoginBuild } from "./check-login-build.mjs";
// كل فحوص المشروع بأمر واحد (npm test). تعمل الفحوص على المحاكي فقط.
import { spawn } from "node:child_process";
import { join } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { files, root, step, toolEnv } from "./env.mjs";

// npm test -- --ui : فحوص الواجهة فقط (أسرع أثناء العمل).
const uiOnly = process.argv.includes("--ui");
const seedRoot = uiOnly ? "" : mkdtempSync(join(tmpdir(), "istabli-test-"));
const seedExport = join(seedRoot, "seed");
// إسطبلي: البذرة وتفاعل المستخدم متتابعان. وحده فحص السباقات يحتاج عمالًا متوازيين.
const serialFunctions = process.platform === "win32" ? ["--inspect-functions", "24695"] : [];
if (seedRoot) process.on("exit", () => rmSync(seedRoot, { recursive: true, force: true }));
if (!uiOnly) {
step("فحص أنواع التطبيق", "tsc", ["--noEmit"]);
step("بناء وظائف الخادم", "npm", ["run", "build", "-w", "functions"]);
step("رسالة الإدارة داخل التطبيق (معالج الخادم الحقيقي)", "node", ["scripts/management-message-check.cjs"]);
step("اختبارات المنطق", "tsx", ["--test", "--test-concurrency=1", ...files("tests", ".test.ts")], {env:{REQUIRE_HELP_SHOTS:"1"}});
step("اختبارات سكربتات تجربة الجوال", "node", ["--test", ...files("scripts/trial/phone", ".test.cjs")]);
step("بناء التطبيق (وضع المحاكي)", "vite", ["build", "--configLoader", "runner", "--mode", "emulator", "--outDir", ".test-dist", "--emptyOutDir"]);
checkLoginBuild(join(root, ".test-dist"), true);
// إسطبلي: بناء ملفات الواجهة محليًا بإعدادات مصطنعة، حتى مع تشغيل علامة المحاكي خطأ.
for (const mode of ["live", "native"]) {
  const out = join(root, ".qa-results", "build-"+mode);
  step("فحص غياب الدخول التجريبي في بناء " + (mode === "live" ? "الموقع" : "واجهة أندرويد"), "vite",
    ["build", "--configLoader", "runner", "--mode", mode, "--outDir", out, "--emptyOutDir"],
    {env:{VITE_PROJECT_ID:"istabli",VITE_FIREBASE_API_KEY:"fixture",VITE_EMULATOR:"1"}});
  checkLoginBuild(out);
}
// يشمل عزل الإسطبلات: scripts/isolation-rules-check.cjs (القواعد) و scripts/isolation-server-check.cjs (وظائف الخادم الحقيقية).
step("قواعد قاعدة البيانات وعزل الإسطبلات على المحاكي", "firebase", [
  "emulators:exec", "--config", "firebase.qa.json", "--project", "demo-stables", "--only", "firestore",
  "node scripts/backend-check.cjs",
], { env: { QA_BACKEND_MODULES: root } });
// بيانات العرض تمر من وظائف الخادم الحقيقية: نتأكد أن كل أوامرها تُقبل على محاكي معزول (منافذ 24xxx).
// إسطبلي: ننشئ البذرة مرة واحدة ونستعيد نسخة نظيفة لكل فحص. على ويندوز يعيد المحاكي استخدام عامل واحد بين وظائف البذرة، ومنها رفع الصور.
// تبقى فحوص التزامن على محاكٍ جديد بوضع العمال المتوازي.
step("تجهيز بذرة العرض على محاكٍ مستقل", "firebase", [
  "emulators:exec", "--project", "demo-stables", "--only", "auth,firestore,functions", "--export-on-exit", seedExport,
  ...serialFunctions, "tsx scripts/seed.ts",
], { env: { EMULATOR_CONFIG: "../firebase.json" } });
step("الحجز المتزامن، ومقارنة الخادم بالمنطق في ٢٠٠ عملية، وعزل الإسطبلات عبر الدخول الحقيقي", "firebase", [
  "emulators:exec", "--project", "demo-stables", "--only", "auth,firestore,functions",
  "--import", seedExport, "tsx scripts/e2e-scenarios.ts --ops=200 --rounds=4",
], { env: { EMULATOR_CONFIG: "../firebase.json" } });
}

// خادم واجهة الاختبار (بيانات مصطنعة داخل المتصفح، بلا اتصال بأي قاعدة).
const QA_PORT = 24174;
const base = `http://127.0.0.1:${QA_PORT}`;
const vite = spawn(process.execPath, [join(root, "node_modules/vite/bin/vite.js"), "--configLoader", "runner", "--config", "vite.qa.config.ts", "--port", String(QA_PORT), "--strictPort"], { cwd: root, env: toolEnv(), stdio: "ignore" });
process.on("exit", () => vite.kill());
let ready = false;
for (let i = 0; i < 150 && !ready; i++) {
  try { ready = (await fetch(`${base}/tests/ui/app.html`)).ok; } catch {}
  if (!ready) await new Promise((r) => setTimeout(r, 200));
}
if (!ready) { console.error("✗ خادم واجهة الاختبار لم يعمل"); process.exit(1); }
// إسطبلي: تسخين الخادم بفتح الصفحة مرة بمهلة واسعة، حتى لا يفشل أول فحص بسبب تحويل الملفات أول مرة.
step("تسخين خادم واجهة الاختبار", "node", ["scripts/ui-warmup.cjs"], { env: { QA_BASE_URL: base } });
for (const check of ["ui-check", "startup-check", "auth-continuity-check", "language-check", "tour-check", "help-check", "follow-up-check",
  "feed-batches-check", "purchase-correction-check", "services-ui-check", "round9-phone-check", "receipt-check", "feedback-check", "feedback-status-check",
  // إسطبلي (المرحلة ٣): شاشات ما قبل الدخول (الترحيب، الدليل، صفحة الإسطبل، الدعوة، المشرف، الشعار).
  "layers-ui-check",
  // إسطبلي (مراجعة أمجد للفاتح، ١ ديسمبر): عدادات «يحتاج إجراء اليوم» بلا خط ملوّن، والاسم يلتف داخل الخانة (٣٢٠ و٣٩٠، باللغتين والمظهرين).
  "action-chips-check",
  // إسطبلي: نسخة المتصفح العريضة (حاسب): الشريط الجانبي، شبكات الشاشات، الصفحة الرئيسية للحاسب، وبقاء الجوال وتطبيق أندرويد كما هما.
  "wide-web-check",
  // إسطبلي: شاشة الدخول الواحدة (البريد وكلمة المرور، إنشاء حساب وتأكيد البريد، نسيت كلمة المرور، Google).
  "sign-in-ui-check",
  // بطاقة «تحديث التطبيق» لتطبيق أندرويد المستقل (جهة أصلية مصطنعة).
  "update-ui-check",
  // تجربة الشاشات على الجوال: الخروج قبل البدء من أي حالة (البوابة، شاشة الفتح، قائمة أو نافذة مفتوحة، الجولة).
  "trial/phone/session-check"]) {
  step(`واجهة: ${check}`, "node", [`scripts/${check}.cjs`], { env: { QA_BASE_URL: base, QA_OUTPUT: join(root, ".qa-results") } });
}
vite.kill();
// التطبيق الحقيقي (نسخة .test-dist المبنية أعلاه) على محاكي حقيقي معزول (منافذ 247xx) ببيانات العرض:
// الحسابات الأربعة، كل الصفحات، الحجز وتغيير الموعد والإلغاء، الطلبات، رسالة الإدارة، البلاغات، دفعة الزائر.
if (!uiOnly)
  step("التطبيق الحقيقي على المحاكي بالحسابات الأربعة (ui-e2e)", "firebase", [
    "emulators:exec", "--config", "firebase.ui.json", "--project", "demo-stables", "--only", "auth,firestore,functions",
    // إسطبلي: ثم الدخول بالبريد وكلمة المرور على المحاكي نفسه (إنشاء حساب، تأكيد البريد، رفض غير المؤكَّد، زوايا الاستيلاء).
    ...serialFunctions, "--import", seedExport, "node scripts/ui-e2e.mjs && node scripts/email-password-e2e.mjs",
  ], { env: { EMULATOR_CONFIG: "../firebase.ui.json" } });
console.log("\n✓ نجحت كل الفحوص");
process.exit(0);
