// العرض التفاعلي على السيرفر: المحاكي + التطبيق عبر وسيط واحد، ببيانات مصطنعة تبقى بعد إعادة التشغيل.
//   node scripts/demo.mjs start    تشغيل العرض (يبني، يشغّل، ويجهّز البيانات أول مرة)
//   node scripts/demo.mjs reset    حذف بيانات العرض ليعاد تجهيزها عند التشغيل التالي
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import net from "node:net";
import { join } from "node:path";
import { PROJECT, root, step, toolEnv } from "./env.mjs";
import { startProxy } from "./serve.mjs";

// العرض يعمل من نسخة مستقلة (.demo/release) تُنسخ عند التشغيل: التطبيق المبني، وظائف الخادم، والقواعد.
// هكذا لا يتغير ما يراه أمجد أثناء العمل على الجولة التالية، إلا عند إعادة تشغيل العرض.
const RELEASE = join(root, ".demo/release");
const CONFIG = ".demo/release/firebase.json";
function prepareRelease() {
  rmSync(RELEASE, { recursive: true, force: true });
  mkdirSync(join(RELEASE, "functions"), { recursive: true });
  cpSync(join(root, "dist"), join(RELEASE, "dist"), { recursive: true });
  cpSync(join(root, "functions/lib"), join(RELEASE, "functions/lib"), { recursive: true });
  // functions/.env.demo-stables: حساب مشرف المنصة المصطنع للعرض (إسطبلي، المرحلة ٣).
  for (const file of ["functions/package.json", "functions/.env.demo-stables", "firestore.rules", "firestore.indexes.json"])
    cpSync(join(root, file), join(RELEASE, file));
  cpSync(join(root, "firebase.demo.json"), join(RELEASE, "firebase.json"));
  // تطبيق أندرويد للتجربة (إن بُني بـ scripts/android-apk.mjs) يُنزَّل من العرض: <رابط العرض>/istabli.apk
  const apk = join(root, "android/app/build/outputs/apk/demo/debug/app-demo-debug.apk");
  if (existsSync(apk)) cpSync(apk, join(RELEASE, "dist/istabli.apk"));
  // لقطات آخر تجربة شاملة (إن وُجدت محلياً في .demo/report): <رابط العرض>/report/index.html
  const report = join(root, ".demo/report");
  if (existsSync(report)) cpSync(report, join(RELEASE, "dist/report"), { recursive: true });
}
const PORT = Number(process.env.DEMO_PORT || 25000);
const DATA = join(root, ".demo/data");
const emulators = JSON.parse(readFileSync(join(root, "firebase.demo.json"), "utf8")).emulators;
const URL_FILE = join(root, ".demo/url.txt");
const PASSWORD_FILE = join(root, ".demo/password.txt");
const seedEnv = { EMULATOR_CONFIG: "../firebase.demo.json" };
const command = process.argv[2];
let stopping = false;

const listening = (port) =>
  new Promise((resolve) => {
    const socket = net.connect(port, "127.0.0.1");
    socket.once("connect", () => (socket.destroy(), resolve(true)));
    socket.once("error", () => resolve(false));
  });
