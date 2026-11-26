// تجربة الشاشات على جوال حقيقي عبر adb (Wireless debugging) ونسخة التجارب من التطبيق (فحص الواجهة مسموح فيها).
// تقرأ الحسابات الوهمية من ~/work/.secrets/istabli/trial-accounts.json وتكتب النتائج في ~/work/notes/istabli-trial/screens/.
// الجهاز: DEV=<ip:port> (الافتراضي جوال التجارب). شغّلها من مجلد المشروع: node scripts/trial/phone/screens.cjs <role> <n>
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const fs = require("fs");
const T = JSON.parse(fs.readFileSync(process.env.HOME + "/work/.secrets/istabli/trial-accounts.json", "utf8"));
const acc = T.accounts.find((a) => a.role === "platform");
const { signOutToLanding, signIn, openPlatform } = require("./session.cjs");
if (!acc) { console.log("CRASH ما فيه حساب مشرف منصة وهمي في trial-accounts.json"); process.exit(1); }
const OUT = process.env.HOME + "/work/notes/istabli-trial/screens/platform001"; fs.mkdirSync(OUT, { recursive: true });
const ADB = `${process.env.HOME}/.local/android-sdk/platform-tools/adb ${process.env.DEV ? "-s " + process.env.DEV : ""}`;
const sh = (c) => execSync(`${ADB} ${c}`, { stdio: ["ignore", "pipe", "ignore"] }).toString();
const results = []; let n = 0; const log = (s, a, b = "") => { results.push({ status: s, name: a, note: b }); console.log(s, a, b); };
(async () => {
  if (!/stablesplatform/.test(sh("shell dumpsys activity activities").split("\n").find((l) => l.includes("topResumedActivity")) || "")) { sh("shell monkey -p com.stablesplatform.app -c android.intent.category.LAUNCHER 1"); execSync("sleep 4"); }
  sh(`forward tcp:9444 localabstract:${[...new Set(sh("shell cat /proc/net/unix").match(/webview_devtools_remote_\d+/g))].pop()}`);
  const b = await chromium.connectOverCDP("http://127.0.0.1:9444"); const p = b.contexts().flatMap((c) => c.pages())[0];
  p.setDefaultTimeout(15000); // زر ناقص = FAIL واضح في بنده، مو تعليق 30 ث
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  const shot = (x) => p.screenshot({ path: `${OUT}/${String(++n).padStart(2, "0")}-${x}.png` }).catch(() => {});
  const step = async (name, fn) => { const k = errs.length; try { const note = await fn(); log(errs.length > k ? "FAIL" : "PASS", name, [note || "", errs.slice(k).join(" | ")].filter(Boolean).join(" · ")); } catch (e) { log("FAIL", name, String(e.message).split("\n")[0]); await shot("fail"); } };
  // دايمًا نخرج وندخل بحساب المشرف الوهمي (كان يعتمد على زر «إدارة المنصة» في الشاشة، وهو في 0.3.2 داخل «المزيد» فقط).
  await signOutToLanding(p, { home: "https://localhost/" }).catch(async (e) => { await shot("preflight-fail"); throw e; });
  let landed = null;
  await step("دخول مشرف المنصة بالبريد", async () => { landed = await signIn(p, { email: acc.email, password: T.password }); await shot("after-login"); return landed.where === "app" ? `داخل «${landed.stable}»` : landed.where === "pick" ? "بوابة الإسطبلات" : `«${landed.label || landed.where}»${landed.platform ? " فيها رابط «إدارة المنصة»" : ""}`; });
  if (!landed) throw new Error(`تعذر الدخول: ${results[results.length - 1].note}`);
  await step("لوحة المشرف: الوارد", async () => { const via = await openPlatform(p, { home: "https://localhost/" }); await p.waitForTimeout(2500); await shot("inbox"); return `${via} · ${(await p.getByLabel("عدادات الوارد").innerText()).replace(/\s+/g, " ")}`; });
  for (const tab of ["المراجعة", "الإسطبلات", "البلاغات", "سطر الشفافية", "الوارد"]) {
    await step(`تبويب «${tab}»`, async () => { const t0 = Date.now(); await p.getByRole("tab", { name: new RegExp("^" + tab) }).click(); await p.waitForTimeout(800); await p.locator("main").locator(".card, section, p").first().waitFor(); await p.waitForTimeout(2500); await shot(`tab-${tab}`); const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); return `${Date.now() - t0}ms${ov > 1 ? ` · تمرير أفقي ${ov}` : ""} · ${(await p.locator("main").innerText()).replace(/\s+/g, " ").slice(120, 260)}`; });
  }
  await step("الإسطبلات: تحميل المزيد", async () => { await p.getByRole("tab", { name: /^الإسطبلات/ }).click(); await p.waitForTimeout(3000); const before = await p.locator("[data-stable]").count(); const more = p.getByRole("button", { name: /عرض المزيد|المزيد/ }).last(); if (await more.count()) { await more.click(); await p.waitForTimeout(4000); } const after = await p.locator("[data-stable]").count(); await shot("stables-more"); return `${before} → ${after}`; });
  await step("بلاغ: فتح التفاصيل", async () => { await p.getByRole("tab", { name: /^البلاغات/ }).click(); await p.waitForTimeout(3000); const open = p.getByRole("button", { name: /افتح البلاغ|التفاصيل/ }).first(); if (!(await open.count())) return "لا بلاغات"; await open.click(); await p.waitForTimeout(1500); await shot("report-open"); const t = (await p.locator("dialog[open]").last().innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 200); await p.locator("dialog[open]").last().locator('button[aria-label="إغلاق"]').click().catch(() => {}); return t; });
  await step("دليل الإسطبلات بخمسين إسطبلًا", async () => { await p.goto("https://localhost/stables"); const list = p.getByRole("list", { name: "الإسطبلات المنشورة" }); await list.getByRole("listitem").first().waitFor({ timeout: 40000 }); const c0 = await list.getByRole("listitem").count(); const more = p.getByRole("button", { name: /عرض المزيد|المزيد/ }).last(); let pages = 1; for (let i = 0; i < 6 && await more.count() && await more.isVisible(); i++) { await more.click(); await p.waitForTimeout(2500); pages++; } const c1 = await list.getByRole("listitem").count(); await shot("directory"); await p.getByRole("searchbox").or(p.locator("input[type=search], input")).first().fill("الجلفة"); await p.keyboard.press("Enter"); await p.waitForTimeout(3000); const found = (await list.getByRole("listitem").allInnerTexts()).map((t) => t.split("\n")[0]); await shot("directory-search"); return `أول صفحة ${c0}، بعد ${pages} صفحات ${c1}، البحث «الجلفة»: ${found.join("، ")}`; });
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ results, errors: errs }, null, 1));
  console.log("SUMMARY platform:", results.filter((r) => r.status === "PASS").length, "pass /", results.filter((r) => r.status !== "PASS").length, "fail");
  await b.close();
})().catch((e) => { console.log("CRASH", e.message.split("\n")[0]); process.exit(1); });
