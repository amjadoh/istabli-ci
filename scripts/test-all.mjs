import { checkLoginBuild } from "./check-login-build.mjs";
// كل فحوص المشروع بأمر واحد (npm test). تعمل الفحوص على المحاكي فقط.
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { files, root, toolEnv } from "./env.mjs";
import { seedCache } from "./seed-cache.mjs";

// npm test            : كل الفحوص بالترتيب.
// npm test -- --ui    : فحوص الواجهة فقط (أسرع أثناء العمل).
// npm test -- --part=logic|server|ui|app : جزء واحد؛ GitHub يشغّل الأجزاء الأربعة متوازية (ci.yml).
// npm test -- --part=ui --only=ui-check,receipt-check : فحوص واجهة محددة بعد تعديل يخصها (أمجد ٢٤ ديسمبر: نختبر ما له علاقة بالتعديل).
// npm test -- --part=app --only=send-loss-e2e : فحص واحد من فحوص التطبيق الحقيقي (scripts/app-e2e.mjs).
// فحص يفشل لا يوقف ما بعده: تُجمع الإخفاقات كلها في آخر التشغيل، فتُصلح دفعة واحدة (أمجد ٢٢ ديسمبر).
const PARTS = ["logic", "server", "ui", "app"];
const asked = process.argv.includes("--ui") ? "ui" : process.argv.find((x) => x.startsWith("--part="))?.slice(7);
if (asked && !PARTS.includes(asked)) { console.error(`✗ جزء غير معروف: ${asked}`); process.exit(1); }
const only = process.argv.find((x) => x.startsWith("--only="))?.slice(7).split(",");
const on = (...parts) => !asked || parts.includes(asked);
const failed = [];
/** فحص واحد. يعيد هل نجح. `needs`: خطوة تجهيز فشلت قبله، فلا معنى لتشغيله. */
function check(title, command, args, { env, minutes = 20, needs = true } = {}) {
  const windows = process.platform === "win32";
  // اللابتوب أبطأ (أولوية منخفضة ومتصفح بلا شاشة): ثلاثة أضعاف المهلة. وtsx يُشغَّل بـnode مباشرة لأن قائمة ملفات الاختبار أطول من حد طرفية ويندوز.
  if (windows) minutes *= 3;
  if (windows && command === "tsx") { command = "node"; args = [join(root, "node_modules/tsx/dist/cli.mjs"), ...args]; }
  if (!needs) { failed.push(`${title} (ما اشتغل: فشل تجهيزه)`); return false; }
  console.log(`\n━━ ${title}`);
  const from = Date.now();
  // ويندوز (لابتوب الاختبار): أدوات npm ملفات ‎.cmd لا تعمل إلا عبر الطرفية، فتُقتبس الوسائط التي فيها مسافات.
  const win = windows && command !== "node", quote = (a) => /[\s&|<>^]/.test(a) ? `"${a}"` : a;
  const run = spawnSync(win ? `${command}.cmd` : command === "node" ? process.execPath : command, win ? args.map(quote) : args,
    { cwd: root, shell: win, stdio: "inherit", env: toolEnv(env), timeout: minutes * 60_000, killSignal: "SIGKILL" });
  const took = Math.round((Date.now() - from) / 1000), ok = run.status === 0;
  if (ok) console.log(`✓ ${title} (${took} ث)`);
  else {
    const why = run.error?.code === "ETIMEDOUT" ? `تجاوز ${minutes} دقيقة` : `${took} ث`;
    failed.push(`${title} (${why})`);
    console.error(`\n✗ فشل: ${title} (${why})`);
  }
  return ok;
}
const seed = on("server", "app") ? seedCache() : { path: "", ready: false };
const seedExport = seed.path;
// إسطبلي: البذرة وتفاعل المستخدم متتابعان. وحده فحص السباقات يحتاج عمالًا متوازيين.
const serialFunctions = process.platform === "win32" ? ["--inspect-functions", "24695"] : [];
if (on("logic")) check("فحص أنواع التطبيق", "tsc", ["--noEmit"]);
const built = on("logic", "server", "app") && check("بناء وظائف الخادم", "npm", ["run", "build", "-w", "functions"]);
if (on("logic")) {
  check("رسالة الإدارة داخل التطبيق (معالج الخادم الحقيقي)", "node", ["scripts/management-message-check.cjs"], { needs: built });
  check("اختبارات المنطق", "tsx", ["--test", "--test-concurrency=1", ...files("tests", ".test.ts")], { env: { REQUIRE_HELP_SHOTS: "1" }, minutes: 40 });
  check("اختبارات سكربتات تجربة الجوال", "node", ["--test", ...files("scripts/trial/phone", ".test.cjs")]);
}
/** فحص حزمة مبنية داخل هذه العملية (كان يرمي فيوقف كل شيء). */
const bundle = (title, fn) => { try { fn(); } catch (e) { failed.push(title); console.error(`\n✗ فشل: ${title}: ${e.message}`); } };
const appBuilt = on("logic", "app") && check("بناء التطبيق (وضع المحاكي)", "vite", ["build", "--configLoader", "runner", "--mode", "emulator", "--outDir", ".test-dist", "--emptyOutDir"]);
if (on("logic")) {
  if (appBuilt) bundle("دخول تجريبي في بناء المحاكي", () => checkLoginBuild(join(root, ".test-dist"), true));
  // إسطبلي: بناء ملفات الواجهة محليًا بإعدادات مصطنعة، حتى مع تشغيل علامة المحاكي خطأ.
  for (const mode of ["live", "native"]) {
    const out = join(root, ".qa-results", "build-" + mode), title = "فحص غياب الدخول التجريبي في بناء " + (mode === "live" ? "الموقع" : "واجهة أندرويد");
    if (check(title, "vite", ["build", "--configLoader", "runner", "--mode", mode, "--outDir", out, "--emptyOutDir"],
      { env: { VITE_PROJECT_ID: "istabli", VITE_FIREBASE_API_KEY: "fixture", VITE_EMULATOR: "1" } })) bundle(title, () => checkLoginBuild(out));
  }
}
// يشمل عزل الإسطبلات: scripts/isolation-rules-check.cjs (القواعد) و scripts/isolation-server-check.cjs (وظائف الخادم الحقيقية).
if (on("server")) check("قواعد قاعدة البيانات وعزل الإسطبلات على المحاكي", "firebase", [
  "emulators:exec", "--config", "firebase.qa.json", "--project", "demo-stables", "--only", "firestore",
  "node scripts/backend-check.cjs",
], { env: { QA_BACKEND_MODULES: root }, needs: built, minutes: 40 });
// بيانات العرض تمر من وظائف الخادم الحقيقية: نتأكد أن كل أوامرها تُقبل على محاكي معزول (منافذ 24xxx).
// إسطبلي: ننشئ البذرة مرة واحدة ونستعيد نسخة نظيفة لكل فحص. على ويندوز يعيد المحاكي استخدام عامل واحد بين وظائف البذرة، ومنها رفع الصور.
// تبقى فحوص التزامن على محاكٍ جديد بوضع العمال المتوازي.
if (seed.ready) console.log("\n✓ بذرة العرض جاهزة من تشغيل سابق اليوم، ولم يتغير شيء مما يصنعها");
const seeded = on("server", "app") && (seed.ready || check("تجهيز بذرة العرض على محاكٍ مستقل", "firebase", [
  "emulators:exec", "--project", "demo-stables", "--only", "auth,firestore,functions", "--export-on-exit", seedExport,
  ...serialFunctions, "tsx scripts/seed.ts",
], { env: { EMULATOR_CONFIG: "../firebase.json" }, needs: built }));
if (seeded && !seed.ready) seed.keep();
if (on("server")) check("الحجز المتزامن، ومقارنة الخادم بالمنطق في ٢٠٠ عملية، وعزل الإسطبلات عبر الدخول الحقيقي", "firebase", [
  "emulators:exec", "--project", "demo-stables", "--only", "auth,firestore,functions",
  "--import", seedExport, "tsx scripts/e2e-scenarios.ts --ops=200 --rounds=4",
], { env: { EMULATOR_CONFIG: "../firebase.json" }, needs: seeded });

