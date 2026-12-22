// إسطبلي: لقطات التعريف بالتطبيق من التطبيق الحالي نفسه، في تشغيل واحد لكل لغة:
//   ١) شرائح الترحيب على الجوال: public/tour و public/tour/en (الأسماء والصيغة والمقاسات كما هي؛ يختارها src/landing-image.ts بمظهر الشاشة).
//   ٢) صور الصفحة الرئيسية للحاسب: public/landing/<اللغة>/web (نسخة المتصفح بعد الدخول والصفحات العامة، ١٢٨٠×٨٠٠، للتعريف ولمستكشف التطبيق)
//      و public/landing/<اللغة>/phone (شاشات الجوال لقسم «إسطبلي على جوالك» وحده)،
//      و public/landing/<اللغة>/web-720 (نسخ مصغّرة ٧٢٠×٤٥٠ من لقطات نسخة المتصفح، لمستكشف موقع الجوال عبر srcset).
//      النسخ المصغّرة تُصنع من اللقطات نفسها بلا محاكٍ، ويمكن إعادة صنعها وحدها: node --import tsx scripts/tour-shots.mjs small
// إسطبلي (الجولة ٢٨): مجموعتان بالأسماء نفسها: الداكن «قهوة» في المجلدات أعلاه، والفاتح «كريمي» في مجلد light داخل كل منها
//   (public/tour/light و public/tour/en/light و public/landing/<اللغة>/light/{web,phone,web-720}). المظهر ثاني معامل (dark افتراضًا):
//   "node --import tsx scripts/tour-shots.mjs ar light"، و"small light" للنسخ المصغّرة الفاتحة وحدها.
// تعمل على المحاكي المحلي وحده (demo-stables، firebase.ui.json)، على نمط scripts/store-shots.mjs:
// تنشئ إسطبلًا بوظائف الخادم الحقيقية، تضغط «تعبئة البيانات التجريبية» (البيانات التسويقية المعتمدة)، تنشر صفحته العامة،
// تربط حساب مالك الخيل التجريبي بملف مالك عبر رابط دعوة، تضيف حجزًا للزائر التجريبي ورسالة إدارة، ثم تلتقط الشاشات بالمظهر المطلوب (الداكن افتراضًا).
// لغة واحدة في كل تشغيل، على محاكٍ جديد (حتى لا يظهر إسطبل اللغة الأخرى في الدليل):
//   EMULATOR_CONFIG=../firebase.ui.json FUNCTIONS_DISCOVERY_TIMEOUT=60 ./node_modules/.bin/firebase emulators:exec --config firebase.ui.json \
//     --project demo-stables --only auth,firestore,functions "node --import tsx scripts/tour-shots.mjs ar"      (ثم en)
// على ويندوز أضف ‎--inspect-functions 24695‎ (عامل واحد لوظائف المحاكي كما في scripts/test-all.mjs) إن تعثر تحميل وظيفة والجهاز مشغول.
// يحتاج بناءً حديثًا: ‎.test-dist‎ (vite build --mode emulator) و functions/lib (npm run build -w functions).
// البيانات التجريبية تُحسب من «اليوم» على الخادم ولا تقبل تاريخًا، فلا تُثبَّت الساعة هنا؛ ولقطة المخزون تعرض صفحة الصنف
// (المتوفر والحركة) لأنها ممتلئة في كل أيام الشهر، بخلاف ملخص الاحتياج الذي يقصر في آخر يوم منه.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { root } from "./env.mjs";
import { checkLoginBuild } from "./check-login-build.mjs";
import { startProxy } from "./serve.mjs";
import { assertLocal, captureStyle } from "./store-shots.mjs";

