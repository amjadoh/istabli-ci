// Services UI check with isolated QA data: manager catalogue, owner and visitor booking, RTL text.
const assert = require("node:assert/strict");
const path = require("node:path");
const { launchBrowser, startVite } = require("./ui-harness.cjs");
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5401";
const shots = process.env.QA_SCREENSHOTS || "";
(async () => {
  const server = await startVite(base, "/tests/ui/app.html", { attempts: 80 });
  let browser;
  try {
    browser = await launchBrowser();
    const open = async (role, width = 390, extra = "", clockAt = null) => {
      const page = await browser.newPage({locale:"ar-SA",  viewport: { width, height: 844 } });
      await page.route("**/*", (r) => (new URL(r.request().url()).origin === base ? r.continue() : r.abort()));
      await page.addInitScript((v) => localStorage.setItem("stables.release.read." + v, "yes"), require("../package.json").version);
      if (clockAt) await page.clock.install({ time: clockAt });
      await page.goto(`${base}/tests/ui/app.html?scenario=services&role=${role}${extra}`);
      return page;
    };
    const noOverflow = async (page, label) => {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(overflow <= 1, `${label}: horizontal overflow ${overflow}px`);
    };
    const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name + ".png"), fullPage: true }); };

    // إسطبلي: تلميح موجز للمدير عن تسعير الخدمات مع عزل اسم Walker.
    for (const width of [320, 390]) {
      const page = await open("admin", width);
      // إسطبلي: يفتح تبويب الخدمات خدمات اليوم أولًا، ومنها قائمة الخدمات.
      // إسطبلي: اسم قسم التنقل المعتمد.

      await page.getByRole("navigation",{name:"التنقل الرئيسي"}).getByRole("button",{name:"الخدمات والحجوزات",exact:true}).click();
      await page.getByRole("group",{name:"أقسام الخدمات"}).getByRole("button",{name:"الخدمات",exact:true}).click();
      const tip = page.locator(".svc-tip").first();
      assert.equal((await tip.innerText()).replace(/\s+/g, " ").trim(),
        "حدّد أسعار الإيواء والتمشية الآلية وغيرها من خدمات الخيل.");
      // إسطبلي: وصف الخدمة صار داخل bdi أيضًا (نص يدخله المستخدم)، فنحصر الفحص في الكلمة اللاتينية داخل اسم الخدمة (الغلاف الخارجي صار bdi أيضًا).
      assert.equal(await page.locator('.svc-row b bdi[dir="ltr"]', { hasText: "Walker" }).count(), 1);
      assert.equal(await page.locator('[dir="rtl"]').first().getAttribute("dir"), "rtl");
      // إسطبلي (الجولة ٣٣، V-16): عنوان قسم الحجز في الكتالوج «حجوزات ومواعيد» (كان «حجز للملاك والزوار»).
      await page.getByText("حجوزات ومواعيد", { exact: true }).waitFor();
      await noOverflow(page, `catalogue ${width}`);
      await shot(page, `manager-catalogue-${width}`);
      if (width === 390) {
        await page.getByRole("button", { name: "+ إضافة خدمة" }).click();
        assert.equal(await page.getByLabel("اسم الخدمة").getAttribute("placeholder"), "مثلًا: الإيواء، التمشية الآلية، المسبح، الحذوة");
        // إسطبلي (الجولة ٣٣، V-16): خيار النوع «حجوزات ومواعيد» (كان «حجز للملاك والزوار»)؛ والخيار الآخر «خدمة للخيل» كما هو.
        await page.getByRole("button", { name: "حجوزات ومواعيد", exact: true }).click();
        assert.equal(await page.getByLabel("اسم الخدمة").getAttribute("placeholder"), "مثلًا: زيارة الإسطبل، ركوب الخيل، المسبح" /* إسطبلي (الجولة ٣٢، ق-68): لا «تدريب» في الأمثلة */);
        await page.getByLabel("اسم الخدمة").fill("زيارة الإسطبل");
        await page.getByLabel("سعر الزائر").fill("50");
        await page.getByText("لا توجد رسوم عند عدم الحضور", { exact: false }).count();
        await shot(page, "manager-booking-form");
        await noOverflow(page, "booking form");
        await page.getByRole("button", { name: "حفظ الخدمة" }).click();
        await page.locator(".svc-row", { hasText: "زيارة الإسطبل" }).waitFor();
      }
      await page.close();
    }

    // Visitor: books a slot after accepting the policy; the manager then sees it pending.
    const visitor = await open("visitor");
    // إسطبلي: بعد انقضاء مواعيد اليوم يختار النموذج أول يوم فيه مكان متاح.
    const today = await visitor.evaluate(() => new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Riyadh"}).format(new Date()));
    await visitor.clock.setFixedTime(new Date(today+"T23:59:00+03:00"));
    await visitor.getByRole("button", { name: "احجز موعدًا" }).first().click();
    const days = visitor.locator(".svc-days button");
    const firstOpen = await days.evaluateAll(buttons=>buttons.findIndex(b=>b.getAttribute("aria-pressed")==="true"));
    assert.ok(firstOpen>0);
    assert.ok(await visitor.locator(".svc-slots button:enabled").count()>0);
    for(let i=0;i<firstOpen;i++) if(await days.nth(i).isEnabled()) {
      await days.nth(i).click();
      assert.equal(await visitor.locator(".svc-slots button:enabled").count(),0);
    }
    await visitor.locator(".svc-days button:not([disabled])").last().click();
    await visitor.locator(".svc-slots button:not([disabled])").first().click();
    // إسطبلي (الجولة ٢٥): زر الزائر ومالك الخيل «إرسال طلب الحجز» لأن الحجز ينتظر تأكيد الإسطبل؛ «تأكيد الحجز» للفريق.
    const confirmButton = visitor.getByRole("button", { name: /إرسال طلب الحجز/ });
    assert.equal(await confirmButton.isDisabled(), true);
    await visitor.locator(".svc-policy").getByText("الإلغاء مجاني قبل الموعد بـ 12 ساعة", { exact: false }).waitFor();
    await visitor.getByLabel("اطّلعت على السياسة وأوافق عليها").check();
    await shot(visitor, "visitor-booking");
    await noOverflow(visitor, "visitor booking");
    // إسطبلي: يعرض التأكيد مبلغ الحجز المحفوظ وتظهر رسالة نجاح واحدة عند إرساله.
    const priceShown = await visitor.getByText(/^مبلغ الحجز/).locator("strong").innerText();
    await confirmButton.click();
    await visitor.getByRole("status").filter({ hasText: "تم إرسال طلب الحجز" }).waitFor();
    assert.equal(await visitor.getByText("تم الحفظ بنجاح", { exact: true }).count(), 0);
    assert.deepEqual(await visitor.evaluate(() => window.__termsQA.at(-1)), ["booking.create", null], "إسطبل بلا شروط: لا موافقة إضافية");
    // إسطبلي: إسطبل كتب شروط الزيارة: النص ظاهر، والمربع غير مؤشَّر، ولا يتفعل «تأكيد الحجز» إلا بالتأشير عليه مع سياسة الخدمة.
    {
      const page = await open("visitor", 390, "&terms=1");
      await page.getByRole("button", { name: "احجز موعدًا" }).first().click();
      await page.locator(".svc-days button:not([disabled])").last().click();
      await page.locator(".svc-slots button:not([disabled])").first().click();
      const terms = page.getByRole("region", { name: "شروط وأحكام الزيارة والحجز" }), confirm = page.getByRole("button", { name: /إرسال طلب الحجز/ });
      await terms.getByText("الأطفال بمرافقة ولي أمر", { exact: false }).waitFor();
      await terms.getByText("منصة وسيطة وليست طرفًا", { exact: false }).waitFor();
      const box = page.getByLabel("قرأت شروط وأحكام الزيارة والحجز وأوافق عليها");
      assert.equal(await box.isChecked(), false, "المربع غير مؤشَّر مسبقًا");
      await page.getByLabel("اطّلعت على السياسة وأوافق عليها").check();
      assert.equal(await confirm.isDisabled(), true, "سياسة الخدمة وحدها لا تكفي");
      await box.check();
      await noOverflow(page, "visitor booking with terms"); await shot(page, "visitor-booking-terms");
      await box.uncheck();
      assert.equal(await confirm.isDisabled(), true);
      await box.check();
      await confirm.click();
      await page.locator(".svc-ok").waitFor();
      assert.deepEqual(await page.evaluate(() => window.__termsQA.at(-1)), ["booking.create", 1], "رقم نسخة الشروط يُرسل مع الحجز");
      await page.close();
    }
    const afterVisitor = await visitor.evaluate(() => window.__stablesQA());
    assert.equal(afterVisitor.bookings.length, 1);
    // إسطبلي (الجولة ٣٢، C-06، الصف 67): مبالغ الخدمات بمنزلتين عشريتين وبعزل الاتجاه (كان «150 ر.س»).
    assert.equal(priceShown.replace(/[\u2066-\u2069]/g, ""), `${Number(afterVisitor.bookings[0].price).toFixed(2)} ر.س`, "مبلغ التأكيد يطابق الحجز المحفوظ");
    assert.equal(afterVisitor.bookings[0].status, "pending");
    assert.equal(afterVisitor.bookings[0].policy.noShow, "full");
    await visitor.getByRole("button", { name: "حجوزاتي" }).click();
    await visitor.getByText("بانتظار التأكيد").waitFor();
    await shot(visitor, "visitor-my-bookings");
    await visitor.getByRole("button", { name: "حسابي" }).click();
    await visitor.getByText("المبلغ المستحق").waitFor();
    await visitor.close();

    // «تغيير الموعد» ليلًا (11:30 مساءً بتوقيت الرياض، بعد انتهاء مواعيد اليوم): يفتح على يوم فيه موعد متاح فعلًا.
    const night = new Date(); night.setUTCHours(20, 30, 0, 0);
    const late = await open("visitor", 390, "", night);
    await late.getByRole("button", { name: "احجز موعدًا" }).first().click();
    await late.locator(".svc-days button:not([disabled])").last().click();
    await late.locator(".svc-slots button:not([disabled])").first().click();
    await late.getByLabel("اطّلعت على السياسة وأوافق عليها").check();
    await late.getByRole("button", { name: /إرسال طلب الحجز/ }).click();
    await late.locator(".svc-ok").waitFor();
    await late.getByRole("button", { name: "حجوزاتي" }).click();
    await late.getByRole("button", { name: "تغيير الموعد", exact: true }).click();
    const moveBox = late.locator('.svc-confirm[aria-label="تغيير الموعد"]');
    assert.ok(await moveBox.locator(".svc-slots button:not([disabled])").count() > 0, "default move day has a free slot");
    await shot(late, "visitor-move-night");
    await late.close();

    // بيانات الخادم تتأخر ثوانٍ بعد نجاح العملية: الإلغاء يظهر فورًا وتختفي أزراره، ثم تصل الحالة الحقيقية.
    const slow = await open("visitor", 390, "&publishDelay=2500");
    await slow.getByRole("button", { name: "احجز موعدًا" }).first().click();
    await slow.locator(".svc-days button:not([disabled])").last().click();
    await slow.locator(".svc-slots button:not([disabled])").first().click();
    await slow.getByLabel("اطّلعت على السياسة وأوافق عليها").check();
    await slow.getByRole("button", { name: /إرسال طلب الحجز/ }).click();
    await slow.locator(".svc-ok").waitFor();
    await slow.getByRole("button", { name: "حجوزاتي" }).click();
    await slow.getByText("بانتظار التأكيد").waitFor();
    await slow.getByRole("button", { name: "إلغاء", exact: true }).click();
    await slow.getByRole("button", { name: "إلغاء الحجز" }).click();
    await slow.locator(".svc-bk .svc-pill", { hasText: "تم الإلغاء" }).first().waitFor({ timeout: 1500 });
    assert.equal(await slow.getByRole("button", { name: "تغيير الموعد", exact: true }).count(), 0);
    assert.equal(await slow.getByRole("button", { name: "إلغاء", exact: true }).count(), 0);
    await shot(slow, "visitor-cancel-pending");
    await slow.getByText("ملغى", { exact: true }).waitFor({ timeout: 5000 });
    assert.equal(await slow.getByText("تم الإلغاء", { exact: true }).count(), 0);
    await slow.close();

    // إسطبلي (الجولة ٣٢، C-39، الصف 174 وحكم المدير على الصف 177): مالك الخيل لا يحجز؛ صفحة الخدمات له سطر التنسيق عبر واتساب
    // و«حجوزاتي» فقط، بلا زر «احجز موعدًا» ولا تبويبات حجز. كان: يحجز مجانًا لخيله («حجز مجاني لملاك الخيول») ويُحفظ الحجز بسعر صفر.
    const owner = await open("owner");
    // إسطبلي: اسم قسم التنقل المعتمد.

    await owner.getByRole("navigation",{name:"التنقل الرئيسي"}).getByRole("button",{name:"الخدمات والحجوزات",exact:true}).click();
    await owner.locator(".svc-owner-whatsapp").getByText("ينسّق مالك الخيل مواعيده مع الإسطبل عبر واتساب، وحجوزاته السابقة تبقى في «حجوزاتي».", { exact: true }).waitFor();
    await owner.locator(".svc-sec", { hasText: "حجوزاتي" }).waitFor();
    assert.equal(await owner.getByRole("button", { name: "احجز موعدًا" }).count(), 0, "لا حجز لمالك الخيل");
    assert.equal(await owner.getByRole("button", { name: /إرسال طلب الحجز|تأكيد الحجز/ }).count(), 0);
    assert.equal(await owner.getByRole("group", { name: "أقسام الخدمات" }).count(), 0, "لا تبويبات حجز لمالك الخيل");
    assert.equal(await owner.locator(".svc-days, .svc-slots").count(), 0);
    await noOverflow(owner, "owner services");
    await shot(owner, "owner-services-whatsapp");
    // إسطبلي: مالك لم يكن زائراً لا يظهر له حساب زيارات.
    await owner.getByRole("button", { name: "حسابي" }).click();
    await owner.getByRole("heading", { name: "المظهر" }).waitFor();
    assert.equal(await owner.getByLabel("حساب الزيارات", { exact: true }).count(), 0);
    await owner.close();

    // إسطبلي: مالك كان زائراً: زيارته السابقة في «حجوزاتي» ويقدر يلغيها، وحساب زياراته ورسومه غير المسددة ظاهران له،
    // والحجز الجديد موقوف حتى يسدد (والخادم يرفضه كذلك).
    for (const width of [320, 390]) {
      const promoted = await open("promoted", width);
      // إسطبلي: اسم قسم التنقل المعتمد.

      await promoted.getByRole("navigation",{name:"التنقل الرئيسي"}).getByRole("button",{name:"الخدمات والحجوزات",exact:true}).click();
      // إسطبلي (الجولة ٣٢، C-39، الصف 174 وحكم المدير على الصف 177): مالك الخيل لا يحجز أصلًا، فلا نموذج حجز ولا رسالة «لا يمكنك حجز موعد جديد»
      // في صفحة الخدمات؛ سطر التنسيق عبر واتساب و«حجوزاتي» مباشرة (بلا تبويبات). رسوم زياراته تبقى في «حسابي» كما يُفحص أدناه.
      // كان: رسالة الإيقاف بقيمة 150 ر.س ثم تبويب «حجوزاتي».
      await promoted.locator(".svc-owner-whatsapp").waitFor();
      assert.equal(await promoted.getByRole("button", { name: "احجز موعدًا" }).count(), 0);
      assert.equal(await promoted.getByRole("group", { name: "أقسام الخدمات" }).count(), 0);
      await noOverflow(promoted, `promoted services ${width}`);
      const visit = promoted.locator(".svc-bk", { hasText: "ركوب الخيل" });
      await visit.locator(".svc-nm small", { hasText: /· زيارة$/ }).waitFor();
      await visit.locator(".svc-pill", { hasText: "بانتظار التأكيد" }).waitFor();
      await noOverflow(promoted, `promoted bookings ${width}`);
      await shot(promoted, `promoted-owner-bookings-${width}`);
      if (width === 390) {
        await visit.getByRole("button", { name: "إلغاء", exact: true }).click();
        await visit.getByText("الإلغاء مجاني لأن الحجز لم يُؤكَّد بعد.").waitFor();
        await visit.getByRole("button", { name: "إلغاء الحجز", exact: true }).click();
        await visit.locator(".svc-pill", { hasText: "ملغى" }).waitFor();
        const after = await promoted.evaluate(() => window.__stablesQA());
        const cancelled = after.bookings.find((b) => b.id === "qa_visit");
        assert.deepEqual([cancelled.status, cancelled.who, cancelled.visitorId], ["cancelled", "visitor", "qa_promoted"]);
      }
      await promoted.getByRole("button", { name: "حسابي" }).click();
      const account = promoted.getByLabel("حساب الزيارات", { exact: true });
      await account.getByText("حساب زياراتك السابقة").waitFor();
      await account.getByText("الحجز موقوف مؤقتًا").waitFor();
      await account.getByText("رسوم إلغاء متأخر: ركوب الخيل").waitFor();
      await noOverflow(promoted, `promoted account ${width}`);
      await shot(promoted, `promoted-owner-account-${width}`);
      await promoted.close();
    }

    // Horse services panel for the manager: monthly and per-use services with per-horse prices.
    const manager = await open("admin");
    await manager.getByRole("button", { name: "الخيل" }).click();
    await manager.getByText("نجمة").first().click();
    const panel = manager.getByRole("region", { name: "خدمات الخيل" });
    await panel.getByText("350", { exact: false }).waitFor();
    // إسطبلي: «بالمرة» تُقرأ «أبدًا» بالعامية، فصارت «حسب عدد المرات» (قرار أمجد).
    await panel.getByRole("button", { name: "تسجيل خدمة حسب عدد المرات" }).click();
    await panel.getByText("250", { exact: false }).first().waitFor();
    await shot(manager, "manager-horse-services");
    await manager.close();
    // إسطبلي (الجولة ٢٩): حقل التاريخ يعرض يوم/شهر/سنة وحده في الفاتح والداكن بالعربية والإنجليزية؛ النص الأصلي (بترتيب الجهاز)
    // لا يظهر تحته خارج التحرير. قبلها ظهر التاريخان متراكبين في الفاتح لأن brand.css يفرض لون النص بـ!important.
    for (const [lang, scheme] of [["ar", "light"], ["ar", "dark"], ["en", "light"]]) {
      const page = await browser.newPage({ locale: lang === "en" ? "en-US" : "ar-SA", viewport: { width: 390, height: 844 }, colorScheme: scheme });
      await page.route("**/*", (r) => (new URL(r.request().url()).origin === base ? r.continue() : r.abort()));
      await page.addInitScript(({ v, lang }) => { localStorage.setItem("stables.release.read." + v, "yes"); localStorage.setItem("stables.language", lang); }, { v: require("../package.json").version, lang });
      await page.goto(`${base}/tests/ui/app.html?scenario=services&role=admin`);
      await page.getByRole("navigation", { name: lang === "en" ? "Main navigation" : "التنقل الرئيسي" }).getByRole("button", { name: lang === "en" ? "Horses" : "الخيل", exact: true }).click();
      await page.getByRole("button", { name: lang === "en" ? "Add horse" : "إضافة خيل", exact: true }).click();
      const field = page.locator(".date-input.has-value").first();
      await field.waitFor();
      const seen = await field.evaluate((el) => {
        const input = el.querySelector("input"), style = getComputedStyle(input);
        const [y, m, d] = input.value.split("-");
        return { fill: style.webkitTextFillColor, overlay: el.querySelector(".date-input-text").textContent.replace(/[\u2066-\u2069]/g, ""), expected: `${d}/${m}/${y}`,
          overlayColor: getComputedStyle(el.querySelector(".date-input-text")).color };
      });
      assert.equal(seen.fill, "rgba(0, 0, 0, 0)", `${lang} ${scheme}: النص الأصلي مخفي`);
      assert.equal(seen.overlay, seen.expected, `${lang} ${scheme}: التاريخ بصيغة التطبيق`);
      assert.notEqual(seen.overlayColor, "rgba(0, 0, 0, 0)", `${lang} ${scheme}: التاريخ ظاهر`);
      // عند التحرير يظهر الحقل الأصلي ويختفي التاريخ فوقه.
      await field.locator("input").focus();
      assert.notEqual(await field.locator("input").evaluate((i) => getComputedStyle(i).webkitTextFillColor), "rgba(0, 0, 0, 0)", `${lang} ${scheme}: التحرير`);
      assert.equal(await field.locator(".date-input-text").evaluate((e) => getComputedStyle(e).visibility), "hidden");
      await page.close();
    }
    // إسطبلي (الجولة ٢٩، ق-4): «طلب تغيير موعد الدفع» بالعربية والإنجليزية. يظهر فقط حين يختار مالك الخيل الموعد،
    // ومالك الخيل يرسله ويلغيه من تفاصيل خيله، ومالك الإسطبل يقبله أو يرفضه في «الطلبات».
    const T = {
      ar: { nav: "التنقل الرئيسي", horses: "خيلي", ask: "طلب تغيير موعد الدفع", wanted: "الموعد المطلوب: آخر كل شهر", note: "ملاحظة للإسطبل", send: "إرسال الطلب",
        pending: "بانتظار المراجعة", cancel: "إلغاء الطلب", requests: "الطلبات", approve: "قبول الطلب", confirm: "تأكيد العملية", back: "تراجع",
        applies: /يسري الموعد الجديد من / },
      // إسطبلي (الجولة ٢٩، مراجعة ن-3 / البند ٦): الاسم الإنجليزي صار "Due date change request" (لفظ القاموس الواحد في البطاقة).
      en: { nav: "Main navigation", horses: "My horses", ask: "Due date change request", wanted: "Requested due date: End of each month", note: "Note to the stable", send: "Send request",
        pending: "Awaiting review", cancel: "Cancel request", requests: "Requests", approve: "Approve request", confirm: "Confirm action", back: "Go back",
        applies: /The new due date applies from / },
    };
    const openAs = async (lang, role, width, extra) => {
      const page = await browser.newPage({ locale: lang === "en" ? "en-US" : "ar-SA", viewport: { width, height: 844 } });
      await page.route("**/*", (r) => (new URL(r.request().url()).origin === base ? r.continue() : r.abort()));
      await page.addInitScript(({ v, lang }) => { localStorage.setItem("stables.release.read." + v, "yes"); localStorage.setItem("stables.language", lang); }, { v: require("../package.json").version, lang });
      await page.goto(`${base}/tests/ui/app.html?scenario=services&role=${role}&r27${extra}`);
      return page;
    };
    for (const [lang, width] of [["ar", 320], ["ar", 390], ["en", 390]]) {
      const L = T[lang];
      const owner = await openAs(lang, "owner", width, "&dueTiming=owner_choice");
      await owner.getByRole("navigation", { name: L.nav }).getByRole("button", { name: L.horses, exact: true }).click();
      await owner.getByText("نجمة").first().click();
      const detail = owner.getByRole("dialog");
      await detail.getByRole("button", { name: L.ask, exact: true }).click();
      await detail.getByText(L.wanted, { exact: true }).waitFor();
      await detail.getByLabel(L.note).fill("Prefer month end");
      await noOverflow(owner, `timing request form ${lang} ${width}`);
      await shot(owner, `timing-request-form-${lang}-${width}`);
      await detail.getByRole("button", { name: L.send, exact: true }).click();
      const card = detail.locator(".timing-request");
      await card.getByText(L.pending, { exact: true }).waitFor();
      let state = await owner.evaluate(() => window.__stablesQA());
      let request = state.registrationRequests.find((r) => r.requestType === "timing_change");
      assert.deepEqual([request.status, request.fromTiming, request.toTiming, request.notes], ["pending", "start", "end", "Prefer month end"]);
      // عنوان البطاقة وشارتها لا يتداخلان، ولا تمرير أفقي.
      await noOverflow(owner, `timing request card ${lang} ${width}`);
      await shot(owner, `timing-request-pending-${lang}-${width}`);
      // إسطبلي (E-28): الإلغاء يُسأل عنه، و«تراجع» يعيد بطاقة الخيل بطلبها، والتأكيد يعيدها بلا طلب.
      await card.getByRole("button", { name: L.cancel, exact: true }).click();
      await detail.getByRole("button", { name: L.back, exact: true }).click();
      await card.getByRole("button", { name: L.cancel, exact: true }).click();
      await detail.getByRole("button", { name: L.back, exact: true }).waitFor();
      await detail.getByRole("button", { name: L.cancel, exact: true }).click();
      await detail.getByRole("button", { name: L.ask, exact: true }).waitFor();
      state = await owner.evaluate(() => window.__stablesQA());
      assert.equal(state.registrationRequests.find((r) => r.requestType === "timing_change").status, "cancelled");
      await owner.close();
    }
    // موعد ثابت في الإسطبل: لا خيار طلب في تفاصيل الخيل.
    for (const fixed of ["start", "end"]) {
      const owner = await openAs("ar", "owner", 390, "&dueTiming=" + fixed);
      await owner.getByRole("navigation", { name: "التنقل الرئيسي" }).getByRole("button", { name: "خيلي", exact: true }).click();
      await owner.getByText("نجمة").first().click();
      await owner.getByRole("dialog").getByText("موعد استحقاق رسوم الإيواء", { exact: true }).waitFor();
      assert.equal(await owner.getByRole("button", { name: "طلب تغيير موعد الدفع" }).count(), 0, fixed);
      await owner.close();
    }
    // مالك الإسطبل يقبل الطلب من «الطلبات».
    for (const [lang, width] of [["ar", 390], ["en", 390]]) {
      const L = T[lang];
      const admin = await openAs(lang, "admin", width, "&dueTiming=owner_choice&timingRequest");
      await admin.getByRole("button", { name: lang === "en" ? /open more/i : /افتح المزيد/ }).click();
      await admin.getByRole("button", { name: L.requests, exact: true }).click();
      const card = admin.locator(".timing-request");
      await card.getByRole("heading", { name: L.ask, exact: true }).waitFor();
      await noOverflow(admin, `timing request admin ${lang}`);
      await shot(admin, `timing-request-admin-${lang}-${width}`);
      await card.getByRole("button", { name: L.approve, exact: true }).click();
      await admin.getByRole("dialog").getByRole("button", { name: L.confirm, exact: true }).click();
      await card.getByText(L.applies).waitFor();
      const state = await admin.evaluate(() => window.__stablesQA());
      const horse = state.horses.find((h) => h.id === "qa_horse");
      assert.equal(horse.paymentTiming, "end");
      assert.equal(state.registrationRequests.find((r) => r.requestType === "timing_change").status, "approved");
      await admin.close();
    }
    console.log("PASS services UI: catalogue text, RTL Walker, owner and visitor booking, horse services, due date change request");
  } finally {
    await browser?.close();
    server?.kill();
  }
})().catch((e) => { console.error(e); process.exit(1); });
