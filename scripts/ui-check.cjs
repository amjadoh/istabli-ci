// إسطبلي: يعتمد الكشف تسمية المتبقي على هذا الخيل.
// إسطبلي: حُذفت النقطة من آخر العناوين بقرار أمجد (ui-fixes-queue البند ٢)، فالفحوص تنتظر العنوان بلا نقطة.
// إسطبلي (الجولة ٩): نوافذ التطبيق تُغلق بزر «→ رجوع» بدل «إغلاق» (قرار النموذج المعتمد)، والنوافذ الأخرى ما زالت بـ«إغلاق»؛ الفحص يقبل الاسمين ويضغط الزر نفسه.
// إسطبلي: مدخل الكشف واحد وتبقى ضوابط تحصيل الخيل الخاص مختبرة.
// Exercises the real app UI against the isolated in-memory test service.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { launchBrowser, startVite } = require("./ui-harness.cjs");
const output = path.resolve(process.env.QA_OUTPUT || "qa-results");
fs.mkdirSync(output, { recursive: true });
const base = process.env.QA_BASE_URL || `http://127.0.0.1:${process.env.QA_PORT || 5174}`;
const report = { checks: [], errors: [] };
let server, browser;
async function check(name, fn) {
  await fn();
  report.checks.push(name);
  console.log("PASS", name);
}
async function snapshot(page) {
  return page.evaluate(() => window.__stablesQA());
}
async function main() {
  server = await startVite(base, "/tests/ui/app.html", { attempts: 100, error: "QA app server did not start" });
  browser = await launchBrowser();
  for (const width of [320, 390, 430]) {
    const context = await browser.newContext({locale:"ar-SA", 
      viewport: { width, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 1,
    });
    // No external requests, production writes, or invitations are allowed in this fixture.
    await context.route("**/*", (route) =>
      new URL(route.request().url()).origin === base
        ? route.continue()
        : route.abort(),
    );
    const page = await context.newPage();
    page.on("pageerror", (e) => report.errors.push(e.message));
    await page.clock.install({ time: new Date("2026-10-16T12:00:00Z") });
    // إسطبلي: أول فتح يبني Vite فيه الصفحة من الصفر على ويندوز ويتجاوز ٣٠ ثانية أحياناً؛ المهلة للتحميل الأول فقط ولا تمس أي تأكيد.
    await page.goto(base + "/tests/ui/app.html", { timeout: 120000 });
    const notes = page.getByRole("dialog", {
      name: `ما الجديد في إسطبلي ${require("../package.json").version}؟`,
      exact: true,
    });
    await notes.waitFor();
    await check(
      `RTL release notes fit ${width}px with a fixed reachable close button`,
      async () => {
        const layout = await notes.evaluate((d) => {
          const body = d.querySelector(".modal-body"),
            text = d.querySelector(".release-notes"),
            close = d.querySelector('[aria-label="إغلاق"],[aria-label="رجوع"]');
          const box = d.getBoundingClientRect(),
            button = close.getBoundingClientRect();
          return {
            direction: getComputedStyle(text).direction,
            align: getComputedStyle(text).textAlign,
            font: parseFloat(getComputedStyle(text).fontSize),
            scrollWidth: body.scrollWidth,
            clientWidth: body.clientWidth,
            scrollHeight: body.scrollHeight,
            clientHeight: body.clientHeight,
            left: box.left,
            right: box.right,
            closeTop: button.top,
            closeBottom: button.bottom,
            closeSize: button.width,
            headings: [...text.querySelectorAll("h3")].map(
              (x) => x.textContent,
            ),
          };
        });
        assert.equal(layout.direction, "rtl");
        // إسطبلي: المحاذاة صارت «بداية السطر» لتنقلب مع الإنجليزية (الجولة ١٦). مع الاتجاه rtl المؤكد أعلاه تعني اليمين، فنقبل القيمتين فقط.
        assert.ok(["right", "start"].includes(layout.align), "محاذاة ملاحظات الإصدار: " + layout.align);
        assert.ok(layout.font >= 14);
        assert.ok(
          layout.scrollWidth <= layout.clientWidth + 1,
          JSON.stringify(layout),
        );
        assert.ok(layout.left >= 0 && layout.right <= width + 1);
        assert.ok(
          layout.closeTop >= 0 &&
            layout.closeBottom <= 844 &&
            layout.closeSize >= 44,
          JSON.stringify(layout),
        );
        // إسطبلي: الإصدار 0.2.0 أضاف قسم تطبيق أندرويد المستقل قبل قسم أول نسخة.
        // إسطبلي: الإصدار 0.3.0 أضاف قسم الدخول بالبصمة والشهر الكامل في أول القائمة.
        // إسطبلي: الإصدار 0.3.2 أضاف قسم الدخول بالبريد وكلمة المرور في أول القائمة.
        // إسطبلي: الإصدار 0.3.3 أضاف قسم إصلاحات التجارب في أول القائمة.
        // إسطبلي: الإصدار 0.3.4 أضاف قسم الحجوزات بوضوح أكبر في أول القائمة.
        // إسطبلي: ملاحظات حساب الخيل هي أول قسم يقرؤه المستخدم في هذا الإصدار.
        // إسطبلي: أضيفت ملاحظات نسخة المتجر قبل الأقسام السابقة.
        // إسطبلي (الجولة ٢٨): الإصدار 0.5.0 أضاف قسم الهوية الجديدة وتجهيز الإسطبل في أول القائمة.
        // إسطبلي (الجولة ٣٠، قرار أمجد ٣ ديسمبر): «خيلك» لا تُكتب، فصار عنوان القسم «حساب مالك الخيل».
        // إسطبلي (الجولة ٣٠): الإصدار 0.5.1 أضاف قسم «موعد الدفع وإيقاف الخدمات» في أول القائمة.
        // إسطبلي (الجولة ٣١): الإصدار 0.5.2 أضاف قسم «المبالغ المسجلة في كشف الحساب» في أول القائمة.
        // إسطبلي (الجولة ٣٢): الإصدار 0.5.3 أضاف قسم «رحلة الدفعة وتأكيد الحضور» في أول القائمة.
        // إسطبلي (الجولة ٣٣): الإصدار 0.5.4 أضاف قسم «إصلاحات من التجارب الفعلية» في أول القائمة.
        assert.deepEqual(layout.headings, ["إصلاحات من التجارب الفعلية", "رحلة الدفعة وتأكيد الحضور", "المبالغ المسجلة في كشف الحساب", "موعد الدفع وإيقاف الخدمات", "الهوية الجديدة وتجهيز الإسطبل", "الدفعة المقدّمة وتعليمات حسابك", "حساب مالك الخيل", "الحجوزات بوضوح أكبر", "إصلاحات من التجارب", "الدخول بالبريد وكلمة المرور", "الدخول بالبصمة والشهر الكامل", "تطبيق أندرويد مستقل", "أول نسخة من إسطبلي"]);
        await page.screenshot({
          path: path.join(output, `release-${width}-top.png`),
        });
        await notes
          .locator(".modal-body")
          .evaluate((e) => (e.scrollTop = e.scrollHeight));
        await page.screenshot({
          path: path.join(output, `release-${width}-bottom.png`),
        });
      },
    );
    await notes.getByRole("button", {name:/^(إغلاق|رجوع)$/}).click();
    await page.reload();
    await page.getByRole("navigation", { name: "التنقل الرئيسي" }).waitFor();
    await check(
      `Release dismissal persists and five navigation entries fit ${width}px`,
      async () => {
        assert.equal(await page.getByRole("dialog").count(), 0);
        assert.deepEqual(
          await page
            .getByRole("navigation", { name: "التنقل الرئيسي" })
            .getByRole("button")
            .allTextContents(),
          // إسطبلي: تظهر الخدمات والمالية في الشريط السفلي.
          ["الرئيسية", "الخيل", "المخزون", "الخدمات والحجوزات", "المالية"],
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      },
    );
    if (width === 390) {
      const nav = page.getByRole("navigation", { name: "التنقل الرئيسي" });
      await check(
        "Account name opens More and private horse hides collection balances",
        async () => {
          await page
            .getByRole("button", {
              name: "حساب مدير تجريبي، افتح المزيد",
              exact: true,
            })
            .click();
          await page
            .getByRole("navigation", { name: "المزيد وخيارات الحساب" })
            .waitFor();
          await page.screenshot({
            path: path.join(output, "account-menu.png"),
          });
          const menuLayout=await page.locator(".account-popover").evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,rows:[...el.querySelectorAll(":scope > button")].map(b=>{const r=b.getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height};})}));
          assert.ok(menuLayout.scroll<=menuLayout.width+1);
          menuLayout.rows.forEach((r,i,rows)=>{assert.ok(r.height>=44);if(i)assert.ok(r.top>=rows[i-1].bottom-1);});
          await page
            .getByRole("button", { name: "إغلاق القائمة", exact: true })
            .click();
          await nav.getByRole("button", { name: "الخيل", exact: true }).click();
          await page
            .locator(".horse-card")
            .filter({ hasText: "خيل ملك الإسطبل تجريبي" })
            .click();
          const detail = page.getByRole("dialog");
          await detail.waitFor();
          assert.doesNotMatch(
            await detail.textContent(),
            /متبقي على المالك|المتبقي على المالك|تسجيل دفعة|كشف الحساب|المتبقي على هذا الخيل/,
          );
          await page.screenshot({
            path: path.join(output, "private-horse.png"),
          });
          await detail
            .getByRole("button", { name: "إضافة مصروف", exact: true })
            .click();
          const privateExpense = page.getByRole("dialog", {
            // إسطبلي (الجولة ٣٣، الصف 108): عنوان نافذة مصروف الخيل «مصروف على الخيل · …» (كان «مصروف خاص · …»).
            name: "مصروف على الخيل · خيل ملك الإسطبل تجريبي",
            exact: true,
          });
          await privateExpense.waitFor();
          // إسطبلي (الجولة ٣٢، A-18 وV-61، الصف 108): «من يتحمله؟» صار «على من؟»، ولخيل ملك الإسطبل خيار واحد (الإسطبل) فلا يُعرض السؤال؛
          // و«من دفع قيمة الفاتورة للطبيب أو الجهة؟» بلا «المالك دفعها مباشرة» (لا مالك آخر). كان: قائمة «من يتحمله» بخيار «الإسطبل» وحده.
          assert.equal(await privateExpense.getByText(/على من؟|من يتحمله/).count(), 0);
          assert.equal(await privateExpense.locator("label.field", {hasText:"تاريخ المصروف"}).count(), 1);
          // إسطبلي (الجولة ٣٣): «من دفع قيمة الفاتورة…» صار مجموعة اختيار (fieldset.field-choice وlegend ومدخلات radio باسم choice-paidBy)
          // بدل قائمة منسدلة؛ الخيارات نفسها، ويُختار بالنقر على الوسم.
          const paidBy = privateExpense.locator("fieldset.field-choice", { has: page.locator("legend", { hasText: /من دفع قيمة الفاتورة للطبيب أو الجهة؟/ }) });
          assert.equal(await paidBy.count(), 1);
          assert.equal(await paidBy.locator('input[type="radio"][name="choice-paidBy"]').count(), 2);
          assert.deepEqual(
            (await paidBy.locator("label").allTextContents()).map((x) => x.trim()),
            ["الإسطبل دفعها", "لم تُدفع بعد"],
          );
          await paidBy.locator("label", { hasText: "لم تُدفع بعد" }).click();
          assert.equal(await paidBy.locator("input:checked").count(), 1);
          await privateExpense
            .getByRole("button", {name:/^(إغلاق|رجوع)$/})
            .click();
        },
      );
      await check(
        "Purchase UI changes quantity and creates exactly one expense and payment",
        async () => {
          await nav
            .getByRole("button", { name: "المالية", exact: true })
            .click();
          await page.getByRole("tab",{name:"مشتريات المخزون",exact:true}).click();
          assert.equal(await page.getByRole("button",{name:"إضافة مصروف",exact:true}).count(),0);
          await page
            .getByRole("button", { name: /^شراء / }).first()
            .click();
          const form = page.getByRole("dialog", {
            name: "شراء مخزون · مركزات",
          });
          // إسطبلي: الفترة شهر ميلادي عادي؛ يوم 28 وآخر الشهر يبقيان في شهرهما، وأول الشهر التالي ينقل الفترة.
          await form.getByLabel(/تاريخ الشراء والسداد/).fill("2026-10-27");
          assert.equal(await form.getByRole("group",{name:/يخص فترة/}).getAttribute("data-month"),"2026-10");
          await form.getByLabel(/تاريخ الشراء والسداد/).fill("2026-10-28");
          assert.equal(await form.getByRole("group",{name:/يخص فترة/}).getAttribute("data-month"),"2026-10");
          await form.getByLabel(/تاريخ الشراء والسداد/).fill("2026-10-31");
          assert.equal(await form.getByRole("group",{name:/يخص فترة/}).getAttribute("data-month"),"2026-10");
          await form.getByLabel(/تاريخ الشراء والسداد/).fill("2026-11-01");
          assert.equal(await form.getByRole("group",{name:/يخص فترة/}).getAttribute("data-month"),"2026-11");
          // إسطبلي: منتقي الشهر ذو خيارات عربية وقيم شهرية ثابتة.
          await form.getByRole("group",{name:/يخص فترة/}).getByRole("button",{name:"الشهر التالي"}).click();
          await form.getByLabel(/تاريخ الشراء والسداد/).fill("2026-10-16");
          assert.equal(await form.getByRole("group",{name:/يخص فترة/}).getAttribute("data-month"),"2026-12");
          // إسطبلي: منتقي الشهر ذو خيارات عربية وقيم شهرية ثابتة.
          for (let i = 0; i < 2; i++) await form.getByRole("group",{name:/يخص فترة/}).getByRole("button",{name:"الشهر السابق"}).click();
          await form.getByLabel(/الكمية المشتراة/).fill("20");
          await form.getByLabel(/إجمالي المبلغ المدفوع/).fill("1800");
          await form.getByLabel(/تاريخ الشراء والسداد/).fill("2026-10-16");
          await form
            .getByRole("button", { name: "حفظ" /* إسطبلي (الجولة ٣٢، B-27، الجدول الصف 12): زر النموذج «حفظ»، كان «حفظ ومتابعة» */, exact: true })
            .click();
          await form.waitFor({ state: "detached" });
          const s = await snapshot(page);
          assert.equal(s.mealTypes[0].currentStock, 25);
          assert.equal(s.inventoryTransactions.length, 1);
          assert.equal(
            s.expenses.filter((e) => e.expenseKind === "feed_purchase").length,
            1,
          );
          assert.equal(s.expensePayments.length, 1);
          assert.equal(s.expensePayments[0].amount, 1800);
          const purchasesPanel=page.getByRole("tabpanel",{name:"مشتريات المخزون",exact:true});
          assert.equal(await purchasesPanel.getByText("تم السداد بالكامل",{exact:true}).count(),1);
          assert.doesNotMatch(await purchasesPanel.textContent(),/متبقي|تسجيل سداد مصروف/);
        },
      );
      await check(
        "Expense UI records vendor payment without receiving owner money",
        async () => {
          await nav
            .getByRole("button", { name: "المالية", exact: true })
            .click();
          await page.getByRole("tab",{name:"المصروفات الأخرى",exact:true}).click();
          const vet = page.locator("section.card").filter({
            has: page.getByRole("heading", {
              name: "زيارة طبيب",
              exact: true,
            }),
          });
          await vet
            .getByRole("button", { name: "تسجيل سداد مصروف", exact: true })
            .click();
          const form = page.getByRole("dialog", {
            name: "سداد زيارة طبيب",
            exact: true,
          });
          await form.getByLabel(/المبلغ المدفوع/).fill("100");
          await form.getByLabel(/تاريخ سداد المصروف/).fill("2026-10-16");
          await form
            .getByRole("button", { name: "حفظ" /* إسطبلي (الجولة ٣٢، B-27، الجدول الصف 12): زر النموذج «حفظ»، كان «حفظ ومتابعة» */, exact: true })
            .click();
          await form.waitFor({ state: "detached" });
          const s = await snapshot(page);
          assert.equal(
            s.expensePayments.filter((p) => p.expenseId === "vet")[0].amount,
            100,
          );
          assert.equal(s.income.length, 0);
        },
      );
      await check(
        "Monthly then partial collection settles old debt and retains advance credit",
        async () => {
          await nav.getByRole("button", {name:"الرئيسية",exact:true}).click();
          // إسطبلي: تفتح بطاقة الملاك المتأخرين الاستحقاقات في المالية.
          await page.getByRole("region", {name:"يحتاج إجراء اليوم"}).getByRole("button", {name:/ملاك متأخرون/}).click();
          await page
            .getByRole("button", {
              name: "كشف الحساب والدفعات" /* إسطبلي (الجولة ٣٢، A-02، الصف 154): الزر «كشف الحساب والدفعات»، كان «كشف الحساب» */,
              exact: true,
            })
            .click();
          const account = page.getByRole("dialog", {
            name: "كشف الحساب والدفعات" /* إسطبلي (الجولة ٣٢، A-08، الصف 157): اسم واحد للكشف في النافذة والأزرار، كان «كشف حساب الخيل» */,
            exact: true,
          });
          await account
            .getByRole("button", { name: "تسجيل دفعة", exact: true })
            .click();
          // September is overdue, so the monthly option is locked and arrears is preselected.
          assert.equal(
            await account
              // إسطبلي: توحيد المصطلحات (البند ٤٣): مستحق الشهر / سداد المتأخر / سداد جزئي.
              .getByRole("button", { name: "مستحق الشهر", exact: true })
              .isDisabled(),
            true,
          );
          assert.equal(
            await account
              .getByRole("button", { name: "سداد المتأخر", exact: true })
              .getAttribute("aria-pressed"),
            "true",
          );
          const months = account.locator(".check-field input[type=checkbox]");
          assert.equal(await months.count(), 2, "September arrears and the current month are both offered");
          await months.nth(1).check();
          await account
            .getByLabel("المبلغ المستلم (ر.س)", { exact: true })
            .fill("700");
          await account
            // إسطبلي (الجولة ٣٣، م١-05): زر نموذج الدفعة «حفظ» (كان «تأكيد استلام المبلغ»)، داخل نموذج الدفعة.
            .locator("form")
            .getByRole("button", { name: "حفظ", exact: true })
            .click();
          await account
            .getByRole("button", { name: "تسجيل دفعة", exact: true })
            .waitFor();
          let s = await snapshot(page);
          assert.equal(s.income.length, 1);
          assert.equal(s.income[0].amount, 700);
          // End of each month: October is due on the 31st; the receipt stays linked to the stored October cycle.
          assert.equal(s.income[0].allocations[0].dueDate, "2026-10-31");
          assert.equal(s.income[0].allocations[0].id, "boarding_2026-10-20");
          await account
            .getByRole("button", { name: "تسجيل دفعة", exact: true })
            .click();
          await account
            .getByRole("button", { name: "سداد جزئي", exact: true })
            .click();
          await account
            .getByLabel("المبلغ المستلم (ر.س)", { exact: true })
            .fill("900");
          await account
            // إسطبلي (الجولة ٣٣، م١-05): زر نموذج الدفعة «حفظ» (كان «تأكيد استلام المبلغ»)، داخل نموذج الدفعة.
            .locator("form")
            .getByRole("button", { name: "حفظ", exact: true })
            .click();
          await account
            .getByRole("button", { name: "تسجيل دفعة", exact: true })
            .waitFor();
          s = await snapshot(page);
          assert.equal(s.income.length, 2);
          assert.equal(s.income[1].advanceAmount, 200);
          assert.equal(s.income[1].allocations[0].dueDate, "2026-09-30");
          assert.equal(s.income[1].allocations[0].id, "boarding_2026-09-20");
          assert.equal(s.expensePayments.length, 2);
          await page.screenshot({
            path: path.join(output, "collection-statement.png"),
          });
          await account
            .getByRole("button", {name:/^(إغلاق|رجوع)$/})
            .click();
          await nav
            .getByRole("button", { name: "الرئيسية", exact: true })
            .click();
          await page.screenshot({
            path: path.join(output, "cash-dashboard.png"),
          });
        },
      );
      await check("Monthly feeding validates its two appointments and saves the exact schedule",async()=>{
        await nav.getByRole("button",{name:"الخيل",exact:true}).click();
        await page.locator(".horse-card").filter({hasText:"خيل ملك الإسطبل تجريبي"}).click();
        await page.getByRole("dialog").getByRole("button",{name:"تعديل",exact:true}).click();
        const form=page.getByRole("dialog",{name:"تعديل بيانات الخيل",exact:true});
        await form.getByLabel("تكرار التغذية 1",{exact:true}).selectOption("monthly");
        const times=form.getByLabel("عدد مرات التغذية 1",{exact:true});
        await times.fill("");assert.equal(await times.isVisible(),true);
        await times.pressSequentially("12");assert.equal(await times.inputValue(),"12");
        assert.equal(await form.getByLabel("تكرار التغذية 1",{exact:true}).inputValue(),"monthly");
        assert.equal(await form.locator(".feeding-slot").count(),12);
        await times.fill("7");assert.equal(await form.locator(".feeding-slot").count(),7);
        await times.fill("2");
        await form.getByLabel("كمية التغذية 1",{exact:true}).fill("0.5");
        await form.getByLabel("يوم التغذية 1 موعد 1",{exact:true}).selectOption("6");
        await form.getByLabel("ترتيب التغذية 1 موعد 1",{exact:true}).selectOption("1");
        await form.getByLabel("يوم التغذية 1 موعد 2",{exact:true}).selectOption("6");
        await form.getByLabel("ترتيب التغذية 1 موعد 2",{exact:true}).selectOption("1");
        await form.getByRole("button",{name:"حفظ" /* إسطبلي (الجولة ٣٢، B-27، الجدول الصف 12): زر النموذج «حفظ»، كان «حفظ ومتابعة» */,exact:true}).click();
        assert.match(await form.textContent(),/موعد تغذية مكرر/);
        await form.getByLabel("ترتيب التغذية 1 موعد 2",{exact:true}).selectOption("3");
        await page.screenshot({path:path.join(output,"feeding-schedule.png")});
        await form.getByRole("button",{name:"حفظ" /* إسطبلي (الجولة ٣٢، B-27، الجدول الصف 12): زر النموذج «حفظ»، كان «حفظ ومتابعة» */,exact:true}).click();
        await form.waitFor({state:"detached"});
        const s=await snapshot(page),plan=s.horses.find(h=>h.id==="private").feeding[0];
        assert.equal(plan.timesPerMonth,2);assert.deepEqual(plan.schedule,[{weekday:6,ordinal:1},{weekday:6,ordinal:3}]);
      });
      await check("Inventory activation and actual reconciliation change quantities without duplicating cash",async()=>{
        await nav.getByRole("button",{name:"المخزون",exact:true}).click();
        // إسطبلي: تعرض نافذة الصنف المطابقة وسجل الحركات.
        await page.getByRole("button",{name:"مركزات",exact:true}).click();
        const before=await snapshot(page);
        // إسطبلي (الجولة ٢٥): القاموس «المتوفر» و«الصرف التلقائي» و«جرد المخزون» و«صرف يدوي» بدل «الرصيد» و«الخصم» و«المطابقة» و«صرف استثنائي».
        await page.getByRole("button",{name:"تأكيد المتوفر وتفعيل الصرف التلقائي",exact:true}).click();
        let form=page.getByRole("dialog",{name:"تأكيد المتوفر وتفعيل الصرف التلقائي · مركزات",exact:true});
        await form.getByLabel(/الموجود فعليًا/).fill("10");await form.getByLabel(/سبب فرق الجرد/).fill("جرد تجريبي");
        await form.getByRole("button",{name:"حفظ" /* إسطبلي (الجولة ٣٢، B-27، الجدول الصف 12): زر النموذج «حفظ»، كان «حفظ ومتابعة» */,exact:true}).click();await form.waitFor({state:"detached"});
        let s=await snapshot(page);assert.equal(s.mealTypes[0].autoFeedingFrom,"2026-10-17");assert.equal(s.mealTypes[0].currentStock,10);
        await page.getByRole("button",{name:"جرد المخزون",exact:true}).click();form=page.getByRole("dialog",{name:"جرد المخزون · مركزات",exact:true});
        await form.getByLabel(/الموجود فعليًا/).fill("8.5");await form.getByLabel(/سبب فرق الجرد/).fill("الكمية الفعلية");
        await form.getByRole("button",{name:"حفظ" /* إسطبلي (الجولة ٣٢، B-27، الجدول الصف 12): زر النموذج «حفظ»، كان «حفظ ومتابعة» */,exact:true}).click();await form.waitFor({state:"detached"});
        s=await snapshot(page);assert.equal(s.mealTypes[0].currentStock,8.5);assert.deepEqual(s.expensePayments,before.expensePayments);assert.deepEqual(s.expenses,before.expenses);assert.deepEqual(s.income,before.income);
        await page.screenshot({path:path.join(output,"stock-reconciled.png")});
      });
      // إسطبلي ويب: خيارات أنواع الإشعارات كانت للإرسال الفوري لجهاز أندرويد فقط؛ هنا لا تظهر خيارات بلا أثر.
      await check("Web notifications show the approved collection time without device-only push options",async()=>{
        await page.getByRole("dialog",{name:"مركزات",exact:true}).getByRole("button",{name:"رجوع",exact:true}).click();
        // إسطبلي (الجولة ٢٥): توحيد المسميات: الجرس وصفحته «الإشعارات» (كان «التنبيهات»)، وزر القائمة «حسابي».
        await page.getByRole("button",{name:"الإشعارات",exact:true}).click();
        const panel=page.locator(".notification-page");await panel.waitFor();
        assert.equal(await panel.getByRole("checkbox").count(),0);
        assert.match(await panel.textContent(),/9.*مساءً بتوقيت السعودية/);
        assert.doesNotMatch(await panel.textContent(),/تصل الإشعارات للجوال|الانقطاع المؤقت|إصدار جديد للتطبيق|تفعيل إشعارات هذا الجهاز/);
        await page.screenshot({path:path.join(output,"notifications.png")});
      });
    }
    await context.close();
  }
  await check(
    "Closed expense UI shows original definitions and records a later settlement without changing its closed month",
    async () => {
      const context = await browser.newContext({locale:"ar-SA", 
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      await context.route("**/*", (route) =>
        new URL(route.request().url()).origin === base
          ? route.continue()
          : route.abort(),
      );
      const page = await context.newPage();
      page.on("pageerror", (e) => report.errors.push(e.message));
      await page.clock.install({ time: new Date("2026-10-16T12:00:00Z") });
      await page.goto(base + "/tests/ui/app.html?scenario=closed-expenses");
      await page
        .getByRole("dialog")
        .getByRole("button", {name:/^(إغلاق|رجوع)$/})
        .click();
      await page
        .getByRole("navigation", { name: "التنقل الرئيسي" })
        .getByRole("button", { name: "المالية", exact: true })
        .click();
      // إسطبلي: منتقي الشهر ذو خيارات عربية وقيم شهرية ثابتة.
      await page.getByLabel("شهر المصروف", { exact: true }).getByRole("button",{name:"الشهر السابق"}).click();
      const salary = page.locator("section.card").filter({
        has: page.getByRole("heading", { name: "راتب العامل", exact: true }),
      });
      await salary.waitFor();
      assert.equal(
        await page
          .getByRole("heading", { name: "تشغيل جديد", exact: true })
          .count(),
        0,
      );
      // إسطبلي (الجولة ٢٩، D65): زر «+» في شهر مقفل لم يعد معطّلًا صامتًا؛ يبقى aria-disabled
      // وعند الضغط يعرض سبب المنع ولا يفتح نموذج مصروف.
      const lockedAdd = page.getByRole("button", { name: "إضافة مصروف", exact: true });
      assert.equal(await lockedAdd.getAttribute("aria-disabled"), "true");
      // Playwright يعدّ aria-disabled معطّلًا فينتظر؛ اللمس الحقيقي يصل للزر، فنضغطه بلا انتظار.
      await lockedAdd.click({ force: true });
      assert.match(
        await page.locator("#expense-month-locked").textContent(),
        /مقفل، فلا يُضاف إليه مصروف جديد\. لإضافة مصروف اختر شهرًا غير مقفل من «الفترة المعروضة»\./,
      );
      assert.equal(await lockedAdd.getAttribute("aria-describedby"), "expense-month-locked");
      assert.equal(await page.getByRole("heading", { name: "مصروف جديد", exact: true }).count(), 0);
      assert.equal(
        await salary
          .getByRole("button", { name: "تعديل", exact: true })
          .count(),
        0,
      );
      const before = (await snapshot(page)).financialPeriods.find(
        (p) => p.id === "2026-09",
      );
      await salary
        .getByRole("button", { name: "تسجيل سداد مصروف", exact: true })
        .click();
      const form = page.getByRole("dialog", {
        name: "سداد راتب العامل",
        exact: true,
      });
      assert.equal(
        await form.getByLabel(/المبلغ المدفوع/).inputValue(),
        "1800",
      );
      await form.getByLabel(/المبلغ المدفوع/).fill("600");
      await form.getByLabel(/تاريخ سداد المصروف/).fill("2026-10-16");
      await form
        .getByRole("button", { name: "حفظ" /* إسطبلي (الجولة ٣٢، B-27، الجدول الصف 12): زر النموذج «حفظ»، كان «حفظ ومتابعة» */, exact: true })
        .click();
      await form.waitFor({ state: "detached" });
      const after = await snapshot(page);
      assert.deepEqual(
        after.financialPeriods.find((p) => p.id === "2026-09"),
        before,
      );
      assert.equal(after.expensePayments[0].cashCategory, "salary");
      assert.equal(after.expensePayments[0].period, "2026-09");
      assert.equal(after.expensePayments[0].amount, 600);
      assert.equal(after.expenses[0].name, "تشغيل جديد");
      await page.screenshot({
        path: path.join(output, "closed-expense-settlement.png"),
      });
      // إسطبلي: يستجيب الخادم أولًا، ثم تصل لقطة التاريخ الجديد. لا يُفتح النموذج بالتاريخ السابق بينهما.
      await page.getByLabel("شهر المصروف", { exact: true }).getByRole("button", { name: "الشهر التالي" }).click();
      await page.evaluate(() => { const url = new URL(location.href); url.searchParams.set("publishDelay", "60000"); history.replaceState({}, "", url); });
      const expense = page.locator("section.card").filter({has: page.getByRole("heading", {name:"تشغيل جديد", exact:true})});
      const editStart = expense.getByRole("button", {name:"تعديل بداية الاحتساب", exact:true});
      await editStart.click();
      const start = page.getByRole("dialog", {name:"بداية احتساب المصروف", exact:true});
      const date = start.getByLabel("تاريخ بداية الاحتساب");
      await date.fill("2026-10-10");
      await start.getByLabel("سبب التعديل").fill("تصحيح تاريخ التجربة");
      await start.getByRole("button",{name:"حفظ" /* إسطبلي (الجولة ٣٢، B-27، الجدول الصف 12): زر النموذج «حفظ»، كان «حفظ ومتابعة» */,exact:true}).click();
      await start.waitFor({state:"hidden"});
      assert.equal(await editStart.isDisabled(), true);
      await page.clock.fastForward(60000);
      await editStart.click();
      assert.equal(await date.inputValue(),"2026-10-10");
      console.log("PASS expense start waits for the confirmed date before reopening");

      await context.close();
    },
  );
  await check(
    "Retrying after a saved receipt loses its network acknowledgement cannot collect the same amount twice",
    async () => {
      const context = await browser.newContext({locale:"ar-SA", 
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      await context.route("**/*", (route) =>
        new URL(route.request().url()).origin === base
          ? route.continue()
          : route.abort(),
      );
      const page = await context.newPage();
      page.on("pageerror", (e) => report.errors.push(e.message));
      await page.clock.install({ time: new Date("2026-10-16T12:00:00Z") });
      await page.goto(base + "/tests/ui/app.html?scenario=ambiguous-receipt");
      await page
        .getByRole("dialog")
        .getByRole("button", {name:/^(إغلاق|رجوع)$/})
        .click();
      // إسطبلي: تفتح بطاقة الملاك المتأخرين الاستحقاقات في المالية.
          await page.getByRole("region", {name:"يحتاج إجراء اليوم"}).getByRole("button", {name:/ملاك متأخرون/}).click();
      await page
        .getByRole("button", { name: "كشف الحساب والدفعات" /* إسطبلي (الجولة ٣٢، A-02، الصف 154): الزر «كشف الحساب والدفعات»، كان «كشف الحساب» */, exact: true })
        .click();
      const account = page.getByRole("dialog", {
        name: "كشف الحساب والدفعات" /* إسطبلي (الجولة ٣٢، A-08، الصف 157): اسم واحد للكشف في النافذة والأزرار، كان «كشف حساب الخيل» */,
        exact: true,
      });
      await account
        .getByRole("button", { name: "تسجيل دفعة", exact: true })
        .click();
      // The sample horse has arrears, so arrears is preselected; this check needs a partial payment.
      await account
        .getByRole("button", { name: "سداد جزئي", exact: true })
        .click();
      await account
        .getByLabel("المبلغ المستلم (ر.س)", { exact: true })
        .fill("200");
      await account
        // إسطبلي (الجولة ٣٣، م١-05): زر نموذج الدفعة «حفظ» (كان «تأكيد استلام المبلغ»)، داخل نموذج الدفعة.
        .locator("form")
        .getByRole("button", { name: "حفظ", exact: true })
        .click();
      await account
        .getByRole("alert")
        .filter({ hasText: "انقطع تأكيد الشبكة" })
        .waitFor();
      assert.equal((await snapshot(page)).income.length, 1);
      await account
        // إسطبلي (الجولة ٣٣، م١-05): زر نموذج الدفعة «حفظ» (كان «تأكيد استلام المبلغ»)، داخل نموذج الدفعة.
        .locator("form")
        .getByRole("button", { name: "حفظ", exact: true })
        .click();
      await account
        .getByRole("button", { name: "تسجيل دفعة", exact: true })
        .waitFor();
      const state = await snapshot(page);
      assert.equal(state.income.length, 1);
      assert.equal(state.income[0].amount, 200);
      await context.close();
    },
  );
  // إسطبلي ويب: خيار «إصدار جديد للتطبيق» كان لإشعار أندرويد الفوري؛ المالك يرى تنبيهاته بلا خيارات جهاز ولا خيارات الموظفين.
  await check("Owner sees inbox without device-only push options or staff collection and inventory preferences",async()=>{
    const context=await browser.newContext({locale:"ar-SA", viewport:{width:320,height:844},isMobile:true,hasTouch:true});
    await context.route("**/*",route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
    const page=await context.newPage();page.on("pageerror",e=>report.errors.push(e.message));
    await page.goto(base+"/tests/ui/app.html?scenario=owner-alerts");
    await page.getByRole("dialog").getByRole("button",{name:/^(إغلاق|رجوع)$/}).click();
    await page.getByRole("button",{name:"الإشعارات",exact:true}).click();
    const panel=page.locator(".notification-page");await panel.waitFor();
    assert.equal(await panel.getByRole("checkbox").count(),0);
    assert.match(await panel.textContent(),/إشعاراتك/);
    assert.doesNotMatch(await panel.textContent(),/استحقاق التحصيل|انخفاض المخزون|نفاد المخزون|إصدار جديد للتطبيق/);
    await page.screenshot({path:path.join(output,"owner-update-alerts.png")});await context.close();
  });
  await check("The primary manager and deputy can preview a manual notification for selected recipients",async()=>{
    const context=await browser.newContext({locale:"ar-SA", viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await context.route("**/*",route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
    const page=await context.newPage();page.on("pageerror",e=>report.errors.push(e.message));
    // إسطبلي: المعاينة متاحة للمدير الأساسي ونائبه.
    for (const secondary of [0, 1]) {
      await page.goto(base+"/tests/ui/app.html?scenario=primary-notifications&secondary="+secondary);
      if (!secondary) await page.getByRole("dialog").getByRole("button",{name:/^(إغلاق|رجوع)$/}).click();
      await page.getByRole("button",{name:"الإشعارات",exact:true}).click();
      assert.equal(await page.evaluate(() => window.__stablesQA().users.find(u => u.id === "qa").primary), !secondary);
      const composer=page.locator(".management-message-composer");await composer.waitFor();
      await composer.getByRole("button",{name:/اختر شخصًا أو أكثر/}).click();
      // إسطبلي: يقبل الخادم الزائر المنضم، ويستبعد العضو المعطل.
      assert.equal(await composer.getByRole("checkbox",{name:/زائر تجريبي/}).count(),1);
      // إسطبلي: يقرأ المرسل صفة الزائر بالعربية ويستطيع البحث عنها.
      const visitor = composer.locator(".recipient-option").filter({ hasText: "زائر تجريبي" });
      // إسطبلي (الجولة ٢٥): توحيد المسميات: «تسجيل الدخول» بدل «دخول الأعضاء»، و«نوع العضوية» بدل «الصفة» (قرار أمجد د٣).
      const search = composer.getByPlaceholder("ابحث بالاسم أو البريد أو نوع العضوية");
      await search.fill("زائر");
      assert.match(await visitor.locator("small").innerText(), /^زائر · /);
      await search.fill("");
      assert.equal(await composer.getByRole("checkbox",{name:/عضو معطل/}).count(),0);
      await composer.getByRole("checkbox",{name:/مالك تجريبي/}).check();
      await composer.getByLabel("نص الرسالة",{exact:true}).fill("نرجو تحديث بيانات الخيل قبل نهاية اليوم.");
      await composer.getByRole("button",{name:"معاينة",exact:true}).click();
      const preview=page.getByRole("dialog",{name:"معاينة الإشعار",exact:true});await preview.waitFor();
      assert.match(await preview.textContent(),/مالك تجريبي/);
      assert.match(await preview.textContent(),/نرجو تحديث بيانات الخيل/);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.screenshot({path:path.join(output,secondary ? "deputy-management-message.png" : "primary-management-message.png")});
      await preview.getByRole("button",{name:/^(إغلاق|رجوع)$/}).click();
    }
    await context.close();
  });
  // إسطبلي (عزل الإسطبلات): بوابة الإسطبل قبل فتح أي إسطبل، والتبديل لا يُظهر في إسطبل شيئاً من آخر.
  await check("The stable gate creates or picks a stable, and switching never shows another stable's data",async()=>{
    for(const width of [320,390]){
      const context=await browser.newContext({locale:"ar-SA", viewport:{width,height:844},isMobile:true,hasTouch:true});
      await context.route("**/*",route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
      const page=await context.newPage();page.on("pageerror",e=>report.errors.push(e.message));
      const nav=page.getByRole("navigation",{name:"التنقل الرئيسي"}),fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
      // «ما الجديد» يظهر مرة واحدة لكل متصفح عند أول فتح لإسطبل.
      let notesClosed=false;
      const closeNotes=async()=>{if(notesClosed)return;const notes=page.getByRole("dialog",{name:/^ما الجديد في/});await notes.waitFor({timeout:5000});await notes.getByRole("button",{name:/^(إغلاق|رجوع)$/}).click();notesClosed=true;};
      const calls=async()=>(await page.evaluate(()=>window.__stableQA())).calls;
      const accountMenu=async()=>{await page.getByRole("button",{name:/افتح المزيد$/}).click();const menu=page.getByRole("navigation",{name:"المزيد وخيارات الحساب"});await menu.waitFor();return menu;};
      // حساب بلا إسطبل: «أنشئ إسطبلك» باسم وزر رئيسي واحد، وتنبيه العضو المدعو ببريده.
      await page.goto(base+"/tests/ui/app.html?scenario=stable-create");
      const create=page.getByRole("main",{name:"إنشاء إسطبل",exact:true});
      await create.getByRole("heading",{name:"أنشئ إسطبلك",exact:true}).waitFor();
      assert.equal(await nav.count(),0);assert.equal(await create.locator("button.button").count(),1);
      // إسطبلي: توحيد المصطلحات (البند ٤٣): «مالك الإسطبل» بدل «مدير الإسطبل».
      assert.match(await create.textContent(),/اطلب من مالك الإسطبل إضافة بريدك/);assert.match(await create.textContent(),/qa@example\.test/);
      assert.ok(await fits());await page.screenshot({path:path.join(output,`stable-create-${width}.png`)});
      await create.getByRole("button",{name:"إنشاء الإسطبل",exact:true}).click();
      await create.getByRole("alert").filter({hasText:"اكتب اسم الإسطبل"}).waitFor();assert.deepEqual(await calls(),[]);
      // إسطبلي (المرحلة ٣): المدينة مطلوبة مع الاسم (يُرتَّب بها دليل الإسطبلات)، والبطاقة الحية تعرضهما أثناء الكتابة.
      await create.getByLabel("اسم الإسطبل").fill("اسم مرفوض");await create.getByRole("button",{name:"إنشاء الإسطبل",exact:true}).click();
      await create.getByRole("alert").filter({hasText:"اكتب المدينة"}).waitFor();assert.deepEqual(await calls(),[]);
      await create.getByLabel("المدينة",{exact:true}).fill("  الرياض ");await create.getByLabel("الحي (اختياري)").fill("الثمامة");
      assert.match(await create.getByLabel("بطاقة إسطبلك").innerText(),/اسم مرفوض[\s\S]*الرياض · الثمامة/);
      // إسطبلي: الشعار والوصف والموقع مطلوبة عند التسجيل، كلٌّ برسالته، ولا يُرسل شيء قبل اكتمالها.
      await create.getByRole("button",{name:"إنشاء الإسطبل",exact:true}).click();
      await create.getByRole("alert").filter({hasText:"أضف شعار إسطبلك"}).waitFor();
      await create.getByLabel("الشعار",{exact:true}).setInputFiles({name:"logo.png",mimeType:"image/png",buffer:require("./layers-ui-check.cjs").png(64,64,[40,90,160])});
      await create.locator(".stable-preview img").waitFor();
      await create.getByRole("button",{name:"إنشاء الإسطبل",exact:true}).click();
      await create.getByRole("alert").filter({hasText:"اكتب وصفًا لإسطبلك"}).waitFor();
      await create.getByLabel("وصف الإسطبل وخدماته").fill("إيواء وتدريب ودروس ركوب للمبتدئين");
      await create.getByRole("button",{name:"إنشاء الإسطبل",exact:true}).click();
      // إسطبلي (الجولة ٣٣، D-08): اسم حقل الرابط «رابط الموقع على الخريطة» (كان «رابط موقع الإسطبل على الخريطة»).
      await create.getByRole("alert").filter({hasText:"حدّد موقع الإسطبل"}).waitFor();
      await create.getByLabel("رابط الموقع على الخريطة").fill("https://example.com/place");
      await create.getByRole("button",{name:"إنشاء الإسطبل",exact:true}).click();
      await create.getByRole("alert").filter({hasText:"حدّد موقع الإسطبل"}).waitFor();assert.deepEqual(await calls(),[]);
      await create.getByLabel("رابط الموقع على الخريطة").fill("https://maps.app.goo.gl/QAstable1");
      await create.getByRole("button",{name:"إنشاء الإسطبل",exact:true}).click();
      await create.getByRole("alert").filter({hasText:"ثلاثة إسطبلات"}).waitFor();assert.equal(await nav.count(),0);assert.ok(await fits());
      await create.getByLabel("اسم الإسطبل").fill("  إسطبل الفحص الجديد  ");await create.getByRole("button",{name:"إنشاء الإسطبل",exact:true}).click();
      await nav.waitFor();await closeNotes();
      assert.equal(await page.locator("header .brand b").innerText(),"إسطبل الفحص الجديد");
      assert.deepEqual(await calls(),[["create","اسم مرفوض"],["create","إسطبل الفحص الجديد"],["select","qa_stable_new_1"]]);
      assert.deepEqual((await page.evaluate(()=>window.__stableDetailsQA)).at(-1),{name:"إسطبل الفحص الجديد",city:"الرياض",district:"الثمامة",logo:"data:image/png;base64,",description:"إيواء وتدريب ودروس ركوب للمبتدئين",mapUrl:"https://maps.app.goo.gl/QAstable1"});
      // بإسطبل واحد لا يظهر «تبديل الإسطبل» في قائمة الحساب.
      assert.equal(await (await accountMenu()).getByRole("button",{name:"تبديل الإسطبل",exact:true}).count(),0);
      // حساب في إسطبلين: «اختر الإسطبل» بلا أي بيانات، ثم كل إسطبل بخيله وحده.
      await page.goto(base+"/tests/ui/app.html?scenario=stable-pick");
      const gate=page.getByRole("main",{name:"اختيار الإسطبل",exact:true});
      await gate.getByRole("heading",{name:"اختر الإسطبل",exact:true}).waitFor();
      // إسطبلي: يظل الحرف البديل داخل مربع الشعار عند غياب الصورة.
      const fallback = gate.locator(".stable-avatar").filter({hasNot:page.locator("img")}).first();
      assert.ok((await fallback.innerText()).trim());
      assert.deepEqual(await fallback.evaluate(el=>[el.offsetWidth,el.offsetHeight]),[38,38]);
      assert.equal(await gate.getByRole("listitem").count(),2);assert.equal(await nav.count(),0);assert.ok(await fits());
      assert.doesNotMatch(await page.locator("body").innerText(),/خيل تجريبي|خيل المربط الآخر/);
      await page.screenshot({path:path.join(output,`stable-pick-${width}.png`)});
      const horses=async()=>{await nav.getByRole("button",{name:"الخيل",exact:true}).click();await page.locator("main h1",{hasText:"الخيل"}).first().waitFor();return page.locator("main").innerText();};
      await gate.getByRole("button",{name:/^\s*مربط الفهد/}).click();await nav.waitFor();await closeNotes();
      assert.equal(await page.locator("header .brand b").innerText(),"مربط الفهد");
      let text=await horses();assert.match(text,/خيل المربط الآخر/);assert.doesNotMatch(text,/خيل تجريبي/);
      await (await accountMenu()).getByRole("button",{name:"تبديل الإسطبل",exact:true}).click();
      await gate.getByRole("heading",{name:"اختر الإسطبل",exact:true}).waitFor();assert.equal(await nav.count(),0);
      assert.doesNotMatch(await page.locator("body").innerText(),/خيل تجريبي|خيل المربط الآخر/);
      await gate.getByRole("button",{name:/^\s*إسطبل الريان/}).click();await nav.waitFor();await closeNotes();
      assert.equal(await page.locator("header .brand b").innerText(),"إسطبل الريان");
      text=await horses();assert.match(text,/خيل تجريبي/);assert.doesNotMatch(text,/خيل المربط الآخر/);
      assert.deepEqual(await calls(),[["select","qa_stable_b"],["select",null],["select","qa_stable_a"]]);
      // من شاشة الاختيار يمكن إنشاء إسطبل جديد والرجوع عنه.
      await (await accountMenu()).getByRole("button",{name:"تبديل الإسطبل",exact:true}).click();
      await gate.getByRole("button",{name:"إنشاء إسطبل جديد",exact:true}).click();
      await create.getByRole("heading",{name:"أنشئ إسطبلك",exact:true}).waitFor();assert.ok(await fits());
      await create.getByRole("button",{name:"رجوع لإسطبلاتي",exact:true}).click();
      await gate.getByRole("heading",{name:"اختر الإسطبل",exact:true}).waitFor();
      await context.close();
    }
  });
  // إسطبلي: الدخول والخروج ليسا حفظاً؛ كانت تظهر بعدهما «تم الحفظ بنجاح».
  await check("Signing in and out never shows the «saved» message",async()=>{
    const context=await browser.newContext({locale:"ar-SA", viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await context.route("**/*",route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
    const page=await context.newPage();page.on("pageerror",e=>report.errors.push(e.message));
    await page.addInitScript(v=>localStorage.setItem("stables.release.read."+v,"yes"),require("../package.json").version);
    await page.goto(base+"/tests/ui/app.html?scenario=tour-guest");
    // إسطبلي: زر الترحيب صار «دخول الأعضاء» (كان «دخول الأعضاء باستخدام Google») بعد إضافة الدخول بالبريد وكلمة المرور.
    await page.locator(".header-login").click();
    await page.getByRole("button",{name:"تسجيل الدخول باستخدام Google",exact:true}).click();
    await page.getByRole("navigation",{name:"التنقل الرئيسي"}).waitFor();
    await page.waitForTimeout(500);
    assert.equal(await page.locator(".toast").count(),0,"no «saved» message after signing in");
    await page.locator(".tour-skip").click();
    await page.getByRole("button",{name:/حساب .*افتح المزيد/}).click();
    await page.locator(".account-popover").getByRole("button",{name:"حسابي",exact:true}).click();
    await page.locator("main").getByRole("button",{name:"تسجيل الخروج",exact:true}).click();
    await page.locator(".header-login").waitFor();
    await page.waitForTimeout(500);
    assert.equal(await page.locator(".toast").count(),0,"no «saved» message after signing out");
    await context.close();
  });
  await check("Restoring a saved session never offers Google sign-in",async()=>{
    const context=await browser.newContext({locale:"ar-SA", viewport:{width:320,height:844},isMobile:true});const page=await context.newPage();
    await page.goto(base+"/tests/ui/app.html?scenario=restoring-session");
    await page.getByRole("progressbar",{name:"تقدم فتح إسطبلي"}).waitFor();
    assert.equal(await page.getByRole("button",{name:/^تسجيل الدخول/}).count(),0);
    assert.equal(await page.getByRole("navigation",{name:"التنقل الرئيسي"}).count(),0);
    await page.screenshot({path:path.join(output,"restoring-session.png")});await context.close();
  });
  await check("Interrupted session verification recovers without another Google sign-in",async()=>{
    const context=await browser.newContext({locale:"ar-SA", viewport:{width:320,height:844},isMobile:true});const page=await context.newPage();
    await page.goto(base+"/tests/ui/app.html?scenario=waiting-session");
    await page.getByRole("button",{name:"إعادة المحاولة",exact:true}).waitFor();
    assert.equal(await page.getByRole("button",{name:/^تسجيل الدخول/}).count(),0);
    await page.getByRole("button",{name:"إعادة المحاولة",exact:true}).click();
    await page.getByRole("button",{name:/حساب مدير تجريبي/}).waitFor();
    await context.close();
  });
  for (const width of [320,390,430]) {
    await check(`Inventory planning, fractions, kg conversion, purchase and month-end rollover at ${width}px`,async()=>{
      const context=await browser.newContext({locale:"ar-SA", viewport:{width,height:844},isMobile:true,hasTouch:true});
      await context.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
      const page=await context.newPage();page.on("pageerror",e=>report.errors.push(e.message));
      // إسطبلي: الاحتياج يمتد إلى آخر الشهر بدل يوم 27؛ يوم الفحص صار 22 أكتوبر ليبقى المتبقي عشرة أيام (22–31) وتبقى الأرقام نفسها.
      await page.clock.install({time:new Date("2026-10-22T04:00:00Z")});
      await page.goto(base+"/tests/ui/app.html?scenario=inventory-plan");
      await page.getByRole("dialog").getByRole("button",{name:/^(إغلاق|رجوع)$/}).click();
      await page.getByRole("navigation",{name:"التنقل الرئيسي"}).getByRole("button",{name:"المخزون",exact:true}).click();
      const clean=t=>t.replace(/[\u2066-\u2069]/g,"");
      const dashboard=page.getByRole("region",{name:"ملخص احتياج المخزون"});
      await dashboard.waitFor();
      assert.match(clean(await dashboard.textContent()),/234\.00/);
      // إسطبلي: يعرض الجدول احتياج كل صنف، ويفتح اسمه تفاصيل الاستهلاك.
      const row=name=>page.getByRole("row").filter({has:page.getByRole("button",{name,exact:true})});
      const openRhodes=()=>row("الرودس").getByRole("button",{name:"الرودس",exact:true}).click();
      assert.match(clean(await row("المركزات").getByRole("cell").nth(2).innerText()),/190 كجم/);
      assert.match(clean(await row("صنف إضافي").getByRole("cell").nth(1).innerText()),/8 كجم/);
      await page.screenshot({path:path.join(output,`inventory-dashboard-${width}.png`)});
      await openRhodes();
      const rhodes=page.getByRole("dialog",{name:"الرودس",exact:true});
      assert.match(clean(await rhodes.locator(".inventory-shortage").textContent()),/6 ربطة/);
      await rhodes.locator("summary").click();
      assert.equal(await rhodes.locator(".inventory-horse").count(),8);
      assert.match(clean(await rhodes.locator(".inventory-horse").first().textContent()),/2 ربطة/);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const noOverflow=await rhodes.evaluate(e=>e.scrollWidth<=e.clientWidth+1);assert.ok(noOverflow);
      await page.screenshot({path:path.join(output,`inventory-${width}.png`),fullPage:true});
      await rhodes.getByRole("button",{name:"رجوع",exact:true}).click();
      await page.getByRole("navigation",{name:"التنقل الرئيسي"}).getByRole("button",{name:"المالية",exact:true}).click();await page.getByRole("tab",{name:"مشتريات المخزون",exact:true}).click();await page.getByRole("button",{name:"شراء الرودس",exact:true}).click();
      const form=page.getByRole("dialog");await form.getByLabel(/الكمية المشتراة/).fill("6");await form.getByLabel(/إجمالي المبلغ المدفوع/).fill("180");
      await form.getByRole("button",{name:"حفظ" /* إسطبلي (الجولة ٣٢، B-27، الجدول الصف 12): زر النموذج «حفظ»، كان «حفظ ومتابعة» */,exact:true}).click();await form.waitFor({state:"detached"});
      const s=await snapshot(page);assert.equal(s.mealTypes[0].currentStock,16);assert.equal(s.expensePayments.length,1);assert.equal(s.expensePayments[0].amount,180);
      await page.getByRole("navigation",{name:"التنقل الرئيسي"}).getByRole("button",{name:"المخزون",exact:true}).click();await openRhodes();await rhodes.waitFor();assert.equal(await rhodes.locator(".inventory-shortage").count(),0);
      await rhodes.getByRole("button",{name:"رجوع",exact:true}).click();
      // إسطبلي (الجولة ٢٩): المدى صار «من … إلى …» بالكلمات بدل الشرطة، والتواريخ نفسها.
      // إسطبلي: يوم 28 يبقى في أكتوبر، وآخر يوم في الشهر هو نهاية النافذة، وأول نوفمبر يبدأ شهرًا جديدًا حتى 30 نوفمبر.
      await page.clock.setSystemTime(new Date("2026-10-28T04:00:00Z"));await page.clock.runFor(31000);
      assert.match(clean(await dashboard.textContent()),/من 28\/10\/2026 إلى 31\/10\/2026/);
      await page.clock.setSystemTime(new Date("2026-10-31T04:00:00Z"));await page.clock.runFor(31000);
      assert.match(clean(await dashboard.textContent()),/من 31\/10\/2026 إلى 31\/10\/2026/);
      await page.clock.setSystemTime(new Date("2026-11-01T04:00:00Z"));await page.clock.runFor(31000);
      assert.match(clean(await dashboard.textContent()),/من 01\/11\/2026 إلى 30\/11\/2026/);
      await context.close();
    });
  }
  assert.deepEqual(report.errors, []);
}
main()
  .catch((e) => {
    report.failure = e.stack;
    console.error(e.stack);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (browser) await browser.close();
    if (server) server.kill();
    fs.writeFileSync(
      path.join(output, "report.json"),
      JSON.stringify(report, null, 2),
    );
  });
