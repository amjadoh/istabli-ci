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
    // إسطبلي (T-155): رأس الصفحة والنافذة قهوة مرسومة بتدرّج، فيُقرأ لونه المصمت من التدرّج نفسه.
    const solid = (e) => (getComputedStyle(e).backgroundImage.match(/rgb\([^)]*\)/g) || []).pop();
    while (parent && !solid(parent) && getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)") parent = parent.parentElement;
    if (getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)") return { color: style.color, backgroundColor: solid(parent) };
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

// إسطبلي (الجولة ٣٠، طلب أمجد ٣ ديسمبر «مو المفروض تكون هالشعار في اليمين دائمًا فوق… عشان يرجعني للصفحة الرئيسة؟»
// و«لما يسجل تسجيل دخول ويكون حط لنفسه شعار خلي اسمه وشعاره يطلعون في صفحته»): الشعار المعتمد الكامل أول عنصر في الرأس
// (يمين في العربية، يسار في الإنجليزية) ورابط إلى الصفحة الرئيسية.
// على عروض الجوال ٣٢٠ و٣٦٠ و٣٩٠ و٤١٢: لا تمرير أفقي ولا شيء مقصوص، والشعاران كاملان.
// إسطبلي (D-135، أمجد ٢٤ ديسمبر «مايكون شعاره طالع جنب شعار اسطبلي»): شعار إسطبلي وحده في بداية الرأس، وشعار الإسطبل عند الحافة الأخرى داخل مربع، واسمه بجانبه.
const HEADER_WIDTHS = [320, 360, 390, 412];
async function checkHeaderLayout(page, label, signedIn, uploaded = false) {
  for (const width of HEADER_WIDTHS) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator(".app > header .brand-home img").evaluate(img => img.decode().catch(() => {}));
    const r = await page.evaluate(() => {
      const header = document.querySelector(".app > header"), brand = header.firstElementChild, home = brand?.firstElementChild;
      const logo = home?.querySelector("img"), rtl = getComputedStyle(header).direction === "rtl";
      const bar = header.getBoundingClientRect(), mark = logo.getBoundingClientRect();
      const inside = el => { const b = el.getBoundingClientRect(); return b.width > 0 && b.left >= -0.5 && b.right <= innerWidth + 0.5 && b.top >= bar.top - 0.5 && b.bottom <= bar.bottom + 0.5; };
      const actions = [...header.children].slice(1).filter(el => el.getClientRects().length && getComputedStyle(el).position !== "absolute");
      const button = header.querySelector(".account-menu-toggle"), square = button?.querySelector(".stable-avatar"), own = square?.querySelector("img"), name = button?.querySelector(".stable-name"), bell = header.querySelector(".icon-button");
      const box = el => el.getBoundingClientRect(), ratio = logo.naturalWidth / logo.naturalHeight;
      return {
        first: brand.classList.contains("brand") && brand.children.length === 1 && !!home?.matches("a.brand-home[href='/']") && logo.dataset.brand === "site-logo",
        complete: logo.complete && logo.naturalWidth > 0 && getComputedStyle(logo).objectFit === "contain" && Math.abs(mark.width / mark.height - ratio) <= 0.03 && mark.height >= 50 && inside(logo),
        start: actions.every(el => rtl ? box(el).right <= mark.left + 0.5 : box(el).left >= mark.right - 0.5),
        noScroll: document.documentElement.scrollWidth <= innerWidth + 1 && header.scrollWidth <= header.clientWidth + 1,
        actions: actions.every(inside) && actions.every(el => [...el.querySelectorAll("*")].filter(node => node.getClientRects().length && box(node).width).every(inside)),
        stable: button ? {
          uploaded: !!own && own.complete && own.naturalWidth > 0,
          square: Math.round(box(square).width) === 44 && Math.round(box(square).height) === 44 && parseFloat(getComputedStyle(square).borderTopWidth) >= 1,
          // المربع عند الحافة الأخرى: بينه وبين شعار إسطبلي مسافة لا تقل عن عرض الشعارين.
          apart: (rtl ? mark.left - box(square).right : box(square).left - mark.right) >= mark.width + 44 && (rtl ? box(square).left <= 24 : box(square).right >= innerWidth - 24),
          lines: Math.round(box(name).height / parseFloat(getComputedStyle(name).lineHeight)),
          // الاسم بين الجرس والمربع، لا يدخل تحت أحدهما.
          order: rtl ? box(name).right <= box(bell).left + 0.5 && box(name).left >= box(square).right - 0.5 : box(name).left >= box(bell).right - 0.5 && box(name).right <= box(square).left + 0.5,
          touch: box(button).height >= 44,
        } : null,
      };
    });
    const where = `${label} ${width}: ${JSON.stringify(r)}`;
    assert.ok(r.first && r.complete && r.start && r.noScroll && r.actions, `الشعار وحده أول الرأس وكامل ولا شيء مقصوص — ${where}`);
    if (!signedIn) { assert.equal(r.stable, null, `الزائر يرى الشعار وحده — ${where}`); continue; }
    assert.ok(r.stable.lines <= 2, `اسم الإسطبل في سطرين على الأكثر — ${where}`);
    assert.deepEqual({ ...r.stable, lines: 0 }, { uploaded, square: true, apart: true, lines: 0, order: true, touch: true }, `الإسطبل واسمه في الطرف الثاني — ${where}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
}
async function checkHeaderLink(page, label, name) {
  const link = page.locator(".app > header > .brand > a.brand-home");
  assert.equal(await page.locator(".app > header").getByRole("link", { name, exact: true }).count(), 1, `${label}: اسم رابط الشعار «${name}»`);
  // حلقة التركيز ظاهرة عند الوصول بلوحة المفاتيح.
  await page.keyboard.press("Shift");
  await link.focus();
  const ring = await link.evaluate(el => [el.matches(":focus-visible"), getComputedStyle(el).outlineStyle, parseFloat(getComputedStyle(el).outlineWidth)]);
  assert.ok(ring[0] && ring[1] !== "none" && ring[2] >= 2, `${label}: حلقة التركيز على الشعار ${JSON.stringify(ring)}`);
  await link.blur();
  return link;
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

// إسطبلي (الجولة ٣٣، أمر أمجد ٥ ديسمبر): أزرار بطاقات الإسطبلات عند مشرف المنصة على سامسونج انكسرت داخل الكلمة («الصفحـ/ـة»،
// «الشارا/ت»، «الإسطـ/ـبل») بسبب overflow-wrap: anywhere على أبناء .actions. هذا الماسح يرفض أي كلمة في تسمية زر أو رابط بشكل زر
// أو شريحة أو شارة (pill) أو تبويب تنقسم على سطرين: لكل كلمة (النص مقسومًا على المسافات) نطاق DOM، وإن وقعت مستطيلاته على سطرين
// (فرق الأعلى أكبر من نصف ارتفاع السطر) فالكلمة مكسورة. يجوز للتسمية أن تلتف بين الكلمات. لا استثناء لنص يُدخله المستخدم: الأسماء
// داخل الأزرار في البيانات المصطنعة كلمات قصيرة، وكلمة أطول من الصف كله وحدها تنكسر (overflow-wrap: break-word في .actions).
const WORD_WIDTHS = [320, 360, 390];
async function brokenWords(page) {
  return page.evaluate(() => {
    const out = [], seen = new Set();
    for (const el of document.querySelectorAll("button, a.button, .button, .action-link, [role=tab], .tab, .chip, .pill, [class*=chip] > *")) {
      if (!el.getClientRects().length || getComputedStyle(el).visibility === "hidden") continue;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node; (node = walker.nextNode());) {
        if (seen.has(node)) continue;
        seen.add(node);
        const whole = document.createRange(); whole.selectNodeContents(node);
        if ([...whole.getClientRects()].filter(r => r.width > 0.5).length < 2) continue;
        const style = getComputedStyle(node.parentElement);
        const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
        for (const m of node.data.matchAll(/[^\s⁦-⁩‎‏]+/g)) {
          const range = document.createRange(); range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
          const tops = [...range.getClientRects()].filter(r => r.width > 0.5).map(r => r.top);
          if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > line / 2) out.push(`${m[0]} ← ${el.textContent.trim().replace(/\s+/g, " ").slice(0, 50)}`);
        }
      }
    }
    return out;
  });
}
async function checkWords(page, label) {
  for (const width of WORD_WIDTHS) {
    await page.setViewportSize({ width, height: 844 });
    assert.deepEqual(await brokenWords(page), [], `${label} عند ${width}: كلمة منكسرة داخل زر أو شريحة`);
  }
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
      // إسطبلي (الجولة ٢٨): الحد الواضح للعناصر التفاعلية بلون edge، والإطار الخفيف حول الشعار featureEdge، ونص الزر الأساسي accentInk.
      // كانت هذه كلها لون accent في الهوية الفضية لأن accent كان هو الحد نفسه.
      const { edge, featureEdge, accentInk } = colors[theme];
      const cssColor = value => value.startsWith("#") ? rgbOf(value) : value.replace(/\s/g, "").replace(/,\./g, ",0.").replace(/,/g, ", ");
      await open("follow-up&taskWidth=1");
      // إسطبلي: تتوسع المهام المرتبة من بطاقة إجراءات اليوم.
      await page.getByText("تفاصيل مهام اليوم",{exact:true}).click();
      await page.locator(".task-list button").first().waitFor();
      await checkTaskWidths(page);
      const ratios = [];
      ratios.push(await checkContrast(page.locator(".section-heading h1"), "#F4ECE3"));
      ratios.push(await checkContrast(page.locator(".bottom-nav button.active"), "#D2A55A"));
      // إسطبلي (T-141، سرج): التبويب المختار نحاسي وبخط أثقل بلا حد حوله.
      assert.equal(await page.locator(".bottom-nav button.active span").first().evaluate(el => getComputedStyle(el).fontWeight), "600");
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
      // إسطبلي (D-025): بطاقة مالك الخيل «المتبقي حتى نهاية الشهر» (المتأخر ومستحق الشهر)، لا «استحق» لوحة مالك الإسطبل.
      const due=page.getByRole("region",{name:"المتبقي حتى نهاية الشهر"});
      await due.waitFor();
      assert.equal(await page.locator(".period").count(),0);
      const homeSections=page.locator("main section.card");
      assert.equal(await homeSections.first().getAttribute("aria-label"),"المتبقي حتى نهاية الشهر");
      // إسطبلي: صارت بطاقة «خيلي» (تم السداد هذا الشهر والإيواء المتوقع) ثانية في رئيسية المالك، ثم «خدمات اليوم» (الجولة ١٠ب).
      // إسطبلي (الجولة ٣٢، C-31، الصف 150): الترتيب «المستحق حتى اليوم» ← «خدمات اليوم» ← بطاقات «خيلي» (كانت «خيلي» قبل «خدمات اليوم»).
      await homeSections.nth(1).getByRole("heading",{name:"خدمات اليوم",exact:true}).waitFor();
      await homeSections.nth(2).getByRole("heading",{name:/^خيلي · /}).waitFor();
      const action = due.getByRole("button",{name:"كشف الحساب والدفعات"});
      // إسطبلي (T-141، سرج): زر الكشف في بطاقة الخياطة نحاسي بنص قهوة، كالنموذج المعتمد.
      ratios.push(await checkContrast(action, "#2A1A10"));
      assert.equal(await action.evaluate(el => getComputedStyle(el).borderTopColor), rgbOf("#D2A55A"));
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
      // إسطبلي (الجولة ٣٢، A-20): سطر المبلغ «رسوم الإيواء» بدل «إيواء».
      assert.equal(amounts[0].text, "رسوم الإيواء");
      assert.deepEqual(amounts.slice(-2).map(row => row.text), ["زيارة بيطرية","رسوم عدم حضور"]);
      assert.ok(amounts.every((row,i) => row.right && row.left === amounts[0].left && (!i || row.top > amounts[i-1].top)));
      assert.match(await due.locator("summary").innerText(), /أقربه في/);
      await due.locator(".owner-breakdown").filter({hasText:"نجمة"}).waitFor();
      assert.equal(await due.locator("summary .owner-dates .value-negative").evaluate(el => getComputedStyle(el).color), rgbOf("#F6A98F"));
      await page.setViewportSize({width:320,height:700});
      assert.ok(await due.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await due.getByText("تفصيل المبلغ").click();
      assert.equal(await due.locator("details").getAttribute("open"),null);
      await page.setViewportSize({width:390,height:844});
      // إسطبلي: خيارا الملف داخل الكشف ويخرجان ملفًا فعليًا من النوع المختار.
      await due.getByRole("button",{name:"كشف الحساب والدفعات"}).click();
      const statement = page.getByRole("dialog",{name:"كشف الحساب والدفعات" /* إسطبلي (الجولة ٣٢، A-08، الصف 157): اسم واحد للكشف في النافذة والأزرار، كان «كشف حساب الخيل» */});
      await statement.getByRole("button",{name:"تصدير هذا الخيل"}).waitFor();
      assert.equal(await statement.getByRole("button",{name:"تسجيل دفعة"}).count(),0);
      if (theme === "light") {
        const [excel] = await Promise.all([page.waitForEvent("download"),statement.getByRole("button",{name:"تصدير هذا الخيل"}).click()]);
        const book = new (require("exceljs").Workbook)();
        await book.xlsx.readFile(await excel.path());
        assert.deepEqual([...new Set(book.worksheets[0].getColumn(1).values.slice(6))],["نجمة"]); // إسطبلي (العطل 29، D-131): فوق الجدول العنوان والإسطبل ومالك الخيل والتاريخ.
        assert.match(excel.suggestedFilename(),/^Stably-.+\.xlsx$/);
        await statement.getByRole("button",{name:"PDF",exact:true}).click();
        const [pdf] = await Promise.all([page.waitForEvent("download"),statement.getByRole("button",{name:"تصدير جميع خيلي"}).click()]);
        assert.equal(require("node:fs").readFileSync(await pdf.path()).subarray(0,5).toString(),"%PDF-");
      }
      await statement.getByRole("button",{name:/^(إغلاق|رجوع)$/}).click();
      // إسطبلي: سجل الدفعات والطلبات وكشوف الخيل في «خيلي».
      await navigation.getByRole("button",{name:"خيلي",exact:true}).click();
      // إسطبلي (الجولة ٣٠، قرار أمجد ٣ ديسمبر): «خيلك» لا تُكتب، فصار العنوان «الخيل المسجلة».
      assert.equal((await page.locator(".section-heading .eyebrow").innerText()).replace(/[\u2066-\u2069]/g,""),"الخيل المسجلة 2 · طلباتك 0");
      await page.getByRole("heading",{name:"دفعاتي",exact:true}).waitFor();
      // إسطبلي (الجولة ٢٥): «طلب إيواء» اسم واحد لطلب المالك والزائر والإشعار (التدقيق، الصف ٦).
      await page.getByRole("button",{name:"طلب إيواء",exact:true}).waitFor();
      await page.getByRole("button",{name:"طلباتي",exact:true}).click();
      // إسطبلي (الجولة ٣٢، C-19): «طلب إيواء» بدل «طلب إيواء خيل».
      await page.getByRole("button",{name:"طلب إيواء",exact:true}).waitFor();
      await navigation.getByRole("button",{name:"خيلي",exact:true}).click();
      // إسطبلي (الجولة ٣٢، A-08 وA-17، الصف 157): زر «كشف الحساب والدفعات» في «خيلي» يفتح نافذة الكشف نفسها التي يفتحها زر الرئيسية
      // (دالة واحدة openOwnerStatement)، على أول خيل عليه مبلغ، ومنتقيها بخيل هذا المالك وحده؛ لا صفحة بطاقات كما كان.
      // كان: صفحة بطاقات التحصيل بلا اسم المالك، و«لا متبقي» للخيل المسدد، ومكونات «نجمة» كبطاقة الرئيسية.
      await page.getByRole("button",{name:"كشف الحساب والدفعات",exact:true}).click();
      const ownStatement = page.getByRole("dialog",{name:"كشف الحساب والدفعات",exact:true});
      await ownStatement.waitFor();
      assert.equal(await page.locator('[data-tour="collect-card"]').count(), 0);
      const picker = ownStatement.locator("label.field", {hasText:"الخيل"}).locator("select");
      assert.deepEqual(await picker.locator("option").allTextContents(), ["نجمة","خيل مسدد"]);
      assert.match((await ownStatement.locator(".eyebrow").first().innerText()).replace(/[\u2066-\u2069]/g,""), /^نجمة · /);
      assert.equal(await ownStatement.getByRole("button",{name:"تسجيل دفعة"}).count(),0);
      // مكونات مبلغ «نجمة» في الرئيسية بنودٌ في كشفها (الإيواء بأشهره، ثم البنود بأسمائها).
      const najmahText = await ownStatement.innerText();
      for (const row of amounts.slice(1)) assert.ok(najmahText.includes(row.text), row.text);
      // إسطبلي (الجولة ٢٥): الخيل الذي لا متبقي عليه («لا متبقي» في الرئيسية): المتبقي على هذا الخيل صفر في كشفه.
      await picker.selectOption({label:"خيل مسدد"});
      await ownStatement.locator(".eyebrow").filter({hasText:"خيل مسدد"}).waitFor();
      assert.match((await ownStatement.locator(".account-balance .big-number").first().innerText()).replace(/[\u2066-\u2069]/g,""), /^0\.00\s?ر\.س$/);
      await ownStatement.getByRole("button",{name:/^(إغلاق|رجوع)$/}).click();
      await open("services&role=admin&showRelease");
      const notes = page.getByRole("dialog",{name:/^ما الجديد/});
      // إسطبلي (الجولة ٢٨، المراجعة): «ما الجديد» يبدأ بقسم 0.5.0 وفيه ملاحظة الهوية الجديدة. كان الفحص يشترط كلمة «فضي»،
      // وهي الآن في تاريخ 0.4.0 كما نُشر فقط، فلا يُشترط اسم هوية قديمة في الفحص.
      // إسطبلي (الجولة ٣٠): «ما الجديد» يبدأ بقسم 0.5.1، وقسم 0.5.0 بملاحظة الهوية الجديدة صار الثاني كما نُشر.
      // إسطبلي (الجولة ٣١): «ما الجديد» يبدأ بقسم 0.5.2، وقسم 0.5.1 صار الثاني و0.5.0 الثالث كما نُشرا.
      // إسطبلي (الجولة ٣٢): «ما الجديد» يبدأ بقسم 0.5.3، وقسم 0.5.2 صار الثاني و0.5.1 الثالث و0.5.0 الرابع كما نُشرت.
      // إسطبلي (الجولة ٣٣): «ما الجديد» يبدأ بقسم 0.5.4، وقسم 0.5.3 صار الثاني و0.5.2 الثالث و0.5.1 الرابع و0.5.0 الخامس كما نُشرت.
      assert.match(await notes.locator(".release-notes > section").first().innerText(), /إصلاحات من التجارب الفعلية/);
      assert.equal(await notes.locator(".release-notes > section").count(), 1); // إسطبلي (B-20): النسخة الحالية وحدها.
      assert.doesNotMatch(await notes.innerText(), /ذهبي/);
      assert.deepEqual(await notes.getByLabel(/^(إغلاق|رجوع)$/).evaluate(el => {
        const style = getComputedStyle(el); return [style.borderTopColor, style.outlineColor];
      }), ["rgba(244, 236, 227, 0.17)", rgbOf("#D2A55A")] /* الزر على رأس القهوة في المظهرين (T-155) */);
      await notes.getByLabel(/^(إغلاق|رجوع)$/).click();
      const nav = page.getByRole("navigation",{name:"التنقل الرئيسي"});
      await page.getByRole("region",{name:"يحتاج إجراء اليوم"}).getByRole("button",{name:/مستحقات الملاك المتأخرة/}).click();
      const collection = page.locator('[data-tour="collect-card"]').filter({hasText:"خيل تجريبي"});
      const numeric = text => text.replace(/[\u2066-\u2069]/g,"");
      // إسطبلي (الجولة ٣٢، V-05): بين مبلغ «متأخر» و«ر.س» مسافة غير منكسرة (sar2)؛ كانت مسافة عادية. سطر «القادم» بصيغته كما كان.
      assert.match(numeric(await collection.innerText()),/متأخر 1,400\.00\u00a0ر\.س/);
      // إسطبلي: القادم في البطاقة يوضح المبلغ وموعده، واسم المالك يبقى ظاهرًا للإدارة.
      // إسطبلي (الجولة ٣٣): مسافة غير منكسرة (\u00a0) بين مبلغ «القادم» و«ر.س» (كانت مسافة عادية).
      assert.match(numeric(await collection.innerText()),/القادم 700\.00\u00a0ر\.س في 30\/11\/2026/);
      await collection.getByText("مالك تجريبي",{exact:true}).waitFor();
      await nav.getByRole("button",{name:"الخيل",exact:true}).click();
      await page.locator(".horse-card").filter({hasText:"خيل تجريبي"}).click();
      const panel = page.locator(".horse-finance");
      // إسطبلي (الجولة ٢٥): القاموس يسمّي ما يُستحق عن الخيل «دخل الخيل»، والفرق «صافي الخيل».
      // إسطبلي (الجولة ٣٠، البند ١، approved-decisions.md:128): «دخل الخيل» صار «رسوم الإيواء» و«الخدمات» (تُخفى صفرًا، ولا خدمات
      // على «خيل تجريبي»).
      // إسطبلي (الجولة ٣٢، E-06): «تكلفة الخيل» بدل «تكلفة رعايته».
      // إسطبلي (الجولة ٣٣، B-40): في المربعات الآن <small> للعملة داخل <b>؛ نقصر الفحص على عنوان المربع المباشر.
      // سرج (T-141): كلمة الصافي انتقلت من جنب الرقم إلى جنب اسمه، والرقم وحده الكبير.
      assert.deepEqual(await panel.locator(".hc-tile > small").allTextContents(),["رسوم الإيواء","تكلفة الخيل","صافي الخيل فائض"]);
      await panel.getByRole("button",{name:"عرض التفاصيل"}).click();
      assert.match(await panel.locator(".hc-details").innerText(),/المتبقي على هذا الخيل/);
      assert.doesNotMatch(await panel.locator(".hc-details").innerText(),/التكلفة الكلية|المجموع/);
      await page.getByRole("dialog").getByRole("button",{name:/^(إغلاق|رجوع)$/}).first().click();
      // إسطبلي: اسم قسم التنقل المعتمد.

      await nav.getByRole("button",{name:"الخدمات والحجوزات",exact:true}).click();
      // إسطبلي (الجولة ٢٨): التبويب المختار معبّأ بلون الزر الأساسي، فنصه لون نص الزر الأساسي (accentInk) لا لون النص العام.
      ratios.push(await checkContrast(page.locator(".svc-tabs button[aria-pressed=true]"), colors[theme].accentInk));
      await open("tour-guest");
      // إسطبلي: يجب أن يبقى الختم بكامله داخل الرأس ومعه مسافة فوق الكتابة.
      const mark = page.locator("header .brand img");
      // إسطبلي (الجولة ٣٠، طلب أمجد «وضح الشعار… وخليه كامل»): كان يشترط حشوة ٢ بكسل داخل الصورة (إطار العلامة المربعة).
      // رأس الزائر صار يعرض علامة الموقع (data-brand="site-mark") شفافة ومقصوصة حول الحذوة بلا حشوة عمدًا، فالمسافة صارت
      // خارج الصورة: الشرط نفسه باق (الشعار كله داخل الرأس ومعه مسافة)، ويُقاس من حد الصورة إلى حد الرأس بدل الحشوة.
      // إسطبلي (الجولة ٣٠، طلب أمجد «في الويب الشعار مقصوص»): كان يقبل علامة الموقع أو العلامة المربعة بحشوة؛ صار الرأس الشعار المعتمد
      // الكامل (data-brand="site-logo") وحده بارتفاع ٦٠ (D-135، كان ٥٦) وبنسبته الطولية، ومعه مسافة ٢ بكسل على الأقل فوقه وتحته داخل الرأس.
      const fits = await mark.evaluate(img => {
        const style = getComputedStyle(img), rect = img.getBoundingClientRect(), bar = img.closest("header").getBoundingClientRect();
        return { ok: img.complete && img.naturalWidth > 0 && style.objectFit === "contain" && img.dataset.brand === "site-logo" &&
          Math.abs(rect.height - 60) <= 1 && Math.abs(rect.width / rect.height - 568 / 720) <= 0.03 &&
          rect.top >= bar.top + 2 && rect.bottom <= bar.bottom - 2, rect: [rect.top, rect.bottom, rect.width, rect.height], bar: [bar.top, bar.bottom] };
      });
      assert.ok(fits.ok, "الشعار ظاهر كاملًا في رأس الصفحة " + JSON.stringify(fits));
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
      ratios.push(await checkContrast(dialog.getByRole("heading"), "#F4ECE3")); // إسطبلي (T-155): عنوان النافذة على رأس القهوة
      const primary = dialog.locator("button[type=submit]");
      ratios.push(await checkContrast(primary, accentInk));
      // إسطبلي (الجولة ٣٠، طلب أمجد «الشعار مقصوص»): كان يشترط إطارًا بنيًا خفيفًا ١ بكسل حول صورة الدخول (العلامة المربعة بخلفيتها).
      // صارت الشعار الكامل الشفاف بلا إطار ولا خلفية ولا قص، بارتفاع ٩٦ يُقرأ فيه «إسطبلي» وبنسبته الطولية.
      const login = await dialog.locator(".login-logo").evaluate(el => {
        const style = getComputedStyle(el), rect = el.getBoundingClientRect();
        return [el.dataset.brand, el.complete && el.naturalWidth > 0, style.borderTopWidth, style.borderTopLeftRadius, style.backgroundColor, Math.round(rect.height), Math.abs(rect.width / rect.height - 568 / 720) <= 0.03];
      });
      assert.deepEqual(login, ["site-logo", true, "0px", "0px", "rgba(0, 0, 0, 0)", 60, true]);
      // إسطبلي (T-155): الشعار داخل رأس النافذة الغامق بارتفاع ٦٠ (كان ٩٦ تحت الرأس، فينزل زر الدخول ورابطاه تحت الشاشة).
      assert.ok(await dialog.evaluate((d) => { const h = d.querySelector(".modal-heading").getBoundingClientRect(), l = d.querySelector(".login-logo").getBoundingClientRect(); return l.top >= h.top && l.bottom <= h.bottom; }), "شعار الدخول خارج الرأس");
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
          await page.locator(".section-heading h1").waitFor();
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
          return { count: list.length, rows: rows.size, over: list.filter(b => b.scrollWidth > b.clientWidth + 1 || [...b.querySelectorAll("*")].filter(c => c.getBoundingClientRect().width > 0).some(c => c.getBoundingClientRect().right > b.getBoundingClientRect().right + 1 || c.getBoundingClientRect().left < b.getBoundingClientRect().left - 1)).map(b => b.innerText.replace(/\n/g, " ")) };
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
            return { small: parseFloat(getComputedStyle(li).fontSize) <= 15, /* T-141: 15 كالنموذج المعتمد، وتبقى سطرًا واحدًا */ oneLine: ys.length === 2 && ys.every(([, h]) => h < lh * 1.5) && Math.abs(ys[0][0] - ys[1][0]) < 4 };
          }),
        }));
        assert.ok(late.rows.length > 0, `${theme} ${language} لا ملاك متأخرين في البيانات المصطنعة`);
        assert.deepEqual({ tiles: late.tiles, inTiles: late.inTiles }, { tiles: 1, inTiles: 0 }, `${theme} ${language} خانات المستحقات عند ${width}`);
        for (const row of late.rows) assert.deepEqual(row, { small: true, oneLine: true }, `${theme} ${language} قائمة المتأخرين عند ${width}`);
      }
      // إسطبلي (الجولة ٢٩): «المتبقي على الملاك» كان ينكسر على سطرين بجانب الحلقة (٣٢٠ و٣٧٥) وأخواته بسطر واحد.
      // كل اسم ومبلغه في سطر واحد داخل البطاقة، بلا تمرير أفقي.
      // إسطبلي (D-144): الهللات أصغر من الريالات في السطر نفسه، فيُقاس آخر كل قطعة: السطر الثاني أنزل من الأول بحجم الخط على الأقل.
      const oneLine = el => { const range = document.createRange(); range.selectNodeContents(el);
        const ends = [...range.getClientRects()].filter(r => r.width > 0.5).map(r => r.bottom);
        return !ends.length || Math.max(...ends) - Math.min(...ends) < parseFloat(getComputedStyle(el).fontSize) * 0.9; };
      for (const width of [320,340,360,375,390,430]) {
        await page.setViewportSize({width,height:844});
        const ring = await page.locator(".hf-ring").first().evaluate((el, oneLineSource) => {
          const oneLine = new Function("return " + oneLineSource)();
          const card = el.closest("section").getBoundingClientRect();
          const cells = [...el.querySelectorAll("dt,dd")];
          return { cells: cells.length, broken: cells.filter(c => !oneLine(c)).map(c => c.textContent),
            outside: cells.filter(c => { const r = c.getBoundingClientRect(); return r.left < card.left - 1 || r.right > card.right + 1; }).map(c => c.textContent),
            rows: [...el.querySelectorAll("dt")].map(dt => Math.abs(dt.getBoundingClientRect().top - dt.nextElementSibling.getBoundingClientRect().top) < 4).every(Boolean) };
        }, oneLine.toString());
        assert.ok(ring.cells >= 6, `${theme} ${language} أرقام «مستحقات ملاك الخيل»`);
        assert.deepEqual({ broken: ring.broken, outside: ring.outside, rows: ring.rows }, { broken: [], outside: [], rows: true }, `${theme} ${language} «مستحقات ملاك الخيل» عند ${width}`);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${theme} ${language} عرض الصفحة عند ${width}`);
      }
      // إسطبلي (الجولة ٢٩، مراجعة ن-5): بيانات العرض مبالغها من 4–5 أرقام. مبلغ من 7 أرقام («1,234,567.89») في كل خانات الحلقة:
      // المبلغ سطر واحد، وكل الخانات داخل البطاقة، والبطاقة نفسها داخل حاويتها (كانت عند 375 بالعربية تتسع 15 بكسل فتأكل هامش الصفحة)،
      // بلا تراكب ولا تمرير أفقي، من 320 إلى 430. الاسم وحده يجوز أن ينزل سطرًا ثانيًا حين لا يتسع. تُكتب المبالغ في الصفحة نفسها،
      // والخطوة التالية تفتح الصفحة من جديد.
      await page.locator(".hf-ring").first().evaluate(el => { for (const dd of el.querySelectorAll("dd")) dd.textContent = "1,234,567.89"; });
      for (const width of [320,340,360,375,390,400,410,430]) {
        await page.setViewportSize({width,height:844});
        const big = await page.locator(".hf-ring").first().evaluate((el, oneLineSource) => {
          const oneLine = new Function("return " + oneLineSource)();
          const section = el.closest("section"), card = section.getBoundingClientRect(), box = section.parentElement.getBoundingClientRect();
          const cells = [...el.querySelectorAll("dt,dd")];
          return { amounts: [...el.querySelectorAll("dd")].map(dd => dd.textContent), broken: [...el.querySelectorAll("dd")].filter(c => !oneLine(c)).map(c => c.textContent),
            card: card.left >= box.left - 1 && card.right <= box.right + 1 && card.left >= 0 && card.right <= innerWidth,
            outside: cells.filter(c => { const r = c.getBoundingClientRect(); return r.left < card.left - 1 || r.right > card.right + 1; }).map(c => c.textContent),
            overlap: [...el.querySelectorAll("dt")].some(dt => { const a = dt.getBoundingClientRect(), b = dt.nextElementSibling.getBoundingClientRect();
              return Math.abs(a.top - b.top) < 4 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1; }),
            wide: document.documentElement.scrollWidth > innerWidth };
        }, oneLine.toString());
        assert.ok(big.amounts.length >= 3 && big.amounts.every(a => a === "1,234,567.89"), `${theme} ${language} المبالغ الكبيرة كُتبت`);
        assert.deepEqual({ broken: big.broken, outside: big.outside, card: big.card, overlap: big.overlap, wide: big.wide }, { broken: [], outside: [], card: true, overlap: false, wide: false },
          `${theme} ${language} «مستحقات ملاك الخيل» بمبلغ من 7 أرقام عند ${width}`);
      }
      // إسطبلي (الجولة ٢٩): بطاقة مالك الخيل في الرئيسية: العنوان «المستحق حتى اليوم» والمبلغ كانا ينكسران كلٌّ على سطرين عند ٣٢٠.
      // كلاهما سطر واحد داخل البطاقة؛ والمبلغ وعملته معًا.
      await open("services&role=owner");
      await page.locator('[data-tour-tab="dashboard"]').click();
      await page.locator(".owner-due").waitFor();
      for (const width of [320,340,360,375,390,430]) {
        await page.setViewportSize({width,height:844});
        const due = await page.locator(".owner-due summary .spread").evaluate((el) => {
          // إسطبلي (T-141): العملة أصغر من المبلغ في السطر نفسه، فأعلاهما مختلف: السطر الواحد يُعرف بارتفاعه.
          const oneLine = p => p.getBoundingClientRect().height < parseFloat(getComputedStyle(p).fontSize) * 1.9;
          const card = el.closest(".owner-due").getBoundingClientRect();
          const parts = [el.querySelector("b"), el.querySelector("strong")];
          return { text: parts.map(p => p.textContent.replace(/[\u2066-\u2069]/g, "")), broken: parts.filter(p => !oneLine(p)).map(p => p.textContent),
            outside: parts.filter(p => { const r = p.getBoundingClientRect(); return r.left < card.left - 1 || r.right > card.right + 1; }).map(p => p.textContent) };
        });
        assert.equal(due.text[0], language === "ar" ? "المتبقي حتى نهاية الشهر" : "Outstanding through month-end");
        // إسطبلي (الجولة ٣٢، V-05): المبلغ وعملته بمسافة غير منكسرة (sar2) فلا ينفصلان؛ كانت مسافة عادية.
        assert.match(due.text[1], language === "ar" ? /^[\d,]+\.\d\d\xa0ر\.س$/ : /^[\d,]+\.\d\d\xa0SAR$/);
        assert.deepEqual({ broken: due.broken, outside: due.outside }, { broken: [], outside: [] }, `${theme} ${language} بطاقة «المتبقي حتى نهاية الشهر» عند ${width}`);
      }
      // إسطبلي (الجولة ٣٠، قرار أمجد ٢ ديسمبر): بطاقة الخيل في قائمة «الخيل»: اسم الشهر مرة واحدة فوق الأرقام، والأرقام شبكة عمودين
      // (التسمية فوق والمبلغ تحتها) عند ٣٩٠، وعمود واحد عند ٣٢٠ (التسمية والمبلغ في صف، والتسمية وحدها تلتف). لا مبلغ ينكسر ولا يبقى
      // وحده في سطر، ولا «ر.س» تنفصل عن مبلغها في سطر الحالة، ولا تمرير أفقي. «نجمة» عليها خدمة شهرية، فيظهر سطر «الخدمات».
      await open("services&role=admin");
      await page.locator('[data-tour-tab="horses"]').click();
      await page.locator(".financial-horse-card .horse-figures").first().waitFor();
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        const cards = await page.locator(".financial-horse-card").evaluateAll((list, oneLineSource) => {
          const oneLine = new Function("return " + oneLineSource)();
          return list.filter(card => card.querySelector(".horse-figures")).map(card => {
            const box = card.getBoundingClientRect();
            // إسطبلي (D-144): «المتبقي حتى نهاية الشهر» سطر وحده تحت فاصل، فلا يُحسب من العمودين.
            const figures = [...card.querySelectorAll(".horse-figure:not(.is-main)")].map(fig => {
              const label = fig.querySelector(".horse-figure-label"), amount = fig.querySelector(".horse-figure-amount");
              const l = label.getBoundingClientRect(), a = amount.getBoundingClientRect();
              return { label: label.textContent, amountOneLine: oneLine(amount), inside: a.left >= box.left - 1 && a.right <= box.right + 1,
                below: a.top >= l.bottom - 2, sameRow: Math.abs(a.bottom - l.bottom) < 6, left: Math.round(fig.getBoundingClientRect().left) };
            });
            const status = card.querySelector("b.small");
            let statusSplit = false;
            if (status) {
              const node = [...status.childNodes].find(n => n.nodeType === 3 && /\d/.test(n.data));
              const m = node && /[\d,]+\.\d\d\S*\s(?:ر\.س|SAR)/.exec(node.data);
              if (m) { const r = document.createRange(); r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length);
                statusSplit = new Set([...r.getClientRects()].filter(x => x.width > 0.5).map(x => Math.round(x.top))).size > 1; }
            }
            return { name: card.querySelector("h2").textContent, month: card.querySelector(".horse-finance-month")?.textContent || "",
              columns: new Set(figures.map(f => f.left)).size, figures, statusSplit };
          });
        }, oneLine.toString());
        assert.ok(cards.length >= 2, `${theme} ${language} بطاقات الخيل بأرقام عند ${width}`);
        const najmah = cards.find(c => /نجمة|Najmah/.test(c.name));
        assert.ok(najmah && najmah.figures.some(f => f.label === (language === "ar" ? "الخدمات" : "Services")), `${theme} ${language} سطر «الخدمات» في بطاقة «نجمة»`);
        for (const card of cards) {
          assert.match(card.month, /20\d\d/, `${theme} ${language} اسم الشهر فوق أرقام «${card.name}»`);
          assert.deepEqual(card.figures.filter(f => !f.amountOneLine || !f.inside).map(f => f.label), [], `${theme} ${language} مبلغ منكسر أو خارج البطاقة «${card.name}» عند ${width}`);
          assert.equal(card.statusSplit, false, `${theme} ${language} المبلغ وعملته في سطر الحالة «${card.name}» عند ${width}`);
          if (card.figures.length > 1) {
            assert.equal(card.columns, 2, `${theme} ${language} عمودان عند ${width} «${card.name}»`);
            assert.deepEqual(card.figures.filter(f => !f.below).map(f => f.label), [], `${theme} ${language} المبلغ تحت تسميته عند ${width} «${card.name}»`);
          }
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${theme} ${language} قائمة الخيل بلا تمرير أفقي عند ${width}`);
        assert.ok(await page.evaluate(() => { const m = document.querySelector(".app>main"); return !m || m.scrollWidth <= m.clientWidth + 1; }), `${theme} ${language} قائمة الخيل داخل الصفحة عند ${width}`);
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
          // إسطبلي (الجولة ٣٣، أمر أمجد ٥ ديسمبر): ٣٦٠ مضاف، ولا كلمة تنكسر داخل زر أو شريحة عند ٣٢٠ و٣٦٠ و٣٩٠.
          for (const width of [320,360,390,430]) {
            await page.setViewportSize({width,height:844});
            if (WORD_WIDTHS.includes(width)) assert.deepEqual(await brokenWords(page), [], `${theme} ${language} ${role}/${tab} عند ${width}: كلمة منكسرة داخل زر أو شريحة`);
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
      // إسطبلي (الجولة ٣٣، أمر أمجد ٥ ديسمبر): شاشات «إدارة المنصة» كلها (الوارد، المراجعات، الإسطبلات، البلاغات، ...)، وفي «الإسطبلات»
      // أزرار البطاقة: عمود واحد تحت ٣٦٠ وزران في الصف من ٣٦٠، بلا كلمة منكسرة؛ ونافذة كشف الحساب بصف التصدير فيها.
      await open("layer-account");
      await page.locator(".app").first().waitFor();
      await page.evaluate(() => { history.pushState({}, "", "/platform"); dispatchEvent(new PopStateEvent("popstate")); });
      await page.locator("[role=tab]").first().waitFor();
      const platformTabs = await page.locator("[role=tab]").count();
      assert.ok(platformTabs >= 4, `${theme} ${language} أقسام لوحة المشرف`);
      for (let i = 0; i < platformTabs; i++) {
        await page.locator("[role=tab]").nth(i).click();
        await page.waitForTimeout(300);
        await checkWords(page, `${theme} ${language} إدارة المنصة/القسم ${i + 1}`);
        const card = page.locator("[data-stable] .platform-stable-actions").first();
        if (!(await card.count())) continue;
        for (const width of WORD_WIDTHS) {
          await page.setViewportSize({ width, height: 844 });
          const rows = await card.evaluate(el => { const b = [...el.children].map(c => c.getBoundingClientRect()); return { buttons: b.length, rows: new Set(b.map(r => Math.round(r.top))).size, inside: b.every(r => r.left >= el.getBoundingClientRect().left - 1 && r.right <= el.getBoundingClientRect().right + 1) }; });
          assert.ok(rows.buttons >= 3 && rows.inside && rows.rows === (width < 360 ? rows.buttons : Math.ceil(rows.buttons / 2)), `${theme} ${language} أزرار بطاقة الإسطبل عند ${width}: ${JSON.stringify(rows)}`);
        }
      }
      await open("services&role=owner");
      await page.locator('[data-tour-tab="dashboard"]').click();
      await page.locator(".owner-due .owner-statement").click();
      await page.getByRole("dialog").locator(".account-balance").first().waitFor();
      await checkWords(page, `${theme} ${language} نافذة كشف الحساب والدفعات`);
      await page.setViewportSize({ width: 320, height: 844 });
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
      // إسطبلي (الجولة ٢٧): «جهّز إسطبلك»: الخيار الثالث «يختاره مالك الخيل» وشرح ⓘ مفتوحًا. كان الشرح المفتوح يقف بجانب الخيار
      // داخل السطر نفسه فينضغط نصه كلمةً في كل سطر وتنكمش دائرته. الدائرة بحجمها، ونص الخيار بعرض معقول، والشرح تحته داخل الإطار.
      await open("services&role=admin&r27&dueTiming=owner_choice");
      await page.locator(".account-menu-toggle").click();
      await page.getByRole("button",{name:language === "ar" ? "حسابي" : "My account",exact:true}).click();
      await page.getByRole("button",{name:language === "ar" ? "جهّز إسطبلك" : "Set up your stable"}).click();
      const setupForm = page.locator(".stable-setup");
      await setupForm.locator(".check-field-info .info-tip").click();
      for (const width of [320,390]) {
        await page.setViewportSize({width,height:844});
        const choice = await setupForm.locator(".check-field-info").evaluate(label => {
          const box = label.getBoundingClientRect(), input = label.querySelector("input").getBoundingClientRect();
          const text = label.querySelector(".check-field-text").getBoundingClientRect(), note = label.querySelector(".info-tip-text").getBoundingClientRect();
          const frame = label.closest("fieldset").getBoundingClientRect();
          return {
            radio: input.width >= 18 && input.height >= 18,
            textWide: text.width >= box.width * 0.5,
            noteBelow: note.top >= Math.max(input.bottom, text.bottom) - 1 && note.width >= box.width * 0.9,
            inside: [box, note].every(r => r.left >= frame.left - 1 && r.right <= frame.right + 1),
            noScroll: document.documentElement.scrollWidth <= innerWidth + 1,
          };
        });
        assert.deepEqual(choice, { radio: true, textWide: true, noteBelow: true, inside: true, noScroll: true }, `${theme} ${language} جهّز إسطبلك: الخيار الثالث وشرحه عند ${width}`);
      }
      await page.setViewportSize({width:390,height:844});
      }
      // إسطبلي (الجولة ٣٠، طلب أمجد ٣ ديسمبر): الشعار أول الرأس ورابط إلى الصفحة الرئيسية، للزائر والداخل، باللغتين في هذا المظهر.
      const LONG_NAME = "إسطبل الفروسية العربية الأصيلة للتدريب والإيواء";
      const route = path => page.evaluate(path => { history.pushState({}, "", path); dispatchEvent(new PopStateEvent("popstate")); }, path);
      for (const language of ["ar", "en"]) {
        await page.evaluate(lang => localStorage.setItem("stables.language", lang), language);
        const homeName = language === "ar" ? "الصفحة الرئيسية — إسطبلي" : "Home page — Stably";
        // الزائر: الصفحة الرئيسية، ثم صفحة عامة (عن إسطبلي، الدليل): الشعار يعيده إلى ‎/‎ كرابط «الرئيسية» في الموقع.
        await open("tour-guest");
        await page.locator(".landing-head, .landing-wide").first().waitFor();
        await checkHeaderLayout(page, `${theme} ${language} الزائر`, false);
        for (const [path, ready] of [["/about", ".welcome-seal"], ["/stables", ".directory-card"]]) {
          await route(path);
          await page.locator(ready).first().waitFor();
          await checkHeaderLayout(page, `${theme} ${language} الزائر ${path}`, false);
          await (await checkHeaderLink(page, `${theme} ${language} الزائر ${path}`, homeName)).click();
          await page.locator(".landing-head, .landing-wide").first().waitFor();
          assert.equal(await page.evaluate(() => location.pathname), "/", `${theme} ${language}: الشعار يعيد الزائر إلى الصفحة الرئيسية من ${path}`);
        }
        // الداخل بإسطبل له شعار مرفوع واسم طويل.
        for (const role of ["admin", "owner", "visitor"]) {
          await open(`services&audit=1&headerLogo=1&role=${role}&stableName=${encodeURIComponent(LONG_NAME)}`);
          await page.locator(".bottom-nav [data-tour-tab]").first().waitFor();
          await page.locator(".app > header .stable-avatar img").waitFor();
          assert.equal(await page.locator(".app > header .stable-name").innerText(), LONG_NAME);
          await checkHeaderLayout(page, `${theme} ${language} ${role} بشعار`, true, true);
          const home = role === "visitor" ? "services" : "dashboard", away = role === "visitor" ? "bookings" : "horses";
          // من تبويب آخر، ثم من الدليل (صفحة عامة وهو داخل): الشعار يفتح أول تبويب في الشريط كزر «الرئيسية».
          await page.locator(`.bottom-nav [data-tour-tab="${away}"]`).click();
          await page.locator(`.bottom-nav [data-tour-tab="${away}"][aria-current="page"]`).waitFor();
          await (await checkHeaderLink(page, `${theme} ${language} ${role}`, homeName)).click();
          await page.locator(`.bottom-nav [data-tour-tab="${home}"][aria-current="page"]`).waitFor();
          // شريط الإدارة ليس فيه «دليل الإسطبلات».
          if (role === "admin") continue;
          await page.locator('.bottom-nav [data-tour-tab="stables"]').click();
          await page.locator(".directory-list, .directory-card").first().waitFor();
          await (await checkHeaderLink(page, `${theme} ${language} ${role} الدليل`, homeName)).click();
          await page.locator(`.bottom-nav [data-tour-tab="${home}"][aria-current="page"]`).waitFor();
          assert.equal(await page.evaluate(() => location.pathname), "/", `${theme} ${language} ${role}: الشعار يعيد الداخل من الدليل`);
        }
        // الداخل بإسطبل بلا شعار مرفوع: أول حرف من اسمه داخل المربع نفسه.
        await open("services&role=admin");
        await page.locator(".bottom-nav [data-tour-tab]").first().waitFor();
        assert.equal(await page.locator(".app > header .stable-avatar img").count(), 0);
        await page.waitForFunction(() => { const el = document.querySelector(".app > header .stable-avatar .late, .app > header .stable-avatar"); return el.textContent.length === 1 && getComputedStyle(el).opacity === "1"; });
        await checkHeaderLayout(page, `${theme} ${language} مدير بلا شعار`, true, false);
      }
      await page.evaluate(()=>localStorage.setItem("stables.language","ar"));
      await open("services&role=admin");
      await page.locator('[data-tour-tab="expenses"]').click();
      for (const step of ["الدفعات المستلمة", "الاستحقاقات", "كشف الحساب والدفعات" /* إسطبلي (الجولة ٣٢، A-02، الصف 154): الزر «كشف الحساب والدفعات»، كان «كشف الحساب» */]) await page.getByRole("button", { name: step, exact: true }).first().click();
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
module.exports.brokenWords = brokenWords;
