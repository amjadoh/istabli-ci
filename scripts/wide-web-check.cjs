// إسطبلي: فحص نسخة المتصفح العريضة (حاسب محمول ومكتبي) ببيانات مصطنعة داخل المتصفح (بلا خادم).
// الشريط الجانبي بعد الدخول، الشريط الرفيع قبل الدخول، الصفحة الرئيسية للحاسب ومستكشف التطبيق فيها، شبكات الشاشات، النوافذ في الوسط،
// ثم موقع الجوال قبل الدخول (٣٢٠ و٣٩٠ و٧٦٨: قائمة ☰، الأقسام، المستكشف باللمس، التذييل)، ووضع التطبيق الصريح.
// بالعربية والإنجليزية وبالمظهرين. ثم الحراسة: مقاس الجوال وغلاف أندرويد (WebView) لا يصلهما شيء من النسخة العريضة.
const assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs");
const { launchBrowser, startVite } = require("./ui-harness.cjs");
const { lowContrastTexts } = require("./mobile-design-check.cjs");
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5398";
const output = process.env.QA_OUTPUT || path.join(__dirname, "..", ".qa-results");
fs.mkdirSync(output, { recursive: true });
const version = require("../package.json").version;
const RAIL = 232;
// WIDE_WEB_PART=wide أو mobile يشغّل نصف الفحص وحده أثناء العمل (سطر النتيجة يذكر ذلك). التشغيل المعتمد بلا هذا المتغير: الكل.
const PART = process.env.WIDE_WEB_PART || "";
if (PART && PART !== "wide" && PART !== "mobile") throw new Error("WIDE_WEB_PART: wide أو mobile");
const part = (name, list) => (!PART || PART === name ? list : []);
const VIEWPORTS = [{ width: 1280, height: 800 }, { width: 1440, height: 900 }];
// مستكشف التطبيق: عدد إمكانات كل حساب، وزر كل تبويب.
const EXPLORER = [["stable", 7], ["owner", 4], ["visitor", 3]];
// الموقع العام قبل الدخول: روابط الرأس، وأعمدة التذييل الغني وصفه القانوني (كل رابط له وجهة موجودة).
const SITE_NAV = ["/", "/#explore", "/stables", "/knowledge"];
const FOOTER = [["product", ["/#explore-stable", "/#explore-owner", "/#explore-visitor", "/#explore"]], ["discover", ["/stables", "/knowledge", "/#faq"]], ["support", ["/about"]], ["company", ["/about", "/#privacy"]]];
const LEGAL = ["/privacy", "/terms", "/delete-account"];
const ARTICLES = ["boarding", "feeding", "first-lesson", "choosing", "statement", "record"];
// قائمة ☰ في موقع الجوال: روابط الرأس ثم أقسام الصفحة الرئيسية.
const SITE_MENU = [...SITE_NAV, "/#privacy", "/#phone", "/#faq"];
const ACCOUNTS = ["admin", "employee", "owner", "viewer", "visitor"];
const WEBVIEW = "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36";

// clock: false للصفحات التي تُفحص فيها مدة الحركة (الانتقال التلقائي في المستكشف) بوقت المتصفح الحقيقي.
// appView: يفتح الصفحات بمفتاح وضع التطبيق في العنوان (‎?view=app‎) كما يفعله من يريد شكل التطبيق في المتصفح.
async function newPage(browser, { viewport, language = "ar", theme = "dark", mobile = false, userAgent, clock = true, reducedMotion, appView = false, scale }) {
  const context = await browser.newContext({
    locale: language === "ar" ? "ar-SA" : "en-US", viewport,
    ...(mobile ? { isMobile: true, hasTouch: true } : {}), ...(userAgent ? { userAgent } : {}), ...(reducedMotion ? { reducedMotion } : {}), ...(scale ? { deviceScaleFactor: scale } : {}),
  });
  await context.route("**/*", (r) => (new URL(r.request().url()).origin === base ? r.continue() : r.abort()));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(({ theme, language, version }) => {
    localStorage.setItem("stables.theme", theme);
    localStorage.setItem("stables.language", language);
    localStorage.setItem("stables.release.read." + version, "yes");
    for (const who of ["guest", "qa"]) localStorage.setItem("stables.tour." + who, "9999");
  }, { theme, language, version });
  if (clock) await page.clock.setFixedTime(new Date("2026-11-27T12:00:00Z"));
  const open = async (scenario, route) => {
    await page.goto(`${base}/tests/ui/app.html?scenario=${scenario}${appView ? "&view=app" : ""}`);
    await page.locator(".app").first().waitFor();
    if (route) {
      await page.evaluate((to) => { history.pushState({}, "", to); dispatchEvent(new PopStateEvent("popstate")); }, route);
      await page.locator(".content.layer").waitFor();
    }
  };
  return { context, page, errors, open };
}
const box = (page, selector) => page.locator(selector).first().evaluate((el) => {
  const r = el.getBoundingClientRect();
  return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
});
const near = (a, b, tolerance = 1) => Math.abs(a - b) <= tolerance;
// إسطبلي: شريط «الموقع تحت الإنشاء» (من فرع التطبيق، الإعداد underConstruction في store-settings.json) يظهر قبل الدخول في المتصفح
// فوق شريط الموقع بعرض النافذة ولا يغطي شيئًا. يعيد أسفله (صفر إن كان الإعداد مطفأ) ليُقاس الشريط العلوي تحته مباشرة.
const UNDER_CONSTRUCTION = require("../store-settings.json").underConstruction === true;
async function constructionStrip(page, label, width) {
  const strip = page.locator(".app > .construction-banner");
  assert.equal(await strip.count(), UNDER_CONSTRUCTION ? 1 : 0, `${label}: شريط «الموقع تحت الإنشاء»`);
  if (!UNDER_CONSTRUCTION) return 0;
  const at = await box(page, ".app > .construction-banner");
  assert.ok((await strip.isVisible()) && near(at.left, 0) && near(at.width, width) && near(at.top, 0) && at.height >= 24 && at.height <= 64, `${label}: شريط «الموقع تحت الإنشاء» أعلى الصفحة بعرضها ${JSON.stringify(at)}`);
  assert.ok((await strip.innerText()).trim().length > 5, `${label}: نص شريط «الموقع تحت الإنشاء»`);
  assert.ok(await strip.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `${label}: نص شريط «الموقع تحت الإنشاء» مقصوص`);
  return at.bottom;
}

