// إسطبلي (الجولة ٩): نوافذ التطبيق تُغلق بزر «→ رجوع» بدل «إغلاق» (قرار النموذج المعتمد)، والنوافذ الأخرى ما زالت بـ«إغلاق»؛ الفحص يقبل الاسمين ويضغط الزر نفسه.
// إسطبلي (المرحلة ٣): فحص شاشات ما قبل الدخول بمقاس الجوال، ببيانات مصطنعة داخل المتصفح (بلا خادم).
// الترحيب بثلاثة اختيارات، دليل الإسطبلات والبحث، صفحة الإسطبل العامة، رابط الدعوة، «عن إسطبلي»، البلاغ،
// شعار الإسطبل عند الإنشاء (يُصغَّر في المتصفح)، روابط الدعوة والصفحة العامة للمدير، ولوحة المشرف.
const assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), zlib = require("node:zlib");
const { launchBrowser, startVite, textZoom } = require("./ui-harness.cjs");
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5397";
const output = process.env.QA_OUTPUT || path.join(__dirname, "..", ".qa-results");
fs.mkdirSync(output, { recursive: true });

/** صورة PNG حقيقية بلون واحد (تُبنى هنا، بلا ملفات خارجية) لفحص تصغير الشعار في المتصفح. */
function png(width, height, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, "ascii");
    const tail = Buffer.alloc(4); tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, tail]);
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0).map((_, i) => [r, g, b][i % 3])]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))), chunk("IEND", Buffer.alloc(0))]);
}
/** النص بلا رموز عزل الاتجاه التي تحيط بالأرقام في الواجهة. */
const plain = (text) => text.replace(/[\u2066-\u2069\u200e\u200f]/g, "");
module.exports = { png, plain };
if (require.main !== module) return;

