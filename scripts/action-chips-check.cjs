// إسطبلي (مراجعة أمجد للفاتح، ١ ديسمبر): عدادات «يحتاج إجراء اليوم» رقم واسم فقط، بلا خط ملوّن فوق الرقم،
// والاسم يلتف داخل خانته ولا يخرج عنها («خدمات تنتظر التأكيد» و«Services awaiting confirmation»)
// على ٣٢٠ و٣٩٠ بكسل، بالعربية والإنجليزية، في المظهرين.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  { launchBrowser, startVite } = require("./ui-harness.cjs");
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5199";
const output = path.resolve(process.env.QA_OUTPUT || "qa-results");
fs.mkdirSync(output, { recursive: true });
(async () => {
  const server = await startVite(base, "/tests/ui/app.html");
  let browser;
  try {
    browser = await launchBrowser();
    for (const language of ["ar", "en"]) for (const theme of ["light", "dark"]) for (const width of [320, 390]) {
      const page = await browser.newPage({ locale: language === "ar" ? "ar-SA" : "en-US", viewport: { width, height: 844 }, isMobile: true, hasTouch: true });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/*", (r) => (new URL(r.request().url()).origin === base ? r.continue() : r.abort()));
      await page.addInitScript(({ language, theme, version }) => {
        localStorage.setItem("stables.language", language);
        localStorage.setItem("stables.theme", theme);
        localStorage.setItem("stables.release.read." + version, "yes");
        for (const who of ["guest", "qa"]) localStorage.setItem("stables.tour." + who, "9999");
      }, { language, theme, version: require("../package.json").version });
      await page.goto(base + "/tests/ui/app.html?scenario=follow-up", { timeout: 60000 });
      const chips = page.locator(".action-chips button");
      await chips.first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await chips.count(), 4);
      const tiles = await chips.evaluateAll((buttons) => buttons.map((button) => {
        const box = button.getBoundingClientRect(), style = getComputedStyle(button);
        const number = button.querySelector("b"), label = button.querySelector(".chip-label");
        const n = getComputedStyle(number), nb = number.getBoundingClientRect(), lb = label.getBoundingClientRect();
        const pseudo = ["::before", "::after"].map((p) => getComputedStyle(button, p).content);
        return {
          text: label.textContent,
          // لا خط ملوّن: لا عنصر زائف، ولا حد علوي غير حد الخانة نفسه، ولا تدرج أو ظل على الرقم أو الخانة.
          pseudo, topBorder: style.borderTopColor === style.borderBottomColor && style.borderTopWidth === style.borderBottomWidth,
          numberDecor: [n.borderTopStyle, n.borderBottomStyle, n.backgroundImage, n.boxShadow, style.backgroundImage],
          children: button.children.length, iconHidden: button.lastElementChild.matches("svg[aria-hidden=true]"),
          // الاسم داخل الخانة: لا يتجاوز حدودها ولا يُقص، ويلتف ولا يبقى سطرًا واحدًا عريضًا.
          inside: lb.left >= box.left - 0.5 && lb.right <= box.right + 0.5 && lb.bottom <= box.bottom + 0.5 && nb.top >= box.top - 0.5,
          overflow: button.scrollWidth > button.clientWidth + 1 || label.scrollWidth > label.clientWidth + 1,
          wrap: getComputedStyle(label).whiteSpace, align: getComputedStyle(label).textAlign,
          lineHeight: parseFloat(getComputedStyle(label).lineHeight) / parseFloat(getComputedStyle(label).fontSize),
        };
      }));
      for (const tile of tiles) {
        const where = `${language} ${theme} ${width} «${tile.text}»`;
        assert.deepEqual(tile.pseudo, ["none", "none"], where);
        assert.ok(tile.topBorder, where);
        assert.deepEqual(tile.numberDecor, ["none", "none", "none", "none", "none"], where);
        assert.equal(tile.children, 3, where); // إسطبلي (D-144): الرقم والاسم، ثم أيقونة زخرفية كالنموذج المعتمد.
        assert.ok(tile.iconHidden, where + ": أيقونة يقرؤها القارئ");
        assert.ok(tile.inside && !tile.overflow, where);
        assert.equal(tile.wrap, "normal", where);
        assert.equal(tile.align, "start", where);
        assert.ok(tile.lineHeight <= 1.3, where + " line-height " + tile.lineHeight);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.deepEqual(errors, []);
      await page.locator("section.silver-feature").first().screenshot({ path: path.join(output, `action-chips-${language}-${theme}-${width}.png`) });
      await page.close();
      console.log(`PASS action chips ${language} ${theme} ${width}`);
    }
  } finally {
    await browser?.close();
    server?.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