async function waitFor(ports, seconds) {
  for (let i = 0; i < seconds * 2; i++) {
    if ((await Promise.all(ports.map(listening))).every(Boolean)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("المحاكي لم يبدأ في الوقت المتوقع");
}
// مجلد مؤقت خاص بالعرض، فلا يختلط بتشغيل آخر على السيرفر.
const TMP = join(root, ".demo/tmp");
const firebase = (args) => {
  mkdirSync(TMP, { recursive: true });
  return spawn("firebase", [...args, "--project", PROJECT, "--config", CONFIG], {
    cwd: root, stdio: "inherit", env: toolEnv({ TMPDIR: TMP }),
    shell: process.platform === "win32", // إسطبلي: أدوات npm على ويندوز ملفات ‎.cmd
  });
};

/**
 * نفق HTTPS مؤقت ومجاني إلى وسيط العرض (المحمي بكلمة العرض).
 * العنوان يتغير عند كل تشغيل ويُحفظ في .demo/url.txt
 */
function tunnel() {
  const local = join(homedir(), ".local/bin/cloudflared");
  const child = spawn(existsSync(local) ? local : "cloudflared", ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${PORT}`], {
    stdio: ["ignore", "ignore", "pipe"],
  });
  process.on("exit", () => child.kill());
  child.on("exit", () => {
    if (!stopping) setTimeout(tunnel, 15000);
  });
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 40000);
    child.on("error", () => resolve());
    child.stderr.on("data", (chunk) => {
      const url = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(String(chunk))?.[0];
      if (!url) return;
      writeFileSync(URL_FILE, url + "\n");
      console.log(`✓ رابط العرض: ${url}`);
      clearTimeout(timer);
      resolve();
    });
  });
}

if (command === "reset") {
  rmSync(join(root, ".demo"), { recursive: true, force: true });
  console.log("حُذفت بيانات العرض. شغّل العرض من جديد لتجهيزها.");
} else if (command === "start") {
  if (process.env.DEMO_SKIP_BUILD !== "1") {
    step("بناء وظائف الخادم", "npm", ["run", "build", "-w", "functions"]);
    step("بناء التطبيق", "vite", ["build", "--mode", "emulator"]);
  }
  prepareRelease();
  const args = ["emulators:start", "--only", "auth,firestore,functions", "--export-on-exit", DATA];
  if (existsSync(DATA)) args.push("--import", DATA);
  const emulator = firebase(args);
  const stop = () => {
    if (stopping) return;
    stopping = true;
    emulator.kill("SIGINT"); // يحفظ البيانات قبل الخروج
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  emulator.on("exit", (code) => process.exit(stopping ? 0 : code || 1));

  // إسطبلي: على ويندوز يتأخر بدء المحاكي بعد البناء أكثر من دقيقتين أحيانًا، فالمهلة ٥ دقائق.
  await waitFor([emulators.auth.port, emulators.firestore.port, emulators.functions.port], 300);
  await new Promise((r) => setTimeout(r, 4000));
  // كلمة العرض: عشوائية، تُحفظ محلياً فقط (خارج المستودع)، وتحمي كل ما يمر عبر الإنترنت.
  mkdirSync(join(root, ".demo"), { recursive: true });
  if (!existsSync(PASSWORD_FILE)) writeFileSync(PASSWORD_FILE, randomBytes(6).toString("hex") + "\n", { mode: 0o600 });
  const password = readFileSync(PASSWORD_FILE, "utf8").trim();
  await startProxy({ port: PORT, config: CONFIG, password, app: ".demo/release/dist" });
  if (process.env.DEMO_TUNNEL === "1") await tunnel();
  // تجهيز البيانات المصطنعة (آمن للتكرار): محاولة ثانية إن تعثر، ثم تنبيه واضح في السجل بدل الصمت.
  const seed = () => spawnSync("tsx", ["scripts/seed.ts"], { cwd: root, stdio: "inherit", env: toolEnv(seedEnv), shell: process.platform === "win32" }).status === 0;
  if (!seed() && !seed()) console.error("\n✗ تعذر تجهيز بيانات العرض كاملة؛ ستكتمل عند إعادة تشغيل العرض.");
  // المهام المجدولة للخادم (المحاكي لا يشغّلها بنفسه): خصم التغذية كل ساعة (الدقيقة 5)، وتنبيه الاستحقاقات 9 مساءً.
  const lastRun = {};
  const runTask = (task) => spawn(process.execPath, ["scripts/demo-schedule.mjs", task], { cwd: root, stdio: "inherit", env: toolEnv() });
  setInterval(() => {
    if (stopping) return;
    const riyadh = new Date(Date.now() + 3 * 3600 * 1000).toISOString(); // YYYY-MM-DDTHH:MM
    const [hourKey, minute, hour] = [riyadh.slice(0, 13), Number(riyadh.slice(14, 16)), Number(riyadh.slice(11, 13))];
    if (minute >= 5 && lastRun.feeding !== hourKey) (lastRun.feeding = hourKey), runTask("synchronizeFeeding");
    if (hour === 21 && lastRun.remind !== hourKey) (lastRun.remind = hourKey), runTask("remindCollections");
  }, 60 * 1000);
  // حفظ دوري: تبقى بيانات التجربة حتى لو توقف السيرفر فجأة.
  setInterval(() => {
    if (!stopping) firebase(["emulators:export", DATA, "--force"]).on("error", () => {});
  }, 10 * 60 * 1000);
  console.log(`\n✓ العرض يعمل محلياً على http://127.0.0.1:${PORT}`);
} else {
  console.log("الأوامر: start | reset");
  process.exit(1);
}
