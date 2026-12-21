// يبني تطبيق أندرويد لإسطبلي (APK للتجربة، موقّع بمفتاح التجربة المحلي) على السيرفر.
// البناء على السيرفر مقفول افتراضياً لحماية الذاكرة؛ يُشغَّل فقط بموافقة أمجد الصريحة:
//   ALLOW_LOCAL_BUILD=1 node scripts/android-apk.mjs [demo|live]     (live أول مرة يحتاج GRADLE_ONLINE=1 لتنزيل مكتبة)
// الناتج: android/app/build/outputs/apk/debug/app-debug.apk، ويُنسخ لعرض التجربة باسم istabli.apk
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { root } from "./env.mjs";

if (process.env.ALLOW_LOCAL_BUILD !== "1") {
  console.error("⛔ البناء على السيرفر يحتاج موافقة أمجد: ALLOW_LOCAL_BUILD=1 node scripts/android-apk.mjs");
  process.exit(1);
}
const android = join(root, "android");
const generated = join(android, "app/build/generated/istabli-assets");
mkdirSync(generated, { recursive: true });
const urlFile = join(root, ".demo/url.txt");
const url = process.env.ISTABLI_URL || (existsSync(urlFile) ? readFileSync(urlFile, "utf8").trim() : "");
writeFileSync(join(generated, "default-url.txt"), url + "\n");
console.log(`رابط البداية داخل التطبيق: ${url || "(لا يوجد؛ يسأل عنه التطبيق)"}`);

const dists = join(homedir(), ".gradle/wrapper/dists/gradle-8.11.1-bin");
const gradle = existsSync(dists)
  ? readdirSync(dists).map((d) => join(dists, d, "gradle-8.11.1/bin/gradle")).find((p) => existsSync(p))
  : null;
const command = existsSync(join(android, "gradlew")) ? join(android, "gradlew") : gradle;
if (!command) {
  console.error("✗ لا يوجد Gradle 8.11.1 على السيرفر");
  process.exit(1);
}
const sdk = [process.env.ANDROID_HOME, join(homedir(), ".local/android-sdk"), join(homedir(), "toolchains/android-sdk")]
  .find((p) => p && existsSync(join(p, "platforms")));
const jdk = join(homedir(), ".local/jdks/jdk17");
const env = { ...process.env, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk, JAVA_HOME: jdk, PATH: `${join(jdk, "bin")}:${process.env.PATH}` };
// النوع: demo (رابط العرض داخل التطبيق) أو live (الموقع الحقيقي الثابت عبر Chrome).
const flavor = process.argv[2] === "live" ? "live" : "demo";
const task = flavor === "live" ? "assembleLiveDebug" : "assembleDemoDebug";
const args = [task, "--no-daemon", ...(process.env.GRADLE_ONLINE === "1" ? [] : ["--offline"])];
console.log(`━━ ${command} ${args.join(" ")}`);
const build = spawnSync(command, args, { cwd: android, stdio: "inherit", env });
if (build.status !== 0) process.exit(build.status || 1);
const apk = join(android, `app/build/outputs/apk/${flavor}/debug/app-${flavor}-debug.apk`);
const demo = join(root, ".demo/release/dist");
if (flavor === "demo" && existsSync(demo)) {
  copyFileSync(apk, join(demo, "istabli.apk"));
  console.log("✓ التطبيق متاح في العرض: <رابط العرض>/istabli.apk");
}
console.log(`✓ ${apk}`);
