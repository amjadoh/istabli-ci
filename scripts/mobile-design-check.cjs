// إسطبلي: هندسة عنوان المهمة وتباين عناصر الهوية كما يرسمها المتصفح فعليًا.
const assert = require("node:assert/strict");
const { colors } = require("../brand.json");

function luminance(rgb) {
  const [r, g, b] = rgb.map(value => {
    const s = value / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

async function checkContrast(locator, accent, accentProperty = "color") {
  const sample = await locator.evaluate(el => {
    const style = getComputedStyle(el);
    let parent = el;
    while (parent && getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)") parent = parent.parentElement;
    return { color: style.color, backgroundColor: getComputedStyle(parent).backgroundColor };
  });
  const rgb = css => css.match(/\d+/g).map(Number);
  const expected = accent.slice(1).match(/../g).map(hex => parseInt(hex, 16));
  assert.deepEqual(rgb(sample[accentProperty]), expected, String(locator));
  const [dark, light] = Object.values(sample).map(css => luminance(rgb(css))).sort((a, b) => a - b);
  const ratio = (light + 0.05) / (dark + 0.05);
  assert.ok(ratio >= 4.5, `${locator}: ${ratio.toFixed(2)}:1`);
  return ratio;
}

async function checkTaskWidths(page) {
  await page.evaluate(async () => {
    const { inspectQA, execute } = await import("/tests/ui/app-service.ts");
    const horse = inspectQA().horses.find(h => h.id === "overdue");
    await execute({ action: "horse.save", id: horse.id, data: { ...horse, name: "ريح الشمال" } });
  });
  const titles = page.locator(".task-text b");
  await titles.filter({ hasText: "تحصيل متأخرات ريح الشمال" }).getByText("عاجل").waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (let width = 320; width <= 430; width++) {
    await page.setViewportSize({ width, height: 844 });
    const clipped = await titles.evaluateAll(elements => elements.filter(title => {
      const box = title.getBoundingClientRect();
      const tag = title.querySelector(".task-tag");
      const badge = tag.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(title.firstChild);
      const fragments = [...range.getClientRects()];
      // إذا اتسع العنوان وحده، تلتف الشارة قبله حتى لا تسحب آخر كلمة إلى سطر جديد.
      if (fragments.length > 1) {
        tag.hidden = true;
        const fitsOnOneLine = range.getClientRects().length === 1;
        tag.hidden = false;
        if (fitsOnOneLine) return true;
      }
      return title.scrollWidth > title.clientWidth || badge.left < box.left - 1 || badge.right > box.right + 1 ||
        fragments.some(line => {
          const center = (line.top + line.bottom) / 2;
          const sameRow = center >= badge.top && center <= badge.bottom;
          return line.left < box.left - 1 || line.right > box.right + 1 ||
            (sameRow && line.right > badge.left - 2 && line.left < badge.right + 2);
        });
    }).map(el => el.textContent));
    assert.deepEqual(clipped, [], `عنوان مقصوص أو متداخل مع الشارة عند ${width}px`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

module.exports = async function checkMobileDesign(browser, base) {
  for (const theme of ["dark", "light"]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    try {
      await page.route("**/*", r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
      await page.addInitScript(({ theme, version }) => {
        localStorage.setItem("stables.theme", theme);
        localStorage.setItem("stables.release.read." + version, "yes");
        for (const who of ["guest", "qa"]) localStorage.setItem("stables.tour." + who, "9999");
      }, { theme, version: require("../package.json").version });
      await page.clock.setFixedTime(new Date("2026-11-27T12:00:00Z"));
      const open = scenario => page.goto(base + "/tests/ui/app.html?scenario=" + scenario);
      const { accent } = colors[theme];
      await open("follow-up");
      await page.locator(".task-list button").first().waitFor();
      await checkTaskWidths(page);
      const ratios = [];
      ratios.push(await checkContrast(page.locator(".section-heading h1"), accent));
      ratios.push(await checkContrast(page.locator(".bottom-nav button.active"), accent));
      await open("services&role=admin");
      await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
      await page.getByRole("button", { name: "الخدمات والحجوزات" }).click();
      ratios.push(await checkContrast(page.locator(".svc-tabs button[aria-pressed=true]"), accent));
      await open("tour-guest");
      await page.getByRole("button", { name: /^تسجيل دخول الأعضاء/ }).click();
      const dialog = page.getByRole("dialog");
      ratios.push(await checkContrast(dialog.getByRole("heading"), accent));
      const primary = dialog.locator("button[type=submit]");
      ratios.push(await checkContrast(primary, accent, "backgroundColor"));
      const border = await dialog.locator(".login-logo").evaluate(el => {
        const style = getComputedStyle(el);
        return [style.borderTopColor, style.borderTopStyle, style.borderTopWidth];
      });
      assert.deepEqual(border, [await primary.evaluate(el => getComputedStyle(el).backgroundColor), "solid", "1px"]);
      console.log(`PASS ${theme}: task titles 320–430px, minimum accent contrast ${Math.min(...ratios).toFixed(2)}:1`);
    } finally {
      await page.close();
    }
  }
};
