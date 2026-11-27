// Actual FeedbackPanel with an isolated fixture: the primary manager sets a report's status; other managers only follow it.
// إسطبلي: لا مزامنة حالة مع GitHub؛ الحالة وملاحظة الحل تُحفظان داخل التطبيق، فحُذفت من الفحص خطوات المزامنة.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  { launchBrowser, startVite } = require("./ui-harness.cjs");
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5199";
const output = path.resolve(process.env.QA_OUTPUT || "qa-results");
fs.mkdirSync(output, { recursive: true });
(async () => {
  const server = await startVite(base, "/tests/ui/feedback-status.html");
  let browser;
  try {
    browser = await launchBrowser();
    for (const width of [320, 390, 430]) {
      const p = await browser.newPage({ viewport: { width, height: 844 } });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.route("**/*", (r) =>
        new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
      );
      await p.goto(
        base + "/tests/ui/feedback-status.html?scenario=feedback-status",
        { waitUntil: "networkidle", timeout: 60000 },
      );
      const status = p.getByRole("combobox", { name: "حالة البلاغ", exact: true });
      const filter = p.getByLabel("تصفية حسب النوع");
      await filter.selectOption("suggestion");
      assert.equal(await p.locator(".feedback-note").count(),0);
      await filter.selectOption("problem");
      const pill = p.locator(".feedback-note .pill");
      await status.selectOption("resolved");
      assert.equal(await status.inputValue(), "resolved");
      const save = p.getByRole("button", { name: "حفظ", exact: true });
      assert.equal(await save.isDisabled(), false);
      await p
        .getByLabel("ملاحظة الحل (اختياري)", { exact: true })
        .fill("تم إصلاح سبب البلاغ التجريبي");
      await save.click();
      await p.getByRole("status").filter({ hasText: "تم حفظ البلاغ" }).waitFor();
      // إسطبلي: تغيّرت تسمية «بلاغ الحل» إلى «ملاحظة الحل»؛ تظهر عند الحل وتختفي عند إعادة الفتح.
      await p.getByText("ملاحظة الحل: تم إصلاح سبب البلاغ التجريبي", { exact: true }).waitFor();
      assert.equal(await pill.textContent(), "تم حلها");
      await status.selectOption("discussion");
      await pill.filter({ hasText: "قيد المعالجة" }).waitFor();
      assert.equal(await p.getByText(/ملاحظة الحل:/).count(), 0);
      // البلاغ محفوظ داخل التطبيق: لا ذكر لمستودع أو GitHub أو بريد، ولا زر مزامنة.
      assert.doesNotMatch(await p.locator(".feedback-panel").textContent(), /GitHub|المستودع|البريد|مزامنة/);
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      assert.deepEqual(errors, []);
      await p.screenshot({ path: path.join(output, `feedback-status-${width}.png`) });
      await p.close();
      console.log(
        "PASS primary status resolution note, reopen and fit " + width,
      );
    }
    const p = await browser.newPage();
    await p.goto(
      base +
        "/tests/ui/feedback-status.html?scenario=feedback-status&secondary=1",
      { waitUntil: "networkidle" },
    );
    await p.getByText("بلاغ اختبار الحالة", { exact: true }).waitFor();
    assert.equal(await p.getByRole("combobox", { name: "حالة البلاغ", exact: true }).count(), 0);
    assert.equal(await p.locator(".feedback-note .pill").textContent(), "جديدة");
    console.log(
      "PASS secondary administrators follow the status but cannot change it",
    );
  } finally {
    await browser?.close();
    server?.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
