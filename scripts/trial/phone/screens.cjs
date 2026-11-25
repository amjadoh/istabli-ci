// تجربة الشاشات على جوال حقيقي عبر adb (Wireless debugging) ونسخة التجارب من التطبيق (فحص الواجهة مسموح فيها).
// تقرأ الحسابات الوهمية من ~/work/.secrets/istabli/trial-accounts.json وتكتب النتائج في ~/work/notes/istabli-trial/screens/.
// الجهاز: DEV=<ip:port> (الافتراضي جوال التجارب). شغّلها من مجلد المشروع: node scripts/trial/phone/screens.cjs <role> <n>
// تجربة الشاشات على السامسونج (التطبيق المستقل، نسخة التجارب) بحساب وهمي واحد في كل تشغيل.
// الاستعمال: node scr.cjs <role> <n>   مثال: node scr.cjs manager 1
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const fs = require("fs");
const T = JSON.parse(fs.readFileSync(process.env.HOME + "/work/.secrets/istabli/trial-accounts.json", "utf8"));
const [role, n] = [process.argv[2], Number(process.argv[3] || 1)];
const acc = T.accounts.find((a) => a.role === role && a.n === n);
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
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_|net::|Failed to load resource/.test(m.text())) errs.push("console: " + m.text().slice(0, 200)); });
  const bad = []; p.on("response", (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.request().method()} ${r.url().replace(/key=[^&]+/, "key=…").slice(0, 160)}`); });
  const shot = async (name) => { front(); await p.screenshot({ path: `${OUT}/${String(++shotN).padStart(2, "0")}-${name}.png` }).catch(() => {}); };
  const overflow = async () => p.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth));
  const regate = async () => { if (await p.locator(".stable-gate").count()) { await p.locator(".stable-gate-item").first().click().catch(() => {}); await nav.waitFor({ timeout: 60000 }).catch(() => {}); await clear(); } };
  const step = async (name, fn) => { const before = errs.length; front(); await regate(); try { const note = await fn(); const ov = await overflow(); log(errs.length > before ? "FAIL" : ov > 1 ? "WARN" : "PASS", name, [note || "", ov > 1 ? `تمرير أفقي ${ov}px` : "", errs.slice(before).join(" | ")].filter(Boolean).join(" · ")); } catch (e) { log("FAIL", name, String(e.message).split("\n")[0]); await shot("fail"); } };
  const clear = async () => { for (let i = 0; i < 6; i++) { await p.waitForTimeout(500); const rel = p.getByRole("dialog", { name: /^ما الجديد في/ }); if (await rel.count()) { await rel.locator("button").first().click().catch(() => {}); continue; } const skip = p.locator(".tour-skip"); if (await skip.count()) { await skip.click({ timeout: 3000 }).catch(() => {}); continue; } break; } };
  const nav = p.getByRole("navigation", { name: "التنقل الرئيسي" });
  const closeAll = async () => { for (let i = 0; i < 4; i++) { const d = p.locator("dialog[open]"); if (!(await d.count())) break; await d.last().locator('button[aria-label="إغلاق"], .modal-heading .icon-button').first().click({ timeout: 2500 }).catch(async () => { await p.keyboard.press("Escape").catch(() => {}); }); await p.waitForTimeout(400); } };
  const menu = async () => { await p.getByRole("button", { name: /حساب .*افتح المزيد/ }).click(); const m = p.getByRole("navigation", { name: "المزيد وخيارات الحساب" }); await m.waitFor(); return m; };

  // ١) خروج إن كان أحد داخلًا، ثم دخول بالبريد وكلمة المرور
  // مهلة قصيرة لكل ضغطة: العنصر الغائب يفشل خلال 8 ثوانٍ بدل 30 فيظهر السبب بسرعة
  p.setDefaultTimeout(8000);
  await p.goto("https://localhost/"); await p.waitForTimeout(3000);
  // قد يكون الجوال واقفًا على حساب داخل بلا إسطبل (شاشة «أنشئ إسطبلك») أو في بوابة أو تبويبات.
  // سبب مهلة 30 ثانية: الخروج كان يُجرَّب مع التبويبات والبوابة فقط، فمع «أنشئ إسطبلك» لا تظهر الصفحة الرئيسية وينتظر ضغط data-choice.
  // الآن نخرج بأي زر «تسجيل الخروج» ظاهر حتى تظهر الصفحة الرئيسية.
  for (let i = 0; i < 4 && !(await p.locator(".landing-enter").count()); i++) {
    await clear();
    if (await nav.count()) await (await menu()).getByRole("button", { name: "تسجيل الخروج", exact: true }).click().catch(() => {});
    else await p.getByRole("button", { name: "تسجيل الخروج", exact: true }).last().click().catch(() => {});
    await p.waitForTimeout(2500);
    if (!(await p.locator(".landing-enter").count())) { await p.goto("https://localhost/"); await p.waitForTimeout(2500); }
  }
  await step("الصفحة الرئيسية قبل الدخول", async () => { await p.locator(".landing").waitFor({ timeout: 20000 }); await shot("landing"); const sc = await p.evaluate(() => { const m = document.querySelector("main"); return m.scrollHeight - m.clientHeight; }); return sc > 1 ? `تمرير عمودي ${sc}px` : "شاشة واحدة"; });
  for (const [key, label] of [["stable", "مالك الإسطبل"], ["owner", "مالك الخيل"], ["visitor", "الزوّار"]]) {
    await step(`مزايا «${label}» بالصور`, async () => { await p.locator(`[data-choice="${key}"]`).click(); const d = p.locator("dialog.landing-sheet"); await d.waitFor(); const dots = await d.locator(".landing-dots button").count(); for (let i = 0; i < dots - 1; i++) await d.getByRole("button", { name: "التالي", exact: true }).click(); await shot(`features-${key}`); await closeAll(); return `${dots} شرائح`; });
  }
  await step("الدخول بالبريد وكلمة المرور", async () => {
    await p.locator(".landing-enter").click(); const d = p.locator("dialog[open]").last();
    await d.getByLabel("البريد الإلكتروني").fill(acc.email); await d.getByLabel("كلمة المرور", { exact: true }).fill(T.password);
    await shot("signin-form"); await d.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
    await p.waitForFunction(() => document.querySelector('nav[aria-label="التنقل الرئيسي"]') || document.querySelector(".stable-gate") || (document.querySelector(".welcome") && !document.querySelector(".landing-enter")) || document.querySelector("h1")?.textContent?.includes("إدارة المنصة"), null, { timeout: 60000 });
    await p.waitForTimeout(2000); await clear();
    return (await p.locator("header .brand b").innerText().catch(() => "")) || (await p.locator("main h1").first().innerText().catch(() => ""));
  });
  // ٢) بوابة الإسطبلات
  if (await p.locator(".stable-gate").count()) {
    await step("بوابة الإسطبلات", async () => { await shot("gate"); const items = await p.locator(".stable-gate-item").allInnerTexts(); if (items.length) { await p.locator(".stable-gate-item").first().click(); await nav.waitFor({ timeout: 60000 }); await clear(); } return `${items.length} إسطبل: ${items.map((t) => t.split("\n")[0]).join("، ")}`; });
  }
  // ٣) كل تبويب
  if (await nav.count()) {
    const tabs = (await nav.locator("button").allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    for (const t of tabs) {
      await step(`تبويب «${t}»`, async () => { await nav.getByRole("button", { name: t, exact: true }).click(); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelector("main")?.scrollTo(0, 0)); await shot(`tab-${t}`);
        // كل زر إضافة في التبويب يفتح نموذجه ثم يُغلق
        const adds = p.locator("main .round-add"); const c = await adds.count(); let opened = [];
        for (let i = 0; i < c; i++) { const label = await adds.nth(i).getAttribute("aria-label"); await adds.nth(i).click(); await p.waitForTimeout(900); const d = p.locator("dialog[open]").last(); if (await d.count()) { opened.push(label); await shot(`form-${label}`); const ov = await p.evaluate(() => { const d = [...document.querySelectorAll("dialog[open]")].pop(); return d ? d.scrollWidth - d.clientWidth : 0; }); if (ov > 1) opened.push(`(${label}: تمرير أفقي ${ov})`); } await closeAll(); }
        return opened.length ? `نماذج: ${opened.join("، ")}` : ""; });
    }
    // ٤) كل عنصر في قائمة الحساب
    const m = await menu(); const items = (await m.locator(":scope > button").allInnerTexts()).map((t) => t.trim()).filter((t) => t && !/تسجيل الخروج|جولة في التطبيق|إسطبلاتي|تبديل الإسطبل|مغادرة/.test(t));
    await m.getByRole("button", { name: "إغلاق القائمة", exact: true }).click().catch(() => {});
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
  await step("تسجيل الخروج", async () => { await p.goto("https://localhost/"); await p.waitForTimeout(2500); await clear(); if (await nav.count()) await (await menu()).getByRole("button", { name: "تسجيل الخروج", exact: true }).click(); else await p.getByRole("button", { name: "تسجيل الخروج", exact: true }).last().click(); await p.locator(".landing").waitFor({ timeout: 30000 }); return "رجع للصفحة الرئيسية"; });
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ role, n, at: new Date().toISOString(), results, errors: errs, httpErrors: bad }, null, 1));
  console.log("HTTP errors:", JSON.stringify([...new Set(bad)].slice(0, 12), null, 0));
  const c = (s) => results.filter((r) => r.status === s).length;
  console.log(`SUMMARY ${role}${n}: PASS ${c("PASS")} · WARN ${c("WARN")} · FAIL ${c("FAIL")}`);
  await b.close();
}
main().catch((e) => { console.log("CRASH", e.message.split("\n")[0]); process.exit(1); });
