// إسطبلي (الجولة ٣٣، المسار F2: الشاشات): «القادم» ملتصق بعملته (V-05)، وحقل كلمة المرور (V-01)، و«تفصيل المبلغ» (V-13)، وتحذير تكلفة
// الخيل (V-15 وV-88)، والأزرار الملتفة (V-18 وB-40)، وزر البلاغات العائم (C-38)، وحد الحقول (D-07)، والأخطاء (D-09)، وسهما الشهر (A-26)،
// والدليل (D-04 وD-02)، والصفحة العامة (D-08)، و«الرئيسية» (D-11)، والجولة التعريفية (C-04)، والإيقاف المؤقت (D-05)، وأول خيل (V-19).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyState } from "../functions/src/domain";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { translate } from "../src/i18n";

// ملفات الواجهة تستورد CSS؛ في الاختبار يُستبدل بوحدة فارغة كي تُعرض المكوّنات نفسها.
registerHooks({ load: (url, context, next) => url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context) });
const { MonthSelect } = await import("../src/month-select");
const { RoleNavigation } = await import("../src/role-navigation");
const { FirstHorseCard, HomeFinance } = await import("../src/home-finance");
const { tourSteps } = await import("../src/tour-steps");

const read = (file: string) => readFileSync(file, "utf8");
const style = read("src/style.css"), brand = read("src/brand.css");
const layers = read("src/layers-ui.tsx"), platform = read("src/platform-ui.tsx");
const NBSP = " ";

test("V-05: «القادم» ملتصق بعملته بمسافة غير منكسرة كـsar2، باللغتين", () => {
  for (const key of ["upcomingSingle", "upcomingMany"] as const) {
    assert.ok(ar[key].startsWith(`{amount}${NBSP}ر.س `), ar[key]);
    assert.ok(en[key].startsWith(`{amount}${NBSP}SAR `), en[key]);
  }
  assert.equal(translate("ar", "upcomingSingle", { amount: "700.00", date: "30/11/2026" }), `700.00${NBSP}ر.س في 30/11/2026`);
});

test("V-01: مسافة كلمة المرور على جهة زر العين نفسها (الحقل dir=ltr، والزر في طرف اتجاه الواجهة)", () => {
  const css = read("src/sign-in.css");
  assert.match(css, /\.password-box input \{ padding-right: 48px; \}/);
  assert.match(css, /\[dir="rtl"\] \.password-box input \{ padding-left: 48px; padding-right: 12px; \}/);
  assert.doesNotMatch(css, /\.password-box input \{ padding-inline-end: 48px; \}/, "padding-inline-end يتبع اتجاه الحقل (ltr) لا الواجهة");
  assert.match(css, /\.password-toggle \{[^}]*inset-inline-end: 0; width: 46px;/);
});

