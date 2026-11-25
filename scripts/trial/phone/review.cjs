// الجولة الثالثة: مشرف المنصة يراجع صفحتين من الشاشة (موافقة ونشر، ورفض مع سبب).  node review.cjs "<اسم يوافَق>" "<اسم يُرفض>"
// تقرأ الحسابات الوهمية من ~/work/.secrets/istabli/trial-accounts.json وتكتب النتائج في ~/work/notes/istabli-trial/screens/.
// الجهاز: DEV=<ip:port> (الافتراضي جوال التجارب). شغّلها من مجلد المشروع: node scripts/trial/phone/screens.cjs <role> <n>
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const fs = require("fs");
const T = JSON.parse(fs.readFileSync(process.env.HOME + "/work/.secrets/istabli/trial-accounts.json", "utf8"));
const acc = T.accounts.find((a) => a.role === "platform");
const OUT = process.env.HOME + "/work/notes/istabli-trial/screens/platform001-review"; fs.mkdirSync(OUT, { recursive: true });
const ADB = `${process.env.HOME}/.local/android-sdk/platform-tools/adb ${process.env.DEV ? "-s " + process.env.DEV : ""}`;
const sh = (c) => execSync(`${ADB} ${c}`, { stdio: ["ignore", "pipe", "ignore"] }).toString();
const results = []; let n = 0; const log = (s, a, b = "") => { results.push({ status: s, name: a, note: b }); console.log(s, a, b); };
(async () => {
  if (!/stablesplatform/.test(sh("shell dumpsys activity activities").split("\n").find((l) => l.includes("topResumedActivity")) || "")) { sh("shell monkey -p com.stablesplatform.app -c android.intent.category.LAUNCHER 1"); execSync("sleep 4"); }
  sh(`forward tcp:9444 localabstract:${[...new Set(sh("shell cat /proc/net/unix").match(/webview_devtools_remote_\d+/g))].pop()}`);
  const b = await chromium.connectOverCDP("http://127.0.0.1:9444"); const p = b.contexts().flatMap((c) => c.pages())[0];
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  const shot = (x) => p.screenshot({ path: `${OUT}/${String(++n).padStart(2, "0")}-${x}.png` }).catch(() => {});
  const step = async (name, fn) => { const k = errs.length; try { const note = await fn(); log(errs.length > k ? "FAIL" : "PASS", name, [note || "", errs.slice(k).join(" | ")].filter(Boolean).join(" · ")); } catch (e) { log("FAIL", name, String(e.message).split("\n")[0]); await shot("fail"); } };
  await p.goto("https://localhost/"); await p.waitForTimeout(3000);
  const signedIn = await p.getByRole("button", { name: "إدارة المنصة", exact: true }).count();
  for (let i = 0; i < 3 && !signedIn && !(await p.locator(".landing").count()); i++) { await p.getByRole("button", { name: /حساب .*افتح المزيد/ }).click().catch(() => {}); await p.getByRole("button", { name: "تسجيل الخروج", exact: true }).last().click().catch(() => {}); await p.waitForTimeout(2500); }
  if (!signedIn) await step("دخول مشرف المنصة بالبريد", async () => { await p.locator(".landing-enter").click(); const d = p.locator("dialog[open]").last(); await d.getByLabel("البريد الإلكتروني").fill(acc.email); await d.getByLabel("كلمة المرور", { exact: true }).fill(T.password); await d.getByRole("button", { name: "تسجيل الدخول", exact: true }).click(); await p.waitForFunction(() => document.querySelector("main.stable-gate") || document.querySelector('nav[aria-label="التنقل الرئيسي"]'), null, { timeout: 90000 }); await shot("after-login"); const link = await p.getByRole("button", { name: "إدارة المنصة", exact: true }).count(); return link ? "رابط «إدارة المنصة» ظاهر" : "رابط إدارة المنصة غير ظاهر!"; });
  const [ok, no] = [process.argv[2], process.argv[3]];
  const open = async () => { await p.getByRole("tab", { name: /^المراجعة/ }).click(); await p.waitForTimeout(3000); };
  await step("لوحة المشرف ← المراجعة", async () => { await p.getByRole("button", { name: "إدارة المنصة", exact: true }).first().click(); await p.getByRole("heading", { name: "إدارة المنصة", exact: true }).waitFor({ timeout: 40000 }); await open(); await shot("reviews"); const t = await p.locator("main").innerText(); if (!t.includes(ok) || !t.includes(no)) throw new Error("الصفحتان غير ظاهرتين"); return `${await p.locator("section.card").count()} صفحة بانتظار المراجعة`; });
  await step(`موافقة ونشر: ${ok}`, async () => { await p.locator("section.card", { hasText: ok }).getByRole("button", { name: "راجع الصفحة" }).click(); const r = p.getByRole("region", { name: "مراجعة الصفحة" }); await r.waitFor({ timeout: 30000 }); await shot("review-ok"); const hasLive = await r.locator("details").count(); await r.getByRole("button", { name: "موافقة ونشر" }).click(); await p.getByText("نُشرت الصفحة").first().waitFor({ timeout: 30000 }); await p.waitForTimeout(1500); await shot("approved"); return `فيها المنشور السابق للمقارنة: ${hasLive ? "نعم" : "لا"}`; });
  await step(`رفض مع سبب: ${no}`, async () => { await p.locator("section.card", { hasText: no }).getByRole("button", { name: "راجع الصفحة" }).click(); const r = p.getByRole("region", { name: "مراجعة الصفحة" }); await r.waitFor({ timeout: 30000 }); await r.getByRole("button", { name: "رفض مع سبب" }).click(); const d = p.locator("dialog[open]").last(); await d.waitFor(); await d.getByRole("button", { name: "رفض مع السبب" }).click(); const short = await d.getByRole("alert").innerText().catch(() => ""); await d.locator("textarea").fill("الوصف يحتاج يذكر أوقات الزيارة"); await shot("reject-reason"); await d.getByRole("button", { name: "رفض مع السبب" }).click(); await p.getByText("رُفضت الصفحة").first().waitFor({ timeout: 30000 }); await shot("rejected"); return `بلا سبب: «${short}»`; });
  await step("قائمة المراجعة فاضية منهما", async () => { await open(); const t = await p.locator("main").innerText(); if (t.includes(ok) || t.includes(no)) throw new Error("ما زالتا في القائمة"); await shot("empty"); return ""; });
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1));
  console.log(`النتيجة: ${results.filter((r) => r.status === "PASS").length}/${results.length}`);
  await b.close().catch(() => {});
})().catch((e) => { console.error(e); process.exit(1); });
