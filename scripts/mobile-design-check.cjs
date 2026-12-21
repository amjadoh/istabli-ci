// إسطبلي (الجولة ٩): نوافذ التطبيق تُغلق بزر «→ رجوع» بدل «إغلاق» (قرار النموذج المعتمد)، والنوافذ الأخرى ما زالت بـ«إغلاق»؛ الفحص يقبل الاسمين ويضغط الزر نفسه.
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
  await titles.filter({ hasText: "متأخر · ريح الشمال" }).getByText("عاجل").waitFor();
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
        if (!location.search.includes("showRelease")) localStorage.setItem("stables.release.read." + version, "yes");
        else localStorage.removeItem("stables.release.read." + version);
        for (const who of ["guest", "qa"]) localStorage.setItem("stables.tour." + who, "9999");
      }, { theme, version: require("../package.json").version });
      await page.clock.setFixedTime(new Date("2026-11-27T12:00:00Z"));
      const open = scenario => page.goto(base + "/tests/ui/app.html?scenario=" + scenario);
      const { accent, ink } = colors[theme];
      await open("follow-up&taskWidth=1");
      // إسطبلي: تتوسع المهام المرتبة من بطاقة إجراءات اليوم.
      await page.getByText("تفاصيل مهام اليوم",{exact:true}).click();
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
      // إسطبلي: مستحق المالك وتفصيله يظهران قبل البطاقات، والمتأخر بلون الحالة.
      await open("inventory-plan");
      // إسطبلي: تظهر قيمة المخزون في الرئيسية وتظهر مقادير العلف ووحداته داخل المخزون.
      const navigation=page.getByRole("navigation",{name:"التنقل الرئيسي"});
      const manager=page.getByRole("region",{name:"تحصيل مستحقات الملاك"});
      await manager.waitFor();
      assert.deepEqual(await manager.locator("dt").allTextContents(),["استحق","سُدد","الباقي على الملاك"]);
      assert.equal(await manager.locator(".hf-ring-text").count(),1);
      const movement=page.getByRole("region",{name:"الحركة المالية"});
      await movement.getByText(/يُحتسب المخزون عند صرفه.*مشتريات الشهر المسجلة والمخططة/).waitFor();
      await navigation.getByRole("button",{name:"المخزون",exact:true}).click();
      const inventory=page.locator(".hf-table");
      for(const [name,unit] of [["الرودس","ربطة"],["المركزات","كجم"],["صنف إضافي","كجم"]]){
        const row=inventory.getByRole("row").filter({has:page.getByRole("button",{name,exact:true})});
        for(const cell of [1,2])assert.ok((await row.getByRole("cell").nth(cell).innerText()).endsWith(" "+unit));
        await row.getByRole("button",{name,exact:true}).click();
        const item=page.getByRole("dialog",{name,exact:true});
        await item.locator(".inventory-breakdown summary").click();
        assert.ok((await item.getByText("احتياج الشهر المجدول",{exact:true}).locator("..").innerText()).endsWith(" "+unit));
        await item.getByRole("button",{name:"رجوع",exact:true}).click();
      }
      // إسطبلي: التقارير في المالية، وآخر شهر مسموح هو الشهر الجاري.
      await navigation.getByRole("button",{name:"المالية",exact:true}).click();
      await page.getByRole("button",{name:"التقارير",exact:true}).click();
      const period=page.getByLabel("شهر التقرير",{exact:true});
      assert.equal(await period.locator("option:checked").innerText(),"نوفمبر 2026");
      await period.selectOption("2026-10");
      assert.equal(await period.locator("option:checked").innerText(),"أكتوبر 2026");
      assert.equal(await period.locator("option").filter({hasText:"السنة التالية"}).count(),0);
      await period.selectOption(await period.locator("option").filter({hasText:"السنة السابقة"}).getAttribute("value"));
      assert.equal(await period.locator("option:checked").innerText(),"أكتوبر 2025");
      await period.selectOption(await period.locator("option").filter({hasText:"السنة التالية"}).getAttribute("value"));
      assert.equal(await period.locator("option:checked").innerText(),"أكتوبر 2026");
      await open("services&role=owner&ownerLedger");
      const due=page.getByRole("region",{name:"المستحق حتى اليوم"});
      await due.waitFor();
      assert.equal(await page.locator(".period").count(),0);
      const homeSections=page.locator("main section.card");
      assert.equal(await homeSections.first().getAttribute("aria-label"),"المستحق حتى اليوم");
      await homeSections.nth(1).getByRole("heading",{name:"خدمات اليوم",exact:true}).waitFor();
      const action = due.getByRole("button",{name:"كشف الحساب والدفعات"});
      ratios.push(await checkContrast(action, ink));
      assert.equal(await action.evaluate(el => getComputedStyle(el).borderTopColor), rgbOf(accent));
      await due.getByText("تفصيل المبلغ").click();
      const paid = due.locator(".owner-breakdown").filter({hasText:"خيل مسدد"});
      await paid.getByText("سُدد",{exact:true}).waitFor();
      assert.match(await paid.innerText(), /القادم/);
      assert.doesNotMatch(await paid.innerText(), /متأخر/);
      const breakdown = due.locator(".owner-breakdown").filter({hasText:"نجمة"});
      const amounts = await breakdown.locator(".amount-components li").evaluateAll(rows => rows.map(row => {
        const [name, value] = Array.from(row.children, el => el.getBoundingClientRect());
        return {text:row.firstElementChild.textContent, right:name.left >= value.right, left:value.left, top:value.top};
      }));
      assert.equal(amounts[0].text, "إيواء");
      assert.deepEqual(amounts.slice(-2).map(row => row.text), ["زيارة بيطرية","رسوم عدم حضور"]);
      assert.ok(amounts.every((row,i) => row.right && row.left === amounts[0].left && (!i || row.top > amounts[i-1].top)));
      assert.match(await due.locator("summary").innerText(), /أقربه في/);
      await due.locator(".owner-breakdown").filter({hasText:"نجمة"}).waitFor();
      assert.equal(await due.locator("summary .owner-dates .value-negative").evaluate(el => getComputedStyle(el).color), rgbOf(colors[theme].danger));
      await page.setViewportSize({width:320,height:700});
      assert.ok(await due.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await due.getByText("تفصيل المبلغ").click();
      assert.equal(await due.locator("details").getAttribute("open"),null);
      await page.setViewportSize({width:390,height:844});
      // إسطبلي: خيارا الملف داخل الكشف ويخرجان ملفًا فعليًا من النوع المختار.
      await due.getByRole("button",{name:"كشف الحساب والدفعات"}).click();
      const statement = page.getByRole("dialog",{name:"كشف حساب الخيل"});
      await statement.getByRole("button",{name:"تصدير هذا الخيل"}).waitFor();
      assert.equal(await statement.getByRole("button",{name:"تسجيل دفعة"}).count(),0);
      if (theme === "light") {
        const [excel] = await Promise.all([page.waitForEvent("download"),statement.getByRole("button",{name:"تصدير هذا الخيل"}).click()]);
        const book = new (require("exceljs").Workbook)();
        await book.xlsx.readFile(await excel.path());
        assert.deepEqual([...new Set(book.worksheets[0].getColumn(1).values.slice(2))],["نجمة"]);
        await statement.getByLabel("صيغة التصدير").selectOption("PDF");
        const [pdf] = await Promise.all([page.waitForEvent("download"),statement.getByRole("button",{name:"تصدير جميع خيلي"}).click()]);
        assert.equal(require("node:fs").readFileSync(await pdf.path()).subarray(0,5).toString(),"%PDF-");
      }
      await statement.getByRole("button",{name:/^(إغلاق|رجوع)$/}).click();
      // إسطبلي: سجل الدفعات والطلبات وكشوف الخيل في «خيلي».
      await navigation.getByRole("button",{name:"خيلي",exact:true}).click();
      assert.equal((await page.locator(".section-heading .eyebrow").innerText()).replace(/[\u2066-\u2069]/g,""),"خيلك المسجلة 2 · طلباتك 0");
      await page.getByRole("heading",{name:"دفعاتي",exact:true}).waitFor();
      await page.getByRole("button",{name:"＋ تسجيل خيل",exact:true}).waitFor();
      await page.getByRole("button",{name:"طلباتي",exact:true}).click();
      await page.getByRole("button",{name:"طلب تسجيل خيل",exact:true}).waitFor();
      await navigation.getByRole("button",{name:"خيلي",exact:true}).click();
      await page.getByRole("button",{name:"كشف الحساب والدفعات",exact:true}).click();
      const ownCards = page.locator('[data-tour="collect-card"]');
      assert.equal(await ownCards.getByText("مالك تجريبي",{exact:true}).count(), 0);
      const paidCard = ownCards.filter({hasText:"خيل مسدد"});
      await paidCard.getByText("سُدد",{exact:true}).waitFor();
      assert.doesNotMatch(await paidCard.innerText(), /متأخر/);
      assert.deepEqual(await ownCards.filter({hasText:"نجمة"}).locator(".amount-components li > :first-child").allTextContents(), amounts.map(row => row.text));
      await open("services&role=admin&showRelease");
      const notes = page.getByRole("dialog",{name:/^ما الجديد/});
      assert.match(await notes.innerText(), /فضي/);
      assert.doesNotMatch(await notes.innerText(), /ذهبي/);
      assert.deepEqual(await notes.getByLabel(/^(إغلاق|رجوع)$/).evaluate(el => {
        const style = getComputedStyle(el); return [style.borderTopColor, style.outlineColor];
      }), [rgbOf(accent), rgbOf(accent)]);
      await notes.getByLabel(/^(إغلاق|رجوع)$/).click();
      const nav = page.getByRole("navigation",{name:"التنقل الرئيسي"});
      await page.getByRole("region",{name:"يحتاج إجراء اليوم"}).getByRole("button",{name:/ملاك متأخرون/}).click();
      const collection = page.locator('[data-tour="collect-card"]').filter({hasText:"خيل تجريبي"});
      const numeric = text => text.replace(/[\u2066-\u2069]/g,"");
      assert.match(numeric(await collection.innerText()),/متأخر 1,400.00 ر.س/);
      // إسطبلي: القادم في البطاقة يوضح المبلغ وموعده، واسم المالك يبقى ظاهرًا للإدارة.
      assert.match(numeric(await collection.innerText()),/القادم 700\.00 ر\.س في 30\/11\/2026/);
      await collection.getByText("مالك تجريبي",{exact:true}).waitFor();
      await nav.getByRole("button",{name:"الخيل",exact:true}).click();
      await page.locator(".horse-card").filter({hasText:"خيل تجريبي"}).click();
      const panel = page.locator(".horse-finance");
      assert.deepEqual(await panel.locator(".hc-tile small").allTextContents(),["المستحق عن الخيل","تكلفة رعايته","النتيجة"]);
      await panel.getByRole("button",{name:"عرض التفاصيل"}).click();
      assert.match(await panel.locator(".hc-details").innerText(),/باقي حساب هذا الخيل/);
      assert.doesNotMatch(await panel.locator(".hc-details").innerText(),/التكلفة الكلية|المجموع/);
      await page.getByRole("dialog").getByRole("button",{name:/^(إغلاق|رجوع)$/}).first().click();
      await nav.getByRole("button",{name:"الخدمات",exact:true}).click();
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
