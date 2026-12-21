// تجربة الشاشات على جوال حقيقي عبر adb (Wireless debugging) ونسخة التجارب من التطبيق (فحص الواجهة مسموح فيها).
// تقرأ الحسابات الوهمية من ~/work/.secrets/istabli/trial-accounts.json وتكتب النتائج في ~/work/notes/istabli-trial/screens/.
// الجهاز: DEV=<ip:port> (الافتراضي جوال التجارب). شغّلها من مجلد المشروع: node scripts/trial/phone/screens.cjs <role> <n>
// تجربة الشاشات على السامسونج (التطبيق المستقل، نسخة التجارب) بحساب وهمي واحد في كل تشغيل.
// الاستعمال: node scr.cjs <role> <n>   مثال: node scr.cjs manager 1
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const fs = require("fs");
const { signOutToLanding, openAccountMenu, signIn, enterStable } = require("./session.cjs");
const T = JSON.parse(fs.readFileSync(process.env.HOME + "/work/.secrets/istabli/trial-accounts.json", "utf8"));
const [role, n] = [process.argv[2], Number(process.argv[3] || 1)];
const acc = T.accounts.find((a) => a.role === role && a.n === n);
if (!acc) { console.log(`CRASH ما فيه حساب وهمي بصفة «${role}» ورقم ${n} في trial-accounts.json`); process.exit(1); }
const OUT = process.env.HOME + `/work/notes/istabli-trial/screens/${role}${String(n).padStart(3, "0")}`;
fs.mkdirSync(OUT, { recursive: true });
const DEV = process.env.DEV || "";
const ADB = `${process.env.HOME}/.local/android-sdk/platform-tools/adb -s ${DEV}`;
const sh = (c) => execSync(`${ADB} ${c}`, { stdio: ["ignore", "pipe", "ignore"] }).toString();
const top = () => { try { return sh("shell dumpsys activity activities").split("\n").find((l) => l.includes("topResumedActivity")) || ""; } catch { return ""; } };
const results = []; let shotN = 0;
const log = (status, name, note = "") => { results.push({ status, name, note }); console.log(status, name, note); };
async function main() {
  // التطبيق في الواجهة دائمًا (أي مقاطعة: نرجع له ونكمل)
  const front = () => { if (!/stablesplatform/.test(top())) { try { sh("shell monkey -p com.stablesplatform.app -c android.intent.category.LAUNCHER 1"); } catch {} execSync("sleep 3"); } };
  front();
  const sock = sh("shell cat /proc/net/unix").match(/webview_devtools_remote_\d+/g);
  if (!sock) throw new Error("no webview socket");
  sh(`forward tcp:9444 localabstract:${[...new Set(sock)].pop()}`);
  const b = await chromium.connectOverCDP("http://127.0.0.1:9444");
  const p = b.contexts().flatMap((c) => c.pages())[0];
  // مهلة أقصر من 30 ث الافتراضية: الزر الناقص يطلع FAIL واضح في بنده ويكمل الباقي، بدل ما يعلّق السكربت.
  p.setDefaultTimeout(15000);
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_|net::|Failed to load resource/.test(m.text())) errs.push("console: " + m.text().slice(0, 200)); });
  const bad = []; p.on("response", (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.request().method()} ${r.url().replace(/key=[^&]+/, "key=…").slice(0, 160)}`); });
  const shot = async (name) => { front(); await p.screenshot({ path: `${OUT}/${String(++shotN).padStart(2, "0")}-${name}.png` }).catch(() => {}); };
  const overflow = async () => p.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth));
  // رجع للإسطبل لو انفتحت البوابة أثناء التصفح. «.stable-gate» صار كلاس شاشة «أنشئ إسطبلك» و«تأكيد البريد» بعد، فنتأكد من وجود إسطبلات قبل الضغط (وإلا تضيع 75 ث في كل بند).
  let inStable = false; // بعد فتح الإسطبل فقط (عشان بند «بوابة الإسطبلات» يصوّر البوابة نفسها)
  const regate = async () => { if (inStable && await p.locator(".stable-gate-item").count()) { await enterStable(p).catch(() => {}); await clear(); } };
  const step = async (name, fn) => { const before = errs.length; front(); await regate(); try { const note = await fn(); const ov = await overflow(); log(errs.length > before ? "FAIL" : ov > 1 ? "WARN" : "PASS", name, [note || "", ov > 1 ? `تمرير أفقي ${ov}px` : "", errs.slice(before).join(" | ")].filter(Boolean).join(" · ")); } catch (e) { log("FAIL", name, String(e.message).split("\n")[0]); await shot("fail"); } };
  const clear = async () => { for (let i = 0; i < 6; i++) { await p.waitForTimeout(500); const rel = p.getByRole("dialog", { name: /^ما الجديد في/ }); if (await rel.count()) { await rel.locator("button").first().click().catch(() => {}); continue; } const skip = p.locator(".tour-skip"); if (await skip.count()) { await skip.click({ timeout: 3000 }).catch(() => {}); continue; } break; } };
  const nav = p.getByRole("navigation", { name: "التنقل الرئيسي" });
  const closeAll = async () => { for (let i = 0; i < 4; i++) { const d = p.locator("dialog[open]"); if (!(await d.count())) break; await d.last().locator('button[aria-label="إغلاق"], .modal-heading .icon-button').first().click({ timeout: 2500 }).catch(async () => { await p.keyboard.press("Escape").catch(() => {}); }); await p.waitForTimeout(400); } };
  const menu = () => openAccountMenu(p);

  // ١) خروج من أي حالة تُرك عليها التطبيق (داخل إسطبل، قائمة مفتوحة، نافذة، بوابة الإسطبلات، شاشة الفتح…)، ثم دخول بالبريد وكلمة المرور.
  // لو ما وصلنا للرئيسية: صورة للشاشة ورسالة فيها آخر حالة بدل انهيار locator.click المبهم.
  try { const trail = await signOutToLanding(p, { home: "https://localhost/", log: (a, s) => console.log("قبل البدء:", a, "·", s) }); console.log(`قبل البدء: الصفحة الرئيسية بلا حساب (${trail.length} فعل)`); }
  catch (e) { await shot("preflight-fail"); throw e; }
  await step("الصفحة الرئيسية قبل الدخول", async () => { await p.locator(".landing").waitFor({ timeout: 20000 }); await shot("landing"); const sc = await p.evaluate(() => { const m = document.querySelector("main"); return m.scrollHeight - m.clientHeight; }); return sc > 1 ? `تمرير عمودي ${sc}px` : "شاشة واحدة"; });
  for (const [key, label] of [["stable", "مالك الإسطبل"], ["owner", "مالك الخيل"]]) {
    await step(`مزايا «${label}» بالصور`, async () => { await p.locator(`[data-choice="${key}"]`).click(); const d = p.locator("dialog.landing-sheet"); await d.waitFor(); const dots = await d.locator(".landing-dots button").count(); for (let i = 0; i < dots - 1; i++) await d.getByRole("button", { name: "التالي", exact: true }).click(); await shot(`features-${key}`); await closeAll(); return `${dots} شرائح`; });
  }
  // إسطبلي: دائرة الزوار تفتح الدليل مباشرة.
  await step("دليل الزوار", async () => { await p.locator('[data-choice="visitor"]').click(); await p.locator(".directory-search").waitFor(); await shot("visitor-directory"); await p.goBack(); });
  // الدخول: لو فشل يوقف السكربت (ما فيه شي نتصفحه بعده) برسالة فيها السبب (كلمة مرور، بريد غير مؤكَّد، مهلة).
  let landed = null;
  await step("الدخول بالبريد وكلمة المرور", async () => {
    landed = await signIn(p, { email: acc.email, password: T.password });
    await shot("signed-in"); await p.waitForTimeout(1500); await clear();
    return landed.where === "app" ? landed.stable : landed.where === "pick" ? `بوابة الإسطبلات (${landed.stables.length})` : landed.where === "platform" ? "إدارة المنصة" : `بلا إسطبل («${landed.label}»)`;
  });
  if (!landed) { fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ role, n, at: new Date().toISOString(), results, errors: errs, httpErrors: bad }, null, 1)); throw new Error(`تعذر الدخول: ${results[results.length - 1].note}`); }
  // ٢) بوابة الإسطبلات، أو حساب بلا إسطبل (مثل مشرف المنصة): نسجّل الشاشة ونكمل.
  if (landed.where === "pick") {
    await step("بوابة الإسطبلات", async () => { await shot("gate"); const s = await enterStable(p); await clear(); return `${landed.stables.length} إسطبل: ${landed.stables.join("، ")} · فتح «${s.stable}»`; });
  } else if (landed.where === "no-stable") {
    await step(`شاشة «${landed.label}» (الحساب بلا إسطبل)`, async () => { await shot("no-stable"); return landed.platform ? "فيها رابط «إدارة المنصة»" : ""; });
  }
  inStable = (await nav.count()) > 0;
  // ٣) كل تبويب
  if (inStable) {
    const tabs = (await nav.locator("button").allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    for (const t of tabs) {
      await step(`تبويب «${t}»`, async () => { await nav.getByRole("button", { name: t, exact: true }).click(); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelector("main")?.scrollTo(0, 0)); await shot(`tab-${t}`);
        // كل زر إضافة في التبويب يفتح نموذجه ثم يُغلق
        const adds = p.locator("main .round-add"); const c = await adds.count(); let opened = [];
        for (let i = 0; i < c; i++) { const label = await adds.nth(i).getAttribute("aria-label"); await adds.nth(i).click(); await p.waitForTimeout(900); const d = p.locator("dialog[open]").last(); if (await d.count()) { opened.push(label); await shot(`form-${label}`); const ov = await p.evaluate(() => { const d = [...document.querySelectorAll("dialog[open]")].pop(); return d ? d.scrollWidth - d.clientWidth : 0; }); if (ov > 1) opened.push(`(${label}: تمرير أفقي ${ov})`); } await closeAll(); }
        return opened.length ? `نماذج: ${opened.join("، ")}` : ""; });
    }
    // ٤) كل عنصر في قائمة الحساب
    // كانت خارج step: لو ما انفتحت القائمة ينهار السكربت كله. الحين بند FAIL واضح ويكمل.
    let items = [];
    await step("قائمة الحساب", async () => { const m = await menu(); items = (await m.locator(":scope > button").allInnerTexts()).map((t) => t.trim()).filter((t) => t && !/تسجيل الخروج|جولة في التطبيق|إسطبلاتي|تبديل الإسطبل|مغادرة/.test(t)); await shot("menu"); await m.getByRole("button", { name: "إغلاق القائمة", exact: true }).click({ timeout: 3000 }).catch(() => {}); return `${items.length} عنصر`; });
    for (const it of items) {
      await step(`القائمة «${it}»`, async () => { await (await menu()).getByRole("button", { name: it, exact: true }).click(); await p.waitForTimeout(1800); await shot(`menu-${it}`); const where = (await p.locator("dialog[open] h2, main h1").first().innerText().catch(() => "?")).trim(); await closeAll(); return where; });
    }
    // ٥) صفحة «المزيد»: كل زر يفتح شاشته
    await step("صفحة المزيد", async () => { await (await menu()).getByRole("button", { name: "بيانات حسابي والإعدادات", exact: true }).click(); await p.waitForTimeout(1200); await shot("more"); return ""; });
    const moreBtns = (await p.locator("main button").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim()).filter((t) => t && !/تسجيل الخروج|داكن|فاتح|إسطبلاتي|جولة|^تحقّق|إنهاء الجلسة|تنزيل|مغادرة|مسح البيانات|جرّب ببيانات/.test(t));
    for (const it of moreBtns.slice(0, 24)) {
      await step(`المزيد «${it.slice(0, 30)}»`, async () => { await (await menu()).getByRole("button", { name: "بيانات حسابي والإعدادات", exact: true }).click(); await p.waitForTimeout(800); const btn = p.locator("main button", { hasText: it.slice(0, 20) }).first(); if (!(await btn.count())) return "غير موجود"; await btn.click(); await p.waitForTimeout(2200); await shot(`more-${it.slice(0, 20)}`); const where = (await p.locator("dialog[open] h2, main h1").first().innerText().catch(() => "?")).trim(); await closeAll(); if (new URL(p.url()).pathname !== "/") { await p.goto("https://localhost/"); await p.waitForTimeout(3000); await clear(); } return where; });
    }
  }
  // ٦) خروج
  // نفس خطوة «قبل البدء»: يخرج من أي شاشة (قائمة مفتوحة، نافذة، بوابة، بلا إسطبل) ويرجع للرئيسية.
  await step("تسجيل الخروج", async () => { const trail = await signOutToLanding(p, { home: "https://localhost/", timeout: 60000 }); return `رجع للصفحة الرئيسية (${trail.map((t) => t.split(":")[0]).join(" ← ")})`; });
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ role, n, at: new Date().toISOString(), results, errors: errs, httpErrors: bad }, null, 1));
  console.log("HTTP errors:", JSON.stringify([...new Set(bad)].slice(0, 12), null, 0));
  const c = (s) => results.filter((r) => r.status === s).length;
  console.log(`SUMMARY ${role}${n}: PASS ${c("PASS")} · WARN ${c("WARN")} · FAIL ${c("FAIL")}`);
  await b.close();
}
main().catch((e) => { console.log("CRASH", e.message.split("\n")[0]); process.exit(1); });
