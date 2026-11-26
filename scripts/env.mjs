// تجهيز بيئة التشغيل: المحاكي يحتاج Java 21. نختارها من البيئة إن وُجدت دون تثبيت شيء.
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const PROJECT = "demo-stables";
// ملاحظة عن المنافذ: كلها تحت ٣٢٧٦٨ عمداً. المنافذ الأعلى يستخدمها النظام مؤقتاً للاتصالات الصادرة،
// فقد يجد المحاكي منفذه مشغولاً لحظة التشغيل (حدث ذلك فعلاً مع ٤٦٥٠٠).

export function toolEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  const candidates = [
    process.env.JAVA_HOME_21_X64,
    join(homedir(), ".local/jdks/jdk21"),
  ].filter((path) => path && existsSync(join(path, "bin/java")));
  if (candidates.length) {
    env.JAVA_HOME = candidates[0];
    env.PATH = `${join(candidates[0], "bin")}:${env.PATH}`;
  }
  env.PATH = `${join(root, "node_modules/.bin")}:${env.PATH}`;
  // مكتبات المتصفح الآلي على هذا السيرفر (إن وُجدت) لفحوص الواجهة.
  // QA_CHROME_LIBS: مكانها داخل صندوق المنفّذ في Amj Studio (/srv/agents-tools/chromelibs)، وإلا مجلد المستخدم.
  const browserLibs = process.env.QA_CHROME_LIBS || join(homedir(), ".local/chromelibs/usr/lib/x86_64-linux-gnu");
  if (existsSync(browserLibs)) {
    env.LD_LIBRARY_PATH = [browserLibs, env.LD_LIBRARY_PATH].filter(Boolean).join(":");
    env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = "1";
  }
  // أجهزة GitHub لا تحمل متصفح Playwright المثبت هنا، لكن فيها Chrome جاهز: تستخدمه فحوص الواجهة تلقائياً.
  if (!env.QA_CHROME) {
    let bundled = "";
    try { bundled = createRequire(import.meta.url)("playwright").chromium.executablePath(); } catch {}
    if (!bundled || !existsSync(bundled)) {
      const system = ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((p) => existsSync(p));
      if (system) env.QA_CHROME = system;
    }
  }
  // لا اتصال بأي مشروع حقيقي: معرّف demo- فقط، وبلا تحليلات ولا فحص تحديثات.
  env.FIREBASE_CLI_DISABLE_UPDATE_CHECK = "true";
  env.NO_UPDATE_NOTIFIER = "1";
  return env;
}

export function step(title, command, args, options = {}) {
  console.log(`\n━━ ${title}`);
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    env: toolEnv(options.env),
  });
  if (result.status !== 0) {
    console.error(`\n✗ فشل: ${title}`);
    process.exit(result.status || 1);
  }
}

/** ملفات مجلد بلاحقة محددة (بديل عن رموز النجمة كي يعمل على كل إصدارات Node). */
export function files(dir, suffix) {
  return readdirSync(join(root, dir))
    .filter((name) => name.endsWith(suffix))
    .sort()
    .map((name) => join(dir, name));
}