// D-025 (21 ديسمبر): عنوان البطاقة صار «المتبقي حتى نهاية الشهر»، فالسطر الفارغ «لا يوجد مبلغ حتى نهاية الشهر». شرط V-13 نفسه: التفصيل سطر وحده تحته.
test("V-13: «تفصيل المبلغ» في سطره بمسافة تحت «لا يوجد مبلغ حتى نهاية الشهر»", () => {
  assert.match(read("src/home-finance.css"), /\.owner-disclosure\{display:block;margin-top:8px;/);
  assert.match(read("src/owner-collection.tsx"), /\{!totals\.total && <span>\{t\("nothingDueThroughMonthEnd"\)\}<\/span>\}[\s\S]*<span className="owner-disclosure">/);
});

test("بطاقة الخيل: «ر.س» داخل مبلغ المربع في سطره بحجم عملة بقية المربعات، واسم المربع سطر وحده", () => {
  const card = read("src/horse-card.css");
  assert.match(card, /\.hc-tile small \{ display: block;/);
  assert.match(card, /\.hc-tile b small \{ display: inline; font-size: var\(--fs-xs\); font-weight: 400; \}/);
  assert.match(read("src/clear-light.css"), /\.stat strong small\{font-size:var\(--fs-xs\);font-weight:400\}/);
  assert.ok(card.indexOf(".hc-tile b small") > card.indexOf(".hc-tile small {"));
});

test("V-15 وV-88: تحذير التكلفة عمودي بعرض المربع، وزره بلون الزر الأساسي لا بلون الخطر", () => {
  const card = read("src/horse-card.css");
  assert.match(card, /\.hc-warn \{ display: flex; flex-direction: column; gap: 10px; align-items: stretch;/);
  assert.match(card, /\.hc-warn \.button \{ width: 100%; margin-top: 0; white-space: normal; \}/);
  assert.doesNotMatch(card, /\.hc-warn \.button \{ flex: none; white-space: nowrap; \}/);
  // قاعدة .hc-warn * تلوّن كل ما بداخل التحذير بلون الخطر (0,3,0)؛ قاعدة الزر أعلى منها (0,4,0) وبعدها.
  assert.match(brand, /\.app\.clear-light \.hc-warn \.button, \.app\.clear-light \.hc-warn \.button \* \{ color: var\(--primary-ink\) !important; \}/);
  assert.ok(brand.indexOf(".app.clear-light .hc-warn .button") > brand.indexOf(".hc-warn,.danger-text"));
});

test("V-18 وB-40: «.actions.wrap» تلتف أزرارًا كاملة (140px لكل زر) بلا كسر الكلمات، وبطاقات مشرف المنصة تستعملها", () => {
  assert.match(style, /\.actions\.wrap \{ flex-wrap: wrap; \}\r?\n\.actions\.wrap > \* \{ flex: 1 1 140px; overflow-wrap: normal; word-break: normal; \}/);
  assert.ok(style.indexOf(".actions.wrap > *") > style.indexOf(".actions > * {"), "بعد قاعدة .actions > * (overflow-wrap:anywhere)");
  // إسطبلي (الجولة ٣٣، أمر أمجد ٥ ديسمبر): بطاقة الإسطبل صارت «actions wrap platform-stable-actions» (زران في السطر، وعمود تحت 360px)، وبطاقة الوارد بقيت «actions wrap»؛ العدد اثنان كما كان.
  assert.equal((platform.match(/<div className="actions wrap">/g) || []).length, 1, "بطاقة الوارد");
  assert.equal((platform.match(/<div className="actions wrap platform-stable-actions">/g) || []).length, 1, "بطاقة الإسطبل");
  assert.doesNotMatch(platform, /<div className="actions">/);
});

test("C-38: زر البلاغات عائم فوق المحتوى على الجوال (لا شريط 74px)، فوق شريط التبويبات، وآخر الصفحة لا يغطيه", () => {
  const css = read("src/feedback.css");
  assert.doesNotMatch(css, /min-height:74px/);
  // إسطبلي (الجولة ٣٣، فحص الواجهة feedback-check): الممر بارتفاع صفر فوق الشريط السفلي والزر يطفو فوقه بـ8px، فلا يغطي الشريط مهما طال (كان: fixed بارتفاع 80px من أسفل الشاشة).
  assert.match(css, /html:not\(\.wide-web\) \.app>\.feedback-launcher-lane\{position:relative;z-index:20;flex-shrink:0;height:0;[^}]*pointer-events:none;overflow:visible\}/);
  assert.match(css, /html:not\(\.wide-web\) \.app>\.feedback-launcher-lane>\.feedback-launcher\{position:absolute;bottom:8px;inset-inline-end:16px\}/);
  assert.match(css, /\.app>\.feedback-launcher-lane>\.feedback-launcher\{pointer-events:auto\}/);
  assert.match(css, /\.app:has\(>\.feedback-launcher-lane\)>main>\.content\{padding-bottom:88px\}/);
  // الويب كما كان (wide.css يضعه أسفل الشريط الجانبي).
  assert.match(read("src/wide.css"), /html\.wide-web \.app > \.feedback-launcher-lane \{ position: absolute;/);
});

test("D-07: حد الحقول بالبني الواضح --brand-edge (من brand.json) في الفاتح والداكن، والفواصل بـ--line", () => {
  assert.match(brand, /\.app\.clear-light :is\(\.field, \.feeding-row, \.period, \.password-box, \.directory-search, \.terms-editor\) :is\(input:not\(\[type=checkbox\]\):not\(\[type=radio\]\):not\(\[type=range\]\), select, textarea\) \{\r?\n  border-color: var\(--brand-edge\);\r?\n\}/);
  // قاعدة الداكن (0,3,1) قبل brand.css في الاستيراد، وقاعدتنا (0,4,1).
  const app = read("src/App.tsx");
  assert.ok(app.indexOf("import './theme-dark.generated.css'") < app.indexOf("import './brand.css'"));
  assert.match(read("src/brand.ts"), /"--brand-edge": c\.edge/);
  assert.match(read("src/clear-light.css"), /--line:#ece2d7/, "الفواصل كما هي");
});

test("D-09: كل رسالة خطأ role=\"alert\" في ملفات المسار بصنف «notice error»", () => {
  for (const file of ["src/layers-ui.tsx", "src/platform-ui.tsx", "src/services-ui.tsx", "src/service-day.tsx", "src/home-finance.tsx", "src/owner-collection.tsx"]) {
    const alerts = read(file).match(/<(p|div)[^>]*role="alert"[^>]*>/g) || [];
    for (const tag of alerts) assert.match(tag, /className="notice error"/, `${file}: ${tag}`);
  }
});

test("A-26: سهما الشهر أيقونتا Chevron (تنعكسان في الإنجليزية بقاعدة html[dir=ltr])، لا «→» و«←» نصًا", () => {
  const html = renderToStaticMarkup(createElement(MonthSelect, { label: "الشهر", value: "2026-11", onChange: () => {} }));
  const [previous, next] = html.match(/<button[^>]*aria-label="[^"]*"[^>]*>.*?<\/button>/g)!;
  assert.match(previous, /lucide-chevron-right/);
  assert.match(next, /lucide-chevron-left/);
  assert.doesNotMatch(html, /[→←]/);
  assert.match(style, /html\[dir="ltr"\] :is\(\.lucide-chevron-left,\.lucide-chevron-right,/);
});

test("D-04 وD-02 وD-08: الدليل والصفحة العامة", () => {
  // D-04: فلتر بلا نتيجة فيما حُمّل وهناك صفحة تالية: سطر يدل على «عرض المزيد».
  assert.match(layers, /\{shown && shown\.length === 0 && next != null && <p className="empty-state" role="status">\{t\("noMatchesShownYet", \{ more: t\("showMore"\) \}\)\}<\/p>\}/);
  assert.equal(translate("ar", "noMatchesShownYet", { more: ar.showMore }), "لا نتائج فيما عُرض حتى الآن. اضغط «عرض المزيد» لعرض بقية الإسطبلات.");
  // D-02: «سجّل إسطبلك» يفتح نافذة الدخول بنية «إسطبل» لمن لم يدخل، ويفتح شاشة الإسطبل لمن دخل.
  assert.match(layers, /<button type="button" className="button gold" onClick=\{onStart\}>\{t\("registerYourStable"\)\}<\/button>/);
  // إسطبلي (الجولة ٣٣ الإصلاح، D-02): الزر في الدليل وفي رأس الموقع دالة واحدة startStable تضبط وضع التسجيل صراحةً،
  // و«تسجيل الدخول» ينسى النية ويفتح وضع الدخول دائمًا.
  assert.match(layers, /const startStable = \(\) => \{ startIntent\.set\("stable"\); if \(session\.signedIn\) navigate\("\/"\); else \{ pending\.current = null; setLoginRegister\(true\); setLoginReason\(""\); \} \};/);
  assert.match(layers, /onStart=\{startStable\}\/>\}/);
  assert.match(layers, /onLogin=\{\(\) => \{ pending\.current = null; startIntent\.set\(""\); setLoginRegister\(false\); setLoginReason\(""\); \}\} onStart=\{startStable\}/);
  assert.match(layers, /<SiteBar current=\{site \|\| ""\} mobile=\{mobile\} onLogin=\{onLogin\} onStart=\{onStart\} \/>/);
  assert.match(layers, /\{loginReason !== null && !session\.signedIn && <LoginDialog /);
  // ونافذة الدخول تفتح «إنشاء حساب جديد» بملاحظة «أنشئ حسابك أولًا، ثم أنشئ إسطبلك» حين النية «إسطبل» بلا سبب دخول آخر.
  // إسطبلي (الجولة ٣٣ الإصلاح، D-02 والمراجع ٤): الوضع من الزر الذي فتح النافذة (register) لا من النية المحفوظة، والملاحظة لوضع التسجيل وحده.
  assert.match(layers, /const \[registerFirst\] = useState\(\(\) => !reason && register\);/);
  assert.match(layers, /initialMode=\{registerFirst \? "register" : "signin"\} registerNote=\{registerFirst \? t\("createAccountThenStable"\) : undefined\}/);
  assert.equal(ar.createAccountThenStable, "أنشئ حسابك أولًا، ثم أنشئ إسطبلك.");
  // من أغلق النافذة بلا دخول تُنسى نيته، فزر «تسجيل الدخول» بعدها يفتح وضع الدخول.
  assert.match(layers, /if \(!signedIn\) \{ pending\.current = null; closeReport\(\); startIntent\.set\(""\); \}/);
  // D-08: رابط الموقع الإلكتروني في الصفحة العامة «الموقع الإلكتروني».
  assert.match(layers, /\{website && <a className="action-link" href=\{website\} target="_blank" rel="noopener noreferrer">\{t\("stableWebsite"\)\}<\/a>\}/);
  assert.doesNotMatch(layers, /t\("stableLocation"\)/);
  assert.deepEqual([ar.stableWebsite, en.stableWebsite], ["الموقع الإلكتروني", "Website"]);
});

test("D-11: تبويب الضيف الأول «الرئيسية» (لا «الترحيب»)، والدليل وصفحة «عن» ترجعان بـ«الرئيسية»", () => {
  const html = renderToStaticMarkup(createElement(RoleNavigation, { active: "welcome", onOpen: () => {} }));
  assert.match(html, /data-tour-tab="welcome"[^>]*>.*?<span>الرئيسية<\/span>/);
  assert.doesNotMatch(html, /الترحيب/);
  assert.equal((layers.match(/<BackLink to="\/" label=\{t\("home"\)\} \/>/g) || []).length, 2);
  assert.equal(ar.home, "الرئيسية");
  // المفتاح welcome لا يستعمله إلا التبويب نفسه.
  for (const file of ["src/layers-ui.tsx", "src/platform-ui.tsx", "src/tour-steps.ts", "src/App.tsx"])
    assert.doesNotMatch(read(file), /\bt\("welcome"\)|message\("welcome"\)/, file);
  assert.equal(ar.welcome, "الرئيسية");
  assert.equal(en.welcome, "Home");
});

test("C-04: خطوة الجرس بلا «الحجوزات الجديدة»، ورسالة نجاح طلب الحجز تحيل إلى «حجوزاتي»", () => {
  const bell = tourSteps({ role: "admin" }).find((step) => step.id === "bell")!;
  assert.equal(bell.body, "هنا يصلك كل جديد: مستحقات ملاك الخيل، ونقص المخزون، وتحديثات التطبيق.");
  assert.doesNotMatch(read("src/tour-steps.ts"), /الحجوزات الجديدة/);
  assert.match(read("src/services-ui.tsx"), /message\("bookingRequestSentTheStableWillConfirm"\)/);
  assert.equal(ar.bookingRequestSentTheStableWillConfirm, "تم إرسال طلب الحجز. تابع حالته في «حجوزاتي».");
});

test("D-05: رسالة الإيقاف عند مشرف المنصة «أُوقف الإسطبل مؤقتًا…»", () => {
  assert.match(platform, /await done\(t\("stableSuspendedItsPageInvitationsAndVisitor"\), "stables"\)/);
  assert.match(ar.stableSuspendedItsPageInvitationsAndVisitor, /^أُوقف الإسطبل مؤقتًا: /);
  assert.doesNotMatch(platform, /عُلّق/);
});

test("V-19: إسطبل بلا خيل: بطاقة «ابدأ بإضافة أول خيل إلى إسطبلك» وزر «إضافة خيل» لمالك الإسطبل ونائبه وحدهما", () => {
  const s = emptyState();
  let opened = 0;
  const card = FirstHorseCard({ state: s, admin: true, onAdd: () => opened++ })!;
  const html = renderToStaticMarkup(card);
  assert.match(html, /<p>ابدأ بإضافة أول خيل إلى إسطبلك<\/p><button type="button" class="button">إضافة خيل<\/button>/);
  (card.props.children[1] as any).props.onClick();
  assert.equal(opened, 1);
  assert.equal(FirstHorseCard({ state: s, admin: false, onAdd: () => {} }), null, "الموظف");
  assert.equal(FirstHorseCard({ state: s, admin: true }), null, "بلا نموذج إضافة");
  const withHorse = { ...s, horses: [{ id: "h1", name: "نجمة", status: "boarding" }] };
  assert.equal(FirstHorseCard({ state: withHorse, admin: true, onAdd: () => {} }), null);
  const archived = { ...s, horses: [{ id: "h1", name: "نجمة", status: "archived" }] };
  assert.notEqual(FirstHorseCard({ state: archived, admin: true, onAdd: () => {} }), null, "كل الخيل مؤرشفة");
  // داخل HomeFinance أولًا حين يمرر App onAddHorse.
  assert.match(read("src/home-finance.tsx"), /<div className="home-finance" dir=\{interfaceDirection\}>\r?\n      <FirstHorseCard state=\{state\} admin=\{admin\} onAdd=\{onAddHorse\}\/>/);
  assert.equal(typeof HomeFinance, "function");
});