(async () => {
  const server = await startVite(base, "/tests/ui/app.html", { attempts: 80 });
  let browser;
  const passed = [];
  try {
    browser = await launchBrowser();
    for (const width of [320, 390]) {
      const context = await browser.newContext({locale:"ar-SA",  viewport: { width, height: 844 }, isMobile: true, hasTouch: true });
      await context.route("**/*", (r) => (new URL(r.request().url()).origin === base ? r.continue() : r.abort()));
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript((v) => { localStorage.setItem("stables.release.read." + v, "yes"); for (const who of ["guest", "qa"]) localStorage.setItem("stables.tour." + who, "9999"); }, require("../package.json").version);
      const fits = async (label) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${label}: الصفحة أعرض من الجوال (${width})`);
      const shot = (name) => page.screenshot({ path: path.join(output, `layers-${name}-${width}.png`) });
      const open = async (scenario, route) => {
        await page.goto(`${base}/tests/ui/app.html?scenario=${scenario}`);
        await page.locator(".app").first().waitFor();
        const skip = page.locator(".tour-skip");
        if (await skip.count()) await skip.click();
        if (route) await page.evaluate((to) => { history.pushState({}, "", to); dispatchEvent(new PopStateEvent("popstate")); }, route);
      };
      // إسطبلي: صفحة الحذف عامة، وتمنع إرسال الطلب قبل كتابة التأكيد كاملًا.
      await open("tour-guest", "/delete-account");
      await page.getByRole("heading",{name:"حذف الحساب نهائيًا",exact:true}).waitFor();
      await page.getByRole("button",{name:"تسجيل الدخول لحذف الحساب"}).waitFor();
      assert.equal(await page.getByRole("button",{name:"احذف حسابي"}).count(),0);
      await open("stable-pick");
      await page.getByRole("button",{name:/إسطبل الريان/}).click();
      await page.getByRole("button",{name:/افتح المزيد$/}).click();
      // إسطبلي (الجولة ٢٥): توحيد المسميات: زر القائمة «حسابي» (كان «بيانات حسابي والإعدادات»)، ولمالك الخيل والزائر زر بالاسم نفسه في شريط التنقل، فيُحدَّد من القائمة.
      await page.locator(".account-popover").getByRole("button",{name:"حسابي",exact:true}).click();
      await page.getByRole("main").getByRole("button",{name:"حذف الحساب",exact:true}).click();
      assert.equal(new URL(page.url()).pathname,"/delete-account");
      const confirmDeletion = page.getByRole("button", {name:"احذف حسابي"});
      assert.ok(await confirmDeletion.isDisabled());
      await page.getByLabel("اكتب كلمة حذف للتأكيد").fill("حذ");
      assert.ok(await confirmDeletion.isDisabled());
      await page.getByLabel("اكتب كلمة حذف للتأكيد").fill("حذف");
      await confirmDeletion.click();
      await page.getByRole("status").filter({hasText:"استلمنا طلب حذف حسابك"}).waitFor();
      // إسطبلي: يصل الحساب قبل فهرس العضويات وقد يتغير ترتيبها والنموذج مفتوح.
      await open("layer-memberships", "/about");
      await page.getByRole("button", {name:"إرسال بلاغ أو ملاحظة"}).click();
      const changing = page.getByRole("dialog", {name:"إرسال بلاغ أو ملاحظة"});
      const send = changing.getByRole("button", {name:"إرسال البلاغ"});
      assert.ok(await send.isDisabled(), "انتظار العضويات يمنع الإرسال");
      const members = [{id:"qa_one",name:"الأول",role:"owner"},{id:"qa_two",name:"الثاني",role:"owner"}];
      await page.evaluate(list => window.__reportMemberships(list), members);
      const recipient = changing.getByLabel("الجهة المستلمة");
      await recipient.selectOption({label:"إدارة الثاني"});
      await page.evaluate(list => window.__reportMemberships(list), [members[1], {...members[0], name:"جديد"}]);
      await recipient.locator("option").nth(1).filter({hasText:"إدارة الثاني"}).waitFor({state:"attached"});
      assert.equal(await recipient.locator("option:checked").innerText(), "إدارة الثاني");
      await page.evaluate(list => window.__reportMemberships(list), members.slice(0,1));
      assert.ok(await send.isDisabled(), "سحب الجهة المختارة يتطلب اختيارًا جديدًا");
      await recipient.selectOption({label:"إدارة الأول"});
      await changing.getByLabel("نوع البلاغ").selectOption("problem");
      await changing.getByLabel("ماذا حدث؟").fill("نص تجريبي للبلاغ");
      await send.click();
      await changing.getByLabel("رقم المتابعة").waitFor();
      assert.deepEqual((await page.evaluate(() => window.__layerQA())).find(c=>c[0]==="report").slice(-2),["stable","qa_one"]);
      await open("layer-memberships", "/s/qa_public_a");
      await page.evaluate(() => window.__reportMemberships([], ["qa_public_a"]));
      await page.getByRole("button", {name:"إرسال بلاغ أو ملاحظة"}).click();
      assert.doesNotMatch(await changing.innerText(), /إدارة هذا الإسطبل/);
      assert.match(await changing.innerText(), /إدارة التطبيق/);

      await open("layer-memberships", "/about");
      await page.evaluate(() => window.__reportMemberships([{id:"qa_orphan", name:"فهرس قديم", role:"owner"}]));
      await page.getByRole("button", {name:"إرسال بلاغ أو ملاحظة"}).click();
      await changing.getByText("الجهة المستلمة · إدارة التطبيق", {exact:true}).waitFor();

      // إسطبلي: البحث باسم الإسطبل مستقل عن حقل الخدمة، ويُحفظ مع المدينة عند الرجوع.
      // سرج (T-141): الجرس في رأس الدليل يفتح «الإشعارات»، و«رجوع» منها إلى الدليل لا إلى الرئيسية، لكل فئة. ومن صفحة فتحها بعدها يرجع خطوة خطوة.
      if (width === 390) for (const role of ["admin", "employee", "owner", "viewer", "visitor"]) {
        await open(`services&role=${role}`, "/stables");
        await page.locator("header .icon-button").click();
        await page.locator('.content[data-page="notifications"] > .section-heading h1').waitFor();
        await page.locator(".account-menu-toggle").click();
        await page.locator(".account-popover").getByRole("button", { name: "سجل العمليات", exact: true }).or(page.locator(".account-popover").getByRole("button", { name: "حسابي", exact: true })).first().click();
        if (await page.locator(".page-back").count()) { await page.locator(".page-back").click(); await page.locator('.content[data-page="notifications"]').waitFor(); }
        else await open(`services&role=${role}`, "/stables").then(() => page.locator("header .icon-button").click());
        await page.locator(".page-back").click();
        await page.locator('.content[data-page="directory"]').waitFor();
        assert.equal(new URL(page.url()).pathname, "/stables", `${role}: رجوع الإشعارات إلى الدليل`);
      }
      // الصفحات العامة الأخرى تبقى برأسها: «حسابي» مباشرة، لا جرس ولا قائمة إسطبل.
      if (width === 390) for (const route of ["/about", "/privacy", "/terms", "/delete-account"]) {
        await open("page-live-whatsapp", route);
        await page.locator("header .header-login", { hasText: "حسابي" }).waitFor();
        assert.equal(await page.locator("header .account-menu-toggle").count(), 0, route);
      }
      await open("directory-paged", "/stables");
      await page.getByRole("button", { name: "الرياض", exact: true }).click();
      await page.getByRole("button", { name: "عرض المزيد" }).click();
      await page.locator(".directory-card").nth(1).waitFor();
      assert.ok((await page.locator(".directory-card").allTextContents()).every(text => text.includes("الرياض")));
      await page.getByRole("searchbox",{name:"ابحث باسم الإسطبل أو المدينة",exact:true}).fill("الواحة");
      await page.getByRole("button", { name: "بحث", exact: true }).click();
      await page.locator(".directory-card", { hasText: "الواحة" }).click();
      await page.goBack();
      assert.equal(await page.getByRole("searchbox",{name:"ابحث باسم الإسطبل أو المدينة",exact:true}).inputValue(), "الواحة");
      assert.equal(await page.getByRole("button", { name: "الرياض", exact: true }).getAttribute("aria-pressed"), "true");
      const layerCalls = () => page.evaluate(() => window.__layerQA());

      // ---- الترحيب: ثلاثة اختيارات واضحة، والاختيار لا يفتح شيئاً قبل الدخول ----
      await open("tour-guest");
      await page.getByRole("button", {name:"تصفح الإسطبلات",exact:true}).click();
      await page.locator(".directory-search").waitFor();
      await page.goBack();
      const welcome = page.locator(".welcome");
      // إسطبلي: ثلاث أيقونات (مالك الإسطبل، مالك الخيل، الزائر). الضغط يوسّع مزايا نوع العضوية بالصور، وزر البدء في آخرها.
      // إسطبلي (توحيد الترحيب مع الموقع): «الزوّار» صارت «الزائر»، والمجموعة «اختر نوع العضوية» بدل «اختر فئتك» (قرار أمجد: «نوع العضوية»).
      // إسطبلي (الجولة ٣٢، D-01، الجدول الصف 20): «اختر نوع العضوية» عنوان ظاهر يسمّي المجموعة (كان aria-label فقط).
      await page.getByRole("region", { name: "اختر نوع العضوية", exact: true }).waitFor();
      assert.equal((await welcome.locator("h2#welcome-title").innerText()).trim(), "اختر نوع العضوية");
      assert.ok(await welcome.locator("h2#welcome-title").isVisible());
      const tile = (name) => welcome.locator(".choice-card", { hasText: name });
      for (const name of ["مالك الإسطبل", "مالك الخيل", "الزائر"]) await tile(name).waitFor();
      assert.equal(await welcome.locator(".choice-card").count(), 3);
      assert.equal(await welcome.locator(".choice-card[aria-expanded=true]").count(), 0, "لا فئة مفتوحة قبل الاختيار");
      // إسطبلي: زر الترحيب صار «دخول الأعضاء» (كان «دخول الأعضاء باستخدام Google») بعد إضافة الدخول بالبريد وكلمة المرور.
      await welcome.getByRole("button", { name: "تصفح الإسطبلات", exact: true }).waitFor();
      await fits("الترحيب"); await shot("welcome");
      // إسطبلي: الصفحة الرئيسية شاشة واحدة بلا تمرير، وكل عناصرها داخل الشاشة.
      const fold = await page.evaluate(() => {
        const main = document.querySelector("main"), bottom = (selector) => document.querySelector(selector).getBoundingClientRect().bottom;
        return { scroll: main.scrollHeight - main.clientHeight, links: bottom(".landing .welcome-links"), hero: document.querySelector(".landing-hero").getBoundingClientRect().height, height: innerHeight };
      });
      assert.ok(fold.scroll <= 1, `لا تمرير عمودي في الصفحة الرئيسية (${fold.scroll})`);
      assert.ok(fold.links <= fold.height + 1 && fold.hero >= 100, `كل العناصر داخل الشاشة والصورة ظاهرة ${JSON.stringify(fold)}`);
      await tile("مالك الإسطبل").click();
      const stablePanel = welcome.locator('[data-panel="stable"]');
      await stablePanel.waitFor();
      assert.equal(await tile("مالك الإسطبل").getAttribute("aria-expanded"), "true");
      // المزايا شريحة شريحة: بالسهمين والنقاط (والسحب على الجوال)، وكل شريحة بلقطتها.
      const dots = stablePanel.locator(".landing-dots button"), next = stablePanel.getByRole("button", { name: "التالي", exact: true }), back = stablePanel.getByRole("button", { name: "السابق", exact: true });
      assert.equal(await dots.count(), 6);
      assert.equal(await back.isDisabled(), true);
      const seen = [];
      for (let i = 0; i < 6; i++) {
        const image = stablePanel.locator(`.landing-shot[data-slide="${i}"] img`);
        await image.waitFor();
        await image.evaluate((img) => img.complete || new Promise((resolve) => { img.onload = img.onerror = resolve; }));
        assert.ok(await image.evaluate((img) => img.naturalWidth > 0), "لقطة الميزة تظهر");
        seen.push(await stablePanel.locator(".landing-caption b").innerText());
        if (i < 5) await next.click();
      }
      // إسطبلي: صار قسم «التحصيل» «الدفعات المستلمة» حسب القاموس (قرار أمجد ٢٩ نوفمبر).
      assert.deepEqual(seen, ["لوحة المتابعة", "الخيل والملّاك", "المخزون والتغذية", "المصروفات", "الدفعات المستلمة", "صفحة إسطبلك"]);
      assert.equal(await next.isDisabled(), true);
      await dots.nth(2).click();
      assert.equal(await stablePanel.locator(".landing-caption b").innerText(), "المخزون والتغذية");
      // السحب: في واجهة من اليمين لليسار، السحب لليمين يُظهر التالي.
      const swipe = (dx) => stablePanel.locator(".landing-slides").evaluate((el, d) => {
        const touch = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
        el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [touch(150)], changedTouches: [touch(150)] }));
        el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, touches: [], changedTouches: [touch(150 + d)] }));
      }, dx);
      await swipe(120);
      assert.equal(await stablePanel.locator(".landing-caption b").innerText(), "المصروفات");
      await swipe(-120);
      assert.equal(await stablePanel.locator(".landing-caption b").innerText(), "المخزون والتغذية");
      await fits("مزايا مالك الإسطبل"); await shot("welcome-stable");
      assert.equal(await page.evaluate(() => sessionStorage.getItem("stables.intent")), null, "عرض المزايا لا يحدد شيئًا");
      await stablePanel.getByRole("button", { name: /^أنشئ حساب إسطبلك/ }).click();
      await page.getByRole("dialog", { name: /^أهلًا بك في/ }).waitFor();
      assert.equal(await page.evaluate(() => sessionStorage.getItem("stables.intent")), "stable");
      // إسطبلي (الجولة ٣٣، D-02): «أنشئ حساب إسطبلك» يفتح نافذة الدخول على «إنشاء حساب جديد» بملاحظة «أنشئ حسابك أولًا، ثم أنشئ إسطبلك.»،
      // بلا أزرار دخول تجريبي؛ ومن أراد الدخول بحساب قائم يضغط «لديّ حساب: تسجيل الدخول» أولًا.
      const registerDialog = page.getByRole("dialog", { name: /^أهلًا بك في/ });
      await registerDialog.getByRole("heading", { name: "إنشاء حساب جديد", exact: true }).waitFor();
      await registerDialog.getByText("أنشئ حسابك أولًا، ثم أنشئ إسطبلك.", { exact: true }).waitFor();
      assert.equal(await registerDialog.locator(".demo-logins").count(), 0);
      await registerDialog.getByRole("button", { name: "لديّ حساب: تسجيل الدخول", exact: true }).waitFor();
      // إسطبلي: بعد اختيار الفئة يبقى شريط الضيف كاملًا ولا يظهر حساب عضو أو تبويب داخلي.
      assert.deepEqual(await page.getByRole("navigation",{name:"التنقل الرئيسي"}).getByRole("button").allTextContents(),
        // إسطبلي (الجولة ٢٥): توحيد المسميات: زر الشريط للضيف «تسجيل الدخول» (كان «الدخول»).
        // إسطبلي (الجولة ٣٣، D-11): زر الضيف الأول «الرئيسية» (كان «الترحيب»).
        ["الرئيسية","دليل الإسطبلات","تسجيل الدخول"]);
      assert.equal(await page.locator(".account-menu-toggle").count(),0);
      await page.getByRole("dialog", { name: /^أهلًا بك في/ }).getByRole("button", {name:/^(إغلاق|رجوع)$/}).click();
      await tile("مالك الخيل").click();
      // إسطبلي (الجولة ٣٠، قرار أمجد ٣ ديسمبر): «خيلك» لا تُكتب، والزر «ادخل لمتابعة الخيل».
      await welcome.locator('[data-panel="owner"]').getByRole("button", { name: /^ادخل لمتابعة الخيل/ }).waitFor();
      assert.equal(await welcome.locator('[data-panel="stable"]').count(), 0, "فئة واحدة مفتوحة");
      // داخل نافذة المزايا تبويبات أنواع العضوية الثلاثة. «الزائر» ← «تصفّح الإسطبلات» يفتح الدليل بلا تسجيل دخول.
      // إسطبلي: التبويبات باسم «أنواع العضوية» (كان «الفئات»)، والتبويب «الزائر» (كان «الزوّار»).
      await page.getByRole("tablist", { name: "أنواع العضوية", exact: true }).waitFor();
      await page.getByRole("tab", { name: "الزائر", exact: true }).click();
      await welcome.locator('[data-panel="visitor"]').getByRole("button", { name: /^تصفّح الإسطبلات/ }).click();
      // إسطبلي: عنوان الدليل المعتمد.

      await page.getByRole("heading", { name: "دليل الإسطبلات", exact: true }).waitFor();
      assert.equal(new URL(page.url()).pathname, "/stables");
      const list = page.getByRole("list", { name: "الإسطبلات المنشورة" });
      await list.getByRole("listitem").nth(2).waitFor();
      // الترتيب بالمدينة ثم الاسم، ومعيار الترتيب مذكور في الشاشة.
      assert.deepEqual(await list.locator("b").allInnerTexts(), ["إسطبل البادية", "إسطبل الواحة", "مربط الصافنات"], "الرياض (البادية ثم الواحة) ثم جدة");
      await page.getByText("مرتبة حسب المدينة ثم الاسم.").waitFor();
      const city = page.getByRole("group", { name: "المدينة" });
      assert.deepEqual(await city.locator("button").allTextContents(), ["الكل", "الرياض", "جدة"]);
      await city.getByText("جدة").click();
      await page.waitForFunction(() => document.querySelectorAll(".directory-card").length === 1);
      await list.getByRole("link", { name: /الصافنات/ }).click();
      await page.goBack();
      assert.equal(await city.getByText("جدة").getAttribute("aria-pressed"), "true");
      await page.getByRole("searchbox",{name:"ابحث باسم الإسطبل أو المدينة",exact:true}).fill("الواحة");
      await page.getByRole("button", {name:"بحث", exact:true}).click();
      await page.getByText("لا نتائج", {exact:true}).waitFor();
      await page.getByRole("searchbox",{name:"ابحث باسم الإسطبل أو المدينة",exact:true}).fill("");
      await city.getByText("الكل").click();
      await list.getByRole("listitem").nth(2).waitFor();
      await fits("الدليل"); await shot("directory");
      // البحث يوحّد الهمزات والتاء المربوطة و«ال».
      const search = page.getByRole("searchbox", { name: "ابحث باسم الإسطبل أو المدينة" });
      await search.fill("الباديه"); await page.getByRole("button", { name: "بحث", exact: true }).click();
      await list.getByRole("listitem").first().waitFor();
      assert.deepEqual(await list.locator("b").allInnerTexts(), ["إسطبل البادية"]);
      await search.fill("جده"); await page.getByRole("button", { name: "بحث", exact: true }).click();
      await page.waitForFunction(() => document.querySelector(".directory-list b")?.textContent === "مربط الصافنات");
      await search.fill("لا يوجد"); await page.getByRole("button", { name: "بحث", exact: true }).click();
      await page.getByText("لا نتائج").waitFor();
      await search.fill(""); await list.getByRole("listitem").nth(2).waitFor();
      // إسطبلي: البحث بخانة فارغة أو بنفس الكلمة مرة ثانية يعيد القائمة (كان يبقى «جارٍ التحميل…» للأبد).
      const searchButton = page.getByRole("button", { name: "بحث", exact: true });
      await searchButton.click(); await list.getByRole("listitem").nth(2).waitFor();
      await search.fill("الرياض"); await searchButton.click();
      await page.waitForFunction(() => document.querySelectorAll(".directory-list li").length === 2);
      await searchButton.click(); await page.waitForTimeout(150);
      await page.waitForFunction(() => document.querySelectorAll(".directory-list li").length === 2);
      assert.equal(await page.getByText("جارٍ التحميل…").count(), 0, "البحث بنفس الكلمة لا يعلق");
      // إسطبلي: «إسطبل الواحة» يعيد الواحة وحدها (كان يعيد كل «إسطبل …»).
      await search.fill("إسطبل الواحة"); await searchButton.click();
      await page.waitForFunction(() => document.querySelectorAll(".directory-list li").length === 1);
      assert.deepEqual(await list.locator("b").allInnerTexts(), ["إسطبل الواحة"]);
      // إسطبلي: الرجوع من صفحة إسطبل يعيد الدليل بكلمة البحث ونتائجه.
      await search.fill("الرياض"); await searchButton.click();
      await page.waitForFunction(() => document.querySelectorAll(".directory-list li").length === 2);
      await list.getByRole("link", { name: /إسطبل البادية/ }).click();
      await page.getByRole("heading", { name: "إسطبل البادية", exact: true }).waitFor();
      // لا خدمات حجز ولا تواصل منشور: الزر لا يعد بحجز، ولا «تواصل معه مباشرة».
      await page.getByRole("button", { name: "انضم كزائر", exact: true }).waitFor();
      assert.equal(await page.getByText("تواصل معه مباشرة").count(), 0);
      await page.goBack();
      // إسطبلي: عنوان الدليل المعتمد.

      await page.getByRole("heading", { name: "دليل الإسطبلات", exact: true }).waitFor();
      assert.equal(await search.inputValue(), "الرياض");
      assert.equal(await list.getByRole("listitem").count(), 2, "النتائج كما كانت");
      await search.fill(""); await list.getByRole("listitem").nth(2).waitFor();

      // ---- صفحة الإسطبل العامة: معلوماته، خدماته للاطلاع، زر رئيسي واحد، وواتساب لمن نشر رقمه فقط ----
      await list.getByRole("link", { name: /إسطبل الواحة/ }).click();
      await page.getByRole("heading", { name: "إسطبل الواحة", exact: true }).waitFor();
      assert.ok(await page.locator(".service-list").evaluate(el => !!(el.compareDocumentPosition(document.querySelector(".public-actions")) & Node.DOCUMENT_POSITION_FOLLOWING)));
      await page.getByRole("link",{name:"الموقع على الخريطة"}).waitFor();
      assert.equal(new URL(page.url()).pathname, "/s/qa_public_a");
      assert.equal(await page.locator("main .button.gold").count(), 1, "زر رئيسي واحد في صفحة الإسطبل");
      const services = page.getByRole("region", { name: "خدمات الحجز" });
      // إسطبلي: سعر الزائر بخانتين عشريتين كبقية التطبيق (كان «150 ر.س» هنا و«150.00» داخل التطبيق).
      assert.match(plain(await services.innerText()), /ركوب الخيل[\s\S]*60 دقيقة[\s\S]*150\.00 ر\.س[\s\S]*زيارة الإسطبل[\s\S]*مجانًا/);
      assert.equal(await page.getByRole("link", { name: /تواصل عبر واتساب/ }).getAttribute("href"), "https://wa.me/966500000001");
      assert.equal(await page.getByText("شريك التجربة").count(), 0, "الشارات مخفية الآن (D-128، P-080)");
      await fits("صفحة الإسطبل"); await shot("public-page");
      // بلا تسجيل دخول: «انضم كزائر» يطلب الدخول أولاً ولا ينضم.
      await page.getByRole("button", { name: "احجز زيارتك", exact: true }).click();
      await page.getByRole("dialog", { name: "تسجيل الدخول", exact: true }).waitFor();
      assert.deepEqual((await layerCalls()).filter((c) => c[0] === "join"), []);
      await page.getByRole("dialog", { name: "تسجيل الدخول", exact: true }).getByRole("button", {name:/^(إغلاق|رجوع)$/}).click();
      // إسطبلي (E-27): علامة النافذة تُزال من سجل المتصفح بعد إغلاقها، ثم يُفتح العنوان التالي.
      await page.waitForFunction(() => !history.state?.stablesOverlay);
      await page.evaluate(() => { history.pushState({}, "", "/s/qa_public_b"); dispatchEvent(new PopStateEvent("popstate")); });
      await page.getByRole("heading", { name: "مربط الصافنات", exact: true }).waitFor();
      assert.equal(await page.getByRole("link", { name: /تواصل عبر واتساب/ }).count(), 0, "لا زر واتساب لمن لم ينشر رقمه");
      // إسطبلي (الجولة ٣٣، D-08): رابط الموقع الإلكتروني في الصفحة العامة «الموقع الإلكتروني» (كان «موقع الإسطبل»).
      assert.equal(await page.getByRole("link", { name: "الموقع الإلكتروني" }).getAttribute("href"), "https://example.org");
      await page.evaluate(() => { history.pushState({}, "", "/s/qa_missing_x"); dispatchEvent(new PopStateEvent("popstate")); });
      await page.getByText("هذه الصفحة غير منشورة").waitFor();

      // إسطبلي (العطل 91): الشعار متداخل مع الغلاف، والاسم كله تحت الصورة، في المظهرين وبالخط المكبّر.
      for (const theme of ["dark", "light"]) {
        await page.evaluate((value) => localStorage.setItem("stables.theme", value), theme);
        await open("tour-guest&coverPage=1", "/s/qa_public_a");
        await page.locator(".public-cover").waitFor(); await page.locator(".public-head img").waitFor();
        for (const zoom of [1, 1.3]) {
          await textZoom(page, zoom);
          const head = await page.evaluate(() => { const box = (q) => document.querySelector(q).getBoundingClientRect(); return { cover: box(".public-cover").bottom, name: box(".public-head h1").top, logoTop: box(".public-head .stable-avatar").top, logoBottom: box(".public-head .stable-avatar").bottom }; });
          assert.ok(head.name >= head.cover, `اسم الإسطبل فوق الغلاف (${width}، ${theme}، ${zoom}): ${JSON.stringify(head)}`);
          assert.ok(head.logoTop < head.cover - 10 && head.logoBottom > head.cover, `الشعار متداخل مع الغلاف: ${JSON.stringify(head)}`);
          await shot(`public-cover-${theme}-${zoom}`);
        }
      }
      await page.evaluate(() => localStorage.removeItem("stables.theme"));

      // ---- رابط الدعوة: قبل الدخول اسم الإسطبل ونوع الدعوة فقط، والرابط غير الصالح يقول ما العمل ----
      // إسطبلي (العطل 69): الدعوة المحفوظة على الجوال تُنسى حين يقول الخادم إنها غير صالحة، ويبقى حفظها مع الصالحة ومع تعذر الاتصال.
      const keepInvite = (token) => page.evaluate((path) => localStorage.setItem("stables.invite.open", JSON.stringify({ path, at: Date.now() })), "/i/" + token);
      const keptInvite = () => page.evaluate(() => !!localStorage.getItem("stables.invite.open"));
      await keepInvite("QAvalid".padEnd(43, "a"));
      await open("tour-guest", "/i/" + "QAvalid".padEnd(43, "a"));
      await page.getByRole("heading", { name: "إسطبل الواحة", exact: true }).waitFor();
      assert.equal(await keptInvite(), true, "دعوة صالحة تبقى حتى تُقبل أو تُترك");
      // إسطبلي (س-41): شعار الإسطبل في صفحة دعوته.
      assert.match(await page.locator(".invite-hero .stable-avatar img").getAttribute("src"), /^data:image/);
      await page.getByText("مالك خيل", { exact: true }).waitFor();
      await page.getByRole("button", { name: "تسجيل الدخول للمتابعة", exact: true }).waitFor();
      assert.equal(await page.getByRole("button", { name: "قبول الدعوة والدخول" }).count(), 0);
      assert.deepEqual((await layerCalls()).filter((c) => c[0] === "accept"), [], "المعاينة لا تستهلك الدعوة");
      await fits("الدعوة"); await shot("invite");
      await keepInvite("QAgone".padEnd(43, "a"));
      await open("tour-guest", "/i/expired-token");
      await page.getByText("هذا الرابط لم يعد صالحًا").waitFor();
      assert.equal(await keptInvite(), false, "رابط ميت لا يعود مع كل فتح للتطبيق");
      await page.getByText(/اطلب من إسطبلك رابطًا جديدًا/).waitFor();
      // بحساب: شاشة تأكيد باسم الإسطبل ثم القبول.
      await open("layer-account", "/i/" + "QAvalid".padEnd(43, "b"));
      await page.getByRole("button", { name: "قبول الدعوة والدخول", exact: true }).click();
      await page.waitForFunction(() => window.__layerQA().some((c) => c[0] === "accept"));
      assert.deepEqual((await layerCalls()).filter((c) => c[0] === "accept"), [["accept", "QAvalid".padEnd(43, "b")]]);
      // إسطبلي: تعذر الاتصال عند فتح الدعوة ليس «رابطاً غير صالح»: رسالة اتصال وإعادة محاولة.
      await keepInvite("QAfail".padEnd(43, "d"));
      await open("tour-guest", "/i/" + "QAfail".padEnd(43, "d"));
      await page.getByText("تعذر فتح الدعوة").waitFor();
      assert.equal(await keptInvite(), true, "تعذر الاتصال لا يُنسي الدعوة");
      assert.equal(await page.getByText("هذا الرابط لم يعد صالحًا").count(), 0);
      await page.getByRole("button", { name: "إعادة المحاولة", exact: true }).click();
      await page.getByRole("heading", { name: "إسطبل الواحة", exact: true }).waitFor();
      // إسطبلي: من فتح رابطاً قبله من قبل وهو مسجل الدخول يدخل إسطبله (يُرسل القبول مرة، والخادم يقبله له وحده).
      await open("layer-account", "/i/" + "QAused".padEnd(43, "e"));
      await page.waitForFunction(() => window.__layerQA().some((c) => c[0] === "accept" && c[1].startsWith("QAused")));
      await page.waitForFunction(() => location.pathname === "/");
      // ورابط لم يعد صالحاً فعلاً: الرسالة.
      await open("layer-account", "/i/" + "QAgone".padEnd(43, "f"));
      await page.getByText("هذا الرابط لم يعد صالحًا").waitFor();

      // إسطبلي: تسجيل الدخول من صفحة الإسطبل يعيد النموذج لنفس الصفحة والجهتين المتاحتين للزائر.
      await open("tour-guest", "/s/qa_public_a");
      await page.getByRole("button",{name:"إرسال بلاغ أو ملاحظة"}).click();
      const login = page.getByRole("dialog",{name:"تسجيل الدخول",exact:true});
      await login.getByLabel("البريد الإلكتروني",{exact:true}).fill("member@example.test");
      await login.getByLabel("كلمة المرور",{exact:true}).fill("correct-horse-1");
      await login.getByRole("button",{name:"تسجيل الدخول",exact:true}).click();
      const returned = page.getByRole("dialog",{name:"إرسال بلاغ أو ملاحظة"});
      await returned.getByLabel("نوع البلاغ").selectOption("suggestion");
      await returned.getByLabel("الجهة المستلمة").selectOption({label:"إدارة هذا الإسطبل"});
      await returned.getByLabel("ما اقتراحك؟").fill("اقتراح تجريبي للإسطبل");
      await returned.getByRole("button",{name:"إرسال البلاغ"}).click();
      await returned.getByLabel("رقم المتابعة").waitFor();
      assert.deepEqual((await layerCalls()).find(c=>c[0]==="report").slice(3),["/s/qa_public_a","suggestion","stable","qa_public_a"]);
      // إسطبلي (الجولة ٣٢، C-07، الصف 183): اسم واحد «إرسال بلاغ أو ملاحظة».
      // ---- «عن إسطبلي» بسطر الشفافية، و«إرسال بلاغ أو ملاحظة» برقم متابعة بلا تكرار ----
      await open("layer-account", "/about");
      await page.getByRole("heading", { name: "عن إسطبلي", exact: true }).waitFor();
      assert.match(await page.getByRole("region", { name: "الشفافية" }).innerText(), /مشرف المنصة يرى اسم الإسطبل/);
      await page.getByRole("button", { name: "إرسال بلاغ أو ملاحظة", exact: true }).click();
      const report = page.getByRole("dialog", { name: "إرسال بلاغ أو ملاحظة", exact: true });
      await report.getByRole("button", { name: "إرسال البلاغ", exact: true }).click();
      await report.getByRole("alert").waitFor();
      await report.getByLabel("نوع البلاغ").selectOption("problem");
      await report.getByLabel("ماذا حدث؟").fill("الصفحة لا تفتح عند الضغط على الزر");
      await report.getByRole("button", { name: "إرسال البلاغ", exact: true }).click();
      await report.getByLabel("رقم المتابعة").waitFor();
      assert.equal(await report.getByLabel("رقم المتابعة").innerText(), "QA2345BC");
      await fits("البلاغ"); await shot("report");

      // إسطبلي: الحساب عضو في إسطبل وله لوحة منصة عند الدخول من الرئيسية.
      // إسطبلي: اختيار «إسطبلاتي» يلغي قصد الإنشاء السابق حتى أثناء تجديد العضوية.
      await page.evaluate(() => sessionStorage.setItem("stables.intent", "stable"));
      await open("stable-pick&platform=admin");
      await page.getByRole("heading", { name: "إدارة المنصة", exact: true }).waitFor();
      await page.getByRole("button", { name: "إسطبلاتي", exact: true }).click();
      await page.getByRole("main", { name: "اختيار الإسطبل" }).getByRole("heading", { name: "اختر الإسطبل" }).waitFor();
      assert.equal(new URL(page.url()).pathname, "/");
      assert.equal(await page.evaluate(() => sessionStorage.getItem("stables.intent")), null);

      // ---- لوحة المشرف: عدادات الوارد وقائمة الإسطبلات بأعداد فقط، وغير المشرف يُرفض ----
      await open("layer-account", "/platform");
      await page.getByRole("heading", { name: "إدارة المنصة", exact: true }).waitFor();
      assert.match(plain(await page.getByLabel("عدادات الوارد").innerText()), /2[\s\S]*إسطبلات جديدة[\s\S]*1[\s\S]*صفحات للمراجعة[\s\S]*1[\s\S]*بلاغات جديدة/);
      await fits("لوحة المشرف"); await shot("platform-inbox");
      await page.getByRole("tab",{name:/^البلاغات/}).click();
      await page.getByLabel("تصفية حسب النوع").selectOption("suggestion");
      await page.getByText("اقتراح تجريبي للمنصة").waitFor();
      assert.equal(await page.getByText("مشكلة تجريبية في الصفحة").count(),0);
      await page.getByRole("tab", { name: /^الإسطبلات/ }).click();
      const row = page.locator('[data-stable="qa_public_a"]');
      await row.waitFor();
      assert.match(plain(await row.innerText()), /إسطبل الواحة[\s\S]*منشورة[\s\S]*الرياض · الثمامة[\s\S]*الخيل[\s\S]*6[\s\S]*الأعضاء[\s\S]*4/);
      await fits("قائمة الإسطبلات"); await shot("platform-stables");
      await open("layer-account&platform=denied", "/platform");
      await page.getByText("هذه الصفحة لإدارة المنصة فقط").waitFor();
      assert.equal(await page.getByRole("tab").count(), 0, "غير المشرف لا يرى أقسام اللوحة");
      await open("tour-guest", "/platform"); // بلا حساب: يُطلب الدخول أولاً
      await page.locator("main").getByRole("button", { name: "تسجيل الدخول", exact: true }).waitFor();
      assert.equal(await page.getByRole("tab").count(), 0);

      // ---- بوابة الإسطبل: شعار يُصغَّر في المتصفح قبل الإرسال، و«أنا مالك خيل» يفتح لصق رابط الدعوة ----
      await open("stable-create");
      const create = page.getByRole("main", { name: "إنشاء إسطبل", exact: true });
      await create.getByLabel("اسم الإسطبل").fill("إسطبل بشعار");
      await create.getByLabel("المدينة", { exact: true }).fill("الخبر");
      await create.getByLabel("الشعار", { exact: true }).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png(1400, 900, [40, 90, 160]) });
      await create.locator(".stable-preview img").waitFor();
      const size = await create.locator(".stable-preview img").evaluate((img) => new Promise((done) => { const i = new Image(); i.onload = () => done([i.naturalWidth, i.naturalHeight]); i.src = img.src; }));
      assert.deepEqual(size, [512, 329], "الشعار يُصغَّر حتى ٥١٢ بكسل مع حفظ النسبة");
      await create.getByLabel("الشعار", { exact: true }).setInputFiles({ name: "page.html", mimeType: "text/html", buffer: Buffer.from("<html></html>") });
      await create.getByRole("alert").filter({ hasText: "اختر صورة JPG أو PNG أو WebP" }).waitFor();
      await create.getByLabel("وصف الإسطبل وخدماته").fill("إيواء وتدريب ودروس ركوب للمبتدئين");
      // إسطبلي (الجولة ٣٣، D-08): اسم حقل الرابط «رابط الموقع على الخريطة» (كان «رابط موقع الإسطبل على الخريطة»).
      await create.getByLabel("رابط الموقع على الخريطة").fill("https://maps.app.goo.gl/QAstable1");
      await create.getByText("تم تحديد الموقع").waitFor();
      await fits("إنشاء بشعار"); await shot("create-with-logo");
      await create.getByRole("button", { name: "إنشاء الإسطبل", exact: true }).click();
      await page.getByRole("navigation", { name: "التنقل الرئيسي" }).waitFor();
      const sent = (await page.evaluate(() => window.__stableDetailsQA)).at(-1);
      assert.deepEqual([sent.name, sent.city, sent.logo, sent.description, sent.mapUrl], ["إسطبل بشعار", "الخبر", "data:image/png;base64,", "إيواء وتدريب ودروس ركوب للمبتدئين", "https://maps.app.goo.gl/QAstable1"]);
      // المدير: روابط الدعوة (نسخ ومشاركة واتساب بنص جاهز)، والصفحة العامة (وصف ثم نشر مباشر، D-128).
      await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
      // إسطبلي: القسم اسمه «الأعضاء» في كل مكان، وحقل الدعوة «نوع الدعوة».
      await page.getByRole("button", { name: "الأعضاء", exact: true }).click();
      const invites = page.getByRole("region", { name: "روابط الدعوة" });
      await invites.getByText("لا دعوات مفتوحة", { exact: false }).waitFor();
      await invites.getByLabel("نوع الدعوة").selectOption("employee");
      assert.equal(await page.getByRole("button", { name: "تسجيل عضو", exact: true }).count(), 0, "خارج المحاكي ينضم العضو برابط الدعوة");
      await invites.getByLabel("اسم المدعو (اختياري)").fill("سالم");
      await invites.getByRole("button", { name: "إنشاء رابط دعوة", exact: true }).click();
      const fresh = invites.getByLabel("رابط الدعوة الجديد");
      await fresh.waitFor();
      assert.match(await fresh.locator(".link-box").innerText(), /^http:\/\/127\.0\.0\.1:\d+\/i\/[A-Za-z0-9_-]{43}$/);
      const share = await fresh.getByRole("link", { name: /إرسال عبر واتساب/ }).getAttribute("href");
      // إسطبلي (الجولة ٢٥): توحيد المسميات: نوع العضوية «موظف» (كان «موظف التشغيل»).
      assert.match(decodeURIComponent(share), /^https:\/\/wa\.me\/\?text=السلام عليكم، سالم\. يدعوك إسطبل الفحص للانضمام بصفة موظف عبر إسطبلي[\s\S]*صالح حتى[\s\S]*\/i\//);
      await invites.locator("[data-invite]").getByText("سالم").waitFor();
      await fits("روابط الدعوة"); await shot("invites");
      await invites.getByRole("button", { name: "إلغاء الدعوة", exact: true }).click();
      await invites.locator("[data-confirm-cancel]").click();
      await invites.getByText("لا دعوات مفتوحة", { exact: false }).waitFor();
      await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
      await page.locator(".account-popover").getByRole("button", { name: "حسابي", exact: true }).click();
      // إسطبلي: صار زر القائمة «الصفحة العامة» (الجولة ١٠ب)، والنافذة باقية «الصفحة العامة».
      await page.getByRole("button", { name: "الصفحة العامة", exact: true }).click();
      const pageSheet = page.getByRole("dialog", { name: "الصفحة العامة", exact: true });
      await pageSheet.getByText("مسودة", { exact: true }).waitFor();
      await pageSheet.getByRole("button", { name: "نشر الصفحة", exact: true }).click();
      await pageSheet.getByRole("alert").filter({ hasText: "اكتب وصفًا قصيرًا" }).waitFor();
      // إسطبلي: اسم حقل وصف الصفحة العامة «التعريف بالإسطبل».
      // إسطبلي (الجولة ٣٢، B-18، الصف 159): الحقل إلزامي بعلامة «*» وعدّاد «{n}/300» وحد 300 حرف، فاسمه يبدأ بـ«التعريف بالإسطبل» ويتبعه العدّاد (كان الاسم وحده).
      const about = pageSheet.getByRole("textbox", { name: /^التعريف بالإسطبل/ });
      assert.equal(await about.getAttribute("maxlength"), "300");
      assert.equal(await about.evaluate((el) => el.required), true);
      await pageSheet.locator("label.field", { hasText: "التعريف بالإسطبل" }).locator("b", { hasText: "*" }).waitFor();
      await about.fill("إيواء ودروس ركوب");
      assert.match(await pageSheet.locator("label.field", { hasText: "التعريف بالإسطبل" }).locator(".field-counter").innerText(), /16\/300/);
      await pageSheet.getByRole("button", { name: "نشر الصفحة", exact: true }).click();
      await pageSheet.getByText("نُشرت الصفحة، وهي ظاهرة الآن في دليل الإسطبلات").waitFor();
      await pageSheet.locator(".pill", { hasText: "منشورة" }).waitFor();
      await fits("الصفحة العامة"); await shot("page-panel");
      // إسطبلي: ما سحبه المدير بنفسه «مسحوبة» (لا «مخفية» بلون الإخفاء).
      await pageSheet.getByRole("button", { name: "سحب الصفحة العامة", exact: true }).click();
      await pageSheet.getByRole("button", { name: "تأكيد السحب", exact: true }).click();
      await pageSheet.locator(".pill", { hasText: "مسحوبة" }).waitFor();
      assert.equal(await pageSheet.locator(".pill.red").count(), 0);
      // إسطبلي: «تعديل بيانات الإسطبل» يفتح «بيانات الإسطبل» نفسها (كان يغلق اللوحة فقط).
      await pageSheet.getByRole("button", { name: "تعديل بيانات الإسطبل", exact: true }).click();
      await page.getByRole("dialog", { name: "بيانات الإسطبل", exact: true }).getByLabel("اسم الإسطبل").waitFor();
      await page.getByRole("dialog", { name: "بيانات الإسطبل", exact: true }).getByRole("button", {name:/^(إغلاق|رجوع)$/}).click();
      await open("stable-create");
      await page.getByRole("button", { name: "أنا مالك خيل ووصلني رابط دعوة", exact: true }).click();
      const owner = page.getByRole("main", { name: "مالك خيل", exact: true });
      await owner.getByRole("button", { name: "فتح الدعوة", exact: true }).click();
      await owner.getByRole("alert").filter({ hasText: "الصق رابط الدعوة" }).waitFor();
      await owner.getByLabel("رابط الدعوة").fill(`https://istabli.example/i/${"QAvalid".padEnd(43, "c")}?x=1`);
      await owner.getByRole("button", { name: "فتح الدعوة", exact: true }).click();
      await page.getByRole("heading", { name: "إسطبل الواحة", exact: true }).waitFor();
      assert.equal(new URL(page.url()).pathname, "/i/" + "QAvalid".padEnd(43, "c"));
      await fits("مالك خيل");
      // ---- إسطبلي: حساب له إسطبل واحد يرى شاشة إسطبلاته (لا «أكثر من إسطبل»)، و«عندي إسطبل» يفتح «أنشئ إسطبلك» ----
      await open("stable-one");
      const pick = page.getByRole("main", { name: "اختيار الإسطبل", exact: true });
      await pick.getByText("افتح إسطبلك من القائمة، أو أنشئ إسطبلًا جديدًا.", { exact: false }).waitFor();
      assert.equal(await pick.getByText("أكثر من إسطبل", { exact: false }).count(), 0);
      await page.evaluate(() => sessionStorage.setItem("stables.intent", "stable"));
      await open("stable-one");
      await page.getByRole("main", { name: "إنشاء إسطبل", exact: true }).waitFor();
      await page.evaluate(() => sessionStorage.removeItem("stables.intent"));

      // ---- إسطبلي: رقم واتساب منشور وخيار المسودة ملغى: زر السحب الفوري ظاهر ----
      await open("page-live-whatsapp");
      await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
      await page.locator(".account-popover").getByRole("button", { name: "حسابي", exact: true }).click();
      // إسطبلي: صار زر القائمة «الصفحة العامة» (الجولة ١٠ب)، والنافذة باقية «الصفحة العامة».
      await page.getByRole("button", { name: "الصفحة العامة", exact: true }).click();
      const livePanel = page.getByRole("dialog", { name: "الصفحة العامة", exact: true });
      await livePanel.getByText("منشورة", { exact: true }).waitFor();
      await livePanel.getByRole("button", { name: "سحب رقم واتساب من الصفحة", exact: true }).waitFor();

      // ---- إسطبلي (D-128، P-080): الشارات مخفية في لوحة المشرف؛ حدودها في الخادم يفحصها layers-server-check ----
      await open("layer-account", "/platform");
      await page.getByRole("tab", { name: /^الإسطبلات/ }).click();
      await page.locator('[data-stable="qa_public_a"]').waitFor();
      assert.equal(await page.getByRole("button", { name: /الشارات/ }).count(), 0);
      await page.getByRole("tab", { name: "نص الشفافية", exact: true }).waitFor();

      // ---- إسطبلي: «بيانات الإسطبل» للمدير الأساسي: الشعار يظهر بعد حفظه، و«جرّب ببيانات تجريبية» بتأكيد وشريط ----
      await open("none&primary=1");
      await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
      await page.locator(".account-popover").getByRole("button", { name: "حسابي", exact: true }).click();
      assert.equal(await page.getByRole("button", { name: "مغادرة هذا الإسطبل", exact: true }).count(), 0, "المدير الأساسي لا يغادر");
      await page.getByRole("button", { name: "بيانات الإسطبل", exact: true }).click();
      const settings = page.getByRole("dialog", { name: "بيانات الإسطبل", exact: true });
      await settings.getByText("بلا شعار: يظهر الحرف الأول").waitFor();
      await settings.getByLabel("الشعار", { exact: true }).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png(300, 300, [10, 120, 60]) });
      await settings.getByText("شعار الإسطبل", { exact: true }).waitFor();
      await settings.getByRole("button", { name: "جرّب ببيانات تجريبية", exact: true }).click();
      await settings.getByRole("alertdialog", { name: "تأكيد إضافة البيانات التجريبية" }).waitFor();
      assert.equal(await page.locator(".sample-banner").count(), 0, "لا شيء قبل التأكيد");
      await settings.getByRole("button", { name: "أضفها", exact: true }).click();
      await page.locator(".sample-banner").filter({ hasText: "بيانات تجريبية" }).waitFor();
      await fits("شريط البيانات التجريبية"); await shot("sample-banner");
      await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
      await page.locator(".account-popover").getByRole("button", { name: "حسابي", exact: true }).click();
      await page.getByRole("button", { name: "بيانات الإسطبل", exact: true }).click();
      await settings.getByRole("button", { name: "مسح البيانات التجريبية", exact: true }).click();
      await settings.getByRole("button", { name: "امسحها", exact: true }).click();
      await page.locator(".sample-banner").waitFor({ state: "detached" });
      // إسطبلي: التعبئة صارت على مرحلتين، فتسأل النافذة أولًا عن تعبئة لم تكتمل. ترتيب التعبئة ثم المسح، ومرة واحدة لكل منهما، لم يتغير.
      const sampleCalls = (await layerCalls()).filter((c) => c[0] === "sample");
      assert.deepEqual(sampleCalls.filter((c) => c[1] !== "status"), [["sample", "fill"], ["sample", "clear"]]);
      assert.ok(sampleCalls.filter((c) => c[1] === "status").length <= 2, "استعلامات حالة التعبئة محدودة");
      // ---- إسطبلي: زر الرجوع يغلق النافذة المفتوحة أولاً ولا يغادر التطبيق ----
      await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
      await page.locator(".account-popover").getByRole("button", { name: "حسابي", exact: true }).click();
      await page.getByRole("button", { name: "بيانات حسابي", exact: true }).click();
      const profileForm = page.getByRole("dialog", { name: "بيانات حسابي", exact: true });
      await profileForm.waitFor();
      const before = page.url();
      await page.goBack();
      await profileForm.waitFor({ state: "detached" });
      assert.equal(page.url(), before, "بقي في التطبيق");
      await page.getByRole("navigation", { name: "التنقل الرئيسي" }).waitFor();

      // ---- إسطبلي: عضو غير المدير الأساسي يغادر الإسطبل بتأكيد ----
      await open("none");
      await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
      await page.locator(".account-popover").getByRole("button", { name: "حسابي", exact: true }).click();
      await page.getByRole("button", { name: "مغادرة هذا الإسطبل", exact: true }).click();
      const leave = page.getByRole("dialog", { name: "مغادرة هذا الإسطبل", exact: true });
      await leave.getByText(/يختفي/).waitFor();
      // إسطبلي (الجولة ٣٢، DC-01، الجدول الصف 32): زر التأكيد زر خطر باسم الفعل «مغادرة هذا الإسطبل» ومعه «تراجع» (كان «تأكيد العملية»).
      assert.equal(await leave.getByRole("button", { name: "تأكيد العملية", exact: true }).count(), 0);
      await leave.getByRole("button", { name: "تراجع", exact: true }).waitFor();
      assert.match(await leave.getByRole("button", { name: "مغادرة هذا الإسطبل", exact: true }).getAttribute("class"), /danger/);
      await leave.getByRole("button", { name: "مغادرة هذا الإسطبل", exact: true }).click();
      await page.waitForFunction(() => window.__layerQA().some((c) => c[0] === "leave"));
      await page.waitForFunction(() => window.__stableQA().calls.some((c) => c[0] === "select" && c[1] === null));

      // ---- إسطبلي: «رابط جديد» ينشئ الرابط أولاً ثم يلغي القديم، ونوع الدعوة يشرح ما يحصل عليه المدعو ----
      await open("stable-create&inviteOwner=1");
      const made = page.getByRole("main", { name: "إنشاء إسطبل", exact: true });
      await made.getByLabel("اسم الإسطبل").fill("إسطبل الروابط");
      await made.getByLabel("المدينة", { exact: true }).fill("الرياض");
      await made.getByLabel("الشعار", { exact: true }).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png(64, 64, [40, 90, 160]) });
      await made.locator(".stable-preview img").waitFor();
      await made.getByLabel("وصف الإسطبل وخدماته").fill("إيواء وتدريب ودروس ركوب للمبتدئين");
      // إسطبلي (الجولة ٣٣، D-08): اسم حقل الرابط «رابط الموقع على الخريطة» (كان «رابط موقع الإسطبل على الخريطة»).
      await made.getByLabel("رابط الموقع على الخريطة").fill("https://maps.app.goo.gl/QAstable1");
      await made.getByRole("button", { name: "إنشاء الإسطبل", exact: true }).click();
      await page.getByRole("navigation", { name: "التنقل الرئيسي" }).waitFor();
      await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
      await page.getByRole("button", { name: "الأعضاء", exact: true }).click();
      const panel = page.getByRole("region", { name: "روابط الدعوة" });
      await panel.getByLabel("نوع الدعوة").selectOption("viewer");
      // إسطبلي: دعوة الوكيل تتطلب اختيار سجل المالك، حتى إذا كان المالك مرتبطًا بحسابه.
      // إسطبلي (الجولة ٣٣، الصف 177): وصف وكيل المالك بلا «ويحجز لها» (كان «…وحسابها، ويحجز لها ويقبل…»).
      await panel.getByText("يتابع خيل المالك وحسابها، ويقبل عروض الإيواء والخدمات، وتصله إشعاراتها.",{exact:true}).waitFor();
      assert.ok(await panel.getByRole("button",{name:"إنشاء رابط دعوة",exact:true}).isDisabled());
      await panel.getByLabel("سجل المالك (لتظهر له خيله)").selectOption("invite-owner");
      await panel.getByRole("button", { name: "إنشاء رابط دعوة", exact: true }).click();
      await panel.getByLabel("رابط الدعوة الجديد").waitFor();
      await page.evaluate(() => window.__forgetInviteTokens());
      await panel.getByRole("button", { name: "إنشاء رابط دعوة", exact: true }).click();
      await panel.getByRole("button", { name: "رابط جديد", exact: true }).first().click();
      await page.waitForFunction(() => window.__layerQA().some((c) => c[0] === "revoke"));
      const order = (await layerCalls()).filter((c) => c[0] === "invite" || c[0] === "revoke").map((c) => c[0]);
      assert.deepEqual(order.slice(-2), ["invite", "revoke"], "الرابط الجديد قبل إلغاء القديم");

      // ---- إسطبلي: مرشح «حسب المالك» لا ينتقل إلى الإسطبل الآخر (كانت قائمة خيله تبدو فارغة) ----
      await open("stable-pick");
      await page.getByRole("main", { name: "اختيار الإسطبل", exact: true }).getByRole("button", { name: /إسطبل الريان/ }).click();
      await page.getByRole("navigation", { name: "التنقل الرئيسي" }).getByRole("button", { name: "الخيل", exact: true }).click();
      const ownerFilter = page.getByRole("combobox", { name: "حسب المالك" });
      const ownerName = await ownerFilter.locator("option").nth(2).getAttribute("value");
      await ownerFilter.selectOption(ownerName);
      await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
      await page.getByRole("button", { name: "تبديل الإسطبل", exact: true }).click();
      await page.getByRole("main", { name: "اختيار الإسطبل", exact: true }).getByRole("button", { name: /مربط الفهد/ }).click();
      await page.getByRole("navigation", { name: "التنقل الرئيسي" }).getByRole("button", { name: "الخيل", exact: true }).click();
      await page.locator("main").getByText("خيل المربط الآخر", { exact: false }).first().waitFor();
      assert.equal(await page.getByRole("combobox", { name: "حسب المالك" }).inputValue(), "all");

      assert.deepEqual(errors, [], "أخطاء في الصفحة");
      await context.close();
      passed.push(width);
    }
    await require("./role-ui-check.cjs")(browser, base);
    await require("./mobile-design-check.cjs")(browser, base);
    console.log(`PASS pre-entry layers UI at widths ${passed.join(", ")}: welcome choices, directory + search, public page, invite, about, report, platform, logo resize, invites and page panels`);
  } finally {
    if (browser) await browser.close();
    server?.kill();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
