// إسطبلي: يعتمد الكشف تسمية المتبقي على هذا الخيل.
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

// إسطبلي: يمسح كل نص ظاهر في الشاشة ويرفض نصًا لونه قريب من خلفيته (أقل من 3:1). الصور والتدرجات تُستثنى.
async function lowContrastTexts(page) {
  return page.evaluate(() => {
    const lum = c => { const m = c.match(/[\d.]+/g); if (!m || (m.length > 3 && +m[3] < 0.5)) return null;
      const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(+m[0]) + 0.7152 * f(+m[1]) + 0.0722 * f(+m[2]); };
    const bgOf = e => { for (; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== "none") return null;
      const l = lum(cs.backgroundColor); if (l != null) return l; } return null; };
    const out = [];
    for (const e of document.querySelectorAll(".app *")) {
      if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      if (!r.width || !r.height || cs.visibility === "hidden" || +cs.opacity === 0) continue;
      const fg = lum(cs.color), bg = bgOf(e); if (fg == null || bg == null) continue;
      const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
      if (ratio < 3) out.push(e.textContent.trim().slice(0, 30) + " " + ratio.toFixed(2));
    }
    // إسطبلي: الأيقونات المرسومة بلون النص تُفحص مثله، حتى لا تختفي أيقونة داكنة على زر داكن.
    for (const e of document.querySelectorAll(".app svg")) {
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      if (r.width < 12 || r.height < 12 || cs.visibility === "hidden" || +cs.opacity === 0 || e.closest("[aria-hidden='true'] svg, .logo, .brand, figure")) continue;
      if (![...e.querySelectorAll("*")].some(n => { const s = getComputedStyle(n); return s.stroke === cs.color || s.fill === cs.color; })) continue;
      const fg = lum(cs.color), bg = bgOf(e.parentElement); if (fg == null || bg == null) continue;
      const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
      if (ratio < 3) out.push("أيقونة " + (e.closest("button,a")?.getAttribute("aria-label") || e.parentElement.className || "svg") + " " + ratio.toFixed(2));
    }
    return out;
  });
}