if (on("ui")) {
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
if (!ready) { failed.push("خادم واجهة الاختبار"); console.error("✗ خادم واجهة الاختبار لم يعمل"); }
// إسطبلي: تسخين الخادم بفتح الصفحة مرة بمهلة واسعة، حتى لا يفشل أول فحص بسبب تحويل الملفات أول مرة.
check("تسخين خادم واجهة الاختبار", "node", ["scripts/ui-warmup.cjs"], { env: { QA_BASE_URL: base }, needs: ready });
const uiChecks = ["ui-check", "startup-check", "auth-continuity-check", "language-check", "tour-check", "help-check", "follow-up-check",
  "feed-batches-check", "purchase-correction-check", "services-ui-check", "round9-phone-check","sizes-check", "receipt-check", "feedback-check", "feedback-status-check",
  // إسطبلي (المرحلة ٣): شاشات ما قبل الدخول (الترحيب، الدليل، صفحة الإسطبل، الدعوة، المشرف، الشعار).
  "layers-ui-check",
  // إسطبلي (D-130): «التحكم بالأعضاء»، واختفاء كل زر توقف مفتاحه والجهاز مفتوح.
  "member-controls-check",
  // إسطبلي (مراجعة أمجد للفاتح، ١ ديسمبر): عدادات «يحتاج إجراء اليوم» بلا خط ملوّن، والاسم يلتف داخل الخانة (٣٢٠ و٣٩٠، باللغتين والمظهرين).
  "action-chips-check",
  // إسطبلي: نسخة المتصفح العريضة (حاسب): الشريط الجانبي، شبكات الشاشات، الصفحة الرئيسية للحاسب، وبقاء الجوال وتطبيق أندرويد كما هما.
  "wide-web-check",
  // إسطبلي: شاشة الدخول الواحدة (البريد وكلمة المرور، إنشاء حساب وتأكيد البريد، نسيت كلمة المرور، Google).
  "sign-in-ui-check",
  // بطاقة «تحديث التطبيق» لتطبيق أندرويد المستقل (جهة أصلية مصطنعة).
  "update-ui-check",
  // تجربة الشاشات على الجوال: الخروج قبل البدء من أي حالة (البوابة، شاشة الفتح، قائمة أو نافذة مفتوحة، الجولة).
  "trial/phone/session-check"];
for (const name of only || []) if (!uiChecks.includes(name)) failed.push(`فحص غير معروف: ${name}`);
for (const name of uiChecks.filter((x) => !only || only.includes(x))) {
  check(`واجهة: ${name}`, "node", [`scripts/${name}.cjs`], { env: { QA_BASE_URL: base, QA_OUTPUT: join(root, ".qa-results") }, needs: ready, minutes: 10 });
}
vite.kill();
}
// التطبيق الحقيقي (نسخة .test-dist المبنية أعلاه) على محاكي حقيقي معزول (منافذ 247xx) ببيانات العرض:
// الحسابات الأربعة، كل الصفحات، الحجز وتغيير الموعد والإلغاء، الطلبات، رسالة الإدارة، البلاغات، دفعة الزائر.
// ثم انقطاع رد الخادم (send-loss-e2e، T-157): لا مبلغ يُكتب مرتين، ولا «تم» والمكتوب غيره.
if (on("app"))
  check("التطبيق الحقيقي على المحاكي بالحسابات الأربعة (ui-e2e) وانقطاع رد الخادم (send-loss-e2e)", "firebase", [
    "emulators:exec", "--config", "firebase.ui.json", "--project", "demo-stables", "--only", "auth,firestore,functions",
    // إسطبلي: ثم الدخول بالبريد وكلمة المرور على المحاكي نفسه (إنشاء حساب، تأكيد البريد، رفض غير المؤكَّد، زوايا الاستيلاء)، ولو فشل الأول.
    ...serialFunctions, "--import", seedExport, "node scripts/app-e2e.mjs" + (only ? " " + only.join(",") : ""),
  ], { env: { EMULATOR_CONFIG: "../firebase.ui.json" }, needs: seeded && appBuilt, minutes: 45 });
if (failed.length) {
  console.error(`\n✗ فشل ${failed.length} من الفحوص${asked ? ` (جزء ${asked})` : ""}:\n` + failed.map((x) => "  ✗ " + x).join("\n"));
  process.exit(1);
}
console.log(`\n✓ نجحت كل الفحوص${asked ? ` (جزء ${asked})` : ""}`);
process.exit(0);
