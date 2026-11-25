// الجولة الثانية: مسارات المالك والزائر من الشاشة (طلب إيواء بالشروط، حجز بالشروط ثم إلغاؤه، بلاغ مشكلة).
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const fs = require("fs");
const T = JSON.parse(fs.readFileSync(process.env.HOME + "/work/.secrets/istabli/trial-accounts.json", "utf8"));
const [role, num] = [process.argv[2], Number(process.argv[3] || 2)];
const acc = T.accounts.find((a) => a.role === role && a.n === num);
const OUT = process.env.HOME + `/work/notes/istabli-trial/screens/flows-${role}${num}`; fs.mkdirSync(OUT, { recursive: true });
const ADB = `${process.env.HOME}/.local/android-sdk/platform-tools/adb ${process.env.DEV ? "-s " + process.env.DEV : ""}`;
const sh = (c) => execSync(`${ADB} ${c}`, { stdio: ["ignore", "pipe", "ignore"] }).toString();
const results = []; let n = 0; const log = (s, a, b = "") => { results.push({ status: s, name: a, note: b }); console.log(s, a, b); };
const STAMP = new Date().toISOString().slice(5, 16).replace(/[-T:]/g, "");
(async () => {
  if (!/stablesplatform/.test(sh("shell dumpsys activity activities").split("\n").find((l) => l.includes("topResumedActivity")) || "")) { sh("shell monkey -p com.stablesplatform.app -c android.intent.category.LAUNCHER 1"); execSync("sleep 4"); }
  sh(`forward tcp:9444 localabstract:${[...new Set(sh("shell cat /proc/net/unix").match(/webview_devtools_remote_\d+/g))].pop()}`);
  const b = await chromium.connectOverCDP("http://127.0.0.1:9444"); const p = b.contexts().flatMap((c) => c.pages())[0];
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  const shot = (x) => p.screenshot({ path: `${OUT}/${String(++n).padStart(2, "0")}-${x}.png` }).catch(() => {});
  const nav = p.getByRole("navigation", { name: "التنقل الرئيسي" });
  const clear = async () => { for (let i = 0; i < 6; i++) { await p.waitForTimeout(500); const rel = p.getByRole("dialog", { name: /^ما الجديد في/ }); if (await rel.count()) { await rel.locator("button").first().click().catch(() => {}); continue; } const skip = p.locator(".tour-skip"); if (await skip.count()) { await skip.click({ timeout: 3000 }).catch(() => {}); continue; } break; } };
  const closeAll = async () => { for (let i = 0; i < 4; i++) { const d = p.locator("dialog[open]"); if (!(await d.count())) break; await d.last().locator('button[aria-label="إغلاق"], .modal-heading .icon-button').first().click({ timeout: 2500 }).catch(async () => { await p.keyboard.press("Escape").catch(() => {}); }); await p.waitForTimeout(400); } };
  const step = async (name, fn) => { const k = errs.length; try { const note = await fn(); log(errs.length > k ? "FAIL" : "PASS", name, [note || "", errs.slice(k).join(" | ")].filter(Boolean).join(" · ")); } catch (e) { log("FAIL", name, String(e.message).split("\n")[0]); await shot("fail"); } await closeAll(); };
  await p.goto("https://localhost/"); await p.waitForTimeout(3000);
  for (let i = 0; i < 3 && !(await p.locator(".landing").count()); i++) { await clear(); await p.getByRole("button", { name: /حساب .*افتح المزيد/ }).click().catch(() => {}); await p.getByRole("button", { name: "تسجيل الخروج", exact: true }).last().click().catch(() => {}); await p.waitForTimeout(2500); }
  await p.locator(".landing-enter").click(); const dl = p.locator("dialog[open]").last();
  await dl.getByLabel("البريد الإلكتروني").fill(acc.email); await dl.getByLabel("كلمة المرور", { exact: true }).fill(T.password); await dl.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
  await p.waitForFunction(() => document.querySelector("main.stable-gate") || document.querySelector('nav[aria-label="التنقل الرئيسي"]'), null, { timeout: 90000 });
  if (await p.locator("main.stable-gate").count()) { await p.locator(".stable-gate-item").first().click(); await nav.waitFor({ timeout: 60000 }); }
  await clear(); console.log("stable:", await p.locator("header .brand b").innerText());
  // طلب إيواء من «طلباتي» بشروط الإيواء
  await step("طلب تسجيل خيل بشروط الإيواء", async () => {
    await nav.getByRole("button", { name: "طلباتي", exact: true }).click(); await p.waitForTimeout(1200);
    await p.locator("main .round-add").first().click(); const d = p.locator("dialog[open]").last(); await d.waitFor();
    await d.getByLabel("اسم الخيل").fill(`مهرة شاشة ${STAMP}`); await d.getByLabel("العمر").fill("4");
    const box = d.getByLabel(/قرأت شروط وأحكام الإيواء/); const send = d.getByRole("button", { name: "إرسال الطلب", exact: true });
    const hasTerms = await box.count(); const disabledBefore = hasTerms ? await send.isDisabled() : null;
    if (hasTerms) { await box.scrollIntoViewIfNeeded(); await box.check(); }
    await shot("request-filled"); await send.click(); await d.waitFor({ state: "hidden", timeout: 30000 });
    await p.waitForTimeout(1500); const listed = (await p.locator("main").innerText()).includes(`مهرة شاشة ${STAMP}`); await shot("request-sent");
    return `شروط ظاهرة: ${hasTerms ? "نعم" : "لا"} · الإرسال معطّل قبل الموافقة: ${disabledBefore} · ظهر في الطلبات: ${listed}`;
  });
  // حجز خدمة بشروط الزيارة ثم إلغاؤه (الزائر من «الخدمات»، المالك من «الخدمات والحجز»)
  await step("حجز موعد بالشروط ثم إلغاؤه", async () => {
    if (role === "visitor") await nav.getByRole("button", { name: "الخدمات", exact: true }).click();
    else { await p.getByRole("button", { name: /حساب .*افتح المزيد/ }).click(); await p.getByRole("navigation", { name: "المزيد وخيارات الحساب" }).getByRole("button", { name: "الخدمات والحجز", exact: true }).click(); }
    await p.waitForTimeout(1500);
    const book = p.getByRole("button", { name: "احجز موعدًا" }).first(); if (!(await book.count())) return "لا خدمات حجز";
    await book.click(); await p.waitForTimeout(800);
    const days = p.locator(".svc-days button:not([disabled])"); await days.nth(Math.min(2, (await days.count()) - 1)).click(); await p.waitForTimeout(600);
    const slots = p.locator(".svc-slots button:not([disabled])"); if (!(await slots.count())) return "لا مواعيد متاحة";
    await slots.last().click(); await p.waitForTimeout(800);
    const policy = p.getByLabel(/اطّلعت على (السياسة|الشروط) وأوافق عليها/); if (await policy.count()) await policy.check();
    const terms = p.getByLabel(/قرأت شروط وأحكام الزيارة والحجز/); const hasTerms = await terms.count(); const confirm = p.getByRole("button", { name: /تأكيد الحجز/ });
    const disabled = await confirm.isDisabled(); if (hasTerms) await terms.check();
    await shot("booking-filled"); await confirm.click(); await p.locator(".svc-ok").waitFor({ timeout: 30000 }); await shot("booking-done");
    // إلغاء من «حجوزاتي»
    if (role === "visitor") await nav.getByRole("button", { name: "حجوزاتي", exact: true }).click(); await p.waitForTimeout(1500);
    const cancel = p.getByRole("button", { name: /^إلغاء الحجز$|^إلغاء$/ }).first(); let cancelled = "لا زر إلغاء";
    if (await cancel.count()) { await cancel.click(); await p.waitForTimeout(800); const yes = p.locator("dialog[open]").last().getByRole("button", { name: /تأكيد|إلغاء الحجز/ }).last(); if (await yes.count()) await yes.click(); await p.waitForTimeout(2500); cancelled = "أُلغي"; await shot("booking-cancelled"); }
    return `شروط الزيارة ظاهرة: ${hasTerms ? "نعم" : "لا (مالك)"} · التأكيد معطّل قبل الموافقة: ${disabled} · ${cancelled}`;
  });
  // بلاغ مشكلة
  await step("بلّغ عن مشكلة", async () => {
    await p.getByRole("button", { name: /حساب .*افتح المزيد/ }).click(); await p.getByRole("navigation", { name: "المزيد وخيارات الحساب" }).getByRole("button", { name: "بيانات حسابي والإعدادات", exact: true }).click(); await p.waitForTimeout(800);
    await p.locator("main").getByRole("button", { name: /بلّغ عن مشكلة/ }).click(); const d = p.locator("dialog[open]").last(); await d.waitFor();
    await d.getByLabel("ماذا حدث؟").fill(`تجربة الشاشات ${STAMP}: بلاغ تجريبي من ${role}`); await d.getByRole("button", { name: "أرسل البلاغ", exact: true }).click();
    await d.getByLabel("رقم المتابعة").waitFor({ timeout: 30000 }); const code = await d.getByLabel("رقم المتابعة").innerText(); await shot("report"); return `رقم المتابعة ${code}`;
  });
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ results, errors: errs }, null, 1));
  console.log(`SUMMARY flows ${role}${num}:`, results.filter((r) => r.status === "PASS").length, "pass /", results.filter((r) => r.status !== "PASS").length, "fail");
  await b.close();
})().catch((e) => { console.log("CRASH", e.message.split("\n")[0]); process.exit(1); });
