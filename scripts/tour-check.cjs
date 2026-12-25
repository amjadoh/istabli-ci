// إسطبلي (الجولة ٩): نوافذ التطبيق تُغلق بزر «→ رجوع» بدل «إغلاق» (قرار النموذج المعتمد)، والنوافذ الأخرى ما زالت بـ«إغلاق»؛ الفحص يقبل الاسمين ويضغط الزر نفسه.
// First-run app tour on the real UI with isolated sample data: shown once, skippable, spotlights live controls, fits RTL phones.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { launchBrowser, startVite } = require("./ui-harness.cjs");
const base = process.env.QA_BASE_URL || `http://127.0.0.1:${process.env.QA_TOUR_PORT || 5402}`;
const output = path.resolve(process.env.QA_OUTPUT || "qa-results");
fs.mkdirSync(output, { recursive: true });
const version = require("../package.json").version;

async function open(browser, width, scenario, { releaseRead = true, height = 844 } = {}) {
  const context = await browser.newContext({locale:"ar-SA",  viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: "reduce" });
  await context.route("**/*", (r) => (new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort()));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  if (releaseRead) await page.addInitScript((v) => localStorage.setItem("stables.release.read." + v, "yes"), version);
  await page.goto(`${base}/tests/ui/app.html?scenario=${scenario}`);
  return { context, page, errors };
}
const tour = (page) => page.getByRole("dialog", { name: "جولة في التطبيق", exact: true });
async function fits(page, width) {
  const box = await page.locator(".tour-card").boundingBox();
  assert.ok(box && box.x >= 0 && box.x + box.width <= width + 1 && box.y >= 0 && box.y + box.height <= 845, JSON.stringify(box));
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= width + 1, "no horizontal scroll");
}

/** إسطبلي (العطل 93): البطاقة لا تغطي العنصر المضيء، إلا عنصرًا لا تسعه الشاشة معها. */
async function uncovered(page, height) {
  const [card, spot] = await Promise.all([page.locator(".tour-card").boundingBox(), page.locator(".tour-spot").boundingBox()]);
  const hidden = Math.min(card.y + card.height, spot.y + spot.height) - Math.max(card.y, spot.y);
  return hidden <= 0 || spot.height + card.height > height - 130 ? "" : `${Math.round(hidden)} من ${Math.round(spot.height)}`;
}

