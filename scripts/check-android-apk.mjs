// فحص الـAPK بعد البناء (GitHub): معرّف الحزمة، والمشروع اللي تتصل به الواجهة، وفحص الواجهة (WebView debugging).
//   node scripts/check-android-apk.mjs <ملف.apk> <live|qa> <debug: 0|1>
// الحي (release): معرّف com.stablesplatform.app، مشروع istabli، وفحص الواجهة مطفي.
// التجربة: معرّف com.stablesplatform.app.qa، مشروع istabli-qa، وفحص الواجهة مفعّل. أي خلاف = يفشل البناء.
import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { appEnv } from "./app-env.mjs";

const [apk, name, debug] = process.argv.slice(2);
const fail = (t) => { console.error(`✗ ${t}`); process.exit(1); };
if (!apk || !existsSync(apk) || !["0", "1"].includes(debug)) fail("الاستخدام: node scripts/check-android-apk.mjs <apk> <live|qa> <0|1>");
const target = appEnv(name);
// قراءة ملف من داخل الـAPK. أي فشل في القراءة (unzip ناقص، أو الملف مو موجود) = يفشل الفحص، ما يعدّي بصمت.
const unzip = (entry) => {
  const result = spawnSync("unzip", ["-p", apk, entry], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (result.error || result.status !== 0 || !result.stdout) fail(`ما قدرت أقرأ ${entry} من الـAPK`);
  return result.stdout;
};

const config = JSON.parse(unzip("assets/capacitor.config.json"));
if (typeof config.android?.webContentsDebuggingEnabled !== "boolean") fail("capacitor.config.json ما فيه webContentsDebuggingEnabled صريح");
const webDebug = config.android.webContentsDebuggingEnabled;
if (webDebug !== (debug === "1")) fail(`فحص الواجهة (webContentsDebuggingEnabled) = ${webDebug}، والمتوقع ${debug === "1"}`);

const bundle = unzip("assets/public/assets/*.js");
// إعداد Firebase المبني في الواجهة (authDomain من ‎.env.<البيئة>) يبيّن المشروع اللي تتصل به.
if (!bundle.includes(`"${target.project}.firebaseapp.com"`)) fail(`الواجهة ما تشير للمشروع ${target.project}`);
if (target.name === "live" && bundle.includes('"istabli-qa.firebaseapp.com"')) fail("واجهة الحي فيها إعداد مشروع التجربة");
if (target.name === "qa" && bundle.includes('"https://istabli.web.app/app/latest.json"') && !bundle.includes('"https://istabli-qa.web.app/app/latest.json"')) fail("نسخة التجربة تطلب التحديث من الحي");

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
const tools = sdk && existsSync(join(sdk, "build-tools")) ? readdirSync(join(sdk, "build-tools")).sort().reverse().map((v) => join(sdk, "build-tools", v, "aapt2")).find(existsSync) : null;
if (!tools) fail("ما لقيت aapt2 لقراءة معرّف الحزمة");
const badging = spawnSync(tools, ["dump", "badging", apk], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).stdout || "";
const pkg = (badging.match(/package: name='([^']+)'/) || [])[1];
if (pkg !== target.appId) fail(`معرّف الحزمة ${pkg}، والمتوقع ${target.appId}`);
console.log(`✓ ${pkg}: المشروع ${target.project}، فحص الواجهة ${webDebug ? "مفعّل" : "مطفي"}`);