const PORT = 24712, url = "http://127.0.0.1:" + PORT;
/** ملفات كل لغة ومقاسها بالبكسل (كما هي في المستودع). الإنجليزية: الأربعة التي يستعملها landing-image.ts فقط. */
export const TOUR_FILES = {
  ar: { dir: "public/tour", size: [540, 948], tall: [540, 1052],
    names: ["stable-home", "stable-horses", "stable-collect", "stable-feed", "stable-expenses", "owner-home", "owner-horses", "owner-account", "visitor-directory", "visitor-stable"] },
  en: { dir: "public/tour/en", size: [390, 844], tall: [390, 844],
    names: ["stable-home", "owner-home", "visitor-directory", "visitor-stable"] },
};
/** مجلد لقطات الترحيب بالمظهر: الداكن في مجلد اللغة نفسه، والفاتح في light داخله (src/landing-image.ts: landingShot). */
export const tourDir = (lang, theme = "dark") => TOUR_FILES[lang].dir + (theme === "light" ? "/light" : "");
/** صور الصفحة الرئيسية للحاسب، لكل لغة ومظهر: لقطات نسخة المتصفح (لقطة لكل إمكانية في المستكشف) ولقطات الجوال لقسمه. */
export const LANDING_FILES = {
  dir: (language, theme = "dark") => `public/landing/${language}${theme === "light" ? "/light" : ""}`,
  web: { size: [1280, 800], limit: 250 * 1024,
    names: ["stable-home", "stable-horses", "stable-dues", "stable-inventory", "stable-reports", "stable-services", "stable-invites",
      "owner-horses", "owner-statement", "owner-requests", "owner-alerts", "visitor-directory", "visitor-page", "visitor-bookings"] },
  phone: { size: [585, 1266], limit: 120 * 1024, names: ["home", "horses", "statement", "bookings"] },
  // نسخة مصغّرة من كل لقطة لنسخة المتصفح (الأسماء نفسها): إطار المستكشف على الجوال عرضه ٢٨٠ إلى ٣٥٠ بكسل منطقي.
  small: { size: [720, 450], limit: 90 * 1024, dir: "web-720" },
};
const TALL = new Set(["visitor-directory", "visitor-stable"]);
/** الشاشات: العرض والارتفاع بالبكسل المنطقي ومعامل الدقة (الناتج = المقاس × المعامل). */
const TOUR_SCREENS = { ar: { width: 360, scale: 1.5, mobile: true }, en: { width: 390, scale: 1, mobile: true } };
// نسخة المتصفح تُلتقط بعرض ١٠٢٤ (أصغر عرض لها) وبدقة ١٫٢٥ ← ملف ١٢٨٠×٨٠٠ يبقى نصه مقروءًا حين يُصغَّر داخل إطار المتصفح في الصفحة.
const WEB_SCREEN = { width: 1024, height: 640, scale: 1.25, mobile: false };
const PHONE_SCREEN = { width: 390, height: 844, scale: 1.5, mobile: true };
// إسطبلي: اللقطات بلا شريط «بيانات تجريبية» وبلا زر الملاحظات العائم (captureStyle)، وبلا بطاقة «بيانات تحتاج مراجعة»
// التي تخص مراجعة مالك الإسطبل لبياناته لا التعريف بالتطبيق. يُحقن وقت الالتقاط وحده ولا يغيّر التطبيق.
// زر الملاحظات يُحذف مع سطره (لا يُترك مكانه فارغًا فوق شريط التنقل).
// وبلا شريط «الموقع تحت الإنشاء» المؤقت (يُزال بإعداد واحد عند الإطلاق، فلا يُحفظ في صور التعريف).
const style = captureStyle + ".account-review,.feedback-launcher-lane,.construction-banner{display:none!important}";

