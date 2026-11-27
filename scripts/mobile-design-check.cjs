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
  // إسطبلي: الاسم في بيانات الشاشة نفسها، بما فيها عند إعادة تحميل وحدات Vite.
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

async function checkVisitorWidths(page, name) {
  for (let width = 320; width <= 430; width++) {
    await page.setViewportSize({width, height:width === 320 ? 700 : 844});
    const problem = await page.evaluate(() => {
      const main = document.querySelector("main");
      for (const el of main.querySelectorAll("h1,h2,p,b,small,.service-list li,.public-description,.choice-card,button,a.button,.action-link")) {
        if (!el.getClientRects().length || !el.clientWidth) continue;
        if (el.scrollWidth > el.clientWidth + 1) return el.textContent;
        if (el.matches("button,a.button,.action-link") && el.getBoundingClientRect().height < 47.9) return el.textContent;
      }
      return document.documentElement.scrollWidth > innerWidth + 1 ? "عرض الصفحة" : "";
    });
    assert.equal(problem, "", name + " " + width);
  }
  await page.setViewportSize({width:390,height:844});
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
      const { accent, ink } = colors[theme];
      await open("follow-up&taskWidth=1");
      await page.locator(".task-list button").first().waitFor();
      await checkTaskWidths(page);
      const ratios = [];
      ratios.push(await checkContrast(page.locator(".section-heading h1"), ink));
      ratios.push(await checkContrast(page.locator(".bottom-nav button.active"), ink));
      // إسطبلي (قرار أمجد 2026-11-27): النص أبيض، لكن الحالة المالية تحتفظ بلونها: المتأخر والسالب أحمر، والمسدد والموجب أخضر.
      const tones = await page.evaluate(() => {
        const app = document.querySelector(".app"), out = {};
        for (const [name, html] of [["bad", '<span class="pill red">متأخر</span>'], ["bad", '<b class="value-negative"><bdi>-1</bdi></b>'], ["good", '<span class="pill green">مسدد</span>'], ["good", '<b class="pos"><bdi>1</bdi></b>']]) {
          const box = document.createElement("div"); box.innerHTML = html; app.appendChild(box);
          const leaf = box.querySelector("bdi") || box.firstElementChild;
          (out[name] ||= []).push(getComputedStyle(leaf).color); box.remove();
        }
        return out;
      });
      const rgbOf = hex => "rgb(" + hex.slice(1).match(/../g).map(d => parseInt(d, 16)).join(", ") + ")";
      assert.deepEqual(tones.bad, [rgbOf(colors[theme].danger), rgbOf(colors[theme].danger)], "المتأخر والسالب بلون الخطر");
      assert.deepEqual(tones.good, [rgbOf(colors[theme].ok), rgbOf(colors[theme].ok)], "المسدد والموجب بلون السليم");
      await open("services&role=admin");
      await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
      await page.getByRole("button", { name: "الخدمات والحجوزات" }).click();
      ratios.push(await checkContrast(page.locator(".svc-tabs button[aria-pressed=true]"), ink));
      await open("tour-guest");
      // إسطبلي: يجب أن يبقى الختم بكامله داخل الرأس ومعه مسافة فوق الكتابة.
      const mark = page.locator("header .brand img");
      const fits = await mark.evaluate(img => {
        const style = getComputedStyle(img), rect = img.getBoundingClientRect(), bar = img.closest("header").getBoundingClientRect();
        return img.complete && img.naturalWidth > 0 && style.objectFit === "contain" &&
          parseFloat(style.paddingTop) >= 2 && rect.top >= bar.top && rect.bottom <= bar.bottom;
      });
      assert.ok(fits, "الشعار ظاهر كاملًا في رأس الصفحة");
      ratios.push(await checkContrast(page.locator(".landing-head h1"), ink));
      await checkVisitorWidths(page, "الترحيب");
      await page.getByRole("button",{name:"تصفح الإسطبلات",exact:true}).click();
      await page.locator(".directory-card").first().waitFor();
      await checkVisitorWidths(page, "الدليل");
      await page.locator('[data-stable="qa_public_a"]').click();
      await page.locator(".public-actions").waitFor();
      await checkVisitorWidths(page, "صفحة الإسطبل");
      await open("tour-guest");
      await page.getByRole("button", { name: /^دخول الأعضاء/ }).click();
      const dialog = page.getByRole("dialog");
      ratios.push(await checkContrast(dialog.getByRole("heading"), ink));
      const primary = dialog.locator("button[type=submit]");
      ratios.push(await checkContrast(primary, ink));
      const border = await dialog.locator(".login-logo").evaluate(el => {
        const style = getComputedStyle(el);
        return [style.borderTopColor, style.borderTopStyle, style.borderTopWidth];
      });
      assert.deepEqual(border, ["rgb(" + accent.slice(1).match(/../g).map(d => parseInt(d, 16)).join(", ") + ")", "solid", "1px"]);
      console.log(`PASS ${theme}: task titles 320–430px, minimum text contrast ${Math.min(...ratios).toFixed(2)}:1`);
    } finally {
      await page.close();
    }
  }
};
