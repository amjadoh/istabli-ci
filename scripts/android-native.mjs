import { checkStoreReady } from "./store-ready.mjs";
import { androidTarget } from "./android-target.mjs";
import { checkLoginBuild } from "./check-login-build.mjs";
// يبني تطبيق أندرويد المستقل لإسطبلي (Capacitor): التطبيق كله داخل الحزمة، بدخول Google أصلي وتحديث من الإعدادات.
// البناء على السيرفر مقفول افتراضياً لحماية الذاكرة؛ يُشغَّل فقط بموافقة أمجد الصريحة:
//   ALLOW_LOCAL_BUILD=1 node scripts/android-native.mjs [debug|release|play]
// الخطوات: فحص الأنواع ← بناء الواجهة بالوضع native (‎.native/dist، بإعداد ‎.env.live) ← cap sync ← Gradle.
// release: مفتاح التوقيع من ملف محلي خارج المستودع ~/work/.secrets/istabli/keystore.env (أسطر KEY=VALUE لـ
// ISTABLI_KEYSTORE و ISTABLI_KEYSTORE_PASSWORD و ISTABLI_KEY_ALIAS) أو من البيئة. بدونه يُوقَّع بمفتاح التجربة ولا يصلح للنشر.
// الغلاف الخفيف القديم (android/ و scripts/android-apk.mjs) مستقل عن هذا.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { spawnSync } from "node:child_process";
import { root } from "./env.mjs";
import { parseEnv } from "./live-config.mjs";
import { appEnv, updateManifestUrl } from "./app-env.mjs";

const fail = (text) => { console.error(text); process.exit(1); };
const type = process.argv[2] || "debug";
let target;
try { target = androidTarget(type, process.env.ALLOW_LOCAL_BUILD); }
catch (error) { fail(error.message); }
if (type === "play") checkStoreReady();
const android = join(root, "android-native");
// البيئة: الحي افتراضياً، أو التجربة بـ ISTABLI_ENV=qa (معرّف com.stablesplatform.app.qa واسم «إسطبلي تجربة»، تنثبت جنب الحي).
let appTarget;
try { appTarget = appEnv(); } catch (error) { fail(error.message); }
const envFile = `.env.${appTarget.name}`;
if (!existsSync(join(root, envFile))) fail(`لا يوجد ${envFile} (إعداد المشروع الحقيقي الذي يتصل به التطبيق)`);
const live = parseEnv(readFileSync(join(root, envFile), "utf8"));
if (live.VITE_PROJECT_ID !== appTarget.project) fail(`${envFile} لازم يشير للمشروع ${appTarget.project}`);

// أدوات البناء: Capacitor 8 يحتاج Java 21، وأداته (cap) تحتاج Node 22 أو أحدث.
// ويندوز (لابتوب البناء): java.exe وgradlew.bat وأدوات npm تُشغَّل بـnode مباشرة، والمسار يفصله «;» واسمه Path.
const windows = process.platform === "win32";
const jdk = [process.env.JAVA_HOME_21_X64, join(homedir(), ".local/jdks/jdk21")].find((p) => p && existsSync(join(p, windows ? "bin/java.exe" : "bin/java")));
if (!jdk) fail("لا يوجد Java 21 (‎~/.local/jdks/jdk21)");
const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, join(homedir(), ".local/android-sdk")].find((p) => p && existsSync(join(p, "platforms")));
if (!sdk) fail("لا توجد أدوات أندرويد (ANDROID_HOME)");
const major = (bin) => Number((spawnSync(bin, ["--version"], { encoding: "utf8" }).stdout || "").replace(/^v/, "").split(".")[0]) || 0;
const node = [process.execPath, join(homedir(), ".local/node22/node_modules/.bin/node")].find((bin) => existsSync(bin) && major(bin) >= 22);
if (!node) fail("أداة Capacitor تحتاج Node 22 أو أحدث");

