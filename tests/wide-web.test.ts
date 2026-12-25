import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { APP_VIEW_KEY, APP_VIEW_PARAM, WIDE_MIN, appViewRequest, playStoreUrl, siteView, wideWeb, type SiteView } from "../src/wide-web";
import { APP_PACKAGE_ID } from "../src/update-manifest";
import { EXPLORER, EXPLORER_ORDER, PHONE_SCREENS, explorerImage, explorerSmallImage, heroWebImage, phoneImage } from "../src/landing-explorer-data";
import { ARTICLES, KNOWLEDGE_STRIP, articleAnchor, articleHref } from "../src/knowledge-data";
import { parseRoute } from "../src/layer-links";
import { FOOTER_COLUMNS, HOME_SECTIONS, LEGAL_ROW, SITE_MENU, SITE_NAV, homeSection, siteLinkResolves, supportEmail, supportWhatsapp } from "../src/public-site-data";

// إسطبلي: نسخة المتصفح العريضة لا تُعرض إلا في متصفح عادي بعرض ١٠٢٤ فأكثر؛ الجوال وتطبيق أندرويد كما هما.
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
const WEBVIEW = "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36";

test("النسخة العريضة تبدأ من ١٠٢٤ في المتصفح فقط", () => {
  assert.equal(WIDE_MIN, 1024);
  assert.equal(wideWeb(1023, CHROME, false), false);
  assert.equal(wideWeb(1024, CHROME, false), true);
  assert.equal(wideWeb(1440, CHROME, false), true);
  assert.equal(wideWeb(390, CHROME, false), false);
  assert.equal(wideWeb(1440, CHROME, true), false, "تطبيق أندرويد الأصلي");
  assert.equal(wideWeb(1440, WEBVIEW, false), false, "غلاف أندرويد القديم (WebView)");
  assert.equal(wideWeb(1440, WEBVIEW.toUpperCase(), false), false);
});

// إسطبلي: قرار العرض كله في دالة واحدة (طلب أمجد: المتصفح على الجوال يعرض الموقع بتخطيط جوال قبل الدخول).
// التطبيق المثبت لا يرى الموقع أبدًا، وبعد الدخول على الجوال التطبيق كما هو، ووضع التطبيق الصريح يعيد شكل التطبيق في أي متصفح.
const PHONE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
test("أي عرض يظهر: التطبيق، موقع الجوال، الموقع العريض، وما بعد الدخول على الحاسب", () => {
  const view = (width: number, options: Partial<{ userAgent: string; native: boolean; signedIn: boolean; appView: boolean }> = {}): SiteView =>
    siteView({ width, userAgent: CHROME, native: false, signedIn: false, appView: false, ...options });
  // التطبيق الأصلي (Capacitor): شكل التطبيق دائمًا، بأي عرض وبأي حالة دخول.
  for (const width of [320, 390, 800, 1024, 1440]) for (const signedIn of [false, true]) assert.equal(view(width, { native: true, signedIn, userAgent: PHONE }), "app", `native ${width} ${signedIn}`);
  // غلاف أندرويد القديم (WebView) مثله.
  for (const width of [390, 1440]) for (const signedIn of [false, true]) {
    assert.equal(view(width, { userAgent: WEBVIEW, signedIn }), "app", `webview ${width} ${signedIn}`);
    assert.equal(view(width, { userAgent: WEBVIEW.toUpperCase(), signedIn }), "app");
  }
  // متصفح ضيق غير مسجّل: موقع الجوال (من ٣٢٠ حتى ما قبل ١٠٢٤، وبمتصفح جوال أو حاسب مصغّر النافذة).
  for (const width of [320, 360, 390, 430, 768, 1023]) for (const userAgent of [CHROME, PHONE]) assert.equal(view(width, { userAgent }), "site-mobile", `ضيق ${width}`);
  // متصفح ضيق مسجّل: التطبيق كما هو.
  for (const width of [320, 390, 768, 1023]) assert.equal(view(width, { signedIn: true, userAgent: PHONE }), "app", `ضيق مسجّل ${width}`);
  // متصفح عريض غير مسجّل: الموقع العريض؛ ومسجّل: التطبيق بتخطيط الحاسب.
  for (const width of [1024, 1280, 1920]) {
    assert.equal(view(width), "site-wide", `عريض ${width}`);
    assert.equal(view(width, { signedIn: true }), "app-wide", `عريض مسجّل ${width}`);
  }
  // مفتاح وضع التطبيق: شكل التطبيق بأي عرض وبأي حالة دخول (لا موقع ولا تخطيط حاسب).
  for (const width of [320, 390, 1023, 1024, 1440]) for (const signedIn of [false, true]) assert.equal(view(width, { appView: true, signedIn }), "app", `وضع التطبيق ${width} ${signedIn}`);
  // لا يخرج عن القيم الأربع، والعرض العريض يوافق wideWeb القائمة.
  for (const width of [0, 319, 1023, 1024, 5000]) for (const native of [false, true]) for (const signedIn of [false, true]) for (const appView of [false, true]) for (const userAgent of [CHROME, PHONE, WEBVIEW]) {
    const result = siteView({ width, userAgent, native, signedIn, appView });
    assert.ok(["app", "app-wide", "site-mobile", "site-wide"].includes(result));
    if (!appView) assert.equal(result === "site-wide" || result === "app-wide", wideWeb(width, userAgent, native), `${width} ${native} ${signedIn}`);
    if (signedIn) assert.ok(result === "app" || result === "app-wide", "لا موقع بعد الدخول");
  }
});

test("مفتاح وضع التطبيق: ‎?view=app‎ يشغّله ويُحفظ للتبويب، و‎?view=site‎ يلغيه", () => {
  assert.equal(APP_VIEW_PARAM, "view");
  assert.equal(APP_VIEW_KEY, "stables.view");
  // بلا مفتاح ولا محفوظ: الموقع (الوضع العادي لكل زائر).
  assert.deepEqual(appViewRequest("", null), { app: false, store: null });
  assert.deepEqual(appViewRequest("?scenario=tour-guest", null), { app: false, store: null });
  // ‎?view=app‎ يشغّله ويطلب حفظه مرة واحدة.
  assert.deepEqual(appViewRequest("?view=app", null), { app: true, store: "app" });
  assert.deepEqual(appViewRequest("?scenario=tour-guest&view=app", null), { app: true, store: "app" });
  assert.deepEqual(appViewRequest("?view=app", "app"), { app: true, store: null });
  // المحفوظ يبقيه في التنقلات التالية بلا المفتاح.
  assert.deepEqual(appViewRequest("", "app"), { app: true, store: null });
  assert.deepEqual(appViewRequest("?scenario=services&role=admin", "app"), { app: true, store: null });
  // ‎?view=site‎ يلغيه ويمسح المحفوظ.
  assert.deepEqual(appViewRequest("?view=site", "app"), { app: false, store: "" });
  assert.deepEqual(appViewRequest("?view=site", null), { app: false, store: null });
  // قيمة أخرى لا تشغّله ولا تغيّر المحفوظ، والمطابقة حرفية.
  assert.deepEqual(appViewRequest("?view=APP", null), { app: false, store: null });
  assert.deepEqual(appViewRequest("?view=1", null), { app: false, store: null });
  assert.deepEqual(appViewRequest("?view=wide", "app"), { app: true, store: null });
  assert.deepEqual(appViewRequest("?view=", "other"), { app: false, store: null });
  // المفتاح يُقرأ في المتصفح مرة عند التحميل، ومن sessionStorage (يزول بإغلاق التبويب) لا من تخزين دائم.
  const source = readFileSync("src/wide-web.ts", "utf8");
  assert.match(source, /appViewRequest\(location\.search, sessionStorage\.getItem\(APP_VIEW_KEY\)\)/);
  assert.doesNotMatch(source, /localStorage/);
  assert.match(source, /typeof window === "undefined"\) return false/);
});