/** مقاس صورة JPEG من ترويستها. */
export function jpegSize(buffer) {
  assert.equal(buffer.readUInt16BE(0), 0xffd8, "ليست JPEG");
  for (let at = 2; at < buffer.length;) {
    assert.equal(buffer[at], 0xff);
    const marker = buffer[at + 1], length = buffer.readUInt16BE(at + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [buffer.readUInt16BE(at + 7), buffer.readUInt16BE(at + 5)];
    at += 2 + length;
  }
  throw new Error("لا مقاس في الصورة");
}

async function prepare(lang) {
  const { signIn } = await import("./emulator-client.ts");
  const { DEMO_ACCOUNTS } = await import("../src/demo-accounts.ts");
  const { getDocs, getDoc, collection, doc } = await import("firebase/firestore");
  const { bookingPolicy, bookingPrice, generateSlots } = await import("../functions/src/services.ts");
  const { businessDay } = await import("../functions/src/dates.ts");
  const en = lang === "en", tr = (ar, latin) => (en ? latin : ar);
  // name: اسم الحساب كما يُحفظ في عضويته؛ في اللقطات الإنجليزية اسم لاتيني حتى لا يظهر اسم عربي في واجهة إنجليزية.
  const login = (sub, name) => { const account = DEMO_ACCOUNTS.find((a) => a.sub === sub); return signIn(name ? { ...account, name } : account); };
  const manager = await login("demo-founder", en ? "Stable owner" : ""), platform = await login("demo-platform");
  const name = tr("إسطبل الريان", "Al Rayyan Stable");
  const publish = async (stableId, description) => {
    manager.use(stableId);
    const info = await manager.call("stablePage", { action: "get" });
    if (info.page.live) return;
    if (info.page.request?.status !== "pending") {
      await manager.call("stablePage", { action: "save", description, reception: "open", publishWhatsapp: false });
      await manager.call("stablePage", { action: "submit" });
    }
    const { page } = await manager.call("stablePage", { action: "get" });
    await platform.call("platformAdmin", { action: "decide", stableId, version: page.request.version, approve: true });
  };
  // إسطبلان منشوران آخران (بلا بيانات داخلية) ليظهر دليل الإسطبلات كما يراه الزائر: أكثر من إسطبل وأكثر من مدينة.
  for (const [key, title, city, description] of [
    ["safinat", tr("مربط الصافنات", "Al Safinat Stud"), tr("جدة", "Jeddah"), tr("مربط خيل عربية، يستقبل الزوار بموعد.", "An Arabian horse stud that receives visitors by appointment.")],
    ["badiyah", tr("إسطبل البادية", "Al Badiyah Stable"), tr("الدمام", "Dammam"), tr("إيواء وتمشية آلية، وميدان مفتوح للركوب.", "Boarding and a horse walker, with an open riding arena.")],
  ]) {
    const { stableId } = await manager.call("createStable", { requestId: `tour-shots-${lang}-${key}`, name: title, city });
    await publish(stableId, description);
  }
  const { stableId } = await manager.call("createStable", { requestId: "tour-shots-" + lang, name, city: tr("الرياض", "Riyadh") });
  manager.use(stableId);
  await manager.call("ensureProfile", { language: lang });
  const sample = (action) => manager.call("sampleData", { stableId, action, language: lang });
  if (!(await sample("status")).active) await sample("fill");
  await publish(stableId, tr(
    "إسطبل عائلي شمال الرياض، يستقبل الخيل العربية للإيواء وركوب الخيل. حظائر مظللة، وميدان رملي مضاء للتمرين المسائي.",
    "A family stable north of Riyadh that boards Arabian horses and offers riding, with shaded stalls and a lit sand arena for evening work."));
  manager.use(stableId);
  const rows = async (name) => (await getDocs(collection(manager.db, manager.path(name)))).docs;
  // مالك الخيل التجريبي ينضم برابط دعوة حقيقي إلى ملف مالك له خيلان في البيانات التجريبية، وباسم ذلك الملف.
  const record = (await rows("owners")).find((d) => d.id.endsWith("-owner-fahad"));
  assert.ok(record, "لم يُعثر على ملف المالك في البيانات التجريبية");
  const owner = await login("demo-owner", String(record.data().displayName || ""));
  if (!(await getDoc(doc(manager.db, manager.path("users/" + owner.uid)))).exists()) {
    const invite = await manager.call("stableInvites", { action: "create", role: "owner", ownerRecordId: record.id });
    const preview = await owner.call("invitePreview", { token: invite.token });
    assert.ok(preview.valid, "رابط الدعوة غير صالح");
    await owner.call("inviteAccept", { token: invite.token, termsVersion: preview.terms?.version || 0 });
  }
  // لغة الحساب تُحفظ في عضويته (عنوان الإشعار يُكتب بلغة مستلمه).
  owner.use(stableId);
  await owner.call("ensureProfile", { language: lang });
  // رسالة من إدارة الإسطبل لمالك الخيل، لتظهر صفحة الإشعارات كما يراها (لا صفحة فارغة).
  await manager.call("sendManagementMessage", { requestId: "tour-shots-message-" + lang, recipientIds: [owner.uid],
    body: tr("نذكّركم بأن الميدان مغلق للصيانة صباح الجمعة، وتعود المواعيد كما هي في المساء.", "A reminder that the riding arena is closed for maintenance on Friday morning. Evening times are unchanged.") });
  // الزائر التجريبي ينضم زائرًا ويحجز درس ركوب بحسابه، ليظهر في «حجوزاتي».
  const visitor = await login("demo-visitor", en ? "Noura" : "");
  if (!(await getDoc(doc(manager.db, manager.path("users/" + visitor.uid)))).exists()) await visitor.call("joinAsVisitor", { stableId });
  visitor.use(stableId);
  await visitor.call("ensureProfile", { language: lang });
  const riding = (await rows("services")).find((d) => d.id.endsWith("-svc-riding"));
  assert.ok(riding, "لم يُعثر على خدمة الركوب في البيانات التجريبية");
  const service = { id: riding.id, ...riding.data() }, price = bookingPrice(service, "visitor");
  const slots = generateSlots(service);
  let booked = false;
  for (let ahead = 4; ahead <= 9 && !booked; ahead++) {
    const date = businessDay(new Date(Date.now() + ahead * 86400000).toISOString());
    for (const time of [...slots].reverse()) {
      try {
        await visitor.call("operate", { action: "booking.create", requestId: `tour-shots-visit-${lang}`,
          data: { serviceId: service.id, date, time, acceptPolicy: true, expectedPrice: price, expectedPolicy: bookingPolicy(service, price, "visitor").text } });
        booked = true;
        break;
      } catch (error) { console.log(`· حجز الزائر ${date} ${time}: ${error.message}`); }
    }
  }
  assert.ok(booked, "تعذر حجز الزائر التجريبي");
  const horse = (await rows("horses")).find((d) => d.id.endsWith("-horse-najmah"));
  assert.ok(horse, "لم يُعثر على خيل السداد الجزئي");
  const { deleteApp } = await import("firebase/app");
  await Promise.all([manager, owner, visitor, platform].map((client) => deleteApp(client.db.app)));
  return { name, horse: String(horse.data().name) };
}

/**
 * النسخ المصغّرة من لقطات نسخة المتصفح للغة: تُعرض اللقطة نفسها بمقاس ٧٢٠×٤٥٠ في صفحة فارغة وتُحفظ JPEG.
 * لا تحتاج المحاكي ولا التطبيق، فتُعاد وحدها متى تغيّرت لقطة.
 */
export async function smallLanding(browser, lang, names = LANDING_FILES.web.names, theme = "dark") {
  const [width, height] = LANDING_FILES.small.size, dir = LANDING_FILES.dir(lang, theme);
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    await mkdir(join(root, dir, LANDING_FILES.small.dir), { recursive: true });
    for (const name of names) {
      const source = await readFile(join(root, `${dir}/web/${name}.jpg`));
      assert.deepEqual(jpegSize(source), LANDING_FILES.web.size, name);
      await page.setContent(`<body style="margin:0;background:#000"><img alt="" width="${width}" height="${height}" style="display:block" src="data:image/jpeg;base64,${source.toString("base64")}"></body>`);
      await page.locator("img").evaluate((img) => img.decode());
      const bytes = await page.screenshot({ type: "jpeg", quality: 80 });
      assert.deepEqual(jpegSize(bytes), [width, height], name);
      assert.ok(bytes.length <= LANDING_FILES.small.limit && bytes.length < source.length, `${name}: ${bytes.length} بايت`);
      const file = `${dir}/${LANDING_FILES.small.dir}/${name}.jpg`;
      await writeFile(join(root, file), bytes);
      console.log(`✓ ${file} ${width}×${height} ${Math.round(bytes.length / 1024)}KB (من ${Math.round(source.length / 1024)}KB)`);
    }
  } finally { await page.close(); }
}

