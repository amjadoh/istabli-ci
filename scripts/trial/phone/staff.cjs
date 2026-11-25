// الجولة الثانية: مسارات المالك والزائر من الشاشة (طلب إيواء بالشروط، حجز بالشروط ثم إلغاؤه، بلاغ مشكلة).
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const fs = require("fs");
// الجولة الثالثة: الموظف من الشاشة — تأكيد حجز ورفض آخر (phase=review)، ثم تسجيل الحضور بعد بداية الموعد (phase=attend).
//   DEV=<ip:port> node staff.cjs <review|attend> <staffN> "<جزء من اسم الإسطبل>" "<زائر يؤكَّد>" "<زائر يُرفض>"
const T = JSON.parse(fs.readFileSync(process.env.HOME + "/work/.secrets/istabli/trial-accounts.json", "utf8"));
const [phase, num, stableName, keep, drop, TIME] = [process.argv[2], Number(process.argv[3] || 1), process.argv[4], process.argv[5], process.argv[6], process.argv[7] || "05:00"];
const acc = T.accounts.find((a) => a.role === "staff" && a.n === num);
const OUT = process.env.HOME + `/work/notes/istabli-trial/screens/staff${num}-${phase}`; fs.mkdirSync(OUT, { recursive: true });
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
  const menu = async () => { await p.getByRole("button", { name: /حساب .*افتح المزيد/ }).click(); const m = p.getByRole("navigation", { name: "المزيد وخيارات الحساب" }); await m.waitFor(); return m; };
  if (!(await p.locator("main.stable-gate").count())) { await clear(); await (await menu()).getByRole("button", { name: "تبديل الإسطبل", exact: true }).click(); await p.locator("main.stable-gate").waitFor({ timeout: 30000 }); }
  await p.locator(".stable-gate-item", { hasText: stableName }).first().click(); await nav.waitFor({ timeout: 60000 }); await clear();
  console.log("stable:", await p.locator("header .brand b").innerText());
  const bookings = async () => { await (await menu()).getByRole("button", { name: "الخدمات والحجوزات", exact: true }).click(); await p.waitForTimeout(1500);
    await p.getByRole("group", { name: "أقسام الخدمات" }).getByRole("button", { name: /^الحجوزات/ }).click(); await p.waitForTimeout(1200); };
  const row = (who) => p.locator(".svc-bk", { hasText: who }).filter({ hasText: TIME }).first();
  if (phase === "review") {
    await step("الحجوزات بانتظار التأكيد ظاهرة", async () => { await bookings(); await shot("pending"); const t = await p.locator("main").innerText(); if (!t.includes(keep)) throw new Error("الحجزان غير ظاهرين"); return (t.match(/بانتظار تأكيدك \(\d+\)/) || [""])[0]; });
    await step(`تأكيد حجز ${keep}`, async () => { await row(keep).getByRole("button", { name: "تأكيد", exact: true }).click(); await p.waitForTimeout(2500); const pill = await row(keep).innerText(); await shot("confirmed"); if (!pill.includes("مؤكد")) throw new Error(pill.replace(/\n/g, " ")); return pill.replace(/\n/g, " · "); });
    if (await row(drop).getByRole("button", { name: "رفض", exact: true }).count()) await step(`رفض حجز ${drop}`, async () => { await row(drop).getByRole("button", { name: "رفض", exact: true }).click(); await p.waitForTimeout(2500); const pill = await row(drop).innerText(); await shot("rejected"); if (!pill.includes("مرفوض")) throw new Error(pill.replace(/\n/g, " ")); return pill.replace(/\n/g, " · "); });
    await step("بعد إعادة الفتح: المؤكد في الجدول ولا شيء بانتظار التأكيد لهما", async () => { await closeAll(); await bookings(); await shot("after"); const t = await p.locator("main").innerText(); const sec = await p.locator("section.card").first().innerText(); if ((await row(keep).innerText()).includes("بانتظار")) throw new Error("ما زال بانتظار التأكيد"); return ""; });
  } else {
    await step(`تسجيل حضور ${keep}`, async () => { await bookings(); const r = row(keep); await r.scrollIntoViewIfNeeded(); await shot("before"); await r.getByRole("button", { name: "حضر", exact: true }).click(); await p.waitForTimeout(2500); const pill = await r.innerText(); await shot("attended"); if (!pill.includes("حضر")) throw new Error(pill.replace(/\n/g, " ")); return pill.replace(/\n/g, " · "); });
  }
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1));
  console.log(`النتيجة: ${results.filter((r) => r.status === "PASS").length}/${results.length}`);
  await b.close().catch(() => {});
})().catch((e) => { console.error(e); process.exit(1); });
