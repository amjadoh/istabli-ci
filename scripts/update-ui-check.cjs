// بطاقة «تحديث التطبيق» الحقيقية (src/updates.tsx) مع جهة أصلية مصطنعة: في المتصفح لا تظهر، وفي تطبيق أندرويد
// تعرض الإصدار المثبت، تتحقق، تنزّل مع نسبة التقدم، وتفتح التثبيت. التحديث لا يحجب التطبيق في أي حالة.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  { launchBrowser, startVite } = require("./ui-harness.cjs");
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5199";
const output = path.resolve(process.env.QA_OUTPUT || "qa-results");
fs.mkdirSync(output, { recursive: true });
(async () => {
  const server = await startVite(base, "/tests/ui/update.html");
  let browser;
  try {
    browser = await launchBrowser();
    const open = async (scenario, width = 390) => {
      const p = await browser.newPage({locale:"ar-SA",  viewport: { width, height: 844 } });
      p.errors = [];
      p.on("pageerror", (e) => p.errors.push(e.message));
      await p.route("**/*", (r) => (new URL(r.request().url()).origin === base ? r.continue() : r.abort()));
      await p.goto(`${base}/tests/ui/update.html?scenario=${scenario}`, { waitUntil: "networkidle", timeout: 60000 });
      await p.locator("#app-content").waitFor();
      return p;
    };
    const probe = async (p) => JSON.parse(await p.locator("#probe").textContent());
    const open_ = { blocked: false, checking: false, verified: true, canChooseChannel: false };
    const check = (p) => p.getByRole("button", { name: "تحقّق من التحديث", exact: true });

    let p = await open("web");
    assert.equal(await p.locator(".update-card").count(), 0);
    assert.deepEqual(await probe(p), { enabled: false, ...open_ });
    assert.deepEqual(await p.evaluate(() => window.updateCalls), []);
    assert.deepEqual(p.errors, []);
    await p.close();
    console.log("PASS the update card never appears on the web and nothing is fetched");

    // إسطبلي: عند تشغيل خادم الفحص بعلم المتجر يظل المحتوى ظاهرًا ولا يُستدعى المحدّث.
    if (process.env.VITE_ANDROID_DISTRIBUTION === "play") {
      p = await open("available", 320);
      assert.equal(await p.locator(".update-card").count(), 0);
      assert.deepEqual(await probe(p), {enabled: false, ...open_});
      assert.deepEqual(await p.evaluate(() => window.updateCalls), []);
      assert.deepEqual(p.errors, []);
      await p.close();
      console.log("PASS Play opens without the updater");
      return;
    }

    for (const width of [320, 390, 430]) {
      p = await open("available", width);
      const card = p.locator(".update-card");
      await card.getByRole("heading", { name: "تحديث التطبيق", exact: true }).waitFor();
      await card.getByText("الإصدار المثبّت: 0.2.0", { exact: true }).waitFor();
      // الفحص الهادئ عند الفتح أظهر الإصدار الجديد وملاحظاته، والتطبيق مفتوح خلاله.
      await card.getByText("يتوفر إصدار أحدث: 0.3.0", { exact: true }).waitFor();
      await card.getByText(/تحسينات في الحجوزات/).waitFor();
      assert.deepEqual(await probe(p), { enabled: true, ...open_ });
      assert.equal(await check(p).count(), 0);
      await card.getByRole("button", { name: "تنزيل التحديث وتثبيته", exact: true }).click();
      await card.getByText("جارٍ تنزيل التحديث · 40%", { exact: true }).waitFor();
      assert.deepEqual(await probe(p), { enabled: true, ...open_ });
      await card.getByText(/فعّل «السماح من هذا المصدر» لتطبيق «إسطبلي»/).waitFor();
      await card.getByRole("button", { name: "تثبيت التحديث", exact: true }).click();
      await card.getByText(/اختر «تحديث» في شاشة أندرويد/).waitFor();
      assert.deepEqual(await p.evaluate(() => window.updateCalls), [
        "manifest https://istabli.web.app/app/latest.json",
        "download https://istabli.web.app/app/istabli-0.3.0.apk 64 6000000 3 0.3.0", "install",
        "download https://istabli.web.app/app/istabli-0.3.0.apk 64 6000000 3 0.3.0", "install",
      ]);
      await p.screenshot({ path: path.join(output, `update-card-${width}.png`) });
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), JSON.stringify(await p.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).map((e) => [e.tagName, e.className, Math.round(e.getBoundingClientRect().left), Math.round(e.getBoundingClientRect().right)]))));
      assert.deepEqual(p.errors, []);
      await p.close();
      console.log("PASS an available update downloads with progress and opens the installer at " + width);
    }

    p = await open("latest");
    await p.locator(".update-card").getByText("الإصدار المثبّت: 0.2.0", { exact: true }).waitFor();
    assert.equal(await p.getByRole("status").count(), 0);
    await check(p).click();
    await p.getByRole("status").filter({ hasText: "تستخدم أحدث إصدار من التطبيق." }).waitFor();
    assert.equal(await p.getByRole("button", { name: /تنزيل/ }).count(), 0);
    await p.close();
    console.log("PASS the installed version is reported as the latest only after a manual check");

    for (const [scenario, text] of [["invalid", "تعذر قراءة وصف التحديث المنشور. أعد المحاولة لاحقًا."], ["offline", "تعذر التحقق من التحديث. تحقق من الاتصال بالإنترنت ثم أعد المحاولة."]]) {
      p = await open(scenario);
      await check(p).waitFor();
      // الفحص الهادئ عند الفتح لا يعرض خطأ ولا يحجب شيئاً.
      assert.equal(await p.getByRole("alert").count(), 0);
      assert.deepEqual(await probe(p), { enabled: true, ...open_ });
      await check(p).click();
      await p.getByRole("alert").filter({ hasText: text }).waitFor();
      assert.equal(await p.getByRole("button", { name: /تنزيل/ }).count(), 0);
      assert.equal((await p.evaluate(() => window.updateCalls)).some((c) => c.startsWith("download")), false);
      assert.equal(await check(p).isEnabled(), true);
      await p.close();
    }
    console.log("PASS an invalid or unreachable manifest never downloads and shows a clear message on manual check only");

    p = await open("broken");
    await p.getByRole("button", { name: "تنزيل التحديث وتثبيته", exact: true }).click();
    await p.getByRole("alert").filter({ hasText: "تعذر تنزيل التحديث أو التحقق منه. أعد المحاولة." }).waitFor();
    assert.equal(await p.getByRole("button", { name: "تنزيل التحديث وتثبيته", exact: true }).isEnabled(), true);
    assert.equal((await p.evaluate(() => window.updateCalls)).includes("install"), false);
    await p.close();
    console.log("PASS a failed download never opens the installer and can be retried");
  } finally {
    await browser?.close();
    server?.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
