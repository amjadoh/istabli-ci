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
        "حدّد أسعار الإيواء والتمشية الآلية (Walker) وغيرها من خدمات الخيل.");
      assert.equal(await tip.locator("bdi").innerText(), "Walker");
      // إسطبلي: وصف الخدمة صار داخل bdi أيضًا (نص يدخله المستخدم)، فنحصر الفحص في الكلمة اللاتينية داخل اسم الخدمة (الغلاف الخارجي صار bdi أيضًا).
      assert.equal(await page.locator('.svc-row b bdi[dir="ltr"]', { hasText: "Walker" }).count(), 1);
      assert.equal(await page.locator('[dir="rtl"]').first().getAttribute("dir"), "rtl");
      await page.getByText("حجز للملاك والزوار", { exact: true }).waitFor();
      await noOverflow(page, `catalogue ${width}`);
      await shot(page, `manager-catalogue-${width}`);
      if (width === 390) {
        await page.getByRole("button", { name: "+ إضافة خدمة" }).click();
        assert.equal(await page.getByLabel("اسم الخدمة").getAttribute("placeholder"), "مثلًا: الإيواء، التمشية الآلية (Walker)، المسبح، الحذوة");
        await page.getByRole("button", { name: "حجز للملاك والزوار" }).click();
        assert.equal(await page.getByLabel("اسم الخدمة").getAttribute("placeholder"), "مثلًا: زيارة الإسطبل، ركوب الخيل، حصص تدريبية");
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
    assert.equal(priceShown, `${afterVisitor.bookings[0].price} ر.س`, "مبلغ التأكيد يطابق الحجز المحفوظ");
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
    await slow.getByText("ملغي", { exact: true }).waitFor({ timeout: 5000 });
    assert.equal(await slow.getByText("تم الإلغاء", { exact: true }).count(), 0);
    await slow.close();

    // Owner: free booking with the owner's horse; no fee wording is shown.
    const owner = await open("owner");
    // إسطبلي: اسم قسم التنقل المعتمد.

    await owner.getByRole("navigation",{name:"التنقل الرئيسي"}).getByRole("button",{name:"الخدمات والحجوزات",exact:true}).click();
    await owner.getByText("مجانية", { exact: false }).first().waitFor();
    await owner.getByRole("button", { name: "احجز موعدًا" }).first().click();
    await owner.locator(".svc-days button:not([disabled])").last().click();
    await owner.locator(".svc-slots button:not([disabled])").first().click();
    // The QA service shows every fixture horse; the real portal lists only the owner's horses.
    await owner.getByLabel("الخيل").selectOption({ label: "نجمة" });
    await owner.getByText("حجز مجاني لملاك الخيول", { exact: true }).waitFor();
    await owner.getByLabel("اطّلعت على الشروط وأوافق عليها").check();
    await owner.getByRole("button", { name: /إرسال طلب الحجز/ }).click();
    await owner.locator(".svc-ok").waitFor();
    const afterOwner = await owner.evaluate(() => window.__stablesQA());
    assert.equal(afterOwner.bookings[0].who, "owner");
    assert.equal(afterOwner.bookings[0].price, 0);
    await shot(owner, "owner-booking-done");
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
      const blocked = promoted.locator(".svc-bad");
      await blocked.getByText("لا يمكنك حجز موعد جديد").waitFor();
      assert.match((await blocked.innerText()).replace(/\s+/g, " "), /بقيمة 150(\.00)? ر\.س من زياراتك السابقة، ويمكنك الحجز مباشرة بعد سدادها في الإسطبل\./);
      assert.equal(await promoted.getByRole("button", { name: "احجز موعدًا" }).count(), 0);
      await noOverflow(promoted, `promoted blocked ${width}`);
      await promoted.getByRole("group", { name: "أقسام الخدمات" }).getByRole("button", { name: "حجوزاتي" }).click();
      const visit = promoted.locator(".svc-bk", { hasText: "ركوب الخيل" });
      await visit.locator(".svc-nm small", { hasText: /· زيارة$/ }).waitFor();
      await visit.locator(".svc-pill", { hasText: "بانتظار التأكيد" }).waitFor();
      await noOverflow(promoted, `promoted bookings ${width}`);
      await shot(promoted, `promoted-owner-bookings-${width}`);
      if (width === 390) {
        await visit.getByRole("button", { name: "إلغاء", exact: true }).click();
        await visit.getByText("الإلغاء مجاني لأن الحجز لم يُؤكَّد بعد.").waitFor();
        await visit.getByRole("button", { name: "إلغاء الحجز", exact: true }).click();
        await visit.locator(".svc-pill", { hasText: "ملغي" }).waitFor();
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
    console.log("PASS services UI: catalogue text, RTL Walker, owner and visitor booking, horse services");
  } finally {
    await browser?.close();
    server?.kill();
  }
})().catch((e) => { console.error(e); process.exit(1); });