async function capture(browser, lang, stable, theme) {
  const en = lang === "en", tr = (ar, latin) => (en ? latin : ar);
  const tour = { ...TOUR_FILES[lang], dir: tourDir(lang, theme) }, landing = LANDING_FILES.dir(lang, theme);
  // SHOTS_ONLY: تعبير نمطي يحصر الالتقاط في ملفات بعينها (لإعادة لقطة بلا إعادة الكل).
  const only = process.env.SHOTS_ONLY ? new RegExp(process.env.SHOTS_ONLY) : null;
  const wanted = new Set([
    ...tour.names.map((name) => `${tour.dir}/${name}.jpg`),
    ...LANDING_FILES.web.names.map((name) => `${landing}/web/${name}.jpg`),
    ...LANDING_FILES.phone.names.map((name) => `${landing}/phone/${name}.jpg`),
  ].filter((file) => !only || only.test(file)));
  const version = JSON.parse(await readFile(join(root, "package.json"), "utf8")).version;
  /** جلسة متصفح بحساب تجريبي (أو زائر لم يدخل) وبشاشة محددة. shot(الملف، العنصر المنتظر، خيارات). */
  const session = async (demoLabel, screen, run) => {
    const ctx = await browser.newContext({
      viewport: { width: screen.width, height: Math.ceil(screen.height || 800) }, deviceScaleFactor: screen.scale,
      ...(screen.mobile ? { isMobile: true, hasTouch: true } : {}),
      colorScheme: theme, reducedMotion: "reduce", locale: en ? "en-US" : "ar-SA", timezoneId: "Asia/Riyadh", serviceWorkers: "block",
    });
    try {
      await ctx.route(/^https?:/, (r) => (new URL(r.request().url()).origin === url ? r.continue() : r.abort()));
      // إسطبلي: جلسات الجوال تقصد التطبيق (شرائح الترحيب وشاشات «إسطبلي على جوالك»)، فتعمل بوضع التطبيق الصريح؛
      // وإلا عرض المتصفح الضيق قبل الدخول موقع الجوال. جلسات نسخة المتصفح (العريضة) تبقى على الموقع.
      if (screen.mobile) await ctx.addInitScript(() => { try { sessionStorage.setItem("stables.view", "app"); } catch { /* about:blank */ } });
      await ctx.addInitScript(({ lang, version, theme }) => {
        localStorage.setItem("stables.language", lang); localStorage.setItem("stables.theme", theme);
        localStorage.setItem("stables.release.read." + version, "yes");
        for (const who of ["guest", "qa"]) localStorage.setItem("stables.tour." + who, "9999");
      }, { lang, version, theme });
      const p = await ctx.newPage();
      p.setDefaultTimeout(60000);
      await p.addLocatorHandler(p.locator(".tour-skip"), async (button) => button.click());
      await p.goto(url);
      if (demoLabel) {
        // إسطبلي (الجولة ٢٥): توحيد المسميات: زر الرأس «تسجيل الدخول» (كان «دخول الأعضاء»)، وشريط التنقل للزائر فيه زر بالاسم نفسه، فيُحدَّد زر الرأس بصنفه.
        await p.locator(".app > header .header-login").click();
        await p.locator(".demo-logins").getByRole("button", { name: new RegExp("^" + demoLabel + " ·") }).click();
        const picker = p.getByRole("main").getByRole("button", { name: new RegExp("^" + stable.name) });
        await picker.or(p.locator("header .brand b").filter({ hasText: stable.name })).first().waitFor();
        if (await picker.isVisible()) await picker.click();
        await p.locator("header .brand b").filter({ hasText: stable.name }).waitFor();
        assert.equal(await p.evaluate(() => document.documentElement.classList.contains("wide-web")), !screen.mobile, "نسخة المتصفح العريضة");
      }
      // file: مسار الملف من جذر المستودع. top: عنصر يبدأ عنده أعلى اللقطة (وإلا فمن أعلى الصفحة)، وgap: الفراغ فوقه. size: مقاس الملف إن اختلف عن الشاشة. limit: أقصى حجم.
      const shot = async (file, target, { top, gap = -2, size, limit = 250 * 1024, quality = 86 } = {}) => {
        if (!wanted.has(file)) return;
        const [width, height] = size || [screen.width * screen.scale, screen.height * screen.scale];
        // الشاشة بمقاس الملف نفسه (فيظهر شريط التنقل في أسفلها)، والصفحة من أعلاها.
        await p.setViewportSize({ width: screen.width, height: Math.ceil(height / screen.scale) });
        await target.first().waitFor();
        await p.addStyleTag({ content: style });
        await p.locator(".app > main").evaluate((main) => main.scrollTo(0, 0));
        if (top) await top.first().evaluate((el, gap) => { const main = el.closest("main"); main.scrollTo(0, el.getBoundingClientRect().top - main.getBoundingClientRect().top - gap); }, gap);
        await p.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all([...document.images].filter((im) => im.getBoundingClientRect().top < innerHeight && im.getBoundingClientRect().bottom > 0).map((im) => im.decode().catch(() => {})));
        });
        assert.equal(await p.locator("html").getAttribute("lang"), lang);
        assert.equal(await p.locator("html").getAttribute("data-theme"), theme);
        // نص بلغة الصفحة: الصفحة الإنجليزية الخالية من العربية لا تحمّل ملف الحروف العربية أصلًا.
        assert.ok(await p.evaluate((sample) => document.fonts.check('800 16px "Noto Sans Arabic"', sample), en ? "Stable" : "الإسطبل"), "خط الواجهة لم يُحمَّل");
        // إسطبلي: لا عنوان ينتهي بنقطة (قرار أمجد)، حتى لا تُحفظ لقطة بصياغة قديمة.
        const titles = await p.locator("main h1, dialog[open] h2").allInnerTexts();
        for (const title of titles) assert.doesNotMatch(title.trim(), /[.۔]$/, `${file}: عنوان ينتهي بنقطة «${title}»`);
        const bytes = await p.screenshot({ type: "jpeg", quality, animations: "disabled", style, clip: { x: 0, y: 0, width: width / screen.scale, height: height / screen.scale } });
        assert.deepEqual(jpegSize(bytes), [width, height], file);
        assert.ok(bytes.length <= limit, `${file}: ${bytes.length} بايت`);
        await mkdir(dirname(join(root, file)), { recursive: true });
        await writeFile(join(root, file), bytes);
        wanted.delete(file);
        console.log(`✓ ${file} ${width}×${height} ${Math.round(bytes.length / 1024)}KB`);
      };
      await run(p, shot);
    } finally { await ctx.close(); }
  };
  const tab = (p, id) => p.locator('[data-tour-tab="' + id + '"]').click();
  const btn = (p, name) => p.getByRole("button", { name, exact: true });
  const tourShot = (shot, name, target, options = {}) => shot(`${tour.dir}/${name}.jpg`, target, { ...options, size: TALL.has(name) ? tour.tall : tour.size });
  const webShot = (shot, name, target, options = {}) => shot(`${landing}/web/${name}.jpg`, target, { gap: 18, ...options, limit: LANDING_FILES.web.limit, quality: 82 });
  const phoneShot = (shot, name, target, options = {}) => shot(`${landing}/phone/${name}.jpg`, target, { gap: 14, ...options, limit: LANDING_FILES.phone.limit, quality: 80 });
  const labels = { stable: tr("مالك الإسطبل", "Stable owner"), owner: tr("مالك خيل", "Horse owner"), visitor: tr("زائر", "Visitor") };
  const statement = (p) => p.getByRole("dialog", { name: tr("كشف الحساب والدفعات","Account statement and payments") /* إسطبلي (الجولة ٣٢، A-08، الصف 157): عنوان نافذة الكشف، كان «كشف حساب الخيل» */ });
  /** الدفعات المستلمة ← الاستحقاقات. */
  const dues = async (p) => {
    await tab(p, "expenses");
    await btn(p, tr("الدفعات المستلمة", "Payments received")).click();
    await btn(p, tr("الاستحقاقات", "Dues")).click();
    await p.locator('[data-tour="collect-card"]').first().waitFor();
  };
  const closeDialog = (p) => p.locator("dialog[open]").getByRole("button", { name: /^(رجوع|Back|إغلاق|Close)$/ }).first().click();
  /** المخزون ← نافذة صنف البرسيم (المتوفر، المطلوب، ومدة التوفر): ممتلئة في كل أيام الشهر. تعيد النافذة. */
  const stockItem = async (p) => {
    await tab(p, "inventory");
    await p.locator(".inventory-dashboard").waitFor();
    await p.getByText(tr("برسيم", "Alfalfa"), { exact: true }).first().click();
    await p.locator("dialog[open]").waitFor();
    return p.locator("dialog[open]");
  };

  // ---- ١) شرائح الترحيب على الجوال ----
  const tourScreen = TOUR_SCREENS[lang];
  // مالك الإسطبل: الرئيسية، الخيل، الدفعات المستلمة والاستحقاقات، المخزون، المصروفات.
  await session(labels.stable, { ...tourScreen, height: tour.size[1] / tourScreen.scale }, async (p, shot) => {
    await tab(p, "dashboard");
    await p.locator(".sample-banner").waitFor();
    await tourShot(shot, "stable-home", p.getByRole("button", { name: new RegExp(tr("مخزون عاجل", "Urgent inventory alerts")) }));
    await tab(p, "horses");
    await tourShot(shot, "stable-horses", p.locator(".horse-card"));
    await dues(p);
    // تبدأ اللقطة من عنوان الصفحة «الدفعات المستلمة» ليظهر تحته المبلغ وتبويب الاستحقاقات وأول بطاقة.
    await tourShot(shot, "stable-collect", p.locator('[data-tour="collect-card"]'), { top: p.locator(".content > .section-heading h1") });
    await tourShot(shot, "stable-feed", await stockItem(p));
    await closeDialog(p);
    await tab(p, "expenses");
    await tourShot(shot, "stable-expenses", p.locator(".expense-total"));
  });
  // مالك الخيل: الرئيسية، خيلي، كشف الحساب.
  await session(labels.owner, { ...tourScreen, height: tour.size[1] / tourScreen.scale }, async (p, shot) => {
    await tab(p, "dashboard");
    await tourShot(shot, "owner-home", p.locator(".owner-due"));
    await tab(p, "horses");
    await tourShot(shot, "owner-horses", p.locator(".horse-card"));
    await tab(p, "dashboard");
    await p.locator(".owner-due .owner-statement").click();
    await tourShot(shot, "owner-account", statement(p));
  });
  // الزائر قبل الدخول: دليل الإسطبلات، ثم صفحة الإسطبل العامة.
  await session("", { ...tourScreen, height: tour.tall[1] / tourScreen.scale }, async (p, shot) => {
    await p.goto(url + "/stables");
    // شارات المدن تُحمَّل بعد الصفحة: ننتظرها حتى لا تُلتقط الشاشة بشارة «الكل» وحدها.
    await p.locator(".city-chips button").nth(3).waitFor();
    await tourShot(shot, "visitor-directory", p.locator(".directory-card"));
    await p.locator(".directory-card").filter({ hasText: stable.name }).click();
    await tourShot(shot, "visitor-stable", p.locator(".public-head"));
  });

  // ---- ٢) نسخة المتصفح (بعد الدخول والصفحات العامة): للتعريف ولمستكشف التطبيق في الصفحة الرئيسية للحاسب ----
  await session(labels.stable, WEB_SCREEN, async (p, shot) => {
    await tab(p, "dashboard");
    await p.locator(".hf-ring").waitFor();
    await webShot(shot, "stable-home", p.locator(".home-finance"), { top: p.locator(".content > section.silver-feature") });
    await tab(p, "horses");
    await webShot(shot, "stable-horses", p.locator(".horse-card"), { top: p.locator(".content > .search") });
    await dues(p);
    await p.locator('[data-tour="collect-card"]').filter({ has: p.getByRole("heading", { name: stable.horse, exact: true }) }).getByRole("button", { name: tr("كشف الحساب والدفعات","Account statement and payments") /* إسطبلي (الجولة ٣٢، A-02، الصف 154): الزر «كشف الحساب والدفعات»، كان «كشف الحساب» */ }).click();
    await webShot(shot, "stable-dues", statement(p));
    await closeDialog(p);
    await webShot(shot, "stable-inventory", await stockItem(p));
    await closeDialog(p);
    await tab(p, "expenses");
    await btn(p, tr("التقارير", "Reports")).click();
    await webShot(shot, "stable-reports", p.locator('.content[data-page="reports"] .hf-table'), { top: p.locator('.content[data-page="reports"] > .month-stepper') });
    await tab(p, "services");
    await p.locator('.content[data-page="services"]').waitFor();
    await p.waitForTimeout(600);
    await webShot(shot, "stable-services", p.locator('.content[data-page="services"]'));
    await p.locator(".account-menu-toggle").click();
    await p.locator(".account-popover").getByRole("button", { name: tr("الأعضاء", "Members"), exact: true }).click();
    await p.locator('.content[data-page="members"]').waitFor();
    await p.waitForTimeout(600);
    await webShot(shot, "stable-invites", p.locator('.content[data-page="members"]'));
  });
  await session(labels.owner, WEB_SCREEN, async (p, shot) => {
    await tab(p, "horses");
    // إسطبلي (الجولة ٣٢، A-02): تبدأ اللقطة من صف أزرار المالك فيظهر «كشف الحساب والدفعات» كاملًا وبطاقات الخيل تحته؛ كانت تُقص
    // عند أسفل الصفحة فيبدو الزر «كشف الحساب» وحده (السطر الأول من اسمه الملتف).
    await webShot(shot, "owner-horses", p.locator(".horse-card"), { top: p.locator(".owner-actions") });
    await tab(p, "dashboard");
    await p.locator(".owner-due .owner-statement").click();
    await webShot(shot, "owner-statement", statement(p));
    await closeDialog(p);
    await tab(p, "services");
    await p.locator('.content[data-page="services"]').waitFor();
    await p.waitForTimeout(600);
    await webShot(shot, "owner-requests", p.locator('.content[data-page="services"]'));
    await p.locator("header .icon-button").click();
    await p.locator('.content[data-page="notifications"]').waitFor();
    await p.waitForTimeout(900);
    await webShot(shot, "owner-alerts", p.locator('.content[data-page="notifications"]'));
  });
  await session("", WEB_SCREEN, async (p, shot) => {
    await p.goto(url + "/stables");
    await p.locator(".city-chips button").nth(3).waitFor();
    await webShot(shot, "visitor-directory", p.locator(".directory-card"));
    await p.locator(".directory-card").filter({ hasText: stable.name }).click();
    await webShot(shot, "visitor-page", p.locator(".public-actions"));
  });
  await session(labels.visitor, WEB_SCREEN, async (p, shot) => {
    await tab(p, "bookings");
    await p.locator('.content[data-page="bookings"]').waitFor();
    await p.waitForTimeout(900);
    await webShot(shot, "visitor-bookings", p.locator('.content[data-page="bookings"]'));
  });

  // ---- ٣) شاشات الجوال لقسم «إسطبلي على جوالك» ----
  await session(labels.stable, PHONE_SCREEN, async (p, shot) => {
    await tab(p, "dashboard");
    await p.locator(".hf-ring").waitFor();
    await phoneShot(shot, "home", p.locator(".home-finance"), { top: p.locator(".home-finance") });
    await tab(p, "horses");
    await phoneShot(shot, "horses", p.locator(".horse-card"), { top: p.locator(".horse-card") });
  });
  await session(labels.owner, PHONE_SCREEN, async (p, shot) => {
    await tab(p, "dashboard");
    await p.locator(".owner-due .owner-statement").click();
    await phoneShot(shot, "statement", statement(p));
  });
  // «حجوزاتي» لا شاشة اختيار الموعد: أسماء الأيام الإنجليزية تتجاوز عرض الجوال في شبكة الأيام (ملاحظة على التطبيق، خارج هذا السكربت).
  await session(labels.visitor, PHONE_SCREEN, async (p, shot) => {
    await tab(p, "bookings");
    await p.locator('.content[data-page="bookings"] section.card').first().waitFor();
    await phoneShot(shot, "bookings", p.locator('.content[data-page="bookings"]'));
  });
  assert.deepEqual([...wanted], [], "لقطات لم تُلتقط");
  // النسخ المصغّرة تتبع لقطاتها: تُعاد لكل لقطة لنسخة المتصفح التُقطت في هذا التشغيل.
  await smallLanding(browser, lang, LANDING_FILES.web.names.filter((name) => !only || only.test(`${landing}/web/${name}.jpg`)), theme);
}

