// إسطبلي (الجولة ٩): نوافذ التطبيق تُغلق بزر «→ رجوع» بدل «إغلاق» (قرار النموذج المعتمد)، والنوافذ الأخرى ما زالت بـ«إغلاق»؛ الفحص يقبل الاسمين ويضغط الزر نفسه.
// إسطبلي: افحص مداخل الشاشات التي يراها كل عضو من قائمة حسابه وتبويباته الفعلية.
const assert = require("node:assert/strict");

module.exports = async function checkRoleScreens(browser, base) {
  for (const role of ["primary", "deputy", "employee", "owner", "viewer", "visitor"]) {
    const admin = role === "primary" || role === "deputy", staff = admin || role === "employee";
    const page = await browser.newPage({locale:"ar-SA", viewport:{width:390,height:844}, isMobile:true});
    try {
      await page.route("**/*", r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
      await page.addInitScript(version => {
        localStorage.setItem("stables.release.read." + version, "yes");
        localStorage.setItem("stables.theme", "dark");
      }, require("../package.json").version);
      await page.goto(base + "/tests/ui/app.html?scenario=services&audit=1&role=" + (admin ? "admin" : role) + "&primary=" + Number(role === "primary"));
      const nav = page.getByRole("navigation", {name:"التنقل الرئيسي"}), main = page.locator("main");
      await nav.waitFor();
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      const menu = page.getByRole("navigation", {name:"المزيد وخيارات الحساب"});
      async function openMenu() { await page.getByRole("button", {name:/حساب .*افتح المزيد/}).click(); await menu.waitFor(); }
      const button = (scope, name) => scope.getByRole("button",{name, exact:true});
      const visible = async (locator, expected) => assert.equal(await locator.count(), Number(expected), role + " " + locator);
      const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), role + " " + await main.locator("h1").allTextContents());
      // إسطبلي: المصروفات والتقارير داخل المالية، والقائمة تعرض الطلبات وصندوق البلاغات.
      await visible(button(nav,"المالية"),staff);
      await visible(page.locator(".feedback-launcher"), admin);
      for (const label of await nav.getByRole("button").allTextContents()) {
        await button(nav,label).click();
        await fits();
        if(label==="الإسطبلات") { await page.getByRole("heading",{name:label,exact:true}).waitFor(); await page.goBack(); await nav.waitFor(); }
      }
      // إسطبلي (E-34 وE-27): رجوع المتصفح يغلق القائمة المفتوحة أولًا، ثم يرجع إلى التبويب السابق داخل التطبيق.
      const pages = (await nav.getByRole("button").allTextContents()).filter((name) => name !== "الإسطبلات");
      const shows = (name) => page.waitForFunction((label) => document.querySelector('.bottom-nav [aria-current="page"]')?.textContent === label, name);
      await button(nav, pages[0]).click(); await button(nav, pages[1]).click(); await shows(pages[1]);
      await openMenu(); await page.goBack(); await menu.waitFor({ state: "detached" }); await shows(pages[1]);
      await page.goBack(); await shows(pages[0]);
      await openMenu();
      await visible(button(menu,"الأعضاء"), admin);
      await visible(button(menu,"صندوق البلاغات"), admin);
      await visible(button(menu,"سجل الملاك"), staff);
      await visible(button(menu,"الطلبات"), staff);
      await button(menu,"الإشعارات").click();
      await visible(main.locator(".management-message-composer"), admin);
      await openMenu();
      // إسطبلي (الجولة ٢٥): توحيد المسميات: زر القائمة «حسابي» (كان «بيانات حسابي والإعدادات»)، ولمالك الخيل والزائر زر بالاسم نفسه في شريط التنقل، فيُحدَّد من القائمة.
      await button(menu,"حسابي").click();
      // إسطبلي: صار زر الصفحة العامة «إظهار صفحة الإسطبل في دليل الإسطبلات» (الجولة ١٠ب).
      await visible(button(main,"إظهار صفحة الإسطبل في دليل الإسطبلات"), admin);
      await visible(button(main,"الشروط والأحكام"), admin);
      // D-128: «بيانات الإسطبل» للموظف كذلك (P-064)، وتجهيز الحسابات لا (P-065).
      await visible(button(main,"بيانات الإسطبل"), staff);
      await visible(button(main,"جهّز إسطبلك"), admin);
      await visible(button(main,"مغادرة هذا الإسطبل"), role !== "primary");
      // إسطبلي (الجولة ٣٢، C-07، الصف 183): اسم واحد «إرسال بلاغ أو ملاحظة».
      await button(main,"إرسال بلاغ أو ملاحظة").click();
      const sheet = page.getByRole("dialog", {name:"إرسال بلاغ أو ملاحظة"});
      await sheet.getByLabel("نوع البلاغ").waitFor();
      // إسطبلي (D-035، D-127): الإدارة ترسل لإدارة التطبيق وحدها، وبقية الأعضاء يختارون: إدارة الإسطبل أو إدارة التطبيق.
      if (admin) assert.match(await sheet.innerText(), /الجهة المستلمة · إدارة التطبيق/);
      else assert.deepEqual(await sheet.getByLabel("الجهة المستلمة").locator("option:not([disabled])").allInnerTexts(), ["إدارة إسطبل الفحص", "إدارة التطبيق"]);
      await visible(sheet.getByLabel("الجهة المستلمة"), !admin);
      await button(sheet,/^(إغلاق|رجوع)$/).click();
      if (admin) {
        await openMenu(); await button(menu,"صندوق البلاغات").click();
        const inbox = page.getByRole("dialog", {name:"صندوق البلاغات"});
        await inbox.getByLabel("تصفية حسب النوع").waitFor();
        await button(inbox,/^(إغلاق|رجوع)$/).click();
        await openMenu(); await button(menu,"الأعضاء").click();
        const invites = main.getByLabel("نوع الدعوة");
        await invites.waitFor();
        await visible(invites.locator('option[value="admin"]'), role === "primary");
      }
      // إسطبلي: وكيل المالك يصل إلى الخدمات من شريط المالك.
      // إسطبلي: صار تبويب الشريط «الخدمات والحجوزات» (الجولة ١٠ب).
      await button(nav,"الخدمات والحجوزات").click();
      if(staff) await button(main.getByRole("group",{name:"أقسام الخدمات"}),"الخدمات").click();
      await visible(main.locator(".svc-add"),staff); // D-128، P-021
      if (role === "employee") {
        // D-128 (P-058): الموظف يدعو من «سجل الملاك»، مالك خيل أو وكيله فقط.
        await openMenu(); await button(menu,"سجل الملاك").click();
        assert.deepEqual(await main.getByLabel("نوع الدعوة").locator("option").evaluateAll(rows => rows.map(o => o.value)), ["owner", "viewer"]);
      }
      if (staff) {
        await button(nav,"الرئيسية").click();
        await visible(main.getByRole("region",{name:"الحركة المالية"}),admin);
        await button(nav,"المالية").click();
        const finance=main.getByRole("group",{name:"أقسام المالية"});
        await visible(button(finance,"المصروفات"),true);
        await visible(button(finance,"التقارير"),admin);
        if(admin) await button(finance,"التقارير").click();
        await visible(main.getByLabel("شهر التقرير"),admin);
        await openMenu(); await button(menu,"سجل الملاك").click(); await fits();
        await openMenu(); await button(menu,"الطلبات").click(); await fits();
      }
      // إسطبلي (العطل 13): الزائر لا يرى «سجل العمليات».
      await openMenu();
      if (role === "visitor") { assert.equal(await button(menu,"سجل العمليات").count(), 0);  await menu.locator(".account-close").click(); await menu.waitFor({ state: "detached" }); }
      else { await button(menu,"سجل العمليات").click(); await fits(); }
      if (admin) {
        // إسطبلي: نبدّل الإسطبل من البوابة ونقرأ العناصر الفعلية في قائمة المستلمين مرتين.
        await page.goto(base + "/tests/ui/app.html?scenario=stable-pick&primary=" + Number(role === "primary"));
        const gate = page.getByRole("main", {name:"اختيار الإسطبل"});
        for (const name of ["إسطبل الريان", "مربط الفهد"]) {
          await gate.getByRole("button", {name:new RegExp(name)}).click();
          await nav.waitFor();
          await openMenu();
          await button(menu,"الإشعارات").click();
          const composer = main.locator(".management-message-composer");
          await composer.getByRole("button",{name:/اختر شخصًا أو أكثر/}).click();
          assert.deepEqual(await composer.locator(".recipient-option:not(.all) b").allTextContents(), ["مدير تجريبي", "عضو " + name]);
          if (name === "إسطبل الريان") {
            await openMenu();
            await button(menu,"تبديل الإسطبل").click();
          }
        }
      }
      assert.deepEqual(errors, []);
      console.log("PASS role screens " + role);
    } finally { await page.close(); }
  }
};