test("فحوص الواجهة ولقطات التطبيق تعمل بوضع التطبيق، وفحص الموقع يطلب الموقع", () => {
  const harness = readFileSync("scripts/ui-harness.cjs", "utf8");
  // الافتراضي وضع التطبيق لكل سياق وصفحة يفتحها المتصفح، بالمفتاح نفسه الذي يقرؤه التطبيق.
  assert.match(harness, /const APP_VIEW_KEY = "stables\.view";/);
  assert.match(harness, /async function launchBrowser\(\{ view = "app" \} = \{\}\) \{/);
  // إسطبلي: صار كل سياق (التطبيق والموقع) يمر من newContext لينتظر خط الواجهة الحقيقي، ووضع التطبيق يُكتب فيه بشرط view === "app".
  assert.match(harness, /if \(view === "app"\)\s+await context\.addInitScript/);
  assert.match(harness, /context\.newPage = async \(\) => guardFonts\(await newPage\(\)\)/);
  assert.match(harness, /browser\.newContext = async/);
  assert.match(harness, /browser\.newPage = async/);
  assert.match(harness, /addInitScript\(\(key\) => \{ try \{ sessionStorage\.setItem\(key, "app"\); \}/);
  assert.match(harness, /^\/\/ إسطبلي: المتصفح صار يعرض قبل تسجيل الدخول «الموقع»/m);
  // من يطلب الموقع: فحص نسخة المتصفح، وسكربت اللقطات (الذي يعيد وضع التطبيق لجلسات الجوال)، و«التحكم بالأعضاء» على عرض الحاسب (D-130)، ولا أحد غيرها.
  const asksSite = readdirSync("scripts", { recursive: true, encoding: "utf8" }).map((name) => name.replace(/\\/g, "/"))
    .filter((name) => /\.(?:cjs|mjs|ts)$/.test(name) && /launchBrowser\(\{ view: "site" \}\)/.test(readFileSync("scripts/" + name, "utf8"))).sort();
  assert.deepEqual(asksSite, ["member-controls-check.cjs", "tour-shots.mjs", "wide-web-check.cjs"]);
  const shots = readFileSync("scripts/tour-shots.mjs", "utf8");
  assert.match(shots, /if \(screen\.mobile\) await ctx\.addInitScript\(\(\) => \{ try \{ sessionStorage\.setItem\("stables\.view", "app"\); \}/);
  // وفحص الموقع يغطي موقع الجوال ووضع التطبيق.
  const check = readFileSync("scripts/wide-web-check.cjs", "utf8");
  // ٣٢٠ و٣٦٠ و٣٩٠ و٧٦٨، كل مقاس باللغتين وبمظهرين.
  assert.match(check, /\[320, 700, "ar", "light"\], \[320, 700, "en", "dark"\], \[360, 780, "ar", "dark"\], \[360, 780, "en", "light"\], \[390, 844, "ar", "dark", 3\], \[390, 844, "en", "light"\], \[768, 1024, "ar", "light"\], \[768, 1024, "en", "dark"\]/);
  // النصف المختار بمتغير البيئة للعمل فقط: التشغيل بلا المتغير يشغّل الكل.
  assert.match(check, /const part = \(name, list\) => \(!PART \|\| PART === name \? list : \[\]\);/);
  for (const piece of ['"&view=app"', "&view=site", ".site-menu-backdrop", 'keyboard.press("Escape")', ".site-menu-actions .header-login", "تمرير أفقي", "عنصر لمس صغير"]) assert.ok(check.includes(piece), piece);
  for (const link of SITE_MENU) assert.ok(check.includes(`"${link.id}"`), `فحص رابط القائمة ${link.id}`);
  assert.deepEqual(/const SITE_MENU = \[\.\.\.SITE_NAV, ([^\]]+)\];/.exec(check)?.[1].split(", ").map((item) => JSON.parse(item)), SITE_MENU.slice(SITE_NAV.length).map((link) => link.href));
});

test("رابط Google Play لا يُقبل إلا لصفحة تطبيقنا عبر https", () => {
  const valid = `https://play.google.com/store/apps/details?id=${APP_PACKAGE_ID}`;
  assert.equal(playStoreUrl(""), "");
  assert.equal(playStoreUrl(undefined), "");
  assert.equal(playStoreUrl(42), "");
  assert.equal(playStoreUrl("ليس رابطًا"), "");
  assert.equal(playStoreUrl(valid.replace("https:", "http:")), "");
  assert.equal(playStoreUrl(valid.replace("play.google.com", "play.google.com.example.test")), "");
  assert.equal(playStoreUrl(valid.replace("play.google.com", "example.test")), "");
  assert.equal(playStoreUrl(valid.replace("play.google.com", "user@play.google.com")), "");
  assert.equal(playStoreUrl(valid.replace("/store/apps/details", "/store/apps/dev")), "");
  assert.equal(playStoreUrl("https://play.google.com/store/apps/details?id=com.example.other"), "");
  assert.equal(playStoreUrl("https://play.google.com/store/apps/details"), "");
  assert.equal(playStoreUrl(valid), valid);
  assert.equal(playStoreUrl(valid + "&hl=ar"), valid + "&hl=ar");
});

test("قسم أندرويد مخفي ما دام رابط المتجر غير مكتوب في store-settings.json", () => {
  const settings = JSON.parse(readFileSync("store-settings.json", "utf8"));
  assert.equal(typeof settings.playUrl, "string");
  assert.ok(settings.playUrl === "" || playStoreUrl(settings.playUrl) !== "", "الرابط إما فارغ أو رابط تطبيقنا الصحيح");
});

// إسطبلي: تغيّرت القائمة عمدًا بقرار أمجد (٣٠ نوفمبر): الصفحة الرئيسية للحاسب صارت «مستكشف التطبيق» بتبويبات
// بدل بطاقات «لمن التطبيق» والمزايا الست وخطوات البدء؛ حُذفت مفاتيح تلك الأقسام وأضيفت مفاتيح المستكشف والخصوصية.
const CAPABILITY_PREFIXES = [...[1, 2, 3, 4, 5, 6, 7].map((n) => `lwS${n}`), ...[1, 2, 3, 4].map((n) => `lwO${n}`), ...[1, 2, 3].map((n) => `lwV${n}`)];
const KEYS = [
  "lwHeroTitle", "lwHeroLead", "lwHeroPrimary", "lwHeroNote", "lwHeroScreenAlt",
  "lwExploreKicker", "lwExploreTitle", "lwExploreLead", "lwExploreList", "lwExplorePoints", "lwSampleNote",
  "lwViewStable", "lwViewOwner", "lwViewVisitor",
  ...CAPABILITY_PREFIXES.flatMap((prefix) => [`${prefix}Title`, `${prefix}Text`, `${prefix}P1`, `${prefix}P2`, `${prefix}P3`]),
  "lwPrivacyTitle", "lwPrivacyLead", ...[1, 2, 3, 4, 5, 6].flatMap((n) => [`lwPrivacy${n}Title`, `lwPrivacy${n}Text`]),
  "lwFaqTitle", ...[1, 2, 3, 4, 5].flatMap((n) => [`lwFaq${n}Q`, `lwFaq${n}A`]),
  "lwAppTitle", "lwAppText", "lwAppButton", "lwAppQr",
  // إسطبلي: الموقع العام على نمط المواقع المحلية (قرار أمجد ٣٠ نوفمبر): روابط الرأس، إسطبلات الدليل، شريط المعرفة، الدعوة الختامية، والتذييل الغني.
  "lwNavLabel", "lwDirTitle", "lwDirLead", "lwDirAll", "lwKnowLead", "lwCloseText", "lwCloseButton",
  "lwFootLabel", "lwFootBlurb", "lwFootProduct", "lwFootDiscover", "lwFootSupport", "lwFootCompany",
  "lwFootForStable", "lwFootForOwner", "lwFootForVisitor", "lwFootContact",
  "lwFootEmail", "lwFootWhatsapp", "lwFootLegal", "lwFootRights",
  // وشكل الموقع (لا التطبيق): سطور تمهيد الأقسام، وفهرس «في هذه الصفحة» للصفحات القانونية.
  "lwPrivacyKicker", "lwKnowKicker", "lwDirKicker", "lwFaqKicker", "lwToc",
  // قسم «{الاسم} على جوالك»: المكان الوحيد لشاشات الجوال في الموقع.
  "lwPhoneTitle", "lwPhoneLead",
  // إسطبلي: موقع الجوال قبل الدخول (طلب أمجد): اسما زر القائمة ☰ مفتوحةً ومغلقةً.
  "lwMenuOpen", "lwMenuClose",
  // وتسمية شاشة الجوال في تعريف موقع الجوال: صور التطبيق معنونة أنها للتطبيق (قاعدة أمجد).
  "lwHeroAppShot",
  // إسطبلي: عنوان تبويبات المستكشف «أنواع العضوية» (قرار أمجد ٣٠ نوفمبر) بدل المفتاح المشترك «الفئات».
  "lwAudiences",
];
// إسطبلي: الجملتان الوحيدتان اللتان تذكران الدفع هما اللتان تقولان إنه يتم خارج التطبيق: جواب السؤال الثاني،
// وبند «المبالغ سجلات» في قسم الخصوصية (أضيف بطلب أمجد مع القسم).
const OUTSIDE_PAYMENT = ["lwFaq2A", "lwPrivacy6Text"];
const { LANDING_FILES, jpegSize } = await import(new URL("../scripts/tour-shots.mjs", import.meta.url).href);

test("نصوص الصفحة الرئيسية العريضة موجودة باللغتين وبالمفردات المعتمدة", () => {
  const arabic = ar as Record<string, string>, english = en as Record<string, string>;
  // إسطبلي: ١٤٣ + مفتاحا زر قائمة موقع الجوال + تسمية شاشة التطبيق في تعريف موقع الجوال.
  // إسطبلي (توحيد الألفاظ): حُذف lwNavExplore وlwFootPrivacyData (الروابط تأخذ عنوان القسم نفسه) وأضيف lwAudiences: ١٤٥.
  assert.equal(KEYS.length, 145);
  assert.equal(new Set(KEYS).size, KEYS.length);
  // لا مفتاح lw خارج القائمة ولا ناقص منها، في اللغتين.
  for (const copy of [arabic, english]) assert.deepEqual(Object.keys(copy).filter((key) => /^lw[A-Z]/.test(key)).sort(), [...KEYS].sort());
  for (const key of KEYS) {
    assert.ok(arabic[key]?.trim(), key);
    assert.ok(english[key]?.trim(), key);
    assert.match(arabic[key], /[؀-ۿ]/, key);
    assert.doesNotMatch(english[key], /[؀-ۿ]/, key);
    // لا وعد بالمجانية ولا ذكر للأسعار، ولا كلمات ممنوعة في الواجهة، ولا صيغ تفضيل.
    assert.doesNotMatch(arabic[key], /مجان|سعر|أسعار|الدفع الإلكتروني|صلاحي|قريب[ًا]|الأفضل|الأسهل|الأقوى|الأول من نوعه/, key);
    assert.doesNotMatch(english[key], /\b(?:free|price|prices|pricing|roles?|permissions?|coming soon|best|easiest|leading|number one|world-class)\b/i, key);
    // القسم اسمه «استكشف»، ولا يُسمّى جولة.
    assert.doesNotMatch(arabic[key], /جولة/, key);
    assert.doesNotMatch(english[key], /\btours?\b|walkthrough/i, key);
    if (!OUTSIDE_PAYMENT.includes(key)) assert.doesNotMatch(arabic[key], /(?<![\p{L}])(?:ال)?دفع(?![\p{L}])/u, key);
    if (!OUTSIDE_PAYMENT.includes(key) && key !== "lwFaq2Q") assert.doesNotMatch(english[key], /\bpayment happens\b|\btakes? (?:no )?payments?\b/i, key);
    // المتغير الوحيد المسموح هو اسم التطبيق، وبالعدد نفسه في اللغتين.
    const holes = (text: string) => (text.match(/\{\w+\}/g) || []).sort().join();
    // وسطر حقوق النشر وحده يحمل السنة أيضًا.
    assert.match(holes(arabic[key]), key === "lwFootRights" ? /^\{brand\},\{year\}$/ : /^(?:\{brand\}(?:,\{brand\})*)?$/, key);
    assert.equal(holes(arabic[key]), holes(english[key]), key);
  }
  assert.match(arabic.lwFaq2A, /التطبيق لا يستقبل أي دفع، والدفع يتم خارجه/);
  assert.match(english.lwFaq2A, /The app takes no payments, and payment happens outside it/);
  assert.match(arabic.lwPrivacy6Text, /سجلات يدخلها الإسطبل، والدفع يتم خارجه/);
  assert.match(english.lwPrivacy6Text, /records entered by the stable, and payment happens outside it/);
  assert.equal(arabic.lwExploreTitle, "استكشف {brand}");
  assert.equal(english.lwExploreTitle, "Explore {brand}");
  // النقاط قصيرة (سطر أو سطران في الصفحة)، والوصف جملة أو جملتان.
  for (const prefix of CAPABILITY_PREFIXES) {
    for (const copy of [arabic, english]) {
      for (const n of [1, 2, 3]) assert.ok(copy[`${prefix}P${n}`].length <= 90, `${prefix}P${n}`);
      assert.ok(copy[`${prefix}Text`].length <= 150, `${prefix}Text`);
      assert.ok(copy[`${prefix}Title`].length <= 45, `${prefix}Title`);
    }
  }
});

test("مستكشف التطبيق: سبع إمكانات لمالك الإسطبل وأربع لمالك الخيل وثلاث للزائر، ولكل منها نصوصها وصورتها باللغتين", () => {
  const arabic = ar as Record<string, string>;
  assert.deepEqual(EXPLORER_ORDER, ["stable", "owner", "visitor"]);
  assert.deepEqual(EXPLORER_ORDER.map((audience) => EXPLORER[audience].length), [7, 4, 3]);
  const used = new Set<string>();
  for (const audience of EXPLORER_ORDER) {
    assert.equal(new Set(EXPLORER[audience].map((item) => item.id)).size, EXPLORER[audience].length, audience);
    for (const item of EXPLORER[audience]) {
      for (const key of [item.title, item.text, ...item.points]) {
        assert.ok(arabic[key], `${audience}.${item.id}: ${key}`);
        assert.ok(!used.has(key), `مفتاح مكرر ${key}`);
        used.add(key);
      }
      assert.equal(item.points.length, 3);
      for (const language of ["ar", "en"] as const) {
        // إسطبلي: صور الموقع صور نسخة المتصفح نفسها (قرار أمجد)، لقطة لكل إمكانية بلغتها من التطبيق الحالي.
        const src = explorerImage(audience, item, language);
        assert.equal(src, `/landing/${language}/web/${audience}-${item.id}.jpg`);
        assert.ok(existsSync("public" + src), `${audience}.${item.id} (${language}): الملف public${src} غير موجود`);
        const bytes = readFileSync("public" + src);
        assert.deepEqual(jpegSize(bytes), LANDING_FILES.web.size, src);
        assert.ok(bytes.length > 20000 && bytes.length <= LANDING_FILES.web.limit, `${src}: ${bytes.length} بايت`);
      }
    }
  }
  assert.deepEqual(EXPLORER_ORDER.flatMap((audience) => EXPLORER[audience].map((item) => `${audience}-${item.id}`)), LANDING_FILES.web.names);
  // كل مفاتيح الإمكانات في القاموس مستعملة في المستكشف، لا أكثر ولا أقل.
  assert.deepEqual([...used].sort(), CAPABILITY_PREFIXES.flatMap((prefix) => [`${prefix}Title`, `${prefix}Text`, `${prefix}P1`, `${prefix}P2`, `${prefix}P3`]).sort());
});

test("صور الصفحة الرئيسية للحاسب: صور الموقع لنسخة المتصفح، وشاشات الجوال في قسمها وحده", () => {
  const arabic = ar as Record<string, string>;
  assert.deepEqual(PHONE_SCREENS.map((item) => item.file), LANDING_FILES.phone.names);
  // إسطبلي (الجولة ٢٨): مجموعتان بالأسماء نفسها والقيود نفسها: الداكن «قهوة» في مجلد اللغة، والفاتح «كريمي» في light داخله.
  for (const [language, theme] of [["ar", "dark"], ["en", "dark"], ["ar", "light"], ["en", "light"]] as const) {
    const dir = LANDING_FILES.dir(language, theme);
    // إسطبلي: لا ملف في مجلد اللغة غير المجموعتين، ومعهما الآن النسخ المصغّرة من لقطات نسخة المتصفح (web-720) لمستكشف موقع الجوال،
    // ومجلد المجموعة الفاتحة (light) في مجلد اللغة وحده.
    assert.deepEqual(readdirSync(dir).sort(), theme === "dark" ? ["light", "phone", "web", "web-720"] : ["phone", "web", "web-720"], dir);
    assert.deepEqual(readdirSync(`${dir}/web-720`).sort(), LANDING_FILES.web.names.map((name: string) => name + ".jpg").sort());
    for (const name of LANDING_FILES.web.names as string[]) {
      const small = readFileSync(`${dir}/web-720/${name}.jpg`), full = readFileSync(`${dir}/web/${name}.jpg`);
      assert.deepEqual(jpegSize(small), LANDING_FILES.small.size, `${dir}/web-720/${name}`);
      assert.ok(small.length > 8000 && small.length <= LANDING_FILES.small.limit && small.length < full.length * 0.6, `${dir}/web-720/${name}: ${small.length} بايت`);
    }
    assert.deepEqual(readdirSync(`${dir}/web`).sort(), LANDING_FILES.web.names.map((name: string) => name + ".jpg").sort());
    assert.deepEqual(readdirSync(`${dir}/phone`).sort(), LANDING_FILES.phone.names.map((name: string) => name + ".jpg").sort());
    for (const item of PHONE_SCREENS) {
      assert.ok(arabic[item.title], item.title);
      const src = phoneImage(item.file, language, theme);
      assert.equal(src, `/landing/${language}${theme === "light" ? "/light" : ""}/phone/${item.file}.jpg`);
      const bytes = readFileSync("public" + src);
      assert.deepEqual(jpegSize(bytes), LANDING_FILES.phone.size, src);
      assert.ok(bytes.length > 10000 && bytes.length <= LANDING_FILES.phone.limit, `${src}: ${bytes.length} بايت`);
    }
  }
  assert.deepEqual(readdirSync("public/landing").sort(), ["ar", "en"]);
  assert.ok(existsSync("public/brand/mare.jpg"));
  for (const tile of ["stable", "horse", "rider"]) assert.ok(existsSync(`public/brand/tiles/${tile}.jpg`), tile);
  // التعريف والمستكشف على الحاسب لا يعرضان إطار جوال ولا لقطات الجولة أو التعليمات (تلك للجوال).
  // إسطبلي: في موقع الجوال وحده يعرض التعريف شاشة الجوال الرئيسية (lw-hero-phone): لقطة الحاسب ١٢٨٠×٨٠٠ لا تُقرأ بعرض ٣٢٠،
  // وشاشة الجوال هي شكل الموقع نفسه على هذا الجهاز. المستكشف يبقى على صور نسخة المتصفح في إطار متصفح.
  const page = readFileSync("src/landing-wide.tsx", "utf8"), explorer = readFileSync("src/landing-explorer.tsx", "utf8"), data = readFileSync("src/landing-explorer-data.ts", "utf8");
  assert.doesNotMatch(page + explorer + data, /landing-image|\/tour\/|\/help\//);
  assert.doesNotMatch(explorer, /lw-phone/);
  // إسطبلي (الجولة ٢٨): لقطة التعريف بمظهر الزائر (heroWebImage(language, theme) ← /landing/<اللغة>/[light/]web/stable-home.jpg).
  assert.match(page, /src=\{heroWebImage\(language, theme\)\}/);
  assert.equal(heroWebImage("ar"), "/landing/ar/web/stable-home.jpg");
  assert.equal(heroWebImage("en", "light"), "/landing/en/light/web/stable-home.jpg");
  assert.equal(page.match(/lw-phone-frame/g)?.length, 1);
  assert.equal(page.match(/lw-hero-phone/g)?.length, 1);
  // وتحتها تسمية صريحة أنها شاشة من التطبيق (قرار المنسّق: صور الموقع للموقع، وصور التطبيق معنونة).
  assert.match(page, /\{mobile \? \(\s*(?:\/\/[^\n]*\n\s*)*<figure className="lw-hero-shot">\s*<div className="lw-hero-phone"><img src=\{phoneImage\("home", language, theme\)\}[^\n]*<\/div>\s*<figcaption>\{t\("lwHeroAppShot", \{ brand \}\)\}<\/figcaption>\s*<\/figure>/);
  assert.equal((ar as Record<string, string>).lwHeroAppShot, "شاشة من تطبيق {brand}");
  assert.equal((en as Record<string, string>).lwHeroAppShot, "A screen from the {brand} app");
  assert.ok(page.indexOf("lw-phone-frame") > page.indexOf('id="lw-phone"'), "إطار الجوال داخل قسمه");
  // رابط المتجر داخل القسم وبشرط رابط صالح فقط، ولا عبارة عن التوفر.
  assert.match(page, /\{playUrl && \(\s*<div className="lw-android-card">/);
  for (const copy of [ar, en] as Record<string, string>[]) assert.doesNotMatch(copy.lwPhoneLead + copy.lwPhoneTitle, /متاح|عند الإطلاق|قريب|available|launch|soon/i);
  assert.match(arabic.lwPhoneLead, /بالحساب نفسه وعلى البيانات نفسها/);
  assert.match((en as Record<string, string>).lwPhoneLead, /same account and the same data/);
});

test("الصفحة الرئيسية للحاسب: فعل رئيسي واحد، ولا أقسام محذوفة ولا ادعاءات", () => {
  const page = readFileSync("src/landing-wide.tsx", "utf8"), explorer = readFileSync("src/landing-explorer.tsx", "utf8");
  assert.equal((page + explorer).match(/className="button gold"/g)?.length, 1, "زر رئيسي واحد (في التعريف)");
  assert.doesNotMatch(page + explorer, /lw-who|lw-feature|lw-step|lwF\dTitle|lwStep\d/);
  // لا شهادات ولا عدادات ولا شعارات عملاء.
  assert.doesNotMatch(page + explorer, /testimonial|rating|counter|logo-wall/i);
  // إسطبلي: روابط الخصوصية والشروط في قسم الخصوصية؛ والتذييل صار التذييل الغني المشترك (src/public-site.tsx) بصفه القانوني.
  assert.equal(page.match(/<LegalLinks \/>/g)?.length, 1);
  assert.doesNotMatch(page, /lw-footer|lw-band/);
  // المستكشف: تبويبات يمكن الوصول إليها، بلا نوافذ ولا أسهم تالٍ وسابق.
  assert.equal(explorer.match(/role="tablist"/g)?.length, 2);
  assert.equal(explorer.match(/role="tabpanel"/g)?.length, 2);
  assert.doesNotMatch(explorer, /<dialog|showModal|"next"|"previous"|setInterval|setTimeout/);
  assert.match(explorer, /prefers-reduced-motion: reduce/);
});

// ---- الموقع العام قبل الدخول: روابط الرأس والتذييل الغني ----
test("روابط الرأس والتذييل لها وجهات موجودة، بلا بيانات مخترعة", () => {
  const arabic = ar as Record<string, string>;
  assert.deepEqual(SITE_NAV.map((link) => [link.id, link.href]), [["home", "/"], ["explore", "/#explore"], ["directory", "/stables"], ["knowledge", "/knowledge"]]);
  // إسطبلي: اسم الرابط هو عنوان القسم الذي يفتحه («استكشف {الاسم}»)، بعد توحيد الألفاظ (tests/site-terms.test.ts).
  assert.deepEqual(SITE_NAV.map((link) => arabic[link.label].replace("{brand}", "إسطبلي")), ["الرئيسية", "استكشف إسطبلي", "دليل الإسطبلات", "معرفة الخيل"]);
  assert.deepEqual(FOOTER_COLUMNS.map((column) => [column.id, arabic[column.title]]), [["product", "المنتج"], ["discover", "اكتشف"], ["support", "الدعم"], ["company", "الشركة"]]);
  assert.deepEqual(LEGAL_ROW.map((link) => link.href), ["/privacy", "/terms", "/delete-account"]);
  const links = [...SITE_NAV, ...FOOTER_COLUMNS.flatMap((column) => column.links), ...LEGAL_ROW];
  for (const link of links) {
    assert.ok(arabic[link.label] && (en as Record<string, string>)[link.label], link.id);
    assert.ok(siteLinkResolves(link.href), `${link.id}: ${link.href} بلا وجهة`);
    assert.match(link.href, /^\/[a-z#/-]*$/, link.href);
  }
  for (const column of FOOTER_COLUMNS) {
    assert.ok(column.links.length >= 1, column.id);
    assert.equal(new Set(column.links.map((link) => link.href)).size, column.links.length, column.id);
  }
  // لا رابط لما لا وجود له.
  for (const href of ["/help", "/contact", "/pricing", "/blog", "/#pricing", "/stables#x", "/about#team", "/s/abc"]) assert.equal(siteLinkResolves(href), false, href);
  for (const section of HOME_SECTIONS) { assert.equal(homeSection("#" + section), section); assert.ok(siteLinkResolves("/#" + section)); }
  assert.equal(homeSection("#nothing"), "");
  assert.equal(homeSection(""), "");
  assert.deepEqual(parseRoute("/knowledge"), { name: "knowledge" });
  assert.deepEqual(parseRoute("/knowledge/"), { name: "knowledge" });
  assert.deepEqual(parseRoute("/knowledge/x"), { name: "home" });
});

test("بيانات الدعم في التذييل من store-settings.json فقط، ولا تُعرض إلا صالحة", () => {
  assert.equal(supportEmail(""), "");
  assert.equal(supportEmail(undefined), "");
  assert.equal(supportEmail("غير محدد"), "");
  assert.equal(supportEmail("support@"), "");
  assert.equal(supportEmail("a b@example.test"), "");
  assert.equal(supportEmail(' "x"@example.test'), "");
  assert.equal(supportEmail("  help@example.test "), "help@example.test");
  assert.equal(supportWhatsapp(""), "");
  assert.equal(supportWhatsapp(undefined), "");
  assert.equal(supportWhatsapp("رقم الدعم"), "");
  assert.equal(supportWhatsapp("0500000000"), "", "الصيغة الدولية فقط");
  assert.equal(supportWhatsapp("12345"), "");
  assert.equal(supportWhatsapp("+966 50 000 0000"), "966500000000");
  assert.equal(supportWhatsapp("966-500-000-000"), "966500000000");
  // ما دام الملف بلا بريد دعم ولا واتساب فلا يظهر شيء منهما.
  const settings = JSON.parse(readFileSync("store-settings.json", "utf8"));
  assert.equal(typeof settings.supportWhatsapp, "string");
  for (const [value, valid] of [[settings.support, supportEmail(settings.support)], [settings.supportWhatsapp, supportWhatsapp(settings.supportWhatsapp)]]) assert.ok(value === "" || valid !== "", "القيمة إما فارغة أو صالحة");
  const footer = readFileSync("src/public-site.tsx", "utf8");
  assert.match(footer, /column\.id === "support" && email &&/);
  assert.match(footer, /column\.id === "support" && whatsapp &&/);
  // لا سجل تجاري ولا رقم ضريبي ولا شارات ولا حسابات تواصل ولا شارات متاجر في التذييل.
  assert.doesNotMatch(footer, /storePending|السجل التجاري|الرقم الضريبي|VAT|twitter|instagram|facebook|linkedin|tiktok|snapchat|youtube|play\.google|apps\.apple|badge/i);
});

// إسطبلي: تغيّر الشرط عمدًا من «عريض» إلى «موقع» (site): الموقع قبل الدخول صار يُعرض في المتصفح الضيق أيضًا بتخطيط جوال
// (طلب أمجد). الاسم باقٍ، والمعنى صار: الرأس والتذييل الغنيان للموقع قبل الدخول فقط، عريضًا أو جوالًا، لا للتطبيق.
test("التذييل والرأس الغنيان للحاسب قبل الدخول فقط", () => {
  const app = readFileSync("src/App.tsx", "utf8"), layers = readFileSync("src/layers-ui.tsx", "utf8");
  // إسطبلي: الرأس صار شريط موقع كاملًا (روابط، لغة، دخول، دعوة واحدة) بقرار أمجد «موقع لا تطبيق»؛ وعلى الجوال زر ☰.
  assert.match(app, /authPhase==="signed-out" \? \(site \? \(\s*\/\/[^\n]*\n\s*<SiteBar current="home" mobile=\{siteMobile\}/);
  // إسطبلي (الجولة ٣٠): التذييل يعرف أنه في موقع الجوال (لزر «عرض نسخة الحاسب»)، والشرط نفسه: الموقع قبل الدخول فقط.
  assert.match(app, /\{site && <SiteFooter sample mobile=\{siteMobile\} \/>\}/);
  // العرض من الدالة الواحدة: التطبيق الأصلي من Capacitor، و«دخل» هو كل ما ليس «لم يدخل» (فلا يومض الموقع أثناء استعادة الجلسة).
  assert.match(app, /const view = useSiteView\(Capacitor\.isNativePlatform\(\), !!a \|\| authPhase !== "signed-out"\);/);
  assert.match(app, /const site = view === "site-wide" \|\| view === "site-mobile", siteMobile = view === "site-mobile";/);
  // التطبيق (الأصلي، ووضع التطبيق، وبعد الدخول) يبقى على شاشة الترحيب وزر «دخول الأعضاء» كما هما.
  assert.match(app, /\{site\s*\? <LandingWide mobile=\{siteMobile\} onStart=\{startFrom\} onAbout=\{\(\) => navigate\("\/about"\)\} \/>\s*: <Landing onStart=\{startFrom\} onAbout=\{\(\) => navigate\("\/about"\)\} \/>\}/);
  // إسطبلي (الجولة ٣٣، D-02): زر «دخول الأعضاء» يفتح وضع الدخول صراحة (أزرار إنشاء الإسطبل تفتح «إنشاء حساب جديد»).
  assert.match(app, /<button className="header-login" onClick=\{\(\) => \{ setLoginRegister\(false\); setLoginOpen\(true\); \}\}>\s*\{message\("memberSignIn"\)\}/);
  assert.match(app, /import "\.\/site-mobile\.css";/);
  assert.match(layers, /const visitor = site !== null && !session\.signedIn && !session\.restoring;/);
  assert.match(layers, /\{visitor \? <SiteBar current=\{site \|\| ""\} mobile=\{mobile\}/);
  // دعوة الشريط العلوي ليست زرًا رئيسيًا ثانيًا في الصفحة: الزر الرئيسي الوحيد (button gold) يبقى زر التعريف.
  const bar = readFileSync("src/public-site.tsx", "utf8");
  // إسطبلي: الدعوة نفسها مرة في شريط الحاسب ومرة في قائمة ☰ (لا يُعرضان معًا: SiteBar يختار أحدهما).
  assert.equal(bar.match(/className="site-cta"/g)?.length, 2);
  assert.match(bar, /if \(mobile\) return <SiteMenu current=\{current\} onLogin=\{onLogin\} onStart=\{onStart\} \/>;/);
  assert.doesNotMatch(bar, /button gold/);
  // شريط «الموقع تحت الإنشاء» (من الفرع الرئيسي) يبقى ظاهرًا فوق شريط الموقع.
  const wideCss = readFileSync("src/wide.css", "utf8");
  assert.match(wideCss, /\.app > :is\(\.offline, \.sample-banner, \.construction-banner\) \{ order: -3; \}/);
  assert.doesNotMatch(wideCss + readFileSync("src/landing-wide.css", "utf8") + readFileSync("src/site-mobile.css", "utf8"), /construction-banner[^{]*\{[^}]*display:\s*none/);
  // فهرس الصفحات القانونية لتخطيط الموقع فقط.
  // إسطبلي: الفهرس الجانبي للحاسب وحده (‎!mobile‎)؛ موقع الجوال يعرض الصفحة القانونية عمودًا واحدًا.
  assert.match(layers, /<LegalPage page=\{route\.name\} toc=\{site && !mobile && !session\.signedIn && !session\.restoring\} \/>/);
  // إسطبلي (الجولة ٣٠): ومعه هل الصفحة بتخطيط الجوال (لزر «عرض نسخة الحاسب»)، والشرط visitor نفسه.
  assert.match(layers, /\{visitor && <SiteFooter mobile=\{mobile\} \/>\}<\/main>/);
  assert.match(layers, /mobile=\{mobile\} site=\{site \? /);
  // وصفحة «عن» على الجوال تفتح «معرفة الخيل».
  assert.match(layers, /navigate\("\/knowledge"\)\}>\{t\("knTitle"\)\}/);
  for (const file of ["src/wide.css", "src/landing-wide.css"]) {
    const css = readFileSync(file, "utf8");
    const body = css.slice(css.indexOf("@media (min-width: 1024px) {"));
    assert.ok(css.indexOf("@media (min-width: 1024px) {") >= 0 && !/^\s*[.#a-z]/m.test(css.slice(0, css.indexOf("@media (min-width: 1024px) {")).replace(/\/\*[\s\S]*?\*\//g, "")), `${file}: قاعدة خارج شرط العرض`);
    for (const line of body.split("\n")) if (/^\s{2}[^\s@/}][^{]*\{/.test(line)) assert.match(line, /^\s{2}html\.wide-web/, `${file}: ${line.trim().slice(0, 60)}`);
  }
});

// ---- موقع الجوال قبل الدخول ----
test("قائمة ☰ في موقع الجوال: روابط الرأس ثم أقسام الصفحة، ومفتاح اللغة والدخول والدعوة", () => {
  const arabic = ar as Record<string, string>, english = en as Record<string, string>;
  assert.deepEqual(SITE_MENU.map((link) => [link.id, link.href]), [
    ["home", "/"], ["explore", "/#explore"], ["directory", "/stables"], ["knowledge", "/knowledge"],
    ["privacy-data", "/#privacy"], ["phone", "/#phone"], ["faq", "/#faq"],
  ]);
  assert.deepEqual(SITE_MENU.slice(0, SITE_NAV.length), SITE_NAV);
  assert.equal(new Set(SITE_MENU.map((link) => link.id)).size, SITE_MENU.length);
  assert.equal(new Set(SITE_MENU.map((link) => link.href)).size, SITE_MENU.length);
  for (const link of SITE_MENU) {
    assert.ok(arabic[link.label] && english[link.label], link.id);
    assert.ok(siteLinkResolves(link.href), `${link.id}: ${link.href} بلا وجهة`);
  }
  assert.deepEqual(SITE_MENU.map((link) => arabic[link.label].replace("{brand}", "إسطبلي")), ["الرئيسية", "استكشف إسطبلي", "دليل الإسطبلات", "معرفة الخيل", arabic.lwPrivacyTitle, "إسطبلي على جوالك", arabic.lwFaqTitle]);
  // كل قسم في القائمة له عنصر بمعرّفه في الصفحة الرئيسية (lw-<القسم>).
  const page = readFileSync("src/landing-wide.tsx", "utf8") + readFileSync("src/landing-explorer.tsx", "utf8");
  for (const link of SITE_MENU) if (link.href.startsWith("/#")) assert.ok(page.includes(`id="lw-${link.href.slice(2)}"`), link.href);
  // اسما الزر، بلا نقطة ولا كلمات ممنوعة.
  assert.equal(arabic.lwMenuOpen, "افتح القائمة");
  assert.equal(arabic.lwMenuClose, "أغلق القائمة");
  assert.equal(english.lwMenuOpen, "Open menu");
  assert.equal(english.lwMenuClose, "Close menu");
  // القائمة: زر بحالته، روابط SITE_MENU، ثم اللغة والدخول والدعوة؛ تُغلق بالزر و Escape والنقر خارجها وباختيار رابط.
  const bar = readFileSync("src/public-site.tsx", "utf8");
  const menu = bar.slice(bar.indexOf("function SiteMenu("), bar.indexOf("export function scrollToElement"));
  assert.ok(menu.length > 400);
  assert.match(menu, /className="site-menu-button" aria-label=\{t\(open \? "lwMenuClose" : "lwMenuOpen"\)\} aria-expanded=\{open\} aria-controls="site-menu"/);
  assert.match(menu, /<nav className="site-menu" id="site-menu" aria-label=\{t\("lwNavLabel"\)\}>/);
  assert.match(menu, /\{SITE_MENU\.map\(/);
  assert.match(menu, /<div className="site-menu-actions">\s*<LanguageChoice \/>\s*<button type="button" className="header-login" onClick=\{act\(onLogin\)\}>\{t\("signIn2"\)\}<\/button>\s*<button type="button" className="site-cta" onClick=\{act\(onStart\)\}>\{t\("lwHeroPrimary"\)\}<\/button>/);
  assert.match(menu, /event\.key === "Escape"\) setOpen\(false\)/);
  assert.match(menu, /className="site-menu-backdrop" aria-hidden="true" onClick=\{\(\) => setOpen\(false\)\}/);
  assert.match(menu, /followSiteLink\(event\); if \(event\.defaultPrevented\) setOpen\(false\);/);
  // لا نص ظاهر خارج القاموس في القائمة، ولا زر رئيسي ثانٍ.
  assert.doesNotMatch(menu, /(?<!=)>\s*[A-Za-z؀-ۿ][^<{]*</);
  assert.doesNotMatch(menu, /button gold/);
});

test("موقع الجوال: المستكشف بلا انتقال تلقائي وشريط إمكاناته أفقي، والتعريف بشاشة جوال", () => {
  const explorer = readFileSync("src/landing-explorer.tsx", "utf8"), page = readFileSync("src/landing-wide.tsx", "utf8");
  assert.match(explorer, /const running = auto && !reduced && !compact[,;]/);
  assert.match(explorer, /aria-orientation=\{compact \? "horizontal" : "vertical"\}/);
  assert.match(page, /<LandingExplorer[^>]*compact=\{mobile\}/);
  // الأقسام نفسها في العرضين: لا قسم خاص بالجوال ولا قسم محذوف منه.
  assert.doesNotMatch(page, /\{!mobile &&|\{mobile &&/);
  // لقطة المستكشف على الجوال: النسخة المصغّرة عبر srcset (الحاسب بلا srcset)، بنسبة اللقطة نفسها.
  // إسطبلي (الجولة ٢٨): النسختان بمظهر الزائر (theme من useDrawnTheme).
  assert.match(explorer, /srcSet=\{compact \? `\$\{explorerSmallImage\(audience, item, language, theme\)\} 720w, \$\{explorerImage\(audience, item, language, theme\)\} 1280w` : undefined\}/);
  // sizes على الجوال ٢٤٠: حتى الشاشات بدقة ٣ تختار ٧٢٠ (٢٤٠×٣)، والأجهزة اللوحية بعرض إطارها الفعلي.
  assert.match(explorer, /sizes=\{compact \? "\(max-width: 639\.98px\) 240px, calc\(100vw - 40px\)" : undefined\}/);
  assert.equal(explorerSmallImage("stable", EXPLORER.stable[0], "en"), `/landing/en/web-720/stable-${EXPLORER.stable[0].id}.jpg`);
  assert.equal(LANDING_FILES.small.size[0] / LANDING_FILES.small.size[1], LANDING_FILES.web.size[0] / LANDING_FILES.web.size[1]);
  // والسكربت يصنعها من اللقطات نفسها مع كل التقاط، ووحدها بلا محاكٍ (small).
  const shots = readFileSync("scripts/tour-shots.mjs", "utf8");
  assert.match(shots, /await smallLanding\(browser, lang, LANDING_FILES\.web\.names\.filter\(/);
  assert.match(shots, /if \(lang === "small"\) \{/);
});

test("قواعد موقع الجوال كلها مشروطة بـ html.mobile-site وبعرض أقل من ١٠٢٤، ولا تمس التطبيق", () => {
  const css = readFileSync("src/site-mobile.css", "utf8");
  const start = css.indexOf("@media (max-width: 1023.98px) {");
  assert.ok(start >= 0);
  // لا قاعدة خارج شرط العرض.
  assert.ok(!/^\s*[.#a-z]/m.test(css.slice(0, start).replace(/\/\*[\s\S]*?\*\//g, "")), "قاعدة قبل شرط العرض");
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.deepEqual(plain.match(/^@media[^{]*\{/gm), ["@media (max-width: 1023.98px) {", "@media (min-width: 640px) and (max-width: 1023.98px) {"]);
  assert.doesNotMatch(plain, /^[^\s@}]/m, "قاعدة في أول السطر خارج ‎@media‎");
  let rules = 0;
  for (const line of plain.split("\n")) {
    if (!/^\s{2}[^\s@/}][^{]*\{/.test(line)) continue;
    rules++;
    // كل محدِّد في القاعدة (لا أولها فقط) يبدأ بـ html.mobile-site.
    // إسطبلي (الجولة ٢٨): ويجوز أن يقيَّد معه بمظهر الصفحة أو اتجاهها (html.mobile-site[data-theme="light"] و[dir="rtl"])، فيبقى مشروطًا بموقع الجوال.
    const selectors = line.slice(0, line.indexOf("{")).replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, "()").split(",");
    for (const selector of selectors) assert.match(selector.trim(), /^html\.mobile-site(?:\[(?:data-theme="light"|dir="(?:rtl|ltr)")\])* /, `${line.trim().slice(0, 70)}`);
    // كل قاعدة في سطر واحد كاملة.
    assert.match(line, /\}\s*$/, line.trim().slice(0, 70));
  }
  assert.ok(rules > 120, `قواعد قليلة: ${rules}`);
  // شريط التنقل السفلي يُخفى في الموقع وحده (قبل الدخول data-guest)، ولا يُخفى شريط «الموقع تحت الإنشاء» ولا بقية الأشرطة.
  assert.match(css, /html\.mobile-site \.app > \.bottom-nav\[data-guest\] \{ display: none; \}/);
  assert.doesNotMatch(plain, /\.bottom-nav(?!\[data-guest\])/);
  assert.doesNotMatch(plain, /(?:construction-banner|sample-banner|offline)[^{]*\{[^}]*display:\s*none/);
  // اللمس: الأزرار والروابط المستقلة ٤٤ بكسل على الأقل.
  for (const size of [...plain.matchAll(/min-height: (\d+(?:\.\d+)?)px/g)].map((match) => Number(match[1]))) assert.ok(size >= 44, `min-height ${size}`);
  assert.match(css, /html\.mobile-site \.site-menu-button \{[^}]*width: 48px; height: 48px;/);
  // لا عرض ثابت يتجاوز ٣٢٠: الأعمدة minmax(0, 1fr) لا 1fr المجرّدة، ولا min-width بالبكسل.
  assert.doesNotMatch(plain, /grid-template-columns:[^;]*(?<!minmax\(0, )1fr/);
  assert.doesNotMatch(plain.replace(/^@media[^{]*\{/gm, ""), /min-width: [1-9]\d*px/);
  for (const width of [...plain.matchAll(/(?:^|[\s;{])width: (\d+)px/g)].map((match) => Number(match[1]))) assert.ok(width <= 48, `width ${width}px`);
  // الألوان من متغيرات الهوية؛ السداسي المباشر للأسود وإطارات الأجهزة وظلالها فقط (كما في landing-wide.css).
  const wide = readFileSync("src/landing-wide.css", "utf8") + readFileSync("src/wide.css", "utf8");
  for (const hex of new Set(plain.match(/#[0-9a-fA-F]{3,8}\b/g))) assert.ok(/^#0{3,6}(?:[0-9a-f]{2})?$/i.test(hex) || /^#f{3,6}$/i.test(hex) || wide.includes(hex), `لون غير معروف ${hex}`);
  // ولا يعيد تعريف أي قاعدة للعرض العريض، والعكس.
  assert.doesNotMatch(plain, /wide-web/);
  assert.doesNotMatch(wide, /mobile-site/);
});

// إسطبلي (قرار أمجد): لا نقطة في آخر العناوين. الدعوة الختامية كانت تنتهي بنقطة وظهرت في مراجعة لقطات موقع الجوال.
test("عناوين الموقع العام وتسمياته لا تنتهي بنقطة في اللغتين", () => {
  const keys = new Set<string>();
  for (const file of ["src/landing-wide.tsx", "src/landing-explorer.tsx", "src/knowledge.tsx", "src/public-site.tsx", "src/legal-pages.tsx"])
    for (const match of readFileSync(file, "utf8").matchAll(/<(?:h[1-4]|summary|figcaption|b)\b[^>]*>\{t\("(\w+)"/g)) keys.add(match[1]);
  for (const key of Object.keys(ar)) if (/^(?:lw|kn)\w*(?:Title|Kicker|Q)$/.test(key)) keys.add(key);
  for (const audience of EXPLORER_ORDER) for (const item of EXPLORER[audience]) keys.add(item.title);
  for (const item of PHONE_SCREENS) keys.add(item.title);
  for (const link of [...SITE_MENU, ...FOOTER_COLUMNS.flatMap((column) => [...column.links, { label: column.title }]), ...LEGAL_ROW]) keys.add(link.label);
  assert.ok(keys.size >= 60, `مفاتيح قليلة: ${keys.size}`);
  assert.ok(keys.has("lwCloseText") && keys.has("lwHeroTitle") && keys.has("lwHeroAppShot"));
  const dotted: string[] = [];
  for (const key of keys) for (const [name, table] of [["ar", ar], ["en", en]] as const) {
    const value = String((table as Record<string, string>)[key] ?? "").trim();
    assert.ok(value, `${name}:${key}`);
    if (/[.。]$/.test(value)) dotted.push(`${name}:${key}`);
  }
  assert.deepEqual(dotted, []);
});

// ---- صفحة «معرفة الخيل» ----
const KN_PAGE = ["knTitle", "knLead", "knTopics", "knAll", "knRead", "knTop"];
const words = (text: string) => text.trim().split(/\s+/).length;
test("معرفة الخيل: ست مقالات باللغتين، ١٢٠ إلى ١٨٠ كلمة، معلومات عامة بلا كميات ولا أسعار", () => {
  const arabic = ar as Record<string, string>, english = en as Record<string, string>;
  assert.deepEqual(ARTICLES.map((item) => item.id), ["boarding", "feeding", "first-lesson", "choosing", "statement", "record"]);
  const used = [...KN_PAGE];
  for (const item of ARTICLES) {
    const keys = [item.title, item.summary, ...item.paragraphs, ...(item.note ? [item.note] : [])];
    used.push(...keys);
    for (const copy of [arabic, english]) {
      for (const key of keys) assert.ok(copy[key]?.trim(), key);
      const count = [...item.paragraphs, ...(item.note ? [item.note] : [])].reduce((sum, key) => sum + words(copy[key]), 0);
      assert.ok(count >= 120 && count <= 180, `${item.id} (${copy === arabic ? "ar" : "en"}): ${count} كلمة`);
      assert.ok(copy[item.summary].length <= 110, item.summary);
    }
    for (const key of keys) {
      assert.match(arabic[key], /[\u0600-\u06ff]/, key);
      assert.doesNotMatch(english[key], /[\u0600-\u06ff]/, key);
      // لا أرقام (كميات، جرعات، مواعيد، أسعار) في اللغتين، ولا ألفاظ السعر والدفع الإلكتروني، ولا كلمات ممنوعة.
      assert.doesNotMatch(arabic[key] + english[key], /[0-9\u0660-\u0669]/, key);
      assert.doesNotMatch(arabic[key], /مجان|سعر|أسعار|ريال|الدفع الإلكتروني|جرعة|جرعات|صلاحي|قريب[ًا]|جولة/, key);
      // ولا اقتباس ولا شعر ولا نص ديني.
      assert.doesNotMatch(arabic[key], /(?<![\p{L}])(?:قال|قالت|يقول الشاعر|قصيدة|الحديث الشريف|قوله تعالى)(?![\p{L}])/u, key);
      assert.doesNotMatch(english[key], /(?:said|poem|poet|verse|scripture)/i, key);
      assert.doesNotMatch(english[key], /\b(?:free|price|prices|cost|riyal|sar|dose|doses|dosage|mg|kg|coming soon|roles?|permissions?|tours?|online payment|pay online)\b/i, key);
      const holes = (text: string) => (text.match(/\{\w+\}/g) || []).sort().join();
      assert.match(holes(arabic[key]), /^(?:\{brand\})?$/, key);
      assert.equal(holes(arabic[key]), holes(english[key]), key);
    }
  }
  // مفاتيح kn في القاموسين هي مفاتيح الصفحة والمقالات بالضبط.
  for (const copy of [arabic, english]) assert.deepEqual(Object.keys(copy).filter((key) => /^kn[A-Z]/.test(key)).sort(), [...used].sort());
  assert.equal(new Set(used).size, used.length);
  // التغذية وأول درس ينتهيان بسطر يحيل القرار للمختص.
  const notes = Object.fromEntries(ARTICLES.filter((item) => item.note).map((item) => [item.id, item.note!]));
  assert.deepEqual(Object.keys(notes), ["feeding", "first-lesson"]);
  assert.match(arabic[notes.feeding], /معلومات عامة.*للطبيب البيطري/);
  assert.match(english[notes.feeding], /general information.*vet/i);
  assert.match(arabic[notes["first-lesson"]], /معلومات عامة.*تعليمات المدرب/);
  assert.match(english[notes["first-lesson"]], /general information.*instructor/i);
  // كشف الحساب بألفاظ التطبيق نفسها، والمبالغ سجلات والدفع خارج التطبيق.
  const statement = ARTICLES.find((item) => item.id === "statement")!;
  const text = (copy: Record<string, string>) => statement.paragraphs.map((key) => copy[key]).join(" ");
  for (const term of ["«استحق»", "«تم السداد»", "«المتبقي»", "«دفعة مقدّمة»", "«الدفعات المستلمة»", "سجلات يدخلها الإسطبل، والدفع يتم خارجه"]) assert.ok(text(arabic).includes(term), term);
  for (const term of ["Due", "Paid", "Outstanding", "Advance payment", "Payments received", "records entered by the stable, and payment happens outside it"]) assert.ok(text(english).includes(term), term);
  // شريط الصفحة الرئيسية: ثلاث مقالات موجودة، وروابطها إلى مواضعها في الصفحة.
  assert.equal(KNOWLEDGE_STRIP.length, 3);
  for (const id of KNOWLEDGE_STRIP) {
    assert.ok(ARTICLES.some((item) => item.id === id), id);
    assert.equal(articleHref(id), `/knowledge#${articleAnchor(id)}`);
    assert.deepEqual(parseRoute(articleHref(id).split("#")[0]), { name: "knowledge" });
  }
});