(async () => {
  const server = await startVite(base, "/tests/ui/app.html", { attempts: 80 });
  let browser;
  const passed = [];
  try {
    // إسطبلي: هذا الفحص يقصد الموقع (لا التطبيق)، فيفتح المتصفح بلا وضع التطبيق الذي تعمل به بقية الفحوص افتراضيًا (scripts/ui-harness.cjs).
    browser = await launchBrowser({ view: "site" });
    for (const viewport of part("wide", VIEWPORTS)) for (const theme of ["dark", "light"]) for (const language of ["ar", "en"]) {
      const label = `${viewport.width}×${viewport.height} ${theme} ${language}`;
      const rtl = language === "ar";
      const { context, page, errors, open } = await newPage(browser, { viewport, language, theme });
      const fits = async (name) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label} ${name}: الصفحة أعرض من النافذة`);
      const readable = async (name) => assert.deepEqual(await lowContrastTexts(page), [], `${label} ${name}: نص بلون قريب من خلفيته`);
      const wideRoot = async (name) => {
        assert.ok(await page.evaluate(() => document.documentElement.classList.contains("wide-web")), `${label} ${name}: الصنف wide-web غائب`);
        assert.equal(await page.locator("html").getAttribute("dir"), rtl ? "rtl" : "ltr", `${label} ${name}: الاتجاه`);
      };
      const shot = (name) => page.screenshot({ path: path.join(output, `wide-${name}-${viewport.width}-${theme}-${language}.png`) });
      // رأس الموقع العام وتذييله الغني في الصفحة المعروضة. current: الرابط المعلَّم في الرأس (أو فراغ).
      const siteChrome = async (name, current, sample = false) => {
        const nav = page.locator(".app > header > .site-nav a");
        assert.deepEqual(await nav.evaluateAll((list) => list.map((a) => a.getAttribute("href"))), SITE_NAV, `${label} ${name}: روابط الرأس`);
        assert.deepEqual(await nav.evaluateAll((list) => list.filter((a) => a.getAttribute("aria-current") === "page").map((a) => a.dataset.siteLink)), current ? [current] : [], `${label} ${name}: الرابط المعلَّم`);
        // شريط موقع بعرض النافذة: الشعار، الروابط، ثم مفتاح اللغة والدخول ودعوة واحدة؛ بلا عناصر التطبيق (جرس، حساب، تنقل سفلي أو جانبي، زر عائم).
        const bar = await box(page, ".app > header"), brandBox = await box(page, ".app > header > .brand"), navBox = await box(page, ".app > header > .site-nav"), loginBox = await box(page, ".app > header .header-login"), cta = await box(page, ".app > header .site-cta");
        // إسطبلي: كان التوقع أن يبدأ الشريط من أعلى النافذة؛ صار فوقه شريط «الموقع تحت الإنشاء» (دمج فرع التطبيق)، فيبدأ تحته مباشرة.
        const stripBottom = await constructionStrip(page, `${label} ${name}`, viewport.width);
        assert.ok(near(bar.left, 0) && near(bar.width, viewport.width) && near(bar.top, stripBottom), `${label} ${name}: الشريط العلوي بعرض النافذة ${JSON.stringify(bar)}`);
        assert.ok(rtl ? brandBox.left >= navBox.right - 1 && navBox.left >= loginBox.right - 1 && loginBox.left >= cta.right - 1 : brandBox.right <= navBox.left + 1 && navBox.right <= loginBox.left + 1 && loginBox.right <= cta.left + 1, `${label} ${name}: ترتيب الرأس`);
        assert.equal(await page.locator(".app > header .site-cta").count(), 1, `${label} ${name}: دعوة واحدة في الشريط`);
        assert.ok(await page.locator(".app > header .site-actions button[lang]").isVisible(), `${label} ${name}: مفتاح اللغة في الشريط`);
        assert.equal(await page.locator(".app > header :is(.icon-button, .account-menu-toggle), .app > .bottom-nav:not([data-guest]), .feedback-launcher, .account-popover").count(), 0, `${label} ${name}: عناصر التطبيق في الموقع العام`);
        for (const side of [brandBox, navBox, loginBox, cta]) assert.ok(side.top >= bar.top && side.bottom <= bar.bottom + 1 && side.left >= 0 && side.right <= viewport.width, `${label} ${name}: عنصر خارج الشريط`);
        assert.equal(new Set(await nav.evaluateAll((list) => list.map((a) => Math.round(a.getBoundingClientRect().top)))).size, 1, `${label} ${name}: روابط الرأس في سطر`);
        // شريط الجوال السفلي مخفي على الحاسب (روابطه صارت في الرأس) لكنه باقٍ في الصفحة.
        assert.ok(await page.locator(".bottom-nav[data-guest]").isHidden(), `${label} ${name}: الشريط السفلي مكرر`);
        assert.equal(await page.locator(".bottom-nav[data-guest] [data-tour-tab]").count(), 3);
        const footer = page.locator(".app > main > .site-footer");
        assert.equal(await footer.count(), 1, `${label} ${name}: التذييل الغني`);
        assert.ok(await footer.evaluate((el) => el === el.parentElement.lastElementChild), `${label} ${name}: التذييل آخر الصفحة`);
        await page.locator(".app > main").evaluate((el) => el.scrollTo(0, el.scrollHeight));
        const footerBox = await box(page, ".app > main > .site-footer"), mainBox = await box(page, ".app > main");
        assert.ok(near(footerBox.left, 0) && near(footerBox.width, mainBox.width) && near(footerBox.bottom, mainBox.bottom, 1.5), `${label} ${name}: التذييل بعرض الصفحة وفي أسفلها ${JSON.stringify(footerBox)}`);
        assert.deepEqual(await footer.locator(".site-footer-column").evaluateAll((list) => list.map((column) => [column.dataset.column, [...column.querySelectorAll("a")].map((a) => a.getAttribute("href"))])), FOOTER, `${label} ${name}: أعمدة التذييل`);
        assert.deepEqual(await footer.locator(".site-footer-legal nav a").evaluateAll((list) => list.map((a) => a.getAttribute("href"))), LEGAL, `${label} ${name}: الصف القانوني`);
        const tops = await footer.locator(".site-footer-inner > *").evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().top)));
        assert.ok(tops.length === 5 && new Set(tops).size === 1, `${label} ${name}: خمسة أعمدة في صف`);
        const lefts = await footer.locator(".site-footer-inner > *").evaluateAll((list) => list.map((el) => el.getBoundingClientRect().left));
        assert.deepEqual(lefts, [...lefts].sort((a, b) => (rtl ? b - a : a - b)), `${label} ${name}: عمود الهوية في جهة البداية`);
        for (const heading of await footer.locator(".site-footer-column h2").allInnerTexts()) assert.ok(heading.trim().length > 1);
        const words = await footer.innerText();
        // لا بيانات تواصل ولا نصوص نائبة ما دام store-settings.json بلا بريد دعم ولا واتساب.
        assert.equal(await footer.locator("[data-support], a[href^='mailto:'], a[href*='wa.me']").count(), 0, `${label} ${name}: بيانات دعم غير مكتوبة`);
        assert.doesNotMatch(words, /\[|\]|\{|\}|undefined|يُحدَّث قبل النشر|To be updated|example\.|@/, `${label} ${name}: نص نائب في التذييل`);
        assert.match(words, rtl ? /© 2026 إسطبلي\. جميع الحقوق محفوظة\./ : /© 2026 ISTABLI\. All rights reserved\./, `${label} ${name}: حقوق النشر`);
        assert.match(words, rtl ? /نظام عربي أولًا لإدارة الإسطبلات ومتابعة الخيل/ : /An Arabic-first system for running stables and following horses/);
        assert.equal(await footer.locator(".site-footer-brand button[lang]").count(), 1, `${label} ${name}: مفتاح اللغة في التذييل`);
        assert.equal(await footer.locator(".site-footer-sample").count(), sample ? 1 : 0, `${label} ${name}: سطر البيانات التجريبية`);
        assert.equal(await footer.locator("img[src*='badge'], svg.lucide-twitter, svg.lucide-instagram, svg.lucide-facebook").count(), 0);
        await fits(`${name} footer`);
        await readable(`${name} footer`);
        await page.locator(".app > main").evaluate((el) => el.scrollTo(0, 0));
      };

      // ---- قبل الدخول: الصفحة الرئيسية للحاسب. ----
      // إسطبلي: تغيّر هذا الجزء عمدًا بقرار أمجد (٣٠ نوفمبر): بطاقات «لمن التطبيق» والمزايا الست وخطوات البدء
      // حلّ محلها «مستكشف التطبيق» بتبويبات، والتعريف صار بشاشة التطبيق الحقيقية، وأضيف قسم الخصوصية.
      await open("tour-guest");
      await page.locator(".landing-wide").waitFor();
      await wideRoot("landing");
      assert.equal(await page.locator(".landing").count(), 0, `${label}: شاشة الجوال الرئيسية لا تُعرض على الحاسب`);
      assert.equal(await page.locator("main .button.gold").count(), 1, `${label}: فعل رئيسي واحد في الصفحة الرئيسية`);
      assert.equal(await page.locator(".landing-wide details").count(), 5, `${label}: خمسة أسئلة شائعة`);
      assert.equal(await page.locator(".lw-who-card, .lw-feature, .lw-step, .lw-hero-art").count(), 0, `${label}: الأقسام الملغاة`);
      const loaded = async (selector, name) => {
        const image = page.locator(selector);
        await image.scrollIntoViewIfNeeded();
        await image.evaluate((img) => img.complete || new Promise((done) => { img.addEventListener("load", done); img.addEventListener("error", done); }));
        assert.ok(await image.evaluate((img) => img.naturalWidth > 0), `${label}: ${name} لم تُحمَّل`);
        return image;
      };
      // التعريف: النص في جهة البداية، وشاشة التطبيق الحقيقية في إطار متصفح يعلوه إطار جوال في الجهة الأخرى.
      const screen = await loaded(".lw-browser img", "لقطة الحاسب");
      assert.equal(await screen.getAttribute("src"), `/landing/${language}/web/stable-home.jpg`);
      assert.deepEqual(await screen.evaluate((img) => [img.naturalWidth, img.naturalHeight]), [1280, 800]);
      // إسطبلي: صور الموقع صور نسخة المتصفح (قرار أمجد): لا إطار جوال في التعريف ولا في المستكشف؛ شاشات الجوال في قسم «إسطبلي على جوالك» وحده.
      assert.equal(await page.locator(".lw-hero .lw-phone-frame, .lw-hero-phone, .lw-explorer .lw-phone-frame, .lw-explorer .lw-phone").count(), 0, `${label}: إطار جوال في التعريف أو المستكشف`);
      const copy = await box(page, ".lw-hero-copy"), devices = await box(page, ".lw-devices"), browserFrame = await box(page, ".lw-browser");
      assert.ok(browserFrame.width >= 480, `${label}: إطار المتصفح في التعريف ${browserFrame.width}`);
      assert.ok(rtl ? copy.left >= devices.right : copy.right <= devices.left, `${label}: جهة نص التعريف`);
      assert.ok(near(copy.top + copy.height / 2, devices.top + devices.height / 2, 90), `${label}: النص والشاشة متحاذيان`);
      assert.ok(near((await box(page, ".lw-browser img")).width / (await box(page, ".lw-browser img")).height, 1280 / 800, 0.02), `${label}: لقطة الحاسب بنسبتها`);
      // سهم الفعل الرئيسي يشير إلى اتجاه القراءة: يسارًا بالعربية ويمينًا بالإنجليزية (القاعدة العامة تعكس الأيقونة).
      const arrow = await page.locator("main .button.gold svg").evaluate((el) => ({ left: el.classList.contains("lucide-arrow-left"), flipped: getComputedStyle(el).scale === "-1 1" }));
      assert.deepEqual(arrow, { left: true, flipped: !rtl }, `${label}: اتجاه سهم الفعل الرئيسي`);
      // إسطبلي: تغيّر عمدًا بقرار أمجد (٣٠ نوفمبر، نمط المواقع المحلية): روابط الموقع صارت في رأس الصفحة،
      // فأُخفي الشريط الرفيع المكرر تحت الرأس، وصار في آخر كل صفحة عامة تذييل غني.
      const header = await box(page, ".app > header"), main = await box(page, ".app > main");
      assert.ok(near(header.width, viewport.width) && near(main.top, header.bottom), `${label}: المحتوى تحت الرأس مباشرة`);
      await page.locator("header .header-login").waitFor();
      await siteChrome("landing", "home", true);
      await fits("landing");
      await readable("landing");
      await shot("landing");

      // ---- مستكشف التطبيق: تبويبات الحسابات، إمكانات كل حساب، وشاشتها الحقيقية. ----
      const explorer = page.locator(".lw-explorer");
      await explorer.evaluate((el) => el.scrollIntoView({ block: "center" }));
      const audienceTabs = page.locator('.lw-audiences[role="tablist"] > [role="tab"]');
      assert.deepEqual(await audienceTabs.evaluateAll((list) => list.map((el) => el.dataset.audience)), EXPLORER.map(([key]) => key), `${label}: ثلاثة تبويبات للحسابات`);
      assert.deepEqual(await audienceTabs.evaluateAll((list) => list.map((el) => el.getAttribute("aria-selected"))), ["true", "false", "false"]);
      assert.equal(new Set(await audienceTabs.evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().top)))).size, 1, `${label}: تبويبات الحسابات في صف`);
      assert.equal(await page.locator('.lw-explorer dialog, .lw-explorer [aria-label*="التالي"], .lw-explorer [aria-label*="Next"]').count(), 0, `${label}: لا نوافذ ولا أسهم`);
      const phone = await box(page, ".lw-screen-view");
      assert.ok(phone.width >= 520 && near(phone.width / phone.height, 1280 / 800, 0.02), `${label}: إطار المتصفح في المستكشف ${JSON.stringify(phone)}`);
      for (const [audience, count] of EXPLORER) {
        await page.locator(`#lw-tab-${audience}`).click();
        assert.equal(await explorer.getAttribute("data-auto"), "off", `${label}: الانتقال التلقائي يتوقف عند النقر`);
        assert.equal(await page.locator(`#lw-tab-${audience}`).getAttribute("aria-selected"), "true");
        assert.equal(await page.locator("#lw-explore-panel").getAttribute("aria-labelledby"), `lw-tab-${audience}`);
        for (const list of [audienceTabs, page.locator(".lw-cap")]) assert.equal(await list.evaluateAll((items) => items.filter((el) => el.tabIndex === 0).length), 1, `${label} ${audience}: عنصر واحد في ترتيب التنقل`);
        const caps = page.locator('.lw-caps[role="tablist"] > [role="tab"]');
        assert.equal(await caps.count(), count, `${label}: إمكانات ${audience}`);
        assert.equal(await page.locator(".lw-explore-cta").count(), 1);
        assert.equal(await page.locator(".lw-explore-cta").getAttribute("data-choice"), audience);
        assert.ok(await page.locator(".lw-explore-cta").evaluate((el) => el.classList.contains("outline") && !el.classList.contains("gold")), `${label} ${audience}: زر التبويب ثانوي`);
        const seen = new Set();
        let previous = "";
        for (let index = 0; index < count; index++) {
          await caps.nth(index).click();
          assert.deepEqual(await caps.evaluateAll((list) => list.map((el) => el.getAttribute("aria-selected") === "true")), Array.from({ length: count }, (_, i) => i === index), `${label} ${audience}/${index}: الإمكانية المختارة`);
          const name = (await caps.nth(index).locator(".lw-cap-name").innerText()).trim();
          const title = (await page.locator("#lw-explore-stage h3").innerText()).trim();
          assert.equal(title, name, `${label} ${audience}/${index}: عنوان الشاشة`);
          assert.notEqual(title, previous, `${label} ${audience}/${index}: العنوان لم يتغير`);
          previous = title;
          assert.equal(await page.locator("#lw-explore-stage").getAttribute("aria-labelledby"), await caps.nth(index).getAttribute("id"));
          assert.equal(await page.locator(".lw-points li").count(), 3, `${label} ${audience}/${index}: ثلاث نقاط`);
          assert.ok((await page.locator(".lw-stage-text").innerText()).trim().length > 20);
          assert.equal(await page.locator(".lw-screen-view img[data-active]").count(), 1, `${label} ${audience}/${index}: صورة واحدة ظاهرة`);
          const image = await loaded(".lw-screen-view img[data-active]", `شاشة ${audience}/${index}`);
          const src = await image.getAttribute("src");
          assert.match(src, new RegExp(`^/landing/${language}/web/${audience}-[\\w-]+\\.jpg$`), `${label}: صورة نسخة المتصفح بلغة الواجهة ${src}`);
          assert.deepEqual(await image.evaluate((img) => [img.naturalWidth, img.naturalHeight]), [1280, 800], `${label}: مقاس اللقطة ${src}`);
          // النسخة المصغّرة لموقع الجوال وحده: الحاسب يحمّل اللقطة الكاملة بلا srcset.
          assert.equal(await image.getAttribute("srcset"), null, `${label}: srcset على الحاسب`);
          assert.ok(!seen.has(src), `${label} ${audience}/${index}: الصورة لم تتغير (${src})`);
          seen.add(src);
          assert.equal(await image.getAttribute("alt"), name, `${label}: النص البديل من عنوان الإمكانية`);
          // اللقطة لا تُمدّ: تملأ الإطار بنسبتها وتُقص.
          assert.equal(await image.evaluate((img) => getComputedStyle(img).objectFit), "cover");
          await page.waitForFunction(() => getComputedStyle(document.querySelector(".lw-screen-view img[data-active]")).opacity === "1");
        }
        await fits(`explorer ${audience}`);
        await readable(`explorer ${audience}`);
        if (viewport.width === 1280) await page.screenshot({ path: path.join(output, `wide-explorer-${audience}-${theme}-${language}.png`) });
      }
      // لوحة المفاتيح: الأسهم تنقل بين تبويبات الحسابات باتجاه القراءة وتدور، و Home و End للأول والأخير.
      const forward = rtl ? "ArrowLeft" : "ArrowRight", back = rtl ? "ArrowRight" : "ArrowLeft";
      const selectedAudience = () => page.locator('.lw-audiences [aria-selected="true"]').getAttribute("data-audience");
      const focused = () => page.evaluate(() => document.activeElement?.id || "");
      await page.locator("#lw-tab-visitor").focus();
      for (const [key, expected] of [[forward, "stable"], [forward, "owner"], [forward, "visitor"], [back, "owner"], ["Home", "stable"], ["End", "visitor"], [back, "owner"]]) {
        await page.keyboard.press(key);
        assert.equal(await selectedAudience(), expected, `${label}: ${key} بين تبويبات الحسابات`);
        assert.equal(await focused(), `lw-tab-${expected}`, `${label}: التركيز يتبع التبويب`);
      }
      // والقائمة العمودية بالسهمين لأعلى ولأسفل.
      const selectedCap = () => page.locator(".lw-cap").evaluateAll((list) => list.findIndex((el) => el.getAttribute("aria-selected") === "true"));
      await page.locator('.lw-cap[aria-selected="true"]').focus();
      const from = await selectedCap();
      for (const [key, expected] of [["Home", 0], ["ArrowDown", 1], ["ArrowDown", 2], ["ArrowUp", 1], ["End", 3], ["ArrowDown", 0], ["ArrowUp", 3]]) {
        await page.keyboard.press(key);
        assert.equal(await selectedCap(), expected, `${label}: ${key} في قائمة الإمكانات (من ${from})`);
        assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-selected")), "true");
      }
      assert.equal((await page.locator("#lw-explore-stage h3").innerText()).trim(), (await page.locator(".lw-cap").nth(3).locator(".lw-cap-name").innerText()).trim());

      // ---- إسطبلات من الدليل العام (بيانات الفحص: ثلاثة إسطبلات منشورة). ----
      const stables = page.locator(".lw-directory .lw-stable");
      await stables.first().waitFor();
      assert.deepEqual((await stables.evaluateAll((list) => list.map((a) => a.getAttribute("href")))).sort(), ["/s/qa_public_a", "/s/qa_public_b", "/s/qa_public_c"], `${label}: إسطبلات الدليل الحقيقية`);
      assert.equal(new Set(await stables.evaluateAll((list) => list.map((a) => Math.round(a.getBoundingClientRect().top)))).size, 1, `${label}: بطاقات الإسطبلات في صف`);
      assert.ok((await page.locator(".lw-directory .lw-stable .pill").count()) >= 3, `${label}: شارة المدينة`);
      assert.equal(await page.locator('.lw-directory .lw-section-more a[href="/stables"]').count(), 1);
      // ---- شريط «معرفة الخيل»: ثلاث بطاقات إلى مقالاتها. ----
      const know = page.locator(".lw-knowledge .lw-know");
      assert.deepEqual(await know.evaluateAll((list) => list.map((a) => a.getAttribute("href"))), ["/knowledge#kn-choosing", "/knowledge#kn-boarding", "/knowledge#kn-statement"], `${label}: شريط معرفة الخيل`);
      assert.equal(new Set(await know.evaluateAll((list) => list.map((a) => Math.round(a.getBoundingClientRect().top)))).size, 1);
      assert.equal(await page.locator('.lw-knowledge .lw-section-more a[href="/knowledge"]').count(), 1);
      // ---- الدعوة الختامية: جملة وزر ثانوي، وصورة الخيل بلا نص فوقها. ----
      await loaded(".lw-closing-art img", "صورة الخيل");
      assert.equal((await page.locator(".lw-closing-art").innerText()).trim(), "", `${label}: لا نص فوق صورة الخيل`);
      assert.equal(await page.locator(".lw-closing .button").count(), 1);
      assert.ok(await page.locator(".lw-closing .button").evaluate((el) => el.classList.contains("outline") && !el.classList.contains("gold")), `${label}: زر الدعوة الختامية ثانوي`);
      // ترتيب الصفحة: تعريف ← مستكشف ← الدليل ← الخصوصية ← معرفة الخيل ← أسئلة ← دعوة ختامية.
      const order = await page.locator(".landing-wide > *").evaluateAll((list) => list.map((el) => [...el.classList].find((name) => /^lw-(hero|explorer|directory|privacy|knowledge|mobile|faq|closing)$/.test(name)) || el.className));
      assert.deepEqual(order, ["lw-hero", "lw-explorer", "lw-directory", "lw-privacy", "lw-knowledge", "lw-mobile", "lw-faq", "lw-closing"], `${label}: ترتيب الصفحة الرئيسية`);
      // ---- «إسطبلي على جوالك»: المكان الوحيد لشاشات الجوال، وسطر عن الحساب نفسه والبيانات نفسها، بلا ذكر للتوفر. ----
      const phones = page.locator("#lw-phone .lw-phone-frame img");
      assert.equal(await phones.count(), 4, `${label}: أربع شاشات جوال`);
      assert.equal(await page.locator(".lw-phone-frame").count(), 4, `${label}: شاشات الجوال في قسمها وحده`);
      await page.locator("#lw-phone").scrollIntoViewIfNeeded();
      await page.waitForFunction(() => [...document.querySelectorAll("#lw-phone img")].every((img) => img.complete));
      assert.deepEqual(await phones.evaluateAll((list) => list.map((img) => [img.getAttribute("src"), img.naturalWidth, img.naturalHeight])),
        ["home", "horses", "statement", "bookings"].map((file) => [`/landing/${language}/phone/${file}.jpg`, 585, 1266]), `${label}: صور الجوال`);
      for (const frame of await page.locator(".lw-phone-frame").evaluateAll((list) => list.map((el) => { const r = el.getBoundingClientRect(); return { width: r.width, ratio: r.width / r.height }; })))
        assert.ok(frame.width <= 224 && frame.width >= 140 && near(frame.ratio, 585 / 1266, 0.02), `${label}: إطار الجوال ${JSON.stringify(frame)}`);
      assert.equal(new Set(await page.locator(".lw-phone-frame").evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().top)))).size, 1, `${label}: شاشات الجوال في صف`);
      for (const caption of await page.locator(".lw-phone-row b").allInnerTexts()) assert.ok(caption.trim().length > 3);
      assert.deepEqual(await phones.evaluateAll((list) => list.map((img) => img.alt)), (await page.locator(".lw-phone-row b").allInnerTexts()).map((x) => x.trim()));
      const phoneText = await page.locator("#lw-phone").innerText();
      assert.match(phoneText, rtl ? /إسطبلي على جوالك[\s\S]*تطبيق أندرويد يعمل بالحساب نفسه وعلى البيانات نفسها/ : /ISTABLI on your phone[\s\S]*The Android app works with the same account and the same data/, `${label}: نص قسم الجوال`);
      assert.doesNotMatch(phoneText, /متاح|عند الإطلاق|قريب|available|launch|soon|Google Play/i, `${label}: ذكر للتوفر أو المتجر بلا رابط`);
      await readable("landing phone section");
      // ---- قسم الخصوصية وفصل البيانات. ----
      assert.equal(await page.locator(".lw-privacy .lw-fact").count(), 6, `${label}: ست حقائق في الخصوصية`);
      const facts = await page.locator(".lw-privacy .lw-fact").evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().top)));
      assert.ok(facts[0] === facts[1] && facts[1] === facts[2] && facts[3] > facts[0] && facts[3] === facts[5], `${label}: حقائق الخصوصية في شبكة`);
      assert.deepEqual(await page.locator(".lw-privacy .legal-links a").evaluateAll((list) => list.map((a) => new URL(a.href).pathname)), ["/privacy", "/terms"], `${label}: روابط قسم الخصوصية`);
      // قسم أندرويد لا يظهر ما دام رابط المتجر غير مكتوب.
      assert.equal(await page.locator(".lw-android-card, .lw-qr").count(), 0, `${label}: رابط المتجر يظهر بلا رابط صالح`);
      assert.equal(await page.locator('a[href*="play.google.com"]').count(), 0);
      const text = await page.locator(".landing-wide").innerText();
      assert.doesNotMatch(text, /\{\w+\}|undefined/, `${label}: متغير غير معوَّض في النص`);
      assert.doesNotMatch(text, /جولة|\btour\b/i, `${label}: المستكشف لا يُسمّى جولة`);
      if (rtl) { assert.match(text, /سجلات يدخلها الإسطبل، والدفع يتم خارجه/); assert.match(text, /استكشف إسطبلي/); }
      else { assert.match(text, /records entered by the stable, and payment happens outside it/); assert.match(text, /Explore ISTABLI/); }
      // أسماء الإسطبلات وأوصافها في قسم الدليل مما كتبه أصحابها (بيانات الفحص عربية)، فتُستثنى من فحص تسرب العربية.
      if (!rtl) assert.doesNotMatch(await page.locator(".landing-wide").evaluate((el) => { const copy = el.cloneNode(true); copy.querySelector(".lw-directory .lw-stable-grid")?.remove(); document.body.append(copy); const words = copy.innerText; copy.remove(); return words; }), /[؀-ۿ]{2,}/, `${label}: نص عربي في الواجهة الإنجليزية`);
      await page.locator(".lw-privacy").scrollIntoViewIfNeeded();
      await readable("landing privacy");
      // الصفحة تُمرَّر حتى التذييل.
      await page.locator(".site-footer").scrollIntoViewIfNeeded();
      assert.ok(await page.locator(".app > main").evaluate((el) => el.scrollTop > 500), `${label}: الصفحة الرئيسية لا تُمرَّر`);
      await fits("landing end");
      // روابط التذييل والرأس تعمل: قسم من الصفحة الرئيسية، تبويب حساب في المستكشف، وصفحة المعرفة.
      const inView = async (selector, name) => {
        await page.waitForFunction((selector) => { const el = document.querySelector(selector), main = document.querySelector(".app > main").getBoundingClientRect(); const r = el?.getBoundingClientRect(); return !!r && r.top >= main.top - 2 && r.top < main.top + main.height * 0.6; }, selector).catch(() => assert.fail(`${label}: ${name} ليس في الشاشة`));
      };
      await page.locator('.site-footer [data-site-link="faq"]').click();
      await inView("#lw-faq", "الأسئلة الشائعة من التذييل");
      await page.locator('.site-footer [data-site-link="for-owner"]').click();
      await inView("#lw-explore", "المستكشف من التذييل");
      assert.equal(await page.locator('.lw-audiences [aria-selected="true"]').getAttribute("data-audience"), "owner", `${label}: «لملاك الخيل» يفتح تبويب مالك الخيل`);
      assert.equal(await page.locator(".lw-explorer").getAttribute("data-auto"), "off");
      await page.locator('.site-footer [data-site-link="privacy-data"]').click();
      await inView("#lw-privacy", "الخصوصية من التذييل");
      await page.locator('.site-footer [data-site-link="knowledge"]').click();
      await page.locator(".kn-page").waitFor();
      assert.equal(new URL(page.url()).pathname, "/knowledge");
      await page.locator('.site-nav [data-site-link="explore"]').click();
      await page.locator(".landing-wide").waitFor();
      await inView("#lw-explore", "المستكشف من الرأس");
      await page.locator('.site-nav [data-site-link="home"]').click();
      await page.waitForFunction(() => document.querySelector(".app > main").scrollTop === 0);
      // بطاقة مقال في الشريط تفتح صفحة المعرفة عند المقال، وبطاقة إسطبل تفتح صفحته العامة.
      await page.locator(".lw-knowledge .lw-know").nth(2).click();
      await page.locator("#kn-statement").waitFor();
      await inView("#kn-statement", "المقال المطلوب");
      await page.goBack();
      await page.locator(".landing-wide").waitFor();
      await page.locator('.lw-directory .lw-stable[data-stable="qa_public_a"]').click();
      await page.locator(".public-head").waitFor();
      assert.equal(new URL(page.url()).pathname, "/s/qa_public_a");
      await page.goBack();
      await page.locator(".landing-wide").waitFor();
      // دعوة الشريط العلوي تفتح تسجيل الدخول، هنا وفي الصفحات الداخلية.
      await page.locator(".app > header .site-cta").click();
      await page.locator("dialog[open]").waitFor();
      await page.keyboard.press("Escape");
      await page.locator("dialog[open]").waitFor({ state: "detached" });
      // الدعوة الختامية تفتح تسجيل الدخول كالزر الرئيسي.
      await page.locator(".lw-closing .button").click();
      await page.locator("dialog[open]").waitFor();
      await page.keyboard.press("Escape");
      await page.locator("dialog[open]").waitFor({ state: "detached" });
      await page.locator(".landing-wide details summary").first().click();
      assert.ok(await page.locator(".landing-wide details").first().evaluate((el) => el.open));
      // روابط الخصوصية تفتح صفحتها، والرجوع يعيد الصفحة الرئيسية.
      await page.locator(".lw-privacy .legal-links a").first().click();
      await page.locator(".legal-page h1").waitFor();
      assert.equal(new URL(page.url()).pathname, "/privacy");
      await page.goBack();
      await page.locator(".landing-wide").waitFor();
      await page.locator(".lw-privacy .legal-links a").nth(1).click();
      await page.locator(".legal-page h1").waitFor();
      assert.equal(new URL(page.url()).pathname, "/terms");
      await page.goBack();
      await page.locator(".landing-wide").waitFor();
      // الفعل الرئيسي يفتح تسجيل الدخول، وزر تبويب مالك الخيل كذلك، وزر تبويب الزائر يفتح الدليل.
      await page.locator("main .button.gold").click();
      const login = await box(page, "dialog[open]");
      assert.ok(near(login.left + login.width / 2, viewport.width / 2, 2) && login.width <= 620, `${label}: نافذة الدخول في الوسط`);
      await page.keyboard.press("Escape");
      await page.locator("dialog[open]").waitFor({ state: "detached" });
      await page.locator("#lw-tab-owner").click();
      await page.locator('.lw-explore-cta[data-choice="owner"]').click();
      await page.locator("dialog[open]").waitFor();
      await page.keyboard.press("Escape");
      await page.locator("dialog[open]").waitFor({ state: "detached" });
      await page.locator("#lw-tab-visitor").click();
      await page.locator('.lw-explore-cta[data-choice="visitor"]').click();
      await page.locator(".directory-list").waitFor();
      assert.equal(new URL(page.url()).pathname, "/stables");

      // ---- شاشات ما قبل الدخول. ----
      await fits("/stables");
      const cards = await page.locator(".directory-list > li").evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().top)));
      assert.ok(cards.length >= 2 && cards[0] === cards[1], `${label}: بطاقات الدليل في شبكة`);
      await readable("/stables");
      await shot("stables");
      await siteChrome("/stables", "directory");
      for (const route of ["/s/qa_public_a", "/about", "/knowledge", "/privacy", "/terms", "/delete-account"]) {
        await open("tour-guest", route);
        await page.locator(route === "/s/qa_public_a" ? ".public-head" : route === "/about" ? ".welcome-seal" : route === "/knowledge" ? ".kn-page" : route === "/delete-account" ? ".content.layer > section.card" : ".legal-page h1").waitFor();
        await wideRoot(route);
        await fits(route);
        await readable(route);
        const content = await box(page, ".content.layer");
        assert.ok(content.width <= 1120 && near(content.left + content.width / 2, viewport.width / 2, 2), `${label} ${route}: المحتوى في الوسط`);
        await siteChrome(route, route === "/s/qa_public_a" ? "directory" : route === "/knowledge" ? "knowledge" : "");
        if (route === "/privacy") await shot("privacy");
      }
      // ---- صفحة «معرفة الخيل»: فهرس جانبي وست مقالات. ----
      await open("tour-guest", "/knowledge");
      await page.locator(".kn-page").waitFor();
      assert.deepEqual(await page.locator(".kn-article").evaluateAll((list) => list.map((el) => el.id)), ARTICLES.map((id) => `kn-${id}`), `${label}: ست مقالات`);
      assert.deepEqual(await page.locator(".kn-index a").evaluateAll((list) => list.map((a) => a.getAttribute("href"))), ARTICLES.map((id) => `#kn-${id}`), `${label}: فهرس المقالات`);
      assert.equal(await page.locator(".kn-article .kn-note").count(), 2, `${label}: سطر المعلومات العامة في مقالتين`);
      for (const article of await page.locator(".kn-article").evaluateAll((list) => list.map((el) => ({ id: el.id, title: el.querySelector("h2").textContent.trim(), paragraphs: el.querySelectorAll("p").length, text: el.innerText, width: el.getBoundingClientRect().width })))) {
        assert.ok(article.title.length > 5 && article.paragraphs >= 4 && article.width <= 760, `${label}: ${JSON.stringify({ ...article, text: "" })}`);
        assert.doesNotMatch(article.text, /\{\w+\}|undefined|[0-9\u0660-\u0669]/, `${label} ${article.id}: متغير غير معوَّض أو أرقام`);
        if (!rtl) assert.doesNotMatch(article.text, /[\u0600-\u06ff]{2,}/, `${label} ${article.id}: نص عربي في المقال الإنجليزي`);
      }
      const indexBox = await box(page, ".kn-index"), articlesBox = await box(page, ".kn-articles");
      assert.ok(rtl ? indexBox.left >= articlesBox.right : indexBox.right <= articlesBox.left, `${label}: الفهرس بجانب المقالات`);
      await page.locator(".kn-index a").nth(4).click();
      await page.waitForFunction(() => { const r = document.querySelector("#kn-statement").getBoundingClientRect(), main = document.querySelector(".app > main").getBoundingClientRect(); return r.top >= main.top - 2 && r.top < main.top + 120; });
      assert.equal(await page.evaluate(() => location.hash), "#kn-statement");
      assert.ok((await box(page, ".kn-index")).top >= (await box(page, ".app > main")).top - 2, `${label}: الفهرس يبقى ظاهرًا مع التمرير`);
      await readable("/knowledge article");
      await page.locator("#kn-statement .kn-up").click();
      await page.waitForFunction(() => document.querySelector(".app > main").scrollTop < 40);
      await shot("knowledge");
      await page.locator(".app > header .site-cta").click();
      await page.locator("dialog[open]").waitFor();
      await page.keyboard.press("Escape");
      await page.locator("dialog[open]").waitFor({ state: "detached" });
      // ---- الدليل العام فارغ أو متعذر: قسم الإسطبلات يُحذف كله من الصفحة الرئيسية، بلا أمثلة مصطنعة. ----
      for (const scenario of ["guest-directory-empty", "guest-directory-error"]) {
        await open(scenario);
        await page.locator(".landing-wide").waitFor();
        await page.locator(".lw-knowledge").scrollIntoViewIfNeeded();
        await page.waitForTimeout(400);
        assert.equal(await page.locator(".lw-directory, .lw-stable").count(), 0, `${label} ${scenario}: قسم الإسطبلات يظهر بلا إسطبلات`);
        assert.deepEqual(await page.locator(".landing-wide > *").evaluateAll((list) => list.map((el) => [...el.classList].find((name) => /^lw-(hero|explorer|directory|privacy|knowledge|mobile|faq|closing)$/.test(name)))), ["lw-hero", "lw-explorer", "lw-privacy", "lw-knowledge", "lw-mobile", "lw-faq", "lw-closing"]);
        assert.equal(await page.locator("main .button.gold").count(), 1);
        assert.equal(await page.locator(".app > main > .site-footer").count(), 1);
      }
      // الصفحة القانونية مقال بعمود مقروء، وفهرس «في هذه الصفحة» بجانبه ينقل إلى عناوينها.
      await open("tour-guest", "/terms");
      await page.locator(".legal-page h1").waitFor();
      for (const width of await page.locator(".legal-page > :is(p, h2, ul, div)").evaluateAll((list) => list.map((el) => el.getBoundingClientRect().width))) assert.ok(width <= 760, `${label}: عمود الصفحة القانونية ${width}`);
      const toc = page.locator(".legal-toc a");
      assert.ok((await toc.count()) >= 8, `${label}: فهرس الصفحة القانونية`);
      assert.equal(await toc.count(), await page.locator(".legal-page > h2[id]").count());
      const tocBox = await box(page, ".legal-toc"), firstParagraph = await box(page, ".legal-page > p");
      assert.ok(rtl ? tocBox.left >= firstParagraph.right : tocBox.right <= firstParagraph.left, `${label}: الفهرس بجانب المقال`);
      const target = await toc.nth(4).getAttribute("href");
      await toc.nth(4).click();
      await page.waitForFunction((id) => { const r = document.querySelector(id).getBoundingClientRect(), main = document.querySelector(".app > main").getBoundingClientRect(); return r.top >= main.top - 2 && r.top < main.top + 160; }, target);
      assert.ok((await box(page, ".legal-toc")).top >= (await box(page, ".app > main")).top - 2, `${label}: فهرس الصفحة القانونية يبقى ظاهرًا`);
      await readable("legal scrolled");
      await open("tour-guest", "/s/qa_public_a");
      await page.locator(".public-actions").waitFor();
      const services = await box(page, '.content.layer > section.card:not(.public-actions)'), actions = await box(page, ".public-actions");
      assert.ok(rtl ? actions.right <= services.left : actions.left >= services.right, `${label}: صفحة الإسطبل في عمودين`);
      for (const width of await page.locator(".public-actions .button").evaluateAll((list) => list.map((el) => el.getBoundingClientRect().width))) assert.ok(width <= 560, `${label}: زر ممدود في صفحة الإسطبل (${width})`);
      await shot("public");

      // ---- بعد الدخول: كل حساب. ----
      for (const account of ACCOUNTS) {
        await open(`services&role=${account}`);
        const rail = page.locator(".app > .bottom-nav:not([data-guest])");
        await rail.waitFor();
        await wideRoot(account);
        const r = await box(page, ".app > .bottom-nav");
        assert.ok(near(r.width, RAIL, 0.5), `${label} ${account}: عرض الشريط الجانبي ${r.width}`);
        assert.ok(rtl ? near(r.right, viewport.width) : near(r.left, 0), `${label} ${account}: الشريط الجانبي في جهة البداية`);
        assert.ok(near(r.top, 0) && near(r.bottom, viewport.height), `${label} ${account}: الشريط الجانبي بارتفاع النافذة`);
        // الشعار والاسم أعلى الشريط، والرأس والمحتوى بجانبه لا تحته.
        const brand = await box(page, ".app > header > .brand"), head = await box(page, ".app > header"), body = await box(page, ".app > main");
        assert.ok(brand.left >= r.left - 0.5 && brand.right <= r.right + 0.5 && brand.top >= 0, `${label} ${account}: الشعار داخل الشريط الجانبي`);
        const firstTab = await box(page, ".app > .bottom-nav > button");
        assert.ok(firstTab.top >= brand.bottom, `${label} ${account}: أول تبويب تحت الشعار`);
        for (const part of [head, body]) assert.ok(near(part.width, viewport.width - RAIL) && (rtl ? near(part.right, r.left) : near(part.left, r.right)), `${label} ${account}: المحتوى بجانب الشريط`);
        // زر البلاغات (لمالك الإسطبل) أسفل الشريط الجانبي: لا يغطي المحتوى ولا التبويبات.
        if (await page.locator(".feedback-launcher").count()) {
          const launcher = await box(page, ".feedback-launcher"), lastTab = await page.locator(".app > .bottom-nav > button").last().evaluate((el) => el.getBoundingClientRect().bottom);
          assert.ok(launcher.left >= r.left && launcher.right <= r.right && launcher.top >= lastTab && launcher.bottom <= viewport.height, `${label} ${account}: زر البلاغات داخل الشريط الجانبي`);
        } else assert.notEqual(account, "admin", `${label}: زر البلاغات غائب عند مالك الإسطبل`);
        const toggle = await box(page, ".account-menu-toggle");
        assert.ok(rtl ? toggle.left < viewport.width / 2 : toggle.right > viewport.width / 2, `${label} ${account}: قائمة الحساب في جهة النهاية`);
        const tabs = await rail.locator("[data-tour-tab]").evaluateAll((list) => list.map((el) => el.dataset.tourTab));
        assert.ok(tabs.length >= 4, `${label} ${account}: تبويبات الشريط`);
        const tops = await rail.locator("[data-tour-tab]").evaluateAll((list) => list.map((el) => el.getBoundingClientRect().top));
        assert.deepEqual(tops, [...tops].sort((a, b) => a - b), `${label} ${account}: التبويبات عمودية`);
        assert.equal(new Set(tops).size, tops.length);
        for (const tab of tabs) {
          const button = page.locator(`[data-tour-tab="${tab}"]`);
          await button.click();
          await page.locator(`[data-tour-tab="${tab}"][aria-current="page"]`).waitFor();
          const content = tab === "stables" ? page.locator(".content.layer") : page.locator(`.content[data-page="${tab}"]`);
          await content.waitFor();
          await fits(`${account}/${tab}`);
          await readable(`${account}/${tab}`);
          const area = await box(page, ".app > main > .content");
          assert.ok(area.width <= 1120 + 0.5, `${label} ${account}/${tab}: عرض المحتوى ${area.width}`);
          // لا عنصر تحكم ولا بطاقة تخرج من عمود المحتوى أو تدخل تحت الشريط الجانبي.
          const outside = await content.evaluate((el, rtl) => {
            const rail = document.querySelector(".app > .bottom-nav").getBoundingClientRect();
            return [...el.querySelectorAll(":scope > *, .card, .hf-card, .button")].filter((node) => {
              const r = node.getBoundingClientRect();
              return r.width && (rtl ? r.right > rail.left + 0.5 || r.left < -0.5 : r.left < rail.right - 0.5 || r.right > innerWidth + 0.5);
            }).map((node) => node.className || node.tagName);
          }, rtl);
          assert.deepEqual(outside, [], `${label} ${account}/${tab}: عنصر خارج عمود المحتوى`);
          if (tab === "stables") { await page.locator(".app > .bottom-nav:not([data-guest])").waitFor(); assert.ok(near((await box(page, ".app > .bottom-nav")).width, RAIL, 0.5)); }
          // بعد الدخول لا رأس موقع ولا تذييل غني: شكل التطبيق كما هو.
          assert.equal(await page.locator(".site-nav, .site-footer").count(), 0, `${label} ${account}/${tab}: رأس أو تذييل الموقع العام بعد الدخول`);
        }
        // قائمة الحساب تُفتح داخل النافذة تحت الرأس.
        await page.locator(`[data-tour-tab="${tabs[0]}"]`).click();
        await page.locator(".account-menu-toggle").click();
        const menu = await box(page, ".account-popover");
        assert.ok(menu.left >= 0 && menu.right <= viewport.width && (rtl ? menu.right <= r.left : menu.left >= r.right), `${label} ${account}: قائمة الحساب داخل المحتوى`);
        await readable(`${account}/account menu`);
        await page.locator(".account-menu-backdrop").click();
        assert.deepEqual(errors, [], `${label} ${account}: أخطاء في الصفحة`);
      }

      // ---- شبكات شاشات مالك الإسطبل. ----
      await open("services&role=admin");
      await page.locator(".home-finance").waitFor();
      const finance = await page.locator(".home-finance > *").evaluateAll((list) => list.map((el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), width: r.width }; }));
      assert.ok(finance.length >= 2 && finance[0].top === finance[1].top && finance[0].left !== finance[1].left, `${label}: الرئيسية في عمودين`);
      assert.equal(new Set(await page.locator(".action-chips button").evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().top)))).size, 1, `${label}: بطاقات الإجراء الأربع في صف`);
      await shot("home");
      await page.locator('[data-tour-tab="horses"]').click();
      await page.locator(".horse-card").first().waitFor();
      const horses = await page.locator(".content > .horse-card").evaluateAll((list) => list.map((el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), width: r.width }; }));
      assert.ok(horses.length >= 2 && horses[0].top === horses[1].top, `${label}: بطاقات الخيل في شبكة`);
      for (const card of horses) assert.ok(card.width >= 320 && card.width <= 560, `${label}: عرض بطاقة الخيل ${card.width}`);
      await shot("horses");
      // بطاقة الخيل تُفتح نافذة في وسط الشاشة لا بعرضها.
      await page.locator(".content > .horse-card").first().click();
      const dialog = await box(page, "dialog[open]");
      assert.ok(dialog.width <= 820 && dialog.width >= 600, `${label}: عرض نافذة الخيل ${dialog.width}`);
      assert.ok(near(dialog.left + dialog.width / 2, viewport.width / 2, 2), `${label}: نافذة الخيل في الوسط`);
      assert.ok(dialog.top >= 0 && dialog.bottom <= viewport.height, `${label}: نافذة الخيل داخل النافذة`);
      await page.keyboard.press("Escape");
      await page.locator('[data-tour-tab="inventory"]').click();
      await page.locator(".inventory-dashboard").waitFor();
      const stock = await page.locator('.content[data-page="inventory"] > section.card').evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().top)));
      assert.ok(stock.length >= 2 && stock[0] === stock[1], `${label}: بطاقتا المخزون جنبًا إلى جنب`);
      assert.ok((await box(page, '.content[data-page="inventory"] > .search')).width <= 560);
      await shot("inventory");
      await page.locator('[data-tour-tab="expenses"]').click();
      await page.locator('[data-page="expenses"] [role="tabpanel"]:not([hidden]) > section.card').first().waitFor();
      const expenses = await page.locator('[data-page="expenses"] [role="tabpanel"]:not([hidden]) > section.card').evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().top)));
      assert.ok(expenses.length >= 2 && expenses[0] === expenses[1], `${label}: بطاقات المصروفات في عمودين`);
      // التقارير والدفعات المستلمة من تبويبات المالية.
      await page.locator('.content[data-page="expenses"] > .tabs button').nth(2).click();
      await page.locator('.content[data-page="reports"]').waitFor();
      const reports = await page.locator('.content[data-page="reports"] > :is(section.card, section.hf-card)').evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().top)));
      assert.ok(reports.length >= 2 && reports[0] === reports[1], `${label}: بطاقات التقارير في عمودين`);
      await fits("reports"); await readable("reports");
      await shot("reports");
      await page.locator('.content[data-page="reports"] > .tabs button').nth(1).click();
      await page.locator('.content[data-page="income"]').waitFor();
      await fits("income"); await readable("income");
      // حسابي: عمودان، وبطاقة الحساب بعرض الصفحة.
      await page.locator(".account-menu-toggle").click();
      await page.locator(".account-popover button:has(.lucide-sliders-horizontal)").click();
      await page.locator('.content[data-page="more"] > .account-card').waitFor();
      const more = await page.locator('.content[data-page="more"] > section.card').evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().left)));
      assert.ok(new Set(more).size === 2, `${label}: بطاقات حسابي في عمودين`);
      await fits("more"); await readable("more");

      // ---- مالك الخيل والزائر. ----
      await open("services&role=owner");
      await page.locator(".owner-due").waitFor();
      const due = await box(page, ".owner-due"), ownerCards = await page.locator('.content[data-page="dashboard"] > section.card:not(.owner-due)').evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().top)));
      assert.ok(due.width > 700 && ownerCards.length >= 2 && ownerCards[0] === ownerCards[1], `${label}: رئيسية مالك الخيل`);
      await shot("owner-home");
      await open("services&role=visitor");
      await page.locator(".svc-full").first().click();
      await page.locator(".svc-days").waitFor();
      assert.ok((await box(page, '.content[data-page="services"] > div')).width <= 760, `${label}: حجز الزائر بعرض مقروء`);
      await fits("visitor booking"); await readable("visitor booking");
      await shot("visitor-booking");

      // ---- تصغير النافذة يحوّل الموقع إلى تخطيط الجوال (قائمة ☰)، وتكبيرها يعيد النسخة العريضة. ----
      // إسطبلي: تغيّر عمدًا بطلب أمجد: المتصفح الضيق قبل الدخول صار يعرض الموقع بتخطيط جوال، لا شاشة ترحيب التطبيق
      // (تلك للتطبيق المثبت ولوضع التطبيق الصريح، ويغطيهما آخر هذا الفحص وبقية فحوص الواجهة).
      await open("tour-guest");
      await page.locator(".landing-wide").waitFor();
      await page.setViewportSize({ width: 1023, height: viewport.height });
      await page.locator(".site-menu-button").waitFor();
      assert.equal(await page.locator(".landing").count(), 0, `${label}: شاشة ترحيب التطبيق في المتصفح`);
      assert.equal(await page.locator(".landing-wide").count(), 1);
      assert.deepEqual(await page.evaluate(() => ["wide-web", "mobile-site"].map((name) => document.documentElement.classList.contains(name))), [false, true], `${label}: أصناف الجذر بعد التصغير`);
      assert.equal(await page.locator(".app > header > .site-nav").count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}: تمرير أفقي بعد التصغير`);
      await page.setViewportSize({ width: 1024, height: viewport.height });
      await page.locator(".app > header > .site-nav").waitFor();
      assert.deepEqual(await page.evaluate(() => ["wide-web", "mobile-site"].map((name) => document.documentElement.classList.contains(name))), [true, false]);
      assert.equal(await page.locator(".site-menu-button").count(), 0);
      assert.deepEqual(errors, [], `${label}: أخطاء في الصفحة`);
      await context.close();
      passed.push(label);
    }

    // ---- حاسب صغير (١٠٢٤): الموقع العام يتسع بلا تمرير أفقي، والشريط العلوي في سطر واحد. ----
    for (const [language, theme] of part("wide", [["ar", "light"], ["en", "dark"]])) {
      const label = `١٠٢٤ ${theme} ${language}`, rtl = language === "ar";
      const { context, page, errors, open } = await newPage(browser, { viewport: { width: 1024, height: 768 }, language, theme });
      for (const [route, wait] of [["", ".landing-wide"], ["/stables", ".directory-list"], ["/s/qa_public_a", ".public-head"], ["/knowledge", ".kn-page"], ["/privacy", ".legal-page h1"], ["/about", ".welcome-seal"], ["/delete-account", ".content.layer > section.card"]]) {
        await open("tour-guest", route || undefined);
        await page.locator(wait).waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.classList.contains("wide-web")), `${label} ${route}: wide-web`);
        const bar = await box(page, ".app > header"), brandBox = await box(page, ".app > header > .brand"), navBox = await box(page, ".app > header > .site-nav"), actions = await box(page, ".app > header > .site-actions");
        assert.ok(rtl ? brandBox.left >= navBox.right - 1 && navBox.left >= actions.right - 1 : brandBox.right <= navBox.left + 1 && navBox.right <= actions.left + 1, `${label} ${route || "/"}: عناصر الشريط تتداخل`);
        assert.ok(actions.left >= 0 && brandBox.left >= 0 && actions.right <= 1024 && brandBox.right <= 1024 && bar.height <= 80, `${label} ${route || "/"}: الشريط العلوي خارج النافذة`);
        assert.equal(new Set(await page.locator(".site-nav a").evaluateAll((list) => list.map((a) => Math.round(a.getBoundingClientRect().top)))).size, 1, `${label} ${route || "/"}: روابط الرأس في سطرين`);
        for (const node of await page.locator(".site-nav a, .site-actions .header-login, .site-actions .site-cta").evaluateAll((list) => list.map((el) => ({ text: el.textContent.trim(), clipped: el.scrollWidth > el.clientWidth + 1 })))) assert.ok(!node.clipped, `${label}: نص مقصوص في الشريط «${node.text}»`);
        const main = page.locator(".app > main");
        for (const top of [0, 0.35, 0.7, 1]) {
          await main.evaluate((el, at) => el.scrollTo(0, (el.scrollHeight - el.clientHeight) * at), top);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector(".app > main").scrollWidth <= document.querySelector(".app > main").clientWidth + 1), `${label} ${route || "/"}: تمرير أفقي`);
          assert.deepEqual(await lowContrastTexts(page), [], `${label} ${route || "/"} @${top}: نص بلون قريب من خلفيته`);
        }
        assert.equal(await page.locator(".app > main > .site-footer").count(), 1);
        const footerBox = await box(page, ".app > main > .site-footer");
        assert.ok(near(footerBox.left, 0) && near(footerBox.width, (await box(page, ".app > main")).width), `${label} ${route || "/"}: التذييل`);
        await page.screenshot({ path: path.join(output, `wide-1024-${(route || "home").replace(/\W+/g, "-")}-${theme}-${language}.png`) });
      }
      assert.deepEqual(errors, [], label);
      await context.close();
      passed.push(label);
    }

    // ---- موقع الجوال قبل الدخول: الموقع نفسه بعمود واحد وقائمة ☰ (متصفح ضيق، لا التطبيق). ----
    // العنصر الخامس: دقة الشاشة (٣ في تشغيل واحد كجوالات اليوم، وإلا ١).
    for (const [width, height, language, theme, scale] of part("mobile", [[320, 700, "ar", "light"], [320, 700, "en", "dark"], [360, 780, "ar", "dark"], [360, 780, "en", "light"], [390, 844, "ar", "dark", 3], [390, 844, "en", "light"], [768, 1024, "ar", "light"], [768, 1024, "en", "dark"]])) {
      const label = `موقع الجوال ${width} ${theme} ${language}`, rtl = language === "ar";
      const { context, page, errors, open } = await newPage(browser, { viewport: { width, height }, language, theme, mobile: true, scale });
      const scroller = page.locator(".app > main");
      const fits = async (name) => assert.ok(await page.evaluate(() => { const main = document.querySelector(".app > main"); return document.documentElement.scrollWidth <= innerWidth && main.scrollWidth <= main.clientWidth + 1; }), `${label} ${name}: تمرير أفقي`);
      const readable = async (name) => assert.deepEqual(await lowContrastTexts(page), [], `${label} ${name}: نص بلون قريب من خلفيته`);
      const inView = (selector, name) => page.waitForFunction((selector) => { const el = document.querySelector(selector), main = document.querySelector(".app > main").getBoundingClientRect(); const r = el?.getBoundingClientRect(); return !!r && r.top >= main.top - 2 && r.top < main.top + main.height * 0.7; }, selector).catch(() => assert.fail(`${label}: ${name} ليس في الشاشة`));
      const menuButton = page.locator(".app > header > .site-menu-button"), menu = page.locator(".app > header > .site-menu");
      const openMenu = async () => { await menuButton.click(); await menu.waitFor(); };
      // عناصر اللمس الظاهرة داخل عنصر: ٤٤ بكسل على الأقل ارتفاعًا، وداخل عرض الشاشة.
      const touch = async (rootSelector, name) => {
        const small = await page.locator(rootSelector).first().evaluate((root) => [...root.querySelectorAll("a, button, summary")].filter((el) => {
          const r = el.getBoundingClientRect();
          // شرائح شريط الإمكانات تمتد خارج الشاشة عمدًا (تُسحب أفقيًا)، فيُفحص ارتفاعها وحده.
          // والرابط داخل سطر نص (display: inline، مثل «حذف الحساب» وسط فقرة في سياسة الخصوصية) ليس زرًا مستقلًا فلا يُقاس ارتفاعه.
          const style = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && style.visibility !== "hidden" && ((style.display !== "inline" && r.height < 43.5) || (!el.closest(".lw-caps") && (r.left < -0.5 || r.right > innerWidth + 0.5)));
        }).map((el) => `${el.tagName} ${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 24)} ${Math.round(el.getBoundingClientRect().height)}`));
        assert.deepEqual(small, [], `${label} ${name}: عنصر لمس صغير أو خارج الشاشة`);
      };
      const chrome = async (name) => {
        assert.deepEqual(await page.evaluate(() => ["wide-web", "mobile-site"].map((item) => document.documentElement.classList.contains(item))), [false, true], `${label} ${name}: أصناف الجذر`);
        assert.equal(await page.locator("html").getAttribute("dir"), rtl ? "rtl" : "ltr");
        const bar = await box(page, ".app > header"), brand = await box(page, ".app > header > .brand"), button = await box(page, ".app > header > .site-menu-button");
        // شريط «الموقع تحت الإنشاء» فوق الشريط العلوي بلا تراكب: الشريط العلوي يبدأ تحته مباشرة.
        const stripBottom = await constructionStrip(page, `${label} ${name}`, width);
        assert.ok(near(bar.left, 0) && near(bar.width, width) && near(bar.top, stripBottom) && bar.height <= 72, `${label} ${name}: الشريط العلوي ${JSON.stringify(bar)}`);
        assert.ok(button.width >= 44 && button.height >= 44, `${label} ${name}: زر القائمة ${JSON.stringify(button)}`);
        assert.ok(rtl ? brand.left >= button.right : brand.right <= button.left, `${label} ${name}: الشعار في جهة البداية وزر القائمة في جهة النهاية`);
        assert.equal(await menuButton.getAttribute("aria-expanded"), "false");
        assert.equal(await page.locator(".app > header > .site-nav, .app > header > .site-actions, .app > header > .site-menu").count(), 0, `${label} ${name}: روابط الحاسب أو قائمة مفتوحة`);
        // لا عناصر التطبيق في الموقع: شريط التنقل السفلي مخفي (باقٍ في الصفحة)، ولا جرس ولا قائمة حساب ولا زر عائم.
        assert.ok(await page.locator(".bottom-nav[data-guest]").isHidden(), `${label} ${name}: الشريط السفلي ظاهر`);
        assert.equal(await page.locator(".app > header :is(.icon-button, .account-menu-toggle), .app > .bottom-nav:not([data-guest]), .feedback-launcher, .account-popover").count(), 0, `${label} ${name}: عناصر التطبيق في الموقع`);
        assert.equal(await page.locator(".app > main > .site-footer .site-footer-brand button[lang]").count(), 1, `${label} ${name}: مفتاح اللغة في التذييل`);
        const footer = page.locator(".app > main > .site-footer");
        assert.equal(await footer.count(), 1, `${label} ${name}: التذييل`);
        assert.deepEqual(await footer.locator(".site-footer-column").evaluateAll((list) => list.map((column) => [column.dataset.column, [...column.querySelectorAll("a")].map((a) => a.getAttribute("href"))])), FOOTER, `${label} ${name}: أعمدة التذييل`);
        assert.deepEqual(await footer.locator(".site-footer-legal nav a").evaluateAll((list) => list.map((a) => a.getAttribute("href"))), LEGAL);
        assert.equal(await footer.locator("[data-support], a[href^='mailto:'], a[href*='wa.me']").count(), 0);
        await scroller.evaluate((el) => el.scrollTo(0, el.scrollHeight));
        const footerBox = await box(page, ".app > main > .site-footer");
        assert.ok(near(footerBox.left, 0) && near(footerBox.width, (await box(page, ".app > main")).width), `${label} ${name}: التذييل بعرض الشاشة`);
        assert.match(await footer.innerText(), rtl ? /© 2026 إسطبلي\. جميع الحقوق محفوظة\./ : /© 2026 ISTABLI\. All rights reserved\./);
        await touch(".app > main > .site-footer", `${name} footer`);
        await fits(`${name} footer`);
        await readable(`${name} footer`);
        await scroller.evaluate((el) => el.scrollTo(0, 0));
      };

      // الصفحة الرئيسية: الموقع لا شاشة ترحيب التطبيق.
      await open("tour-guest");
      await page.locator(".landing-wide").waitFor();
      assert.equal(await page.locator(".landing").count(), 0, `${label}: شاشة ترحيب التطبيق في المتصفح`);
      await chrome("home");
      assert.deepEqual(await page.locator(".landing-wide > *").evaluateAll((list) => list.map((el) => [...el.classList].find((item) => /^lw-(hero|explorer|directory|privacy|knowledge|mobile|faq|closing)$/.test(item)))),
        ["lw-hero", "lw-explorer", "lw-directory", "lw-privacy", "lw-knowledge", "lw-mobile", "lw-faq", "lw-closing"], `${label}: أقسام الصفحة`);
      assert.equal(await page.locator("main .button.gold").count(), 1, `${label}: فعل رئيسي واحد`);
      // عمود واحد: كل قسم بعرض الشاشة، وأزرار التعريف فوق بعضها على الجوال.
      for (const section of await page.locator(".landing-wide > *").evaluateAll((list) => list.map((el) => { const r = el.getBoundingClientRect(); return { left: r.left, width: r.width }; }))) assert.ok(near(section.left, 0) && near(section.width, (await box(page, ".app > main")).width, 1), `${label}: قسم ليس بعرض الشاشة ${JSON.stringify(section)}`);
      const copy = await box(page, ".lw-hero-copy"), devices = await box(page, ".lw-devices");
      assert.ok(devices.top >= copy.bottom, `${label}: شاشة التعريف تحت النص`);
      // في التعريف شاشة جوال واحدة في إطارها (بنسبتها، بلا مدّ)، لا إطار متصفح.
      assert.equal(await page.locator(".lw-hero .lw-browser").count(), 0);
      const heroImage = page.locator(".lw-hero-phone img");
      await heroImage.evaluate((img) => img.complete || new Promise((done) => { img.addEventListener("load", done); img.addEventListener("error", done); }));
      assert.deepEqual(await heroImage.evaluate((img) => [img.getAttribute("src"), img.naturalWidth, img.naturalHeight]), [`/landing/${language}/phone/home.jpg`, 585, 1266], `${label}: صورة التعريف`);
      // وتحتها تسمية صريحة أنها شاشة من التطبيق (صور الموقع للموقع، وصور التطبيق معنونة).
      const caption = page.locator(".lw-hero-shot figcaption");
      assert.equal((await caption.innerText()).trim(), rtl ? "شاشة من تطبيق إسطبلي" : "A screen from the ISTABLI app", `${label}: تسمية شاشة التعريف`);
      assert.ok((await box(page, ".lw-hero-shot figcaption")).top >= (await box(page, ".lw-hero-phone")).bottom, `${label}: التسمية تحت الشاشة`);
      const heroPhone = await box(page, ".lw-hero-phone");
      assert.ok(heroPhone.width <= 262 && heroPhone.left >= 0 && heroPhone.right <= width && near(heroPhone.width / heroPhone.height, 585 / 1266, 0.03), `${label}: إطار جوال التعريف ${JSON.stringify(heroPhone)}`);
      await touch(".landing-wide", "home");
      await fits("home top");
      await readable("home top");
      for (const at of [0.25, 0.5, 0.75]) { await scroller.evaluate((el, at) => el.scrollTo(0, (el.scrollHeight - el.clientHeight) * at), at); await fits(`home @${at}`); await readable(`home @${at}`); }
      await scroller.evaluate((el) => el.scrollTo(0, 0));
      await page.screenshot({ path: path.join(output, `mobile-site-home-${width}-${theme}-${language}.png`) });

      // ---- قائمة ☰: تفتح وتغلق (الزر، Escape، اللمس خارجها)، وفيها الروابط ومفتاح اللغة والدخول والدعوة. ----
      await openMenu();
      assert.equal(await menuButton.getAttribute("aria-expanded"), "true");
      assert.equal(await menuButton.getAttribute("aria-controls"), await menu.getAttribute("id"));
      assert.deepEqual(await menu.locator(":scope > a").evaluateAll((list) => list.map((a) => a.getAttribute("href"))), SITE_MENU, `${label}: روابط القائمة`);
      assert.deepEqual(await menu.locator(':scope > a[aria-current="page"]').evaluateAll((list) => list.map((a) => a.dataset.siteLink)), ["home"]);
      const menuBox = await box(page, ".app > header > .site-menu"), barBox = await box(page, ".app > header");
      assert.ok(near(menuBox.left, 0) && near(menuBox.width, width) && near(menuBox.top, barBox.bottom, 1.5) && menuBox.bottom <= height + 1, `${label}: القائمة تحت الشريط وبعرض الشاشة ${JSON.stringify(menuBox)}`);
      assert.equal(await menu.locator(".site-menu-actions button[lang]").getAttribute("lang"), rtl ? "en" : "ar", `${label}: مفتاح اللغة في القائمة`);
      assert.equal(await menu.locator(".site-menu-actions .header-login").count(), 1);
      assert.equal(await menu.locator(".site-menu-actions .site-cta").count(), 1);
      for (const text of await menu.locator(":scope > a").allInnerTexts()) assert.ok(text.trim().length > 2 && !/\{|undefined/.test(text), `${label}: تسمية رابط «${text}»`);
      await touch(".app > header", "menu");
      await fits("menu");
      await readable("menu");
      await page.screenshot({ path: path.join(output, `mobile-site-menu-${width}-${theme}-${language}.png`) });
      await menuButton.click();
      await menu.waitFor({ state: "detached" });
      await openMenu();
      await page.keyboard.press("Escape");
      await menu.waitFor({ state: "detached" });
      await openMenu();
      // لمسة حقيقية على الستار تحت القائمة (فيها متسع: القائمة لا تتجاوز ٨٠٪ من ارتفاع الشاشة).
      const below = (await box(page, ".app > header > .site-menu")).bottom;
      assert.ok(height - below >= 24, `${label}: لا متسع تحت القائمة للمس الستار (${below})`);
      assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className, [width / 2, (below + height) / 2]), "site-menu-backdrop", `${label}: الستار ليس تحت القائمة`);
      await page.mouse.click(width / 2, (below + height) / 2);
      await menu.waitFor({ state: "detached" });
      assert.equal(await page.locator(".site-menu-backdrop").count(), 0);
      assert.equal(await menuButton.getAttribute("aria-expanded"), "false");

      // ---- كل رابط قسم يوصل، والقائمة تُغلق بعد الاختيار. ----
      for (const [link, target] of [["explore", "#lw-explore"], ["privacy-data", "#lw-privacy"], ["phone", "#lw-phone"], ["faq", "#lw-faq"]]) {
        await openMenu();
        await menu.locator(`[data-site-link="${link}"]`).click();
        await menu.waitFor({ state: "detached" });
        await inView(target, `قسم ${link}`);
      }
      await openMenu();
      await menu.locator('[data-site-link="home"]').click();
      await page.waitForFunction(() => document.querySelector(".app > main").scrollTop === 0);
      await openMenu();
      await menu.locator('[data-site-link="directory"]').click();
      await page.locator(".directory-list").waitFor();
      assert.equal(new URL(page.url()).pathname, "/stables");
      await chrome("/stables");
      await openMenu();
      assert.deepEqual(await menu.locator(':scope > a[aria-current="page"]').evaluateAll((list) => list.map((a) => a.dataset.siteLink)), ["directory"]);
      await menu.locator('[data-site-link="knowledge"]').click();
      await page.locator(".kn-page").waitFor();
      assert.equal(new URL(page.url()).pathname, "/knowledge");
      assert.equal(await page.locator(".kn-article").count(), 6);
      await chrome("/knowledge");
      // رابط قسم من صفحة أخرى يفتح الصفحة الرئيسية عند القسم.
      await openMenu();
      await menu.locator('[data-site-link="faq"]').click();
      await page.locator(".landing-wide").waitFor();
      await inView("#lw-faq", "الأسئلة الشائعة من صفحة أخرى");

      // ---- زر الدخول في القائمة يفتح شاشة الدخول، والدعوة كذلك. ----
      for (const action of [".header-login", ".site-cta"]) {
        await openMenu();
        await menu.locator(`.site-menu-actions ${action}`).click();
        await page.locator("dialog[open]").waitFor();
        assert.equal(await menu.count(), 0, `${label}: القائمة بقيت مفتوحة خلف شاشة الدخول`);
        await fits("login");
        await page.keyboard.press("Escape");
        await page.locator("dialog[open]").waitFor({ state: "detached" });
      }

      // ---- مستكشف التطبيق باللمس: تبويبات الحسابات، وشريط الإمكانات يُسحب أفقيًا، والشاشة تتبع الاختيار. بلا انتقال تلقائي. ----
      await page.locator("#lw-explore").evaluate((el) => el.scrollIntoView({ block: "start" }));
      assert.equal(await page.locator(".lw-explorer").getAttribute("data-auto"), "off", `${label}: انتقال تلقائي على الجوال`);
      assert.equal(await page.locator(".lw-progress").count(), 0);
      assert.equal(new Set(await page.locator(".lw-audiences > [role=tab]").evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().top)))).size, 1, `${label}: تبويبات الحسابات في صف`);
      for (const [audience, count] of EXPLORER) {
        await page.locator(`#lw-tab-${audience}`).click();
        assert.equal(await page.locator(`#lw-tab-${audience}`).getAttribute("aria-selected"), "true");
        const caps = page.locator(".lw-caps > [role=tab]");
        assert.equal(await caps.count(), count, `${label}: إمكانات ${audience}`);
        assert.equal(await page.locator(".lw-caps").getAttribute("aria-orientation"), "horizontal");
        assert.equal(new Set(await caps.evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().top)))).size, 1, `${label} ${audience}: الإمكانات في شريط واحد`);
        const strip = await page.locator(".lw-caps").evaluate((el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, scroll: el.scrollWidth, client: el.clientWidth }; });
        assert.ok(strip.left >= 0 && strip.right <= width + 0.5, `${label} ${audience}: شريط الإمكانات خارج الشاشة`);
        if (audience === "stable" && width < 500) assert.ok(strip.scroll > strip.client, `${label}: شريط الإمكانات لا يُسحب`);
        for (const index of [count - 1, 0, 1]) {
          await caps.nth(index).scrollIntoViewIfNeeded();
          await caps.nth(index).click();
          const name = (await caps.nth(index).locator(".lw-cap-name").innerText()).trim();
          assert.equal((await page.locator("#lw-explore-stage h3").innerText()).trim(), name, `${label} ${audience}/${index}: عنوان الشاشة`);
          assert.equal(await page.locator(".lw-points li").count(), 3);
          const image = page.locator(".lw-screen-view img[data-active]");
          assert.equal(await image.count(), 1);
          await image.scrollIntoViewIfNeeded();
          await image.evaluate((img) => img.complete || new Promise((done) => { img.addEventListener("load", done); img.addEventListener("error", done); }));
          // إسطبلي: كان التوقع لقطة ١٢٨٠ دائمًا؛ صار المستكشف على الجوال يعرض عبر srcset النسخة المصغّرة (٧٢٠×٤٥٠) من اللقطة نفسها
          // على كل الجوالات مهما كانت دقة شاشتها (sizes هناك ٢٤٠، فدقة ٣ تطلب ٧٢٠)، واللقطة الكاملة للأجهزة اللوحية (٦٤٠ فأكثر).
          const small = width < 640;
          assert.equal(await image.getAttribute("sizes"), "(max-width: 639.98px) 240px, calc(100vw - 40px)");
          assert.match(await image.getAttribute("src"), new RegExp(`^/landing/${language}/web/${audience}-[\\w-]+\\.jpg$`));
          assert.match(await image.getAttribute("srcset"), new RegExp(`^/landing/${language}/web-720/${audience}-[\\w-]+\\.jpg 720w, /landing/${language}/web/${audience}-[\\w-]+\\.jpg 1280w$`));
          // مقاس الملف المختار يُقرأ بتحميله وحده: naturalWidth على صورة لها srcset يُقسَم على كثافتها (عرض الملف ÷ عرض الإطار).
          assert.deepEqual(await image.evaluate(async (img) => {
            const file = new Image();
            file.src = img.currentSrc;
            await file.decode();
            return [new URL(img.currentSrc).pathname.split("/")[3], file.naturalWidth, file.naturalHeight, img.naturalWidth > 0];
          }), small ? ["web-720", 720, 450, true] : ["web", 1280, 800, true], `${label} ${audience}/${index}: صورة الشاشة`);
          assert.equal(await image.evaluate((img) => new URL(img.currentSrc).pathname.split("/").pop()), (await image.getAttribute("src")).split("/").pop(), `${label} ${audience}/${index}: النسخة المصغّرة لشاشة أخرى`);
        }
        // الشاشة تحت الشريط بعرض العمود وبنسبتها، ثم وصفها، ثم زر التبويب.
        const view = await box(page, ".lw-screen-view"), capsBox = await box(page, ".lw-caps"), text = await box(page, ".lw-stage-copy"), cta = await box(page, ".lw-explore-cta");
        assert.ok(view.top >= capsBox.bottom && text.top >= view.bottom && cta.top >= text.bottom, `${label} ${audience}: ترتيب المستكشف`);
        assert.ok(near(view.width / view.height, 1280 / 800, 0.02) && view.left >= 0 && view.right <= width, `${label} ${audience}: إطار الشاشة ${JSON.stringify(view)}`);
        assert.equal(await page.locator(".lw-explore-cta").getAttribute("data-choice"), audience);
        await fits(`explorer ${audience}`);
        await readable(`explorer ${audience}`);
      }
      await page.screenshot({ path: path.join(output, `mobile-site-explorer-${width}-${theme}-${language}.png`) });
      // شاشات الجوال في قسمها، وصورها تُحمَّل.
      await page.locator("#lw-phone").scrollIntoViewIfNeeded();
      await page.waitForFunction(() => [...document.querySelectorAll("#lw-phone img")].every((img) => img.complete));
      assert.deepEqual(await page.locator("#lw-phone .lw-phone-frame img").evaluateAll((list) => list.map((img) => img.naturalWidth)), [585, 585, 585, 585], `${label}: صور قسم الجوال`);
      for (const frame of await page.locator(".lw-phone-frame").evaluateAll((list) => list.map((el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, ratio: r.width / r.height }; }))) assert.ok(frame.left >= 0 && frame.right <= width && near(frame.ratio, 585 / 1266, 0.02), `${label}: إطار جوال ${JSON.stringify(frame)}`);
      assert.equal(await page.locator(".lw-android-card").count(), 0);

      // ---- بقية الصفحات العامة بتخطيط الجوال: الشريط نفسه والتذييل، بلا تجاوز أفقي. ----
      for (const [route, wait] of [["/s/qa_public_a", ".public-head"], ["/privacy", ".legal-page"], ["/terms", ".legal-page"], ["/about", ".welcome-seal"], ["/delete-account", ".content.layer > section.card"]]) {
        await open("tour-guest", route);
        await page.locator(wait).waitFor();
        await fits(route);
        await readable(route);
        await chrome(route);
        assert.equal(await page.locator(".legal-toc").count(), 0, `${label} ${route}: فهرس الحاسب على الجوال`);
        // أزرار وروابط الصفحة الداخلية (روابط الخصوصية والشروط مثلًا) ٤٤ بكسل على الأقل في الموقع.
        await touch(".app > main > .content.layer", route);
      }
      await open("tour-guest", "/knowledge");
      await page.locator(".kn-page").waitFor();
      await touch(".app > main > .content.layer", "/knowledge");
      await open("tour-guest", "/stables");
      await page.locator(".directory-list").waitFor();
      await touch(".app > main > .content.layer", "/stables");
      // زر الدخول من قائمة صفحة داخلية.
      await openMenu();
      await menu.locator(".site-menu-actions .header-login").click();
      await page.locator("dialog[open]").waitFor();
      await page.keyboard.press("Escape");
      await page.locator("dialog[open]").waitFor({ state: "detached" });

      // ---- بعد تسجيل الدخول بعرض الجوال: التطبيق كما هو (لا موقع ولا قائمة ☰ ولا تذييل). ----
      if (width < 620) {
        await open("services&role=admin");
        await page.locator(".bottom-nav:not([data-guest])").waitFor();
        assert.deepEqual(await page.evaluate(() => ["wide-web", "mobile-site"].map((item) => document.documentElement.classList.contains(item))), [false, false], `${label}: أصناف الموقع بعد الدخول`);
        assert.equal(await page.locator(".site-menu-button, .site-nav, .site-footer, .landing-wide").count(), 0, `${label}: عناصر الموقع بعد الدخول`);
        const app = await box(page, ".app"), nav = await box(page, ".bottom-nav"), main = await box(page, ".app > main");
        assert.ok(near(nav.width, app.width, 2) && near(nav.bottom, height) && nav.top >= main.bottom - 1, `${label}: الشريط السفلي بعد الدخول`);
        assert.equal(new Set(await page.locator(".bottom-nav button").evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().top)))).size, 1);
        assert.ok(await page.locator("header .account-menu-toggle").isVisible());
      }
      assert.deepEqual(errors, [], label);
      await context.close();
      passed.push(label);
    }

    // ---- مفتاح وضع التطبيق: ‎?view=app‎ يعرض شاشة ترحيب التطبيق في المتصفح الضيق ويبقى مع التنقل، و‎?view=site‎ يعيد الموقع. ----
    if (PART !== "wide") {
      const { context, page, errors, open } = await newPage(browser, { viewport: { width: 390, height: 844 }, language: "ar", theme: "light", mobile: true, appView: true });
      await open("tour-guest");
      await page.locator(".landing").waitFor();
      assert.equal(await page.locator(".landing-wide, .site-menu-button, .site-footer").count(), 0, "وضع التطبيق: عناصر الموقع");
      assert.equal(await page.evaluate(() => sessionStorage.getItem("stables.view")), "app", "وضع التطبيق يُحفظ في sessionStorage");
      assert.equal(await page.locator(".bottom-nav[data-guest] button:visible").count(), 3);
      // يبقى بعد إعادة التحميل بلا المفتاح في العنوان.
      await page.goto(`${base}/tests/ui/app.html?scenario=tour-guest`);
      await page.locator(".landing").waitFor();
      assert.equal(await page.locator(".landing-wide").count(), 0);
      await page.evaluate(() => { history.pushState({}, "", "/stables"); dispatchEvent(new PopStateEvent("popstate")); });
      await page.locator(".directory-list").waitFor();
      assert.equal(await page.locator(".site-menu-button, .site-footer").count(), 0, "وضع التطبيق: الدليل بشكل التطبيق");
      assert.equal(await page.locator(".bottom-nav[data-guest] button:visible").count(), 3);
      // ‎?view=site‎ يلغيه.
      await page.goto(`${base}/tests/ui/app.html?scenario=tour-guest&view=site`);
      await page.locator(".landing-wide").waitFor();
      assert.equal(await page.evaluate(() => sessionStorage.getItem("stables.view")), null);
      assert.equal(await page.locator(".landing").count(), 0);
      await page.locator(".site-menu-button").waitFor();
      assert.deepEqual(errors, [], "وضع التطبيق");
      await context.close();
      passed.push("مفتاح وضع التطبيق");
    }

    // ---- مستكشف التطبيق: الانتقال التلقائي الهادئ (بوقت المتصفح الحقيقي، بلا ساعة مثبتة). ----
    for (const [viewport, language] of part("wide", [[VIEWPORTS[0], "ar"], [VIEWPORTS[1], "en"]])) {
      const label = `الانتقال التلقائي ${viewport.width} ${language}`;
      const { context, page, errors, open } = await newPage(browser, { viewport, language, theme: "dark", clock: false });
      const state = () => page.locator(".lw-explorer").getAttribute("data-auto");
      const selectedCap = () => page.locator(".lw-cap").evaluateAll((list) => list.findIndex((el) => el.getAttribute("aria-selected") === "true"));
      const selectedAudience = () => page.locator('.lw-audiences [aria-selected="true"]').getAttribute("data-audience");
      const progress = () => page.locator(".lw-progress").evaluate((el) => el.getBoundingClientRect().width);
      await open("tour-guest");
      await page.locator(".lw-explorer").waitFor();
      await page.mouse.move(5, 5);
      // خارج الشاشة: متوقف مؤقتًا، ولا يتقدم.
      if (await page.locator("#lw-explore-panel").evaluate((el) => el.getBoundingClientRect().top > innerHeight)) assert.equal(await state(), "paused", `${label}: يعمل والقسم خارج الشاشة`);
      await page.locator("#lw-explore-panel").evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.waitForFunction(() => document.querySelector(".lw-explorer").dataset.auto === "running");
      assert.equal(await selectedCap(), 0);
      // يتوقف عند المرور بالمؤشر وعند التركيز، ويكمل بعدهما.
      await page.locator("#lw-explore-stage").hover();
      await page.waitForFunction(() => document.querySelector(".lw-explorer").dataset.auto === "paused");
      const held = await progress();
      await page.waitForTimeout(700);
      assert.ok(near(await progress(), held, 1), `${label}: شريط التقدم يتحرك والمؤشر فوق القسم`);
      await page.mouse.move(5, 5);
      await page.waitForFunction(() => document.querySelector(".lw-explorer").dataset.auto === "running");
      await page.locator("#lw-explore-stage").focus();
      assert.equal(await state(), "paused", `${label}: يعمل والتركيز داخل القسم`);
      await page.locator("#lw-explore-stage").evaluate((el) => el.blur());
      await page.waitForFunction(() => document.querySelector(".lw-explorer").dataset.auto === "running");
      // بلا تدخل: ينتقل إلى الإمكانية التالية بعد نحو ست ثوانٍ، ولا يبدّل تبويب الحساب.
      const started = Date.now();
      await page.waitForFunction(() => [...document.querySelectorAll(".lw-cap")].findIndex((el) => el.getAttribute("aria-selected") === "true") === 1, null, { timeout: 12000 });
      const elapsed = Date.now() - started;
      assert.ok(elapsed > 2500 && elapsed < 9000, `${label}: مدة الانتقال ${elapsed}ms`);
      assert.equal(await selectedAudience(), "stable");
      assert.equal(await state(), "running");
      const second = (await page.locator(".lw-cap").nth(1).locator(".lw-cap-name").innerText()).trim();
      assert.equal((await page.locator("#lw-explore-stage h3").innerText()).trim(), second, `${label}: الشاشة تتبع الانتقال`);
      const moved = page.locator(".lw-screen-view img[data-active]");
      await moved.evaluate((img) => img.complete || new Promise((done) => { img.addEventListener("load", done); img.addEventListener("error", done); }));
      assert.ok(await moved.evaluate((img) => img.naturalWidth > 0), `${label}: صورة الإمكانية التالية`);
      assert.equal(await page.locator(".lw-progress").count(), 1, `${label}: شريط تقدم واحد على الإمكانية الظاهرة`);
      // دورة كاملة بلا أي تدخل: نحو ست ثوانٍ.
      const cycle = Date.now();
      await page.waitForFunction(() => [...document.querySelectorAll(".lw-cap")].findIndex((el) => el.getAttribute("aria-selected") === "true") === 2, null, { timeout: 12000 });
      assert.ok(Date.now() - cycle > 4500 && Date.now() - cycle < 9000, `${label}: مدة الدورة ${Date.now() - cycle}ms`);
      assert.equal(await selectedAudience(), "stable");
      // بعد أول نقرة يتوقف نهائيًا: لا شريط تقدم، ولا انتقال بعد أكثر من ست ثوانٍ.
      await page.locator(".lw-cap").nth(3).click();
      await page.mouse.move(5, 5);
      assert.equal(await state(), "off");
      assert.equal(await page.locator(".lw-progress").count(), 0);
      await page.locator("#lw-tab-stable").evaluate(() => document.activeElement?.blur());
      await page.waitForTimeout(7200);
      assert.equal(await selectedCap(), 3, `${label}: انتقل بعد النقر`);
      assert.equal(await selectedAudience(), "stable");
      assert.equal(await state(), "off");
      assert.deepEqual(errors, [], label);
      await context.close();
      passed.push(label);

      // لوحة المفاتيح توقفه نهائيًا كذلك.
      const keyboard = await newPage(browser, { viewport, language, theme: "light", clock: false });
      await keyboard.open("tour-guest");
      await keyboard.page.locator("#lw-explore-panel").evaluate((el) => el.scrollIntoView({ block: "center" }));
      await keyboard.page.mouse.move(5, 5);
      await keyboard.page.waitForFunction(() => document.querySelector(".lw-explorer").dataset.auto === "running");
      await keyboard.page.locator('.lw-cap[aria-selected="true"]').focus();
      await keyboard.page.keyboard.press("ArrowDown");
      assert.equal(await keyboard.page.locator(".lw-explorer").getAttribute("data-auto"), "off", `${label}: لوحة المفاتيح لا توقف الانتقال`);
      await keyboard.context.close();

      // مع تقليل الحركة: لا انتقال تلقائي ولا شريط تقدم، والتبديل بالنقر يعمل.
      const calm = await newPage(browser, { viewport, language, theme: "dark", clock: false, reducedMotion: "reduce" });
      await calm.open("tour-guest");
      await calm.page.locator("#lw-explore-panel").evaluate((el) => el.scrollIntoView({ block: "center" }));
      await calm.page.mouse.move(5, 5);
      assert.ok(await calm.page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches));
      assert.equal(await calm.page.locator(".lw-explorer").getAttribute("data-auto"), "off", `${label}: يعمل مع تقليل الحركة`);
      assert.equal(await calm.page.locator(".lw-progress").count(), 0);
      await calm.page.waitForTimeout(7200);
      assert.equal(await calm.page.locator(".lw-cap").evaluateAll((list) => list.findIndex((el) => el.getAttribute("aria-selected") === "true")), 0, `${label}: انتقل مع تقليل الحركة`);
      assert.equal(await calm.page.locator(".lw-stage-copy").evaluate((el) => getComputedStyle(el).animationName), "none", `${label}: حركة النص مع تقليل الحركة`);
      await calm.page.locator(".lw-cap").nth(2).click();
      assert.equal((await calm.page.locator("#lw-explore-stage h3").innerText()).trim(), (await calm.page.locator(".lw-cap").nth(2).locator(".lw-cap-name").innerText()).trim());
      assert.deepEqual(calm.errors, [], label);
      await calm.context.close();
      passed.push(label + " (تقليل الحركة)");
    }

    // ---- الحراسة: الجوال وغلاف أندرويد (WebView) كما هما. ----
    for (const guard of part("mobile", [
      // إسطبلي: شاشة ترحيب التطبيق بعرض الجوال في المتصفح صارت لوضع التطبيق الصريح (‎?view=app‎)؛ بدونه يعرض المتصفح موقع الجوال (فحصه أعلاه).
      { name: "وضع التطبيق ٣٩٠", viewport: { width: 390, height: 844 }, mobile: true, appView: true },
      { name: "غلاف أندرويد بعرض ١٢٨٠", viewport: { width: 1280, height: 800 }, userAgent: WEBVIEW },
    ])) {
      const { context, page, errors, open } = await newPage(browser, guard);
      await open("tour-guest");
      await page.locator(".landing").waitFor();
      assert.equal(await page.locator(".landing-wide").count(), 0, guard.name);
      assert.deepEqual(await page.evaluate(() => ["wide-web", "mobile-site"].map((name) => document.documentElement.classList.contains(name))), [false, false], `${guard.name}: أصناف الموقع`);
      assert.equal(await page.locator(".site-menu-button, .site-menu").count(), 0, `${guard.name}: قائمة الموقع`);
      assert.ok((await box(page, ".app")).width <= 620, `${guard.name}: عمود الجوال`);
      assert.ok(await page.locator("header .header-login").isVisible(), `${guard.name}: زر دخول الأعضاء في رأس التطبيق`);
      assert.equal(await page.locator(".landing .choice-card").count(), 3, `${guard.name}: اختيارات شاشة الترحيب`);
      assert.equal(await page.locator(".bottom-nav button:visible").count(), 3, `${guard.name}: شريط الجوال بثلاثة أزرار`);
      assert.equal(await page.locator(".site-nav, .site-footer").count(), 0, `${guard.name}: رأس أو تذييل الحاسب`);
      // «عن إسطبلي» يفتح «معرفة الخيل»، والصفحة عمود واحد بلا تمرير أفقي ولا تذييل الحاسب.
      await page.evaluate(() => { history.pushState({}, "", "/about"); dispatchEvent(new PopStateEvent("popstate")); });
      await page.getByRole("button", { name: "معرفة الخيل", exact: true }).click();
      await page.locator(".kn-page").waitFor();
      assert.equal(new URL(page.url()).pathname, "/knowledge");
      assert.equal(await page.locator(".kn-article").count(), 6, `${guard.name}: ست مقالات`);
      assert.equal(await page.locator(".kn-index a").count(), 6);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${guard.name}: صفحة المعرفة أعرض من الشاشة`);
      const column = await page.locator(".kn-index, .kn-article").evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().left)));
      assert.equal(new Set(column).size, 1, `${guard.name}: صفحة المعرفة عمود واحد`);
      assert.deepEqual(await lowContrastTexts(page), [], `${guard.name}: تباين صفحة المعرفة`);
      assert.equal(await page.locator(".site-nav, .site-footer").count(), 0);
      assert.equal(await page.locator(".bottom-nav button:visible").count(), 3, `${guard.name}: شريط الجوال في صفحة المعرفة`);
      await page.locator(".kn-index a").nth(5).click();
      await page.waitForFunction(() => { const r = document.querySelector("#kn-record").getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight * 0.6; });
      await page.screenshot({ path: path.join(output, `wide-guard-knowledge-${guard.viewport.width}.png`) });
      await open("services&role=admin");
      await page.locator(".bottom-nav").waitFor();
      const app = await box(page, ".app"), nav = await box(page, ".bottom-nav"), main = await box(page, ".app > main");
      assert.ok(app.width <= 620 && near(nav.width, app.width, 2) && near(nav.bottom, guard.viewport.height) && nav.top >= main.bottom - 1, `${guard.name}: الشريط السفلي في مكانه`);
      assert.equal(new Set(await page.locator(".bottom-nav button").evaluateAll((list) => list.map((el) => Math.round(el.getBoundingClientRect().top)))).size, 1, `${guard.name}: تبويبات الجوال أفقية`);
      const brand = await box(page, ".app > header > .brand"), header = await box(page, ".app > header");
      assert.ok(brand.top >= header.top && brand.bottom <= header.bottom && brand.left >= header.left, `${guard.name}: الشعار في الرأس`);
      assert.equal(await page.locator(".content").evaluate((el) => getComputedStyle(el).display), "block", `${guard.name}: المحتوى عمود واحد`);
      assert.deepEqual(errors, [], guard.name);
      await context.close();
      passed.push(guard.name);
    }
    console.log(`PASS wide web${PART ? ` [${PART} فقط]` : ""} (${passed.length} runs): ${passed.join(" | ")}`);
  } finally {
    if (browser) await browser.close();
    server?.kill();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