(async () => {
  const server = await startVite(base, "/tests/ui/app.html", { attempts: 80, error: "Tour fixture server did not start" });
  let browser;
  try {
    browser = await launchBrowser();
    // إسطبلي (العطل 93): جوال أقصر (مقاس السامسونج): كل خطوة يظهر عنصرها كاملًا والبطاقة بجانبه لا فوقه.
    for (const [scenario, height] of [["tour", 772], ["tour", 680], ["tour-owner", 772]]) {
      const { context, page } = await open(browser, 360, scenario, { height }), covered = [];
      await tour(page).getByRole("button", { name: "ابدأ الجولة", exact: true }).click();
      for (let i = 0; i < 20 && !/هيا نبدأ/.test(await tour(page).textContent()); i++) {
        const title = await tour(page).locator("h2").textContent();
        if (await page.locator(".tour-spot").waitFor({ timeout: 3000 }).then(() => true, () => false)) {
          const hidden = await uncovered(page, height);
          if (hidden) { covered.push(`${title}: ${hidden}`); await page.screenshot({ path: path.join(output, `tour-covered-${scenario}-${height}-${i}.png`) }); }
        }
        await tour(page).getByRole("button", { name: "التالي", exact: true }).click();
      }
      assert.deepEqual(covered, [], `البطاقة تغطي العنصر (${scenario}، ارتفاع ${height})`);
      await context.close();
    }
    for (const width of [320, 390, 430]) {
      // Manager: welcome → every section with a live spotlight → finale, saved once.
      const { context, page, errors } = await open(browser, width, "tour");
      await tour(page).waitFor();
      assert.match(await tour(page).textContent(), /مرحبًا يا مدير/);
      assert.match(await tour(page).textContent(), /تخطي/);
      await fits(page, width);
      await page.screenshot({ path: path.join(output, `tour-welcome-${width}.png`) });
      await tour(page).getByRole("button", { name: "ابدأ الجولة", exact: true }).click();
      const seen = [];
      for (let i = 0; i < 20; i++) {
        const text = await tour(page).textContent();
        if (/هيا نبدأ/.test(text)) break;
        const title = await tour(page).locator("h2").textContent();
        seen.push(title);
        await page.locator(".tour-spot").waitFor({ timeout: 3000 });
        await fits(page, width);
        const near = async (locator) => {
          const spot = await page.locator(".tour-spot").boundingBox(), box = await locator.boundingBox();
          return box && Math.abs(spot.y + 8 - Math.max(4 + 8, box.y)) < 4 && Math.abs(spot.x + 8 - Math.max(12, box.x)) < 4;
        };
        if (title === "تعديل بيانات الخيل") {
          const file = page.locator("dialog[open]").filter({ has: page.getByRole("button", { name: "تعديل", exact: true }) });
          assert.ok(await near(file.getByRole("button", { name: "تعديل", exact: true })), "the tour opens a horse file and points at «تعديل»");
          await page.screenshot({ path: path.join(output, `tour-horse-edit-${width}.png`) });
        }
        // إسطبلي (العطل 70): المخزون فيه أصناف، فتشير الجولة إلى صنف منها ولا تقول «لا توجد أصناف».
        if (title === "المخزون وتعديل الأصناف") {
          assert.doesNotMatch(text, /لا توجد أصناف/);
          assert.ok(await near(page.locator("[data-tour=stock-item]").first()), "the tour points at a stock item");
          await page.screenshot({ path: path.join(output, `tour-stock-${width}.png`) });
        }
        if (title === "كشف الحساب وتصحيح الدفعات") {
          assert.ok(await page.getByRole("dialog", { name: "كشف الحساب والدفعات" /* إسطبلي (الجولة ٣٢، A-08، الصف 157): اسم واحد للكشف في النافذة والأزرار، كان «كشف حساب الخيل» */, exact: true }).isVisible(), "the statement is open behind the tour");
          await page.screenshot({ path: path.join(output, `tour-statement-${width}.png`) });
        }
        if (title === "قائمة حسابك") {
          assert.ok(await page.locator(".account-popover").isVisible(), "the account menu is open while explained");
          await page.screenshot({ path: path.join(output, `tour-menu-${width}.png`) });
        }
        await tour(page).getByRole("button", { name: "التالي", exact: true }).click();
      }
      // إسطبلي: صار قسم «التحصيل» «الدفعات المستلمة» حسب القاموس (قرار أمجد ٢٩ نوفمبر).
      for (const title of ["كل الأقسام في متناول يدك", "مهام اليوم", "إضافة خيل", "تعديل بيانات الخيل", "المخزون وتعديل الأصناف", "الدفعات المستلمة", "كشف الحساب وتصحيح الدفعات", "المصروفات", "سجل الملاك", "قائمة حسابك"])
        assert.ok(seen.includes(title), title + " missing from " + seen.join("، "));
      await page.screenshot({ path: path.join(output, `tour-finale-${width}.png`) });
      await tour(page).getByRole("button", { name: "هيا نبدأ", exact: true }).click();
      await tour(page).waitFor({ state: "detached" });
      assert.equal(await page.locator("dialog[open]").count(), 0, "the tour closes what it opened");
      assert.deepEqual(await page.evaluate(() => window.__tourQA()), [2], "finishing is saved on the profile once");
      // Replay from the account menu, then skip.
      await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
      await page.getByRole("button", { name: "جولة في التطبيق", exact: true }).click();
      await tour(page).getByRole("button", { name: "تخطي", exact: true }).click();
      await tour(page).waitFor({ state: "detached" });
      assert.deepEqual(errors, []);
      await context.close();

      // Owner: a shorter tour over the owner's own pages.
      const owner = await open(browser, width, "tour-owner");
      await tour(owner.page).waitFor();
      await tour(owner.page).getByRole("button", { name: "ابدأ الجولة", exact: true }).click();
      const ownerTitles = [];
      for (let i = 0; i < 12; i++) {
        if (/هيا نبدأ/.test(await tour(owner.page).textContent())) break;
        ownerTitles.push(await tour(owner.page).locator("h2").textContent());
        await fits(owner.page, width);
        await tour(owner.page).getByRole("button", { name: "التالي", exact: true }).click();
      }
      // إسطبلي (الجولة ٢٥): «طلب إيواء» اسم واحد لطلب المالك والزائر والإشعار (التدقيق، الصف ٦).
      assert.ok(ownerTitles.includes("طلب إيواء") /* إسطبلي (الجولة ٣٢، C-19): «طلب إيواء» بدل «طلب إيواء خيل» */ && ownerTitles.includes("حسابك ودفعاتك"), ownerTitles.join("، "));
      assert.ok(!ownerTitles.includes("المصروفات"), "owners do not tour staff pages");
      assert.deepEqual(owner.errors, []);
      await owner.context.close();

      // A brand-new stable: no horses yet, so the tour points at "add horse" and says what will appear.
      const fresh = await open(browser, width, "tour-empty");
      await tour(fresh.page).waitFor();
      await tour(fresh.page).getByRole("button", { name: "ابدأ الجولة", exact: true }).click();
      for (let i = 0; i < 12 && (await tour(fresh.page).locator("h2").textContent()) !== "تعديل بيانات الخيل"; i++)
        await tour(fresh.page).getByRole("button", { name: "التالي", exact: true }).click();
      await tour(fresh.page).getByText(/لا توجد خيل حتى الآن/).waitFor();
      const add = await fresh.page.locator('.round-add[aria-label="إضافة خيل"]').boundingBox(), spot = await fresh.page.locator(".tour-spot").boundingBox();
      assert.ok(Math.abs(spot.x + 8 - add.x) < 3 && Math.abs(spot.y + 8 - add.y) < 3, "the empty stable is pointed to the add-horse button");
      await fits(fresh.page, width);
      await fresh.page.screenshot({ path: path.join(output, `tour-empty-horse-${width}.png`) });
      assert.deepEqual(fresh.errors, []);
      await fresh.context.close();

      // إسطبلي: قبل الدخول لا تُفتح جولة تلقائياً. التعريف بالتطبيق اختياري: يختار الزائر فئته فيرى خدماتها بالصور ثم زر البدء.
      const guest = await open(browser, width, "tour-guest");
      await guest.page.locator(".welcome .choices").waitFor();
      await guest.page.waitForTimeout(600);
      assert.equal(await tour(guest.page).count(), 0, "no tour opens by itself before sign-in");
      assert.equal(await guest.page.locator(".welcome .choice-card").count(), 3);
      assert.deepEqual(guest.errors, []);
      await guest.context.close();

      // إسطبلي: أول دخول وملاحظات الإصدار غير مقروءة: «ما الجديد» أولاً، والجولة بعد إغلاقه (كانت تُفتح فوقه في اللحظة نفسها).
      if (width === 390) {
        const first = await open(browser, width, "tour", { releaseRead: false });
        const release = first.page.getByRole("dialog", { name: /^ما الجديد في/ });
        await release.waitFor();
        await first.page.waitForTimeout(500);
        assert.equal(await tour(first.page).count(), 0, "the tour waits until the release notes are closed");
        await first.page.screenshot({ path: path.join(output, `tour-after-release-notes-${width}.png`) });
        await release.getByRole("button", {name:/^(إغلاق|رجوع)$/}).click();
        await tour(first.page).waitFor();
        assert.equal(await release.count(), 0, "the release notes are closed before the tour starts");
        assert.deepEqual(first.errors, []);
        await first.context.close();
      }

      // Members who already took the tour never see it again on start.
      const done = await open(browser, width, "follow-up");
      await done.page.getByRole("navigation", { name: "التنقل الرئيسي" }).waitFor();
      await done.page.waitForTimeout(400);
      assert.equal(await tour(done.page).count(), 0);
      await done.context.close();
      console.log("PASS tour", width);
    }
  } finally {
    await browser?.close();
    server?.kill();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
