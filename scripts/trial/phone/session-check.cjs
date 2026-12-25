// فحص خطوة «الخروج قبل البدء» في تجربة الشاشات (scripts/trial/phone/session.cjs) على واجهة الاختبار المحلية، بلا جوال ولا خادم.
// كل حالة تضع التطبيق في شاشة كان السكربت القديم ينهار فيها بـ locator.click: Timeout، ثم تتأكد أننا نصل للرئيسية بلا حساب.
// التشغيل: npm test (ضمن فحوص الواجهة)، أو وحده: node scripts/trial/phone/session-check.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
process.chdir(path.join(__dirname, "../../.."));
// تشغيله وحده (بلا npm test): مكتبات المتصفح الآلي على هذا السيرفر كما في scripts/env.mjs.
{
  const libs = process.env.QA_CHROME_LIBS || path.join(require("node:os").homedir(), ".local/chromelibs/usr/lib/x86_64-linux-gnu");
  if (require("node:fs").existsSync(libs) && !(process.env.LD_LIBRARY_PATH || "").includes(libs)) {
    process.env.LD_LIBRARY_PATH = [libs, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
    process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = "1";
  }
}
const { launchBrowser, startVite } = require("../../ui-harness.cjs");
const { pickAction, readState, signOutToLanding, openAccountMenu, signIn, enterStable } = require("./session.cjs");

const base = process.env.QA_BASE_URL || `http://127.0.0.1:${process.env.QA_SESSION_PORT || 5186}`;
const app = (scenario, extra = "") => `${base}/tests/ui/app.html${scenario ? `?scenario=${scenario}${extra}` : ""}`;
const results = [];
let failed = 0;

// السكربت القديم: يضغط زر الحساب (بلا catch) متى وُجد التنقل أو main عنوانه فيه «إسطبل».
const oldPathClicksMissingButton = async (p) =>
  ((await p.getByRole("navigation", { name: "التنقل الرئيسي" }).count()) || (await p.getByRole("main", { name: /إسطبل/ }).count())) > 0
  && (await p.getByRole("button", { name: /حساب .*افتح المزيد/ }).count()) === 0;

async function main() {
  const server = await startVite(base, "/tests/ui/app.html", { error: "خادم واجهة الاختبار لم يعمل" });
  const browser = await launchBrowser();
  const run = async (name, fn) => {
    const context = await browser.newContext({ locale: "ar-SA", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); // إسطبلي: الفحص عربي، واللغة الافتراضية صارت تتبع لغة الجهاز.
    await context.route("**/*", (r) => (new URL(r.request().url()).origin === base ? r.continue() : r.abort()));
    const p = await context.newPage();
    const errors = []; p.on("pageerror", (e) => errors.push(e.message));
    const started = Date.now();
    try {
      const note = await fn(p);
      assert.deepEqual(errors, [], "أخطاء في الصفحة");
      results.push({ name, ok: true, ms: Date.now() - started, note }); console.log("✓", name, note ? `· ${note}` : "");
    } catch (e) { failed++; results.push({ name, ok: false, error: e.message }); console.log("✗", name, "·", e.message.split("\n")[0]); }
    await context.close();
  };
  const atLanding = async (p) => {
    assert.equal(await p.locator(".landing").count(), 1, "الصفحة الرئيسية ظاهرة");
    assert.equal(await p.locator(".account-menu-toggle").count(), 0, "لا حساب داخل");
    assert.equal(await p.locator("dialog[open]").count(), 0, "لا نوافذ مفتوحة");
  };
  const signedIn = async (p) => { await p.locator(".account-menu-toggle").waitFor({ timeout: 15000 }); };
  const quick = { timeout: 30000 };
  // الجولة تبدأ بعد قراءة «ما الجديد» (كما في tour-check).
  const tourOpen = async (p) => {
    await p.addInitScript((v) => localStorage.setItem("stables.release.read." + v, "yes"), require("../../../package.json").version);
    await p.goto(app("tour")); await signedIn(p); await p.getByRole("dialog", { name: "جولة في التطبيق", exact: true }).waitFor({ timeout: 15000 });
  };

  await run("بوابة اختيار الإسطبل (سبب الانهيار): خروج من زر البوابة", async (p) => {
    await p.goto(app("stable-pick")); await p.locator(".stable-gate").waitFor();
    assert.ok(await oldPathClicksMissingButton(p), "السكربت القديم كان سيضغط زر حساب غير موجود هنا");
    const trail = await signOutToLanding(p, quick); await atLanding(p);
    return trail.join(" ← ");
  });
  await run("شاشة الفتح البطيئة «فتح إسطبلي»: ينتظر ثم يخرج", async (p) => {
    await p.goto(app("startup", "&authDelay=3500&dataDelay=3600&readyDelay=3800")); await p.locator(".startup-screen").waitFor();
    assert.ok(await oldPathClicksMissingButton(p), "السكربت القديم كان سيضغط زر حساب غير موجود هنا");
    const trail = await signOutToLanding(p, quick); await atLanding(p);
    assert.ok(trail.some((t) => t.startsWith("open-menu")), "دخل التطبيق بعد الفتح ثم فتح القائمة");
    return trail.join(" ← ");
  });
  await run("داخل الإسطبل وقائمة الحساب متروكة مفتوحة", async (p) => {
    await p.addInitScript((v) => localStorage.setItem("stables.release.read." + v, "yes"), require("../../../package.json").version);
    await p.goto(app("")); await signedIn(p); await p.waitForTimeout(800);
    assert.equal(await p.locator("dialog[open]").count(), 0);
    await p.locator(".account-menu-toggle").click(); await p.locator("nav.account-popover").waitFor();
    // هذا ما كان يعلّق: الضغط على زر الحساب والقائمة مفتوحة تغطيه الخلفية.
    const blocked = await p.locator(".account-menu-toggle").click({ timeout: 1500, trial: true }).then(() => false, () => true);
    const trail = await signOutToLanding(p, quick); await atLanding(p);
    assert.equal(trail[0].split(":")[0], "menu-logout");
    return `${blocked ? "زر الحساب مغطّى، " : ""}${trail.join(" ← ")}`;
  });
  await run("نافذة «ما الجديد» ونافذة التعليمات فوق التطبيق", async (p) => {
    await p.goto(app("")); await signedIn(p);
    await p.waitForTimeout(800);
    const notes = await p.getByRole("dialog", { name: /^ما الجديد في/ }).count();
    if (!notes) { // لو أُغلقت تلقائيًا: نفتح نافذة التعليمات لنحصل على نافذة تغطي الشاشة
      await p.locator(".account-menu-toggle").click(); await p.getByRole("navigation", { name: "المزيد وخيارات الحساب" }).getByRole("button", { name: "التعليمات", exact: true }).click();
    }
    assert.ok(await p.locator("dialog[open]").count(), "نافذة مفتوحة قبل الخروج");
    const trail = await signOutToLanding(p, quick); await atLanding(p);
    assert.equal(trail[0].split(":")[0], "dismiss");
    return trail.join(" ← ");
  });
  await run("جولة التطبيق تغطي الشاشة", async (p) => {
    await tourOpen(p);
    const trail = await signOutToLanding(p, quick); await atLanding(p);
    assert.ok(trail.some((t) => t.startsWith("dismiss")));
    return trail.join(" ← ");
  });
  await run("تعذر التحقق من الجلسة: زر الخروج في الشاشة", async (p) => {
    await p.goto(app("waiting-session")); await p.getByRole("button", { name: "إعادة المحاولة", exact: true }).waitFor();
    const trail = await signOutToLanding(p, quick); await atLanding(p);
    assert.equal(trail[0].split(":")[0], "button-logout");
    return trail.join(" ← ");
  });
  await run("الرئيسية أصلًا: لا يضغط شيئًا", async (p) => {
    await p.goto(app("tour-guest")); await p.locator(".landing").waitFor();
    const trail = await signOutToLanding(p, quick); await atLanding(p);
    assert.deepEqual(trail.map((t) => t.split(":")[0]), ["done"]);
    return "";
  });
  await run("حالة لا خروج منها: رسالة واضحة بدل انهيار مبهم", async (p) => {
    await p.goto(app("restoring-session")); await p.locator(".startup-screen, .session-restoring").first().waitFor();
    const err = await signOutToLanding(p, { timeout: 4000 }).then(() => null, (e) => e);
    assert.ok(err, "يرمي خطأ"); assert.match(err.message, /تعذر الوصول للصفحة الرئيسية بلا حساب خلال 4 ث\. آخر حالة: loading/);
    return err.message;
  });
  await run("قائمة الحساب بعد الجولة، ورسالة واضحة في البوابة", async (p) => {
    await tourOpen(p);
    const m = await openAccountMenu(p); assert.equal(await m.getByRole("button", { name: "تسجيل الخروج", exact: true }).count(), 1);
    assert.equal(await (await openAccountMenu(p)).count(), 1, "القائمة المفتوحة تُرجع كما هي ولا تُغلق");
    await p.goto(app("stable-pick")); await p.locator(".stable-gate").waitFor();
    await assert.rejects(openAccountMenu(p), /قائمة الحساب غير موجودة في هذه الشاشة \(gate/);
    return "";
  });
  await run("readState على كل شاشة يطابق الفعل المتوقع", async (p) => {
    await p.goto(app("stable-pick")); await p.locator(".stable-gate").waitFor();
    const gate = await p.evaluate(readState); assert.equal(gate.phase, "gate"); assert.equal(pickAction(gate), "button-logout");
    await p.goto(app("tour-guest")); await p.locator(".landing").waitFor();
    assert.equal(pickAction(await p.evaluate(readState)), "done");
    return "";
  });

  // ───── الدخول وفتح الإسطبل (signIn / enterStable) كما تستعملها كل سكربتات الجوال ─────
  // الحسابات من بديل الخادم tests/ui/app-service.ts: member (مؤكَّد بلا إسطبل) و pending (بريده غير مؤكَّد).
  const fromLanding = async (p) => { await p.goto(app("tour-guest")); await p.locator(".landing").waitFor(); };
  const fast = async (promise) => { const t = Date.now(); const r = await promise; return { r, ms: Date.now() - t }; };
  await run("دخول بكلمة مرور خطأ: رسالة التطبيق نفسها بدل انتظار 90 ث", async (p) => {
    await fromLanding(p);
    const { r: err, ms } = await fast(signIn(p, { email: "member@example.test", password: "wrong-pass-1", timeout: 20000 }).then(() => null, (e) => e));
    assert.ok(err); assert.match(err.message, /^التطبيق رفض الدخول: /); assert.ok(ms < 10000, `خذ ${ms}ms`);
    return err.message;
  });
  await run("بريد غير مؤكَّد (شاشة بنفس كلاس البوابة): رسالة واضحة", async (p) => {
    await fromLanding(p);
    const err = await signIn(p, { email: "pending@example.test", password: "pending-pass-1", timeout: 20000 }).then(() => null, (e) => e);
    assert.ok(err); assert.match(err.message, /تأكيد البريد الإلكتروني/);
    assert.equal(await p.locator("main.stable-gate").count(), 1, "السكربت القديم كان يحسبها بوابة الإسطبلات");
    assert.equal(await p.locator(".stable-gate-item").count(), 0, "…ويضغط إسطبل غير موجود (locator.click: Timeout)");
    await signOutToLanding(p, quick); await atLanding(p);
    return err.message;
  });
  await run("حساب مؤكَّد بلا إسطبل: «أنشئ إسطبلك» تُعرف، وفتح الإسطبل يرمي فورًا، والخروج منها يرجع للرئيسية", async (p) => {
    await fromLanding(p);
    const landed = await signIn(p, { email: "member@example.test", password: "correct-horse-1", timeout: 20000 });
    assert.equal(landed.where, "no-stable"); assert.deepEqual(landed.stables, []);
    const { r: err, ms } = await fast(enterStable(p).then(() => null, (e) => e));
    assert.ok(err); assert.match(err.message, /الحساب ما له إسطبل/); assert.ok(ms < 3000, `خذ ${ms}ms`);
    const trail = await signOutToLanding(p, quick); await atLanding(p);
    assert.equal(trail[0].split(":")[0], "button-logout");
    return `${landed.label} · ${err.message}`;
  });
  await run("بوابة فيها إسطبلان: يفتح الإسطبل المطلوب بالاسم", async (p) => {
    await p.goto(app("stable-pick")); await p.locator(".stable-gate").waitFor();
    const s = await enterStable(p, { name: "مربط", timeout: 15000 });
    assert.equal(s.where, "app"); assert.match(s.stable, /مربط الفهد/);
    assert.equal(await p.getByRole("navigation", { name: "التنقل الرئيسي" }).count(), 1);
    // نفس الإسطبل مفتوح: ما يضغط شي
    assert.match((await enterStable(p, { name: "مربط" })).stable, /مربط الفهد/);
    return s.stable;
  });
  await run("بوابة: اسم إسطبل غير موجود يرمي برسالة فيها الموجود", async (p) => {
    await p.goto(app("stable-pick")); await p.locator(".stable-gate").waitFor();
    await assert.rejects(enterStable(p, { name: "غير موجود" }), /ما فيه إسطبل اسمه فيه «غير موجود»\. الموجود: إسطبل الريان، مربط الفهد/);
    return "";
  });
  await run("داخل إسطبل وطُلب غيره بلا «تبديل الإسطبل»: رسالة باسم الزر", async (p) => {
    await p.addInitScript((v) => localStorage.setItem("stables.release.read." + v, "yes"), require("../../../package.json").version);
    await p.goto(app("")); await signedIn(p); await p.waitForTimeout(800);
    await assert.rejects(enterStable(p, { name: "إسطبل ثاني" }), /«تبديل الإسطبل» في قائمة الحساب/);
    return "";
  });

  await browser.close();
  server?.kill();
  const out = process.env.QA_OUTPUT;
  if (out) { require("node:fs").mkdirSync(out, { recursive: true }); require("node:fs").writeFileSync(path.join(out, "phone-session-check.json"), JSON.stringify(results, null, 1)); }
  console.log(`${results.length - failed}/${results.length} نجح`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
