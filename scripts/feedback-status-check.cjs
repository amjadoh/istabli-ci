// إسطبلي: مالك الإسطبل ونائبه يغيّران حالة البلاغ داخل الإسطبل.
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
      const p = await browser.newPage({locale:"ar-SA",  viewport: { width, height: 844 } });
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
      // إسطبلي (الجولة ٣٢، C-08، الصف 70): «تم الحل» بدل «تم حلها».
      assert.equal(await pill.textContent(), "تم الحل");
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
    const p = await browser.newPage({locale:"ar-SA"});
    for (const account of ["deputy", "employee", "owner", "viewer", "visitor"]) {
      await p.goto(base + "/tests/ui/feedback-status.html?scenario=feedback-status&account=" + account);
      await p.locator('main[data-account="'+account+'"]').waitFor({state:"attached"});
      const change = p.getByRole("combobox", {name:"حالة البلاغ", exact:true});
      // إسطبلي (الجولة ٢٥): توحيد المسميات: حالة البلاغ «تم الحل» (كانت «تمت المعالجة»).
      const resolve = p.getByRole("button", {name:"تم الحل", exact:true});
      if (account === "deputy") {
        await p.getByText("بلاغ اختبار الحالة", {exact:true}).waitFor();
        assert.equal(await resolve.isVisible(), true);
        await change.selectOption("discussion");
        await p.locator(".feedback-note .pill").filter({hasText:"قيد المعالجة"}).waitFor();
      } else {
        assert.equal(await change.count(), 0, account);
        assert.equal(await resolve.count(), 0, account);
        assert.equal(await p.getByRole("button",{name:"حفظ",exact:true}).count(), 0, account);
      }
      console.log("PASS stable report controls " + account);
    }
    await p.close();
  } finally {
    await browser?.close();
    server?.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
