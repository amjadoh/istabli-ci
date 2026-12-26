// إسطبلي (D-130، T-129): «التحكم بالأعضاء» في المتصفح ببيانات العرض: من يصل إليها، والتبديل والتراجع والإرجاع، وتنبيه الإيقاف العام، واختفاء الزر والجهاز مفتوح،
// ومقاسها على 320 و360 بخط 1.0 و1.3 فاتحًا وداكنًا، وعلى الحاسب. الصور في QA_OUTPUT.
const assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs");
const { launchBrowser, startVite, textZoom } = require("./ui-harness.cjs");
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5398";
const output = process.env.QA_OUTPUT || path.join(__dirname, "..", ".qa-results");
fs.mkdirSync(output, { recursive: true });
const plain = (text) => text.replace(/[⁦-⁩‎‏]/g, "").replace(/\s+/g, " ").trim();
const TITLE = "التحكم بالأعضاء";

(async () => {
  const server = await startVite(base, "/tests/ui/app.html", { attempts: 600 });
  let app, site;
  try {
    app = await launchBrowser(); site = await launchBrowser({ view: "site" });
    const open = async (query, { width = 360, theme = "light", language = "ar" } = {}) => {
      const wide = width > 1000, context = await (wide ? site : app).newContext({ locale: "ar-SA", viewport: { width, height: wide ? 900 : 800 }, colorScheme: theme, ...(wide ? {} : { isMobile: true, hasTouch: true }) });
      await context.route("**/*", (r) => (new URL(r.request().url()).origin === base ? r.continue() : r.abort()));
      await context.addInitScript(([version, theme, language]) => {
        localStorage.setItem("stables.theme", theme); localStorage.setItem("stables.language", language); localStorage.setItem("stables.release.read." + version, "yes");
        for (const who of ["guest", "qa", "demo_admin", "demo_staff", "demo_owner", "demo_agent", "demo_visitor"]) localStorage.setItem("stables.tour." + who, "9999");
      }, [require("../package.json").version, theme, language]);
      const page = await context.newPage(), errors = [];
      page.on("pageerror", (e) => errors.push(e.message)); page.setDefaultTimeout(20000);
      await page.clock.setFixedTime(new Date("2026-12-24T09:00:00Z")); // يوم بيانات العرض، فلا يتغير الفحص مع الأيام.
      await page.goto(`${base}/tests/ui/app.html?scenario=demo&${query}`, { timeout: 180000 });
      await page.locator(".app").first().waitFor();
      const main = page.locator("main"), dialog = page.locator("dialog[open]").last();
      const row = (key) => page.locator(`[data-control="${key}"]`), sw = (key) => row(key).getByRole("switch");
      return { page, main, dialog, row, sw,
        // الرمادي aria-disabled، ولمسه يقول من يتحكم فيه.
        locked: async (key) => { await sw(key).evaluate((el) => el.scrollIntoView({ block: "center" })); await sw(key).click({ force: true }); },
        tab: (name) => page.locator('.member-controls [role="group"]').getByRole("button", { name, exact: true }).click(),
        nav: (name) => page.locator(".bottom-nav").getByRole("button", { name, exact: true }).click(),
        set: (part, changes) => page.evaluate(([part, changes]) => window.__switchesQA.set(part, changes), [part, changes]),
        saves: () => page.evaluate(() => window.__switchesQA.saves()),
        text: async (locator) => plain(await locator.innerText()),
        done: async () => { assert.deepEqual(errors, []); await context.close(); } };
    };
    /** من «الأعضاء» كما يصل صاحبها: القائمة ثم المدخل. */
    const controls = async (x) => {
      await x.page.locator(".account-menu-toggle").click();
      await x.page.getByRole("button", { name: "الأعضاء", exact: true }).first().click();
      await x.main.getByRole("button", { name: TITLE, exact: true }).click();
      await x.page.locator(".member-controls .mc-row").first().waitFor();
    };
    const platform = async (x) => {
      await x.page.evaluate(() => { history.pushState({}, "", "/platform"); dispatchEvent(new PopStateEvent("popstate")); });
      await x.page.getByRole("tab", { name: TITLE, exact: true }).click();
      await x.page.locator(".member-controls .mc-row").first().waitFor();
    };
    const groups = (x) => x.page.locator('.member-controls [role="group"] button').allInnerTexts();

    // مالك الإسطبل: التبديل، والتراجع، والمعدّل فقط، والإرجاع.
    let x = await open("role=admin"); await controls(x);
    assert.deepEqual((await groups(x)).map(plain), ["نائب مالك الإسطبل", "الموظف", "مالك الخيل", "وكيل مالك الخيل", "ما يخصني"]);
    assert.equal(await x.main.locator("h1").count(), 1);
    await x.tab("الموظف");
    assert.match(await x.text(x.main), /كلها على الوضع الافتراضي/);
    assert.equal(await x.sw("paymentsRecord").getAttribute("aria-checked"), "true");
    await x.sw("paymentsRecord").click(); await x.page.locator(".mc-toast").waitFor();
    assert.equal(await x.sw("paymentsRecord").getAttribute("aria-checked"), "false");
    assert.match(await x.text(x.page.locator(".mc-toast")), /^توقفت: تسجيل الدفعات، الموظف تراجع$/);
    assert.match(await x.text(x.main), /المعدّل هنا: 1/); assert.match(await x.text(x.row("paymentsRecord")), /معدّل/);
    await x.page.locator(".mc-toast").getByRole("button", { name: "تراجع" }).click();
    await x.page.getByText("رجع كل شيء كما كان قبل التغيير").waitFor();
    assert.equal(await x.sw("paymentsRecord").getAttribute("aria-checked"), "true");
    // المقفل: لا يتغيّر، ويقول من يتحكم فيه.
    const before = (await x.saves()).length;
    await x.locked("financeReports"); assert.match(await x.text(x.row("financeReports")), /مقفلة دائمًا على الموظف في كل الإسطبلات\./);
    assert.equal((await x.saves()).length, before);
    await x.sw("paymentsCorrect").click(); await x.page.locator(".mc-toast").waitFor();
    await x.main.getByRole("button", { name: "المعدّل فقط" }).click(); assert.equal(await x.page.locator(".mc-row").count(), 1);
    await x.main.getByRole("button", { name: "إرجاع هذه للافتراضي" }).click();
    assert.match(await x.text(x.dialog), /إرجاع الموظف للوضع الافتراضي؟.*الموظف: تصحيح الدفعات وإلغاؤها، تتوقف/);
    await x.dialog.getByRole("button", { name: "إرجاع", exact: true }).click();
    await x.main.getByText("لا يوجد شيء معدّل هنا.").waitFor();
    // تغيير من جهاز آخر والشاشة مفتوحة: يُرفض الحفظ بسببه، ثم يُعرض الوضع الصحيح.
    await x.main.getByRole("button", { name: "المعدّل فقط" }).click();
    await x.set("stable", [{ group: "employee", key: "horsesEdit", on: false }]);
    await x.sw("boardingFees").click(); await x.main.getByRole("alert").waitFor();
    assert.match(await x.text(x.main.getByRole("alert")), /تغيّرت المفاتيح من جهاز آخر/);
    assert.equal(await x.sw("horsesEdit").getAttribute("aria-checked"), "false"); assert.equal(await x.sw("boardingFees").getAttribute("aria-checked"), "true");
    // مفتاح مالك الخيل يوقف وكيله.
    await x.tab("مالك الخيل"); await x.sw("serviceRequest").click(); await x.page.locator(".mc-toast").waitFor();
    await x.tab("وكيل مالك الخيل"); await x.locked("serviceRequest");
    assert.match(await x.text(x.row("serviceRequest")), /موقوفة عن مالك الخيل، فتتوقف عن وكيله\./);
    await x.done();
    // قراءة متأخرة بعد الحفظ لا ترجع بالشاشة، و«تراجع» يُقبل.
    x = await open("role=admin"); await controls(x); await x.tab("الموظف"); await x.page.evaluate(() => { window.__switchesQA.lag = true; });
    await x.sw("paymentsRecord").click(); await x.page.locator(".mc-toast").waitFor(); assert.equal(await x.sw("paymentsRecord").getAttribute("aria-checked"), "false");
    await x.page.locator(".mc-toast").getByRole("button", { name: "تراجع" }).click(); await x.page.getByText("رجع كل شيء كما كان قبل التغيير").waitFor();
    assert.equal(await x.sw("paymentsRecord").getAttribute("aria-checked"), "true"); await x.done();

    // النائب: ما يخصه رمادي، وما توقف عنه لا يعطيه لغيره.
    x = await open("role=admin&deputy=1"); await controls(x);
    assert.deepEqual((await groups(x)).map(plain), ["الموظف", "مالك الخيل", "وكيل مالك الخيل", "ما يخصني"]);
    await x.tab("ما يخصني"); assert.equal(await x.page.locator(".mc-row:not([data-fixed])").count(), 0);
    await x.set("stable", [{ group: "deputy", key: "paymentsCorrect", on: false }]);
    await x.page.reload(); await x.done();

    // مدير المنصة: التنبيه بعدد الإسطبلات ومن يتوقف معه، والرجوع لا يغيّر.
    x = await open("role=admin&platform=admin"); await platform(x);
    assert.equal((await groups(x)).length, 6);
    await x.sw("requestsReview").click();
    assert.match(await x.text(x.dialog), /إيقاف «مراجعة الطلبات»؟.*يتوقف عن مالك الإسطبل في كل الإسطبلات، وعددها 12\. ويتوقف معه عن: نائب مالك الإسطبل، الموظف، مالك الخيل، وكيل مالك الخيل، الزائر\./);
    await x.dialog.getByRole("button", { name: "رجوع", exact: true }).last().click();
    assert.equal(await x.sw("requestsReview").getAttribute("aria-checked"), "true"); assert.equal((await x.saves()).length, 0);
    await x.sw("requestsReview").click(); await x.dialog.getByRole("button", { name: "إيقاف", exact: true }).click(); await x.page.locator(".mc-toast").waitFor();
    await x.tab("الزائر"); await x.locked("visitBoarding"); assert.match(await x.text(x.row("visitBoarding")), /مراجعتها متوقفة عن مالك الإسطبل/);
    await x.done();

    // الموظف والشاشة مفتوحة: الزر يختفي لحاله ويرجع، ومن صفحة متوقفة يرجع لصفحة متاحة ومعه السبب.
    x = await open("role=employee"); await x.nav("الخيل");
    await x.main.getByText("شامخ", { exact: true }).first().click(); await x.dialog.waitFor();
    const pay = x.dialog.getByRole("button", { name: "تسجيل دفعة", exact: true }); await pay.waitFor();
    await x.set("stable", [{ group: "employee", key: "paymentsRecord", on: false }]); await pay.waitFor({ state: "detached" });
    await x.set("stable", [{ group: "employee", key: "paymentsRecord", on: true }]); await pay.waitFor();
    await x.page.keyboard.press("Escape"); await x.nav("المخزون");
    await x.set("stable", [{ group: "employee", key: "stockManage", on: false }]);
    await x.page.getByText("هذه الصفحة متوقفة عن حسابك. اسأل مالك الإسطبل.").waitFor();
    await x.page.locator(".account-menu-toggle").click(); assert.equal(await x.page.getByRole("button", { name: "الأعضاء", exact: true }).count(), 0);
    await x.done();

    // موظف توقفت عنه «كشوف الملاك» و«تسجيل الدفعات»: لا مبالغ ملاك في الرئيسية ولا مهام تحصيل تفتح الكشف.
    x = await open("role=employee"); const due = x.main.getByRole("region", { name: "مستحقات ملاك الخيل" }), tasks = x.main.locator(".today-actions");
    await due.waitFor(); await x.main.getByText("تفاصيل مهام اليوم").click(); const money = /متأخر ·/; assert.match(await x.text(tasks), money);
    await x.set("stable", ["statementsView", "paymentsRecord"].map((key) => ({ group: "employee", key, on: false })));
    await due.waitFor({ state: "detached" }); assert.doesNotMatch(await x.text(tasks), money); assert.doesNotMatch(await x.text(tasks), /المتبقي/, "لا مجموع صفر (العطل 107)");
    await x.nav("الخيل"); await x.main.getByText("شامخ", { exact: true }).first().waitFor(); assert.doesNotMatch(await x.text(x.main), /متأخر|المتبقي|القادم/, "قائمة الخيل بلا مبالغ الملاك");
    await x.main.getByText("شامخ", { exact: true }).first().click(); await x.dialog.locator(".horse-finance").waitFor(); assert.doesNotMatch(await x.text(x.dialog.locator(".horse-finance")), /المتبقي|الدفعات/, "بطاقة الخيل"); await x.page.keyboard.press("Escape");
    await x.set("stable", [{ group: "employee", key: "paymentsRecord", on: true }]); await x.main.getByText(/المتبقي/).first().waitFor(); await x.done();
    // صفحة الإسطبل العامة: زر توقف عن الزائر لا يظهر، والانضمام يبقى (العطل 106).
    for (const [off, gone, stays] of [["visitBooking", "احجز زيارتك", "اطلب إيواء"], ["visitBoarding", "اطلب إيواء", "احجز زيارتك"]]) {
      x = await open("role=visitor"); await x.set("general", [{ group: "visitor", key: off, on: false }]);
      await x.page.evaluate(() => { history.pushState({}, "", "/s/qa_public_a"); dispatchEvent(new PopStateEvent("popstate")); });
      await x.page.locator(".public-actions").waitFor(); const shown = await x.text(x.page.locator(".public-actions")); assert.ok(!shown.includes(gone) && shown.includes(stays), off + ": " + shown); await x.done();
    }

    // نائب توقفت عنه «الرواتب وصافي الشهر»: لا صافٍ ولا راتب ولا تقارير، والمصروفات تبقى.
    x = await open("role=admin&deputy=1"); await x.set("stable", [{ group: "deputy", key: "financeReports", on: false }]);
    await x.page.getByText("تغيّر المتاح لحسابك، فتحدّثت الصفحة.").waitFor();
    await x.nav("المالية"); assert.equal(await x.main.getByRole("button", { name: "التقارير", exact: true }).count(), 0);
    assert.doesNotMatch(await x.text(x.main), /الرواتب/); await x.nav("الخيل"); assert.doesNotMatch(await x.text(x.main), /صافي/); await x.done();

    // كل مفتاح والصفحة مفتوحة: زره يظهر، ثم يختفي حين يتوقف، ثم يرجع. [القسم، الفئة، المفتاح، من يفتح، مكانه، زره]
    const at = {
      nav: (name) => (x) => x.nav(name), menu: (name) => async (x) => { await x.page.locator(".account-menu-toggle").click(); if (name) await x.page.getByRole("button", { name, exact: true }).first().click(); },
      horse: (name) => async (x) => { await x.nav(/خيلي|الخيل/); await x.main.getByText(name, { exact: true }).first().click(); await x.dialog.waitFor(); },
      inside: (nav, tab) => async (x) => { await x.nav(nav); await x.main.getByRole("button", { name: tab, exact: true }).click(); },
    };
    const SERVICES = "الخدمات والحجوزات";
    const table = [
      ["stable", "employee", "horsesEdit", "role=employee", at.nav("الخيل"), "إضافة خيل"], ["stable", "employee", "horsesEdit", "role=employee", at.horse("شامخ"), "تعديل"],
      ["stable", "employee", "horsesExit", "role=employee", at.horse("شامخ"), "إخراج الخيل"], ["stable", "employee", "expensesRecord", "role=employee", at.horse("شامخ"), "إضافة مصروف"],
      ["stable", "employee", "servicesEdit", "role=employee", at.horse("شامخ"), "تعديل الخدمات والأسعار"], ["stable", "employee", "ownersEdit", "role=employee", at.nav("الخيل"), "إضافة مالك"],
      ["stable", "employee", "bookingsManage", "role=employee", at.inside(SERVICES, "الحجوزات"), "تغيير الموعد"], ["stable", "employee", "bookingsManage", "role=employee", at.nav(SERVICES), "حجز جديد"],
      ["stable", "employee", "servicesRecord", "role=employee", at.nav(SERVICES), "تأكيد التنفيذ"], ["stable", "employee", "servicesEdit", "role=employee", at.inside(SERVICES, "الخدمات"), "تعديل"],
      ["stable", "employee", "requestsReview", "role=employee", at.menu("الطلبات"), "مراجعة وتحديد الرسوم"], ["stable", "employee", "statementsView", "role=employee", at.nav("المالية"), "الدفعات المستلمة"],
      ["stable", "employee", "stockManage", "role=employee", async (y) => { await y.nav("المالية"); await y.main.getByRole("tab", { name: "مشتريات المخزون", exact: true }).click(); }, "شراء شعير"], ["stable", "employee", "invites", "role=employee", at.menu("سجل الملاك"), "إنشاء رابط دعوة"],
      ["stable", "employee", "activityLog", "role=employee", at.menu(""), "سجل العمليات"], ["stable", "employee", "stableDetails", "role=employee", at.menu("حسابي"), "بيانات الإسطبل"],
      ["stable", "deputy", "expensesAmend", "role=admin&deputy=1", at.nav("المالية"), "حذف"], ["stable", "deputy", "financeReports", "role=admin&deputy=1", at.nav("المالية"), "التقارير"],
      ["stable", "deputy", "stableSetup", "role=admin&deputy=1", at.menu("حسابي"), "جهّز إسطبلك"], ["stable", "deputy", "publicPage", "role=admin&deputy=1", at.menu("حسابي"), "الصفحة العامة"],
      ["stable", "deputy", "messages", "role=admin&deputy=1", at.menu(""), "إرسال إشعار للأعضاء"], ["stable", "deputy", "membersManage", "role=admin&deputy=1", at.menu("الأعضاء"), TITLE],
      ["general", "primary", "messages", "role=admin", at.menu(""), "صندوق البلاغات"], ["general", "primary", "horsesExit", "role=employee", at.horse("شامخ"), "إخراج الخيل"],
      ["stable", "owner", "horsePhoto", "role=owner", at.horse("شامخ"), "إزالة صورة الخيل"], ["stable", "owner", "boardingRequest", "role=viewer", at.nav("خيلي"), "طلب إيواء"], ["stable", "owner", "serviceRequest", "role=owner", at.nav(SERVICES), "طلب إضافة خدمة"],
      ["stable", "owner", "activityLog", "role=viewer", at.menu("حسابي"), "سجل العمليات"], ["general", "visitor", "visitBoarding", "role=visitor", at.nav(SERVICES), "طلب إيواء"], ["general", "visitor", "visitBooking", "role=visitor", at.nav(SERVICES), "احجز موعدًا"],
    ];
    const wrong = [];
    for (const [part, group, key, query, go, name] of table) try {
      x = await open(query); await go(x);
      const button = x.page.getByRole("button", typeof name === "string" ? { name, exact: true } : { name }), label = `${group}.${key} «${name}»`, count = () => button.count(), start = await count();
      assert.ok(start > 0, label + ": ليس ظاهرًا أصلًا");
      const wait = async (expected) => { for (let i = 0; i < 40 && (await count()) !== expected; i++) await x.page.waitForTimeout(50); assert.equal(await count(), expected, label); };
      await x.set(part, [{ group, key, on: false }]); await wait(0);
      await x.set(part, [{ group, key, on: true }]); await wait(start); await x.done();
    } catch (e) { wrong.push(String(e.message).split("\n")[0]); }
    assert.deepEqual(wrong, []);
    // موظف شُغّل له ما يبدأ متوقفًا: الزر يظهر له.
    x = await open("role=employee"); await x.set("stable", ["membersManage", "messages", "stableSetup", "publicPage", "expensesAmend"].map((key) => ({ group: "employee", key, on: true })));
    await x.page.locator(".account-menu-toggle").click();
    for (const name of ["الأعضاء", "إرسال إشعار للأعضاء", "صندوق البلاغات"]) await x.page.getByRole("button", { name, exact: true }).first().waitFor();
    await x.page.getByRole("button", { name: "صندوق البلاغات", exact: true }).click(); await x.dialog.locator(".feedback-panel").waitFor(); await x.page.keyboard.press("Escape");
    await x.page.locator(".account-menu-toggle").click(); await x.page.getByRole("button", { name: "الأعضاء", exact: true }).first().click();
    await x.main.getByRole("button", { name: "تغيير نوع العضوية" }).first().waitFor(); assert.equal(await x.main.getByRole("button", { name: TITLE }).count(), 0, "الشاشة لمالك الإسطبل ونائبه");
    assert.equal(await x.main.getByRole("button", { name: "إنشاء رابط دعوة" }).count(), 0, "الموظف لا يدعو موظفًا (D-143، 8)"); await x.done();

    // المقاس: لا قص ولا خروج، ومساحة اللمس 44.
    const looks = [["platform", "role=admin&platform=admin", platform], ["owner", "role=admin", controls], ["deputy", "role=admin&deputy=1", controls]];
    for (const [name, query, go] of looks) for (const width of [320, 360, 1366]) for (const theme of ["light", "dark"]) for (const zoom of width === 1366 ? [1] : [1, 1.3]) {
      x = await open(query, { width, theme }); await go(x);
      if (name !== "deputy") { await x.sw("paymentsRecord").click(); const stop = x.dialog.getByRole("button", { name: "إيقاف", exact: true }); if (name === "platform") await stop.click(); await x.page.locator(".mc-toast").waitFor(); }
      if (name === "deputy") { await x.tab("ما يخصني"); await x.locked("paymentsCorrect"); }
      await x.page.waitForTimeout(200); // حركة المفتاح.
      await textZoom(x.page, zoom);
      const bad = await x.page.evaluate(() => {
        const out = [], root = document.querySelector(".member-controls");
        if (document.documentElement.scrollWidth > innerWidth + 1) out.push("الصفحة أعرض من الشاشة");
        for (const el of root.querySelectorAll("b,small,span,p,h2,button")) {
          const box = el.getBoundingClientRect(); if (!box.width || el.closest(".platform-tabs")) continue;
          if (box.left < -1 || box.right > innerWidth + 1) out.push("خرج: " + el.textContent.slice(0, 40));
          if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") out.push("انقص: " + el.textContent.slice(0, 40));
          if (el.tagName === "BUTTON" && (box.height < 43.5 || box.width < 43.5)) out.push("لمس صغير: " + (el.getAttribute("aria-label") || el.textContent).slice(0, 40));
        }
        return out;
      });
      assert.deepEqual(bad, [], `${name} ${width} ${theme} ${zoom}`);
      if (width !== 320) {
        const file = `${name}-${width}-${theme}-${zoom === 1 ? "1.0" : zoom}`;
        await x.page.screenshot({ path: path.join(output, `controls-${file}.png`) });
        const height = await x.page.evaluate(() => document.querySelector("main, .content.layer")?.scrollHeight + 260);
        await x.page.setViewportSize({ width, height: Math.min(5200, height) }); await x.page.waitForTimeout(150);
        await x.page.screenshot({ path: path.join(output, `controls-${file}-full.png`) });
      }
      await x.done();
    }
    console.log("✓ التحكم بالأعضاء");
  } finally { await app?.close(); await site?.close(); server?.kill(); }
})().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
