// الجولة الثانية: تعبئة نماذج المدير وحفظها من شاشة الجوال (حساب وهمي، إسطبل تجربة).
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const fs = require("fs");
const T = JSON.parse(fs.readFileSync(process.env.HOME + "/work/.secrets/istabli/trial-accounts.json", "utf8"));
const acc = T.accounts.find((a) => a.role === "manager" && a.n === Number(process.argv[2] || 2));
const OUT = process.env.HOME + `/work/notes/istabli-trial/screens/forms-manager${acc.n}`; fs.mkdirSync(OUT, { recursive: true });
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
  const menu = async () => { await p.getByRole("button", { name: /حساب .*افتح المزيد/ }).click(); const m = p.getByRole("navigation", { name: "المزيد وخيارات الحساب" }); await m.waitFor(); return m; };
  // دخول المدير
  await p.goto("https://localhost/"); await p.waitForTimeout(3000);
  for (let i = 0; i < 3 && !(await p.locator(".landing").count()); i++) { await clear(); await p.getByRole("button", { name: /حساب .*افتح المزيد/ }).click().catch(() => {}); await p.getByRole("button", { name: "تسجيل الخروج", exact: true }).last().click().catch(() => {}); await p.waitForTimeout(2500); }
  await p.locator(".landing-enter").click(); const dl = p.locator("dialog[open]").last();
  await dl.getByLabel("البريد الإلكتروني").fill(acc.email); await dl.getByLabel("كلمة المرور", { exact: true }).fill(T.password); await dl.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
  await p.waitForFunction(() => document.querySelector("main.stable-gate") || document.querySelector('nav[aria-label="التنقل الرئيسي"]'), null, { timeout: 90000 });
  if (await p.locator("main.stable-gate").count()) { await p.locator(".stable-gate-item").first().click(); await nav.waitFor({ timeout: 60000 }); }
  await clear(); console.log("stable:", await p.locator("header .brand b").innerText());
  // مالئ عام للنموذج
  const fill = async (d, overrides = {}) => {
    const fields = d.locator("label.field, .field");
    const count = await fields.count(); const done = [];
    for (let i = 0; i < count; i++) {
      const f = fields.nth(i); const label = ((await f.locator("span").first().innerText().catch(() => "")) || "").replace("*", "").trim();
      const input = f.locator("input:not([type=checkbox]):not([type=file]), select, textarea").first(); if (!(await input.count()) || !(await input.isVisible().catch(() => false)) || await input.isDisabled()) continue;
      const tag = await input.evaluate((e) => e.tagName.toLowerCase()); const type = (await input.getAttribute("type")) || ""; const req = await input.evaluate((e) => e.required);
      const ov = Object.entries(overrides).find(([k]) => label.includes(k));
      if (tag === "select") { const opts = await input.locator("option").evaluateAll((os) => os.map((o) => o.value).filter(Boolean)); const cur = await input.inputValue(); if (ov) await input.selectOption({ label: ov[1] }).catch(() => input.selectOption(ov[1])); else if (!cur && opts.length) await input.selectOption(opts[0]); done.push(`${label}=⌄`); continue; }
      const cur = await input.inputValue(); if (cur && !ov) continue; if (!req && !ov) continue;
      const v = ov ? ov[1] : type === "number" ? "2" : type === "date" ? new Date().toISOString().slice(0, 10) : type === "month" ? new Date().toISOString().slice(0, 7) : type === "tel" ? "0551234567" : `تجربة شاشة ${STAMP}`;
      await input.fill(String(v)); done.push(`${label}=${String(v).slice(0, 18)}`);
    }
    for (const cb of await d.locator("input[type=checkbox][required]").all()) if (!(await cb.isChecked())) await cb.check().catch(() => {});
    return done;
  };
  const submit = async (d) => { const btn = d.locator('button[type="submit"]').last(); await btn.click(); for (let i = 0; i < 20; i++) { await p.waitForTimeout(800); if (!(await d.isVisible().catch(() => false))) return "حُفظ وأُغلق النموذج"; const al = (await d.locator("[role=alert], .notice.error").allInnerTexts().catch(() => [])).filter(Boolean); if (al.length) return "رسالة: " + al.join(" | "); } return "ما زال مفتوحًا"; };
  const form = async (name, open, overrides, check) => { const k = errs.length; try { await open(); const d = p.locator("dialog[open]").last(); await d.waitFor({ timeout: 10000 }); const done = await fill(d, overrides); await shot(`${name}-filled`); const r = await submit(d); await p.waitForTimeout(1200); await shot(`${name}-after`); const ok = /حُفظ/.test(r) && errs.length === k; const extra = check ? await check() : ""; log(ok ? "PASS" : "FAIL", name, `${r} · ${done.join("، ")}${extra ? " · " + extra : ""}${errs.length > k ? " · " + errs.slice(k).join(" | ") : ""}`); } catch (e) { log("FAIL", name, String(e.message).split("\n")[0]); await shot(`${name}-fail`); } await closeAll(); };
  const tab = async (t) => { await nav.getByRole("button", { name: t, exact: true }).click(); await p.waitForTimeout(1200); };
  await form("إضافة مالك", async () => { await (await menu()).getByRole("button", { name: "سجل الملاك", exact: true }).click(); await p.waitForTimeout(1200); await p.locator('main .round-add, main button:has-text("إضافة مالك")').first().click(); }, { "الاسم": `مالك شاشة ${STAMP}`, "الجوال": "0551112233" }, async () => (await p.locator("main").innerText()).includes(`مالك شاشة ${STAMP}`) ? "ظهر في السجل" : "لم يظهر في السجل");
  await tab("الخيل");
  await form("إضافة خيل", async () => { await p.locator('main .round-add[aria-label="إضافة خيل"]').click(); }, { "اسم الخيل": `خيل شاشة ${STAMP}`, "رسوم الإيواء": "1200" }, async () => { await p.waitForTimeout(1500); return (await p.locator("main").innerText()).includes(`خيل شاشة ${STAMP}`) ? "ظهر في الخيل" : "لم يظهر في الخيل"; });
  await tab("المخزون");
  await form("تسجيل صنف", async () => { await p.locator('main .round-add').first().click(); }, { "اسم الصنف": `علف شاشة ${STAMP}` }, async () => (await p.locator("main").innerText()).includes(`علف شاشة ${STAMP}`) ? "ظهر في المخزون" : "لم يظهر");
  await tab("المصروفات");
  await form("إضافة مصروف", async () => { await p.locator('main .round-add').first().click(); }, { "اسم المصروف": `كهرباء شاشة ${STAMP}`, "المبلغ": "350" }, async () => (await p.locator("main").innerText()).includes(`كهرباء شاشة ${STAMP}`) ? "ظهر في المصروفات" : "لم يظهر");
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ results, errors: errs }, null, 1));
  console.log("SUMMARY forms:", results.filter((r) => r.status === "PASS").length, "pass /", results.filter((r) => r.status !== "PASS").length, "fail");
  await b.close();
})().catch((e) => { console.log("CRASH", e.message.split("\n")[0]); process.exit(1); });