async function main() {
  const lang = process.argv[2], theme = process.argv[3] || "dark";
  assert.ok(theme === "dark" || theme === "light", "المظهر: dark أو light");
  const launch = () => createRequire(import.meta.url)("./ui-harness.cjs").launchBrowser({ view: "site" });
  // small: النسخ المصغّرة وحدها للغتين من اللقطات الموجودة، بلا محاكٍ.
  if (lang === "small") {
    const browser = await launch();
    try { for (const language of ["ar", "en"]) await smallLanding(browser, language, undefined, theme); } finally { await browser.close(); }
    return;
  }
  assert.ok(lang === "ar" || lang === "en", "اكتب اللغة: ar أو en (لغة واحدة في كل تشغيل، على محاكٍ جديد)، أو small للنسخ المصغّرة وحدها");
  assertLocal(process.env, JSON.parse(await readFile(join(root, "firebase.ui.json"), "utf8")));
  checkLoginBuild(join(root, ".test-dist"), true);
  const proxy = await startProxy({ port: PORT, config: "firebase.ui.json", app: ".test-dist" });
  try {
    // إسطبلي: هذا السكربت يلتقط الموقع والتطبيق معًا، فيفتح المتصفح بلا وضع التطبيق الافتراضي ويشغّله لكل جلسة جوال على حدة (session).
    const browser = await launch();
    try { await capture(browser, lang, await prepare(lang), theme); } finally { await browser.close(); }
  } finally { proxy.close(); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