module.exports = async function checkMobileDesign(browser, base) {
  for (const theme of ["dark", "light"]) {
    const page = await browser.newPage({locale:"ar-SA",  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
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
      await open("inventory-plan&reportStart");
      // إسطبلي: تظهر قيمة المخزون في الرئيسية وتظهر مقادير العلف ووحداته داخل المخزون.
      const navigation=page.getByRole("navigation",{name:"التنقل الرئيسي"});
      const manager=page.getByRole("region",{name:/* إسطبلي: اسم اللوحة بقرار أمجد ٢٩ نوفمبر */"مستحقات ملاك الخيل"});
      await manager.waitFor();
      assert.deepEqual(await manager.locator("dt").allTextContents(),["استحق","تم السداد","المتبقي على الملاك"]);
      assert.equal(await manager.locator(".hf-ring-text").count(),1);
      const movement=page.getByRole("region",{name:"الحركة المالية"});
      // إسطبلي: صارت مشتريات المخزون سطرًا مستقلًا قابلًا للفتح في الحركة المالية (الجولة ١٠ب)، والتغذية من الصرف المسجل.
      await movement.getByText(/^مشتريات المخزون هذا الشهر/).waitFor();
      await movement.getByText(/^التغذية والمستلزمات · /).waitFor();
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
      // إسطبلي: يتحرك اختيار الشهر خطوة واحدة ويقف عند الحد الأعلى.
      const prev = period.getByRole("button",{name:"الشهر السابق"}), next = period.getByRole("button",{name:"الشهر التالي"});
      assert.ok(await next.isDisabled());
      assert.match(await period.innerText(), /نوفمبر 2026/);
      await prev.click();
      assert.match(await period.innerText(), /أكتوبر 2026/);
      for(let step = 0; step < 12; step++) await prev.click();
      assert.match(await period.innerText(), /أكتوبر 2025/);
      // إسطبلي: يقبل شهر بداية الحسابات ولو بدأ منتصف الشهر ويتوقف عنده.
      assert.ok(await prev.isDisabled());
      for(let step = 0; step < 12; step++) await next.click();
      assert.match(await period.innerText(), /أكتوبر 2026/);
      await open("services&role=owner&ownerLedger");
      // إسطبلي: بطاقة مالك الخيل «المستحق حتى اليوم» (غير المسدَّد مما حلّ)، لا «استحق» لوحة مالك الإسطبل.
      const due=page.getByRole("region",{name:"المستحق حتى اليوم"});
      await due.waitFor();
      assert.equal(await page.locator(".period").count(),0);
      const homeSections=page.locator("main section.card");
      assert.equal(await homeSections.first().getAttribute("aria-label"),"المستحق حتى اليوم");
      // إسطبلي: صارت بطاقة «خيلي» (تم السداد هذا الشهر والإيواء المتوقع) ثانية في رئيسية المالك، ثم «خدمات اليوم» (الجولة ١٠ب).
      await homeSections.nth(1).getByRole("heading",{name:/^خيلي · /}).waitFor();
      await homeSections.nth(2).getByRole("heading",{name:"خدمات اليوم",exact:true}).waitFor();
      const action = due.getByRole("button",{name:"كشف الحساب والدفعات"});
      ratios.push(await checkContrast(action, ink));
      assert.equal(await action.evaluate(el => getComputedStyle(el).borderTopColor), rgbOf(accent));
      await due.getByText("تفصيل المبلغ").click();
      const paid = due.locator(".owner-breakdown").filter({hasText:"خيل مسدد"});
      // إسطبلي (الجولة ٢٥): الخيل الذي لا متبقي عليه يقول «لا متبقي»؛ «تم السداد» صار لما دفعه المالك فعلًا.
      await paid.getByText("لا متبقي",{exact:true}).waitFor();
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
      // إسطبلي (الجولة ٢٥): «طلب إيواء» اسم واحد لطلب المالك والزائر والإشعار (التدقيق، الصف ٦).
      await page.getByRole("button",{name:"طلب إيواء",exact:true}).waitFor();
      await page.getByRole("button",{name:"طلباتي",exact:true}).click();
      await page.getByRole("button",{name:"طلب إيواء خيل",exact:true}).waitFor();
      await navigation.getByRole("button",{name:"خيلي",exact:true}).click();
      await page.getByRole("button",{name:"كشف الحساب والدفعات",exact:true}).click();
      const ownCards = page.locator('[data-tour="collect-card"]');
      assert.equal(await ownCards.getByText("مالك تجريبي",{exact:true}).count(), 0);
      const paidCard = ownCards.filter({hasText:"خيل مسدد"});
      // إسطبلي (الجولة ٢٥): الخيل الذي لا متبقي عليه يقول «لا متبقي»؛ «تم السداد» صار لما دفعه المالك فعلًا.
      await paidCard.getByText("لا متبقي",{exact:true}).waitFor();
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
      // إسطبلي (الجولة ٢٥): القاموس يسمّي ما يُستحق عن الخيل «دخل الخيل»، والفرق «صافي الخيل».
      assert.deepEqual(await panel.locator(".hc-tile small").allTextContents(),["دخل الخيل","تكلفة رعايته","صافي الخيل"]);
      await panel.getByRole("button",{name:"عرض التفاصيل"}).click();
      assert.match(await panel.locator(".hc-details").innerText(),/المتبقي على هذا الخيل/);
      assert.doesNotMatch(await panel.locator(".hc-details").innerText(),/التكلفة الكلية|المجموع/);
      await page.getByRole("dialog").getByRole("button",{name:/^(إغلاق|رجوع)$/}).first().click();
      // إسطبلي: اسم قسم التنقل المعتمد.

      await nav.getByRole("button",{name:"الخدمات والحجوزات",exact:true}).click();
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
      // إسطبلي (الجولة ٢٥): توحيد المسميات: زر الرأس «تسجيل الدخول» (كان «دخول الأعضاء»)، وشريط التنقل للزائر فيه زر بالاسم نفسه، فيُحدَّد زر الرأس بصنفه.
      await page.locator(".header-login").click();
      const dialog = page.getByRole("dialog");
      ratios.push(await checkContrast(dialog.getByRole("heading"), ink));
      const primary = dialog.locator("button[type=submit]");
      ratios.push(await checkContrast(primary, ink));
      const border = await dialog.locator(".login-logo").evaluate(el => {
        const style = getComputedStyle(el);
        return [style.borderTopColor, style.borderTopStyle, style.borderTopWidth];
      });
      assert.deepEqual(border, ["rgb(" + accent.slice(1).match(/../g).map(d => parseInt(d, 16)).join(", ") + ")", "solid", "1px"]);
      // إسطبلي: كل الصفحات الرئيسية لكل حساب، وكشف حساب الخيل، بلا نص يختفي في خلفيته.
      for (const language of ["ar","en"]) {
      await page.evaluate(lang=>localStorage.setItem("stables.language",lang),language);
      // إسطبلي: روابط النصين من الشاشات الخمس في اللغتين والمظهرين.
      await page.setViewportSize({width:320,height:844});
      for (const entry of ["signin","register","about","delete-account","account"]) {
        await open(entry === "account" ? "services&role=owner" : "tour-guest");
        if (entry === "account") await page.locator('[data-tour-tab="more"]').click();
        else {
          await page.locator(".landing-head").waitFor();
          await page.evaluate(path => {history.pushState({}, "", path); dispatchEvent(new PopStateEvent("popstate"));}, entry === "about" ? "/about" : "/delete-account");
          if (entry === "signin" || entry === "register") {
            await page.locator('.card button.button.gold').click();
            if (entry === "register") await page.locator(".sign-in-panel .link-button").filter({hasText:language === "ar" ? "إنشاء" : /create/i}).click();
          }
        }
        const links = page.locator(["signin","register"].includes(entry) ? ".sign-in-panel .legal-links" : ".legal-links").first();
        await links.waitFor();
        assert.deepEqual(await links.locator("a").evaluateAll(as => as.map(a => a.pathname)), ["/privacy","/terms"]);
        await links.locator('a[href="/terms"]').click();
        for (const path of ["terms","privacy"]) {
          if (path === "privacy") await page.locator('.legal-page a[href="/privacy"]').click();
          await page.locator(".legal-page h1").waitFor();
          assert.equal(new URL(page.url()).pathname, "/" + path);
          assert.equal(await page.getByRole("dialog").count(), 0);
          assert.equal(await page.locator(".legal-page h2").count(), 12);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          assert.deepEqual(await lowContrastTexts(page), [], theme + "/" + language + "/" + path);
        }
      }
      // إسطبلي: بطاقة «يحتاج إجراء اليوم» بعداداتها الأربعة: بعد الجولة ٢٥ صار «خدمات تنتظر التأكيد / Services awaiting confirmation»
      // أطول، فكانت «confirmation» تخرج عن خانتها وتُرصّ العدادات ثلاثة وواحدًا. نقيس بالخط الحقيقي: لا نص يتجاوز خانته، وصفّان متساويان.
      await open("services&role=admin");
      await page.locator('[data-tour-tab="dashboard"]').click();
      await page.locator(".action-chips").first().waitFor();
      for (const width of [320,360,390,430]) {
        await page.setViewportSize({width,height:844});
        const chips = await page.locator(".action-chips").first().evaluate(el => {
          const list = [...el.children], rows = new Set(list.map(b => Math.round(b.getBoundingClientRect().top)));
          return { count: list.length, rows: rows.size, over: list.filter(b => b.scrollWidth > b.clientWidth + 1 || [...b.querySelectorAll("*")].some(c => c.getBoundingClientRect().right > b.getBoundingClientRect().right + 1 || c.getBoundingClientRect().left < b.getBoundingClientRect().left - 1)).map(b => b.innerText.replace(/\n/g, " ")) };
        });
        assert.deepEqual(chips, { count: 4, rows: 2, over: [] }, `${theme} ${language} «يحتاج إجراء اليوم» عند ${width}`);
      }
      // إسطبلي (الجولة ٢٥): أسماء الملاك المتأخرين في خانة «متأخر» كانت بحجم خط الصفحة فتنكسر كلمة كلمة وتطول الخانة أضعاف جاراتها.
      // صاروا قائمة بعرض البطاقة تحت الخانات: كل مالك ومبلغه في سطر واحد بخط صغير، والخانات الثلاث بارتفاع واحد.
      for (const width of [320,360,390,430]) {
        await page.setViewportSize({width,height:844});
        const late = await page.locator(".hf-tiles").first().evaluate(el => ({
          tiles: new Set([...el.querySelectorAll(":scope > div")].map(d => Math.round(d.getBoundingClientRect().height))).size,
          inTiles: el.querySelectorAll(":scope > div span, :scope > div li").length,
          rows: [...el.querySelectorAll(".hf-late li")].map(li => {
            const ys = [...li.children].map(c => { const r = c.getBoundingClientRect(); return [r.top, r.height]; });
            const lh = parseFloat(getComputedStyle(li).lineHeight) || parseFloat(getComputedStyle(li).fontSize) * 1.6;
            return { small: parseFloat(getComputedStyle(li).fontSize) <= 12, oneLine: ys.length === 2 && ys.every(([, h]) => h < lh * 1.5) && Math.abs(ys[0][0] - ys[1][0]) < 4 };
          }),
        }));
        assert.ok(late.rows.length > 0, `${theme} ${language} لا ملاك متأخرين في البيانات المصطنعة`);
        assert.deepEqual({ tiles: late.tiles, inTiles: late.inTiles }, { tiles: 1, inTiles: 0 }, `${theme} ${language} خانات المستحقات عند ${width}`);
        for (const row of late.rows) assert.deepEqual(row, { small: true, oneLine: true }, `${theme} ${language} قائمة المتأخرين عند ${width}`);
      }
      // إسطبلي: أزرار مالك الخيل في «خيلي» كانت تكسر الكلمة الإنجليزية داخلها (Reques·t boardi·ng). لا كلمة تنقسم على سطرين.
      await open("services&role=owner");
      await page.locator('[data-tour-tab="horses"]').click();
      await page.locator(".owner-actions").first().waitFor();
      for (const width of [320,360,390,430]) {
        await page.setViewportSize({width,height:844});
        const split = await page.locator(".owner-actions").first().evaluate(el => {
          const out = [];
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          for (let node; (node = walker.nextNode());) for (const m of node.data.matchAll(/\S+/g)) {
            const range = document.createRange(); range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
            if (new Set([...range.getClientRects()].map(r => Math.round(r.top))).size > 1) out.push(m[0]);
          }
          return out;
        });
        assert.deepEqual(split, [], `${theme} ${language} أزرار «خيلي» لمالك الخيل عند ${width}: كلمة مقسومة`);
      }
      await page.setViewportSize({width:320,height:844});
      for (const role of ["admin", "admin&secondary=1", "employee", "owner", "viewer", "visitor"]) {
        await open("services&role=" + role);
        for (const tab of await page.locator("[data-tour-tab]").evaluateAll(es => es.map(e => e.dataset.tourTab))) {
          await page.locator(`[data-tour-tab="${tab}"]`).click();
          await page.waitForTimeout(300);
          assert.equal(await page.locator("html").getAttribute("dir"), language==="ar"?"rtl":"ltr");
          for (const width of [320,390,430]) {
            await page.setViewportSize({width,height:844});
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), language+" "+role+"/"+tab+" "+width);
            // إسطبلي: المحتوى يتمرر داخل main، فنفحص عرضه هو أيضًا حتى لا يختبئ تمرير أفقي داخله.
            assert.ok(await page.evaluate(()=>{const m=document.querySelector(".app>main");return !m||m.scrollWidth<=m.clientWidth+1;}), language+" "+role+"/"+tab+" "+width+" داخل الصفحة");
            // إسطبلي (الجولة ٢٥): قيم الأعمدة المتجاورة في جداول المالية والمخزون كانت تلتصق («1.5 bale55 bale»). بين كل قيمتين متجاورتين ٦ بكسل على الأقل.
            const stuck=await page.evaluate(()=>{
              const out=[];
              const box=cell=>{const r=document.createRange();r.selectNodeContents(cell);const rs=[...r.getClientRects()].filter(x=>x.width>0);return rs.length?{l:Math.min(...rs.map(x=>x.left)),r:Math.max(...rs.map(x=>x.right))}:null;};
              for(const row of document.querySelectorAll(".hf-table tr")){
                const cells=[...row.children].map(c=>[c,box(c)]).filter(([,b])=>b);
                for(let i=1;i<cells.length;i++){const a=cells[i-1][1],b=cells[i][1];const gap=Math.max(b.l-a.r,a.l-b.r);if(gap<6)out.push(cells[i-1][0].innerText+" | "+cells[i][0].innerText);}
                // والكمية مع وحدتها في خانة واحدة لا تنقسم على سطرين («200 / kg»).
                for(const [c] of cells.slice(1)){const r=document.createRange();r.selectNodeContents(c);if(/^\D?[\d.,]+\D?\s+\S+\D?$/u.test(c.innerText.trim())&&(()=>{const ys=[...r.getClientRects()].filter(x=>x.width>0).map(x=>x.top+x.height/2);return Math.max(...ys)-Math.min(...ys)>8;})())out.push("سطران: "+c.innerText);}
              }
              return out;
            });
            assert.deepEqual(stuck,[],language+" "+role+"/"+tab+" "+width+": قيم جدول متلاصقة");
          }
          if(language==="en"){
            const leaks=await page.evaluate(async()=>{
              const data=(await import("/tests/ui/app-service.ts")).languageFixture();
              const allowed=new Set();
              function visit(value){
                if(!value||typeof value!=="object")return;
                for(const [key,v] of Object.entries(value)){
                  if(typeof v==="string" && /^(name|displayName|stableName|horseName|ownerName|description|notes?|unit|feedingUnit|text|city|serviceName|district|visitorName)$/.test(key) && v)allowed.add(v);
                  // إسطبلي: الأوسمة نصوص يكتبها مشرف المنصة للإسطبل، وهي بيانات لا نص واجهة.
                  else if(key==="badges" && Array.isArray(v))v.forEach(x=>typeof x==="string"&&allowed.add(x));
                  else visit(v);
                }
              }
              visit(data);
              // إسطبلي: الدليل يعرض إسطبلات مصطنعة من ملف آخر، وأسماؤها ومدنها مما يدخله أصحابها.
              visit((await import("/tests/ui/layer-service.ts")).directoryFixture());
              // إسطبلي: زر الحساب يعرض أول كلمة من اسم المستخدم وأول حرف منه، وهما مما أدخله المستخدم لا من نص الواجهة.
              for(const name of [...allowed]){const first=name.trim().split(/\s+/)[0];if(first)allowed.add(first);}
              // إسطبلي: شعار الإسطبل البديل حرف من اسمه بعد «إسطبل/مربط» و«ال»، فنقبل أول حرف من كل كلمة في الأسماء.
              const initials=new Set([...allowed].flatMap(name=>name.trim().split(/\s+/).flatMap(w=>[w[0],w.replace(/^ال/,"")[0]])));
              let text=document.body.innerText;
              for(const name of [...allowed].sort((a,b)=>b.length-a.length))text=text.split(name).join("");
              return text.split("\n").filter(line=>/\p{Script=Arabic}/u.test(line) && line.trim()!=="العربية" && !(line.trim().length===1 && initials.has(line.trim())));
            });
            assert.deepEqual(leaks,[],role+"/"+tab);
          }
          assert.deepEqual(await lowContrastTexts(page), [], `${theme} ${role}/${tab}: نص بلون قريب من خلفيته`);
        }
      }
      // إسطبلي: شبكة أيام الحجز بسبعة أعمدة كانت تخرج عن الشاشة بالإنجليزية (أسماء الأيام كاملة). نفحصها باللغتين على المقاسات الثلاثة.
      await open("services&role=visitor");
      await page.locator('[data-tour-tab="services"]').click();
      await page.getByRole("button", { name: language === "ar" ? "احجز موعدًا" : "Book a visit" }).first().click();
      await page.locator(".svc-days").first().waitFor();
      // إسطبلي: ٣٦٠ مضاف: «خميس» بالخط الحقيقي تساوي خانتها عندها بلا قاعدة الشاشات الضيقة.
      for (const width of [320,360,390,430]) {
        await page.setViewportSize({width,height:844});
        const grid = await page.locator(".svc-days").first().evaluate(el => {
          const main = document.querySelector(".app>main"), box = el.getBoundingClientRect();
          return { inside: box.left >= -1 && box.right <= innerWidth + 1, cells: [...el.children].every(c => c.scrollWidth <= c.clientWidth + 1), main: !main || main.scrollWidth <= main.clientWidth + 1 };
        });
        assert.deepEqual(grid, { inside: true, cells: true, main: true }, `${language} شبكة أيام الحجز عند ${width}`);
      }
      // إسطبلي (الجولة ٢٥): بيانات صور التعليمات أسماؤها أطول («Concentrate feed»)، فانقسمت «200 kg» في جدول التغذية عند ٣٩٠.
      await open("services&audit=1&helpShots=1&role=admin");
      await page.locator('[data-tour-tab="inventory"]').click();
      await page.locator(".hf-table").first().waitFor();
      for (const width of [320,360,390,430]) {
        await page.setViewportSize({width,height:844});
        const split = await page.locator(".hf-table").first().evaluate(t => [...t.querySelectorAll("td:not(:first-child)")].filter(c => {
          const r = document.createRange(); r.selectNodeContents(c);
          const ys = [...r.getClientRects()].filter(x => x.width > 0).map(x => x.top + x.height / 2);
          return ys.length && Math.max(...ys) - Math.min(...ys) > 8;
        }).map(c => c.innerText));
        assert.deepEqual(split, [], `${language} جدول التغذية عند ${width}: كمية ووحدتها على سطرين`);
      }
      // إسطبلي (الجولة ٢٦): سؤال بداية احتساب رسوم الإيواء في نموذج إضافة الخيل. كان إطار السؤال يبدأ من منتصف العنوان،
      // فيمر خطه خلف شرح ⓘ المفتوح. يُفحص عند ٣٢٠ و٣٩٠: الإطار فوق السؤال، والشرح وسطر النتيجة والتنبيه داخله وداخل الشاشة، بلا قص.
      await open("services&role=admin");
      await page.locator('[data-tour-tab="horses"]').click();
      await page.locator(".round-add").first().click();
      const horseDialog = page.locator("dialog[open]");
      await horseDialog.getByLabel(language === "ar" ? "رسوم الإيواء (ر.س)" : "Boarding fees (SAR)").first().fill("1000");
      await horseDialog.getByLabel(language === "ar" ? "تاريخ دخول الخيل إلى الإسطبل" : "Date the horse arrived at the stable").first().fill("2026-06-15");
      await horseDialog.locator("fieldset.billing-start .info-tip").click();
      await horseDialog.locator(".billing-warning").waitFor();
      for (const width of [320,390]) {
        await page.setViewportSize({width,height:844});
        const billing = await horseDialog.locator("fieldset.billing-start").evaluate(fs => {
          const box = fs.getBoundingClientRect(), node = fs.querySelector("legend"), legend = node.getBoundingClientRect();
          // حسب مواصفة HTML: العنوان غير العائم (legend) يُرسم الإطار عند منتصفه، فخط الإطار يبدأ هناك لا عند أعلى الصندوق.
          const style = getComputedStyle(node), rendered = style.float === "none" && !["absolute","fixed"].includes(style.position);
          const frameTop = rendered ? legend.top + legend.height / 2 : box.top;
          const parts = [...fs.querySelectorAll(".info-tip-text, .billing-result, .billing-warning, label")].map(el => el.getBoundingClientRect());
          const words = [...fs.querySelectorAll("legend, .info-tip-text")].map(el => el.getBoundingClientRect());
          return {
            frameAboveQuestion: words.every(r => r.top >= frameTop - 1),
            partsInside: parts.every(r => r.top >= box.top - 1 && r.left >= box.left - 1 && r.right <= box.right + 1),
            onScreen: box.left >= -1 && box.right <= innerWidth + 1,
            clipped: [...fs.querySelectorAll("p, legend, label")].filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent),
          };
        });
        assert.deepEqual(billing, { frameAboveQuestion: true, partsInside: true, onScreen: true, clipped: [] }, `${theme} ${language} سؤال بداية الاحتساب عند ${width}`);
      }
      assert.deepEqual(await lowContrastTexts(page), [], `${theme} ${language}: نموذج إضافة الخيل بنص بلون قريب من خلفيته`);
      await page.setViewportSize({width:390,height:844});
      }
      await page.evaluate(()=>localStorage.setItem("stables.language","ar"));
      await open("services&role=admin");
      await page.locator('[data-tour-tab="expenses"]').click();
      for (const step of ["الدفعات المستلمة", "الاستحقاقات", "كشف الحساب"]) await page.getByRole("button", { name: step, exact: true }).first().click();
      await page.locator(".account-balance").waitFor();
      assert.deepEqual(await lowContrastTexts(page), [], `${theme}: كشف حساب الخيل بنص بلون قريب من خلفيته`);
      console.log(`PASS ${theme}: task titles 320–430px, minimum text contrast ${Math.min(...ratios).toFixed(2)}:1`);
    } finally {
      await page.close();
    }
  }
};
// إسطبلي: فحص نسخة المتصفح العريضة (scripts/wide-web-check.cjs) يستعمل ماسح التباين نفسه.
module.exports.lowContrastTexts = lowContrastTexts;