const inherited = { ...process.env };
if (windows) for (const key of Object.keys(inherited)) if (key.toUpperCase() === "PATH") delete inherited[key];
const env = {
  ...inherited, ISTABLI_ENV: appTarget.name, VITE_ANDROID_DISTRIBUTION: target.distribution, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk, JAVA_HOME: jdk,
  PATH: [join(root, "node_modules/.bin"), join(jdk, "bin"), process.env.PATH].join(delimiter),
};
// موقع ملفات التحديث المقبول في الجهة الأصلية يطابق عنوان وصف التحديث في الواجهة (إن غُيّر في ‎.env.live).
if (live.VITE_UPDATE_MANIFEST_URL) env.ISTABLI_UPDATE_HOST = new URL(live.VITE_UPDATE_MANIFEST_URL).host;
// نسخة التجربة: التحديث من موقع istabli-qa بس، وفحص الواجهة من الكمبيوتر (WebView debugging) مفعّل عشان أدوات الاختبار.
if (appTarget.name === "qa") {
  try { env.ISTABLI_UPDATE_HOST = new URL(updateManifestUrl("qa", live.VITE_UPDATE_MANIFEST_URL)).host; } catch (error) { fail(error.message); }
  env.ISTABLI_WEBVIEW_DEBUG = "1";
}
if (type !== "debug") {
  const secrets = join(homedir(), "work/.secrets/istabli/keystore.env");
  // قيم التوقيع لا تُطبع أبداً.
  if (existsSync(secrets)) for (const [key, value] of Object.entries(parseEnv(readFileSync(secrets, "utf8")))) if (key.startsWith("ISTABLI_")) env[key] = value;
  const missing = ["ISTABLI_KEYSTORE", "ISTABLI_KEYSTORE_PASSWORD", "ISTABLI_KEY_ALIAS"].filter((key) => !env[key]);
  if (missing.length && type === "play") fail("يلزم مفتاح توقيع الإصدار لبناء حزمة المتجر");
  if (missing.length) console.warn(`⚠ لا يوجد مفتاح توقيع الإصدار (${missing.join("، ")}): يُوقَّع بمفتاح التجربة، ولا يصلح للنشر ولا لتحديث نسخة موقّعة بالمفتاح الحقيقي.`);
  else if (!existsSync(env.ISTABLI_KEYSTORE)) fail("ملف مفتاح التوقيع (ISTABLI_KEYSTORE) غير موجود");
}
if (!existsSync(join(android, "app/google-services.json")))
  console.warn("⚠ لا يوجد android-native/app/google-services.json: يُبنى التطبيق، لكن دخول Google داخله لن يعمل حتى يُضاف الملف (من إعدادات تطبيق أندرويد في مشروع Firebase).");

function run(title, command, args, cwd = root) {
  console.log(`\n━━ ${title}`);
  const result = windows
    ? spawnSync(command, args, { cwd, stdio: "inherit", env, shell: command.endsWith(".bat") })
    : spawnSync("nice", ["-n", "15", command, ...args], { cwd, stdio: "inherit", env });
  if (result.status !== 0) fail(`فشل: ${title}`);
}
const tool = (name, file, args) => (windows ? [node, [join(root, "node_modules", file), ...args]] : [name, args]);
run("فحص أنواع التطبيق", ...tool("tsc", "typescript/bin/tsc", ["--noEmit"]));
run("بناء الواجهة لتطبيق أندرويد (‎.native/dist)", ...tool("vite", "vite/bin/vite.js", ["build", "--mode", "native"]));
checkLoginBuild(join(root, ".native/dist"));
run("نسخ الواجهة والإضافات إلى مشروع أندرويد", node, [join(root, "node_modules/@capacitor/cli/bin/capacitor"), "sync", "android"]);
run(`Gradle: ${type}`, join(android, windows ? "gradlew.bat" : "gradlew"), [target.task, "--no-daemon", ...(process.env.GRADLE_OFFLINE === "1" ? ["--offline"] : [])], android);
const artifact = join(android, "app/build/outputs", target.file);
if (!existsSync(artifact)) fail(`لم يُنتج الملف المتوقع: ${artifact}`);
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
console.log(`\n✓ ${pkg.version} (${pkg.nativeVersionCode}) ${type}: ${artifact}`);
if (type === "release") console.log("  لتجهيز التحديث للرفع: node scripts/app-update-manifest.mjs " + artifact);
