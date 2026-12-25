// إسطبلي: مشتريات المخزون ضمن المصروفات في المالية.
const assert = require("node:assert/strict"),
  { launchBrowser, startVite } = require("./ui-harness.cjs");
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5198";
(async () => {
  let browser;
  const server = await startVite(base, "/tests/ui/app.html");
  try {
    browser = await launchBrowser();
    for (const width of [320, 390, 430]) {
      const p = await browser.newPage({locale:"ar-SA",  viewport: { width, height: 844 } });
      await p.route("**/*", (r) =>
        new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
      );
      await p.addInitScript(
        (v) => localStorage.setItem("stables.release.read." + v, "yes"),
        require("../package.json").version,
      );
      // The fixture consumes feed in October 2026; freeze the browser there so the
      // horse card's current-month feeding cost does not depend on the real date.
      await p.clock.install({ time: new Date("2026-10-17T12:00:00Z") });
      await p.goto(base + "/tests/ui/app.html?scenario=fifo", {
        waitUntil: "networkidle",
        timeout: 60000,
      });
      const nav = p.getByRole("navigation", { name: "التنقل الرئيسي" });
      await nav.getByRole("button", { name: "المخزون", exact: true }).click();
      assert.equal(await p.getByRole("button", { name: /^شراء / }).count(), 0);
      await nav.getByRole("button", { name: "المالية", exact: true }).click();
      await p
        .getByRole("tab", { name: "مشتريات المخزون", exact: true })
        .click();
      await p
        .getByRole("button", { name: "شراء شعير تجريبي", exact: true })
        .click();
      const form = p.getByRole("dialog");
      await form.getByLabel(/الكمية المشتراة/).fill("10");
      await form.getByLabel(/إجمالي المبلغ المدفوع/).fill("150");
      await form.getByLabel(/تاريخ الشراء والسداد/).fill("2026-10-16");
      await form.getByLabel("المورد", { exact: true }).fill("مورد اختباري");
      await form.getByLabel("رقم الفاتورة", { exact: true }).fill("QA-150");
      await form
        .getByRole("button", { name: "حفظ" /* إسطبلي (الجولة ٣٢، B-27، الجدول الصف 12): زر النموذج «حفظ»، كان «حفظ ومتابعة» */, exact: true })
        .click();
      await form.waitFor({ state: "detached" });
      let s = await p.evaluate(() => window.__stablesQA());
      assert.equal(s.mealTypes[0].currentStock, 13);
      assert.equal(
        s.mealTypes[0].feedBatches.reduce((n, b) => n + b.remainingCents, 0),
        18000,
      );
      assert.equal(s.expenses.length, 2);
      assert.equal(
        s.expensePayments.reduce((n, x) => n + x.amount, 0),
        250,
      );
      await p.evaluate(() => window.__fifoQAConsume());
      s = await p.evaluate(() => window.__stablesQA());
      assert.equal(s.mealTypes[0].currentStock, 8);
      assert.equal(
        s.mealTypes[0].feedBatches.reduce((n, b) => n + b.remainingCents, 0),
        12000,
      );
      const movement = s.inventoryTransactions.find(
        (x) => x.movementKind === "feeding",
      );
      assert.equal(movement.breakdown[0].batchCostCents, 6000);
      assert.equal(s.expenses.length, 2);
      assert.equal(s.expensePayments.length, 2);
      await nav.getByRole("button", { name: "الخيل", exact: true }).click();
      await p
        .locator(".horse-card")
        .filter({ hasText: "خيل اختبار الدفعات" })
        .click();
      await p.getByRole("dialog").waitFor();
      await p.getByRole("dialog").getByRole("button", { name: "عرض التفاصيل", exact: true }).click();
      // \u0625\u0633\u0637\u0628\u0644\u064a: \u0635\u0627\u0631\u062a \u062a\u0643\u0644\u0641\u0629 \u0627\u0644\u062a\u063a\u0630\u064a\u0629 \u0641\u064a \u062a\u0641\u0627\u0635\u064a\u0644 \u0627\u0644\u062e\u064a\u0644 \u0633\u0637\u0631\u064b\u0627 \u0648\u0627\u062d\u062f\u064b\u0627 \u00ab\u0635\u064f\u0631\u0641 \u0644\u0644\u062e\u064a\u0644 \u2026 \u0631.\u0633\u00bb \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0627\u0644\u0645\u0633\u062c\u0644 \u0628\u0642\u064a\u0645\u0629 \u062f\u0641\u0639\u0627\u062a\u0647\u060c \u0628\u062f\u0644 \u062c\u062f\u0648\u0644 \u0627\u0644\u0623\u0635\u0646\u0627\u0641.
      const cost = await p
        .getByRole("dialog")
        .locator('[data-figure="food"]')
        .innerText();
      assert.match(cost.replace(/[\u2066-\u2069]/g, ""), /\u0635\u064f\u0631\u0641 \u0644\u0644\u062e\u064a\u0644\s+60\.00\s+\u0631\.\u0633/);
      await p.screenshot({ path: `qa-results/feed-batches-${width}.png` });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      await p.close();
      console.log(
        "PASS expenses-only FIFO purchase, horse cost 60, stock 120, and no duplicate cash " +
          width,
      );
    }
  } finally {
    await browser?.close();
    server?.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
