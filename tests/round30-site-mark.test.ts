// إسطبلي (الجولة ٣٠، طلب أمجد ٢ ديسمبر): «وضح الشعار في الويب ارفع جودته وخليه كامل».
// كانت العلامة المربعة تظهر في الموقع صغيرة داخل إطار بحشوة، وفي شارة العبارة مقصوصة دائرة فتضيع أطراف الحذوة.
// صارت للموقع علامة خاصة (site-mark)، ثم قال أمجد «هنا في الويب الشعار مقصوص وفي التطبيق ماعدلت الشعار… خذ له من تفتح التطبيق»:
// العلامة (الحصان والحذوة يقطعهما خط تحت الحصان) تبدو له شعارًا مقصوصًا، فصار الشعار المعتمد الكامل (site-logo: الحصان في الحذوة
// و«إسطبلي» و«STABLY») في كل موضع بالتطبيق والموقع، وحُذفت علامة الموقع وصورها.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import * as brandPaths from "../src/brand";
import { BRAND_SITE_LOGO } from "../src/brand";

const read = (path: string) => readFileSync(path, "utf8");
const sources = () => readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => "src/" + f.replace(/\\/g, "/"));

test("الشعار الكامل: صورتان (فاتح وداكن) شفافتان بحجم معقول، ومولّدتان من سكربت الهوية", () => {
  // إسطبلي (الجولة ٣٠، «الشعار مقصوص»): كان يشترط علامة الموقع BRAND_SITE_MARK وصورتيها أيضًا؛ حُذفت فصار الشرط أنها غائبة.
  assert.ok(!("BRAND_SITE_MARK" in brandPaths), "علامة الموقع المقصوصة باقية في brand.ts");
  for (const theme of ["light", "dark"]) assert.ok(!existsSync(`public/brand/site-mark-${theme}.webp`), `site-mark-${theme}.webp باقية`);
  assert.deepEqual(BRAND_SITE_LOGO, { light: "/brand/site-logo-light.webp", dark: "/brand/site-logo-dark.webp" });
  for (const path of Object.values(BRAND_SITE_LOGO)) {
    const file = "public" + path;
    assert.ok(existsSync(file), file);
    const size = statSync(file).size;
    assert.ok(size > 4_000 && size < 200_000, `${file}: ${size}`);
    // WebP بشفافية: ترويسة VP8X وفيها علم الألفا (البت 0x10). ارتفاعه ٧٢٠ وعرضه نحو ٥٦٨ (طولي، يُحجَّم بالارتفاع)؛
    // العرض والارتفاع في الترويسة ناقص واحد، ٢٤ بت لكل منهما.
    const bytes = readFileSync(file);
    assert.equal(bytes.toString("ascii", 12, 16), "VP8X", `${file}: ليست بصيغة ممتدة`);
    assert.ok(bytes[20] & 0x10, `${file}: بلا شفافية`);
    const [width, height] = [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
    assert.ok(height === 720 && width >= 560 && width <= 576, `${file}: المقاس ${width}×${height}`);
  }
  const script = read("scripts/make-identity-assets.py");
  // إسطبلي (الجولة ٣٠، «الشعار مقصوص»): كان يشترط site_mark_image والأمر «site-mark»؛ صار الأمر «site-logo» ولا مولّد للعلامة المحذوفة.
  assert.doesNotMatch(script, /def site_mark_image|site-mark-\{theme\}/);
  assert.match(script, /if sys\.argv\[1:\] == \["site-logo"\]:/);
  // الشعار الكامل من الأصل المعتمد بأعلى دقة (١٢٥٤)، لا من نسخة ١٠٢٤.
  assert.match(script, /def site_logo_image\(theme\):\r?\n[\s\S]*?logo-\{theme\}-1254\.webp/);
  for (const theme of ["light", "dark"]) assert.ok(existsSync(`design/identity/stably/logo-${theme}-1254.webp`), theme);
});

test("الشعار الكامل في كل موضع بالتطبيق والموقع، ولا موضع يعرض العلامة المقصوصة", () => {
  // إسطبلي (الجولة ٣٠، «الشعار مقصوص»): كانت هنا شروط BrandSiteMark في التذييل (٥٢) وصفحة البداية (٣٤) ورأس الزائر، وBrandMark لرأس الداخل.
  // صارت كلها BrandSiteLogo بالارتفاع وعرضه تلقائي، ولا مكوّن للعلامة بعد الآن (BrandMark وBrandSiteMark محذوفان).
  assert.doesNotMatch(read("src/brand-logo.tsx"), /export function Brand(?:Site)?Mark\b/);
  for (const file of sources()) assert.doesNotMatch(read(file), /\bBrand(?:Site)?Mark\b|BRAND_(?:SITE_)?MARK\[|data-brand="(?:site-)?mark"|site-mark-/, file);
  // كل موضع: [الملف، الشرط].
  const places: [string, RegExp][] = [
    // رأس التطبيق: الداخل والزائر، وشعار الإسطبل المرفوع يبقى للداخل.
    // إسطبلي (الجولة ٣٠، طلب أمجد ٣ ديسمبر): كان رأس الداخل شعار إسطبله المرفوع بدل الشعار الكامل؛ صار الشعار الكامل دائمًا رابطًا أول الرأس
    // (BrandHomeLink في public-site.tsx، وفيه BrandSiteLogo بالمقاس نفسه ٤٤×٥٦)، وشعار الإسطبل المرفوع بعده بجانب اسمه.
    ["src/public-site.tsx", /<a className="brand-home" href="\/"[^\n]+\n[\s\S]*?<BrandSiteLogo theme="dark" width=\{44\} height=\{56\} \/>\r?\n\s*<\/a>/],
    // إسطبلي (D-135، أمجد ٢٤ ديسمبر): وحده في بداية الرأس، وشعار الإسطبل واسمه في الطرف الثاني (StableButton).
    ["src/App.tsx", /<div className="brand">\r?\n(?:\s*\{\/\*[\s\S]*?\*\/\}\r?\n)?\s*<BrandHomeLink onHome=\{a \? \(\) => openPage\(homeTab\(a\.role\)\) : undefined\} \/>\r?\n\s*<\/div>/],
    // رأس صفحات ما قبل الدخول (الدليل، صفحة الإسطبل، عن إسطبلي…).
    // إسطبلي (الجولة ٣٠، طلب أمجد ٣ ديسمبر): كان زرًا (button.brand.layer-brand) فيه BrandSiteLogo؛ صار الرابط نفسه الذي في رأس التطبيق.
    ["src/layers-ui.tsx", /<div className="brand">\r?\n(?:\s*\{\/\*[\s\S]*?\*\/\}\r?\n)?\s*<BrandHomeLink onHome=\{session\.signedIn \? onHome : undefined\} \/>\r?\n\s*<\/div>/],
    // «عن إسطبلي» وصفحة إدارة المنصة للزائر.
    ["src/layers-ui.tsx", /<BrandSiteLogo className="welcome-seal" alt=\{t\("AppText18", \{value1: BRAND\.name\}\)\} width=\{76\} height=\{96\} \/>\r?\n\s*<p className="muted">\{BRAND\.tagline\}/],
    ["src/layers-ui.tsx", /<BrandSiteLogo className="welcome-seal" alt=\{t\("AppText18", \{value1: BRAND\.name\}\)\} width=\{76\} height=\{96\} \/>\r?\n\s*<p className="muted">\{t\("thisPageIsForTheAdministrationOf"\)\}/],
    // إسطبلي (T-155، ٢٦ ديسمبر): شعار الدخول داخل الرأس الغامق كالبوابة، فالنسخة الداكنة دائمًا. و«أكّد بريدك» لها الشعار نفسه في رأسها، والظرف داخل الصفحة.
    ["src/sign-in-ui.tsx", /<BrandSiteLogo className="login-logo" alt=\{t\("AppText18", \{value1: BRAND\.name\}\)\} width=\{76\} height=\{96\} theme="dark" \/>/],
    ["src/sign-in-ui.tsx", /<BrandSiteLogo className="stable-gate-logo" alt=\{t\("AppText18", \{value1: BRAND\.name\}\)\} width=\{76\} height=\{96\} theme="dark" \/>\r?\n\s*<h1>[^\n]*<\/h1>\r?\n\s*<\/div>\r?\n\s*<MailCheck className="verify-email-icon"/],
    // بطاقة الجولة بلون القهوة في المظهرين، فالنسخة الداكنة دائمًا.
    ["src/tour.tsx", /<div className="tour-logo"><BrandSiteLogo theme="dark" width=\{82\} height=\{104\} \/><\/div>/],
    ["src/public-site.tsx", /<BrandSiteLogo alt=\{brandName\(\)\} width=\{70\} height=\{88\} \/>\r?\n\s*<span><small>\{tagline\}<\/small><\/span>/],
    ["src/landing.tsx", /<p className="landing-brand"><BrandSiteLogo alt=\{direction === "rtl" \? BRAND\.name : BRAND\.latinName\} width=\{64\} height=\{80\} \/><\/p>/],
    // طلب أمجد «الشعار المعتمد الكامل وابغاه واضح وبجودة عالية»: الشعار الكامل كبيرًا فوق العبارة، والشارة نص وحده.
    ["src/landing-wide.tsx", /<BrandSiteLogo className="lw-hero-logo" alt=\{brand\} width=\{150\} height=\{190\} \/>\s*<p className="lw-eyebrow">\{tagline\}<\/p>/],
  ];
  for (const [file, pattern] of places) assert.match(read(file), pattern, `${file}: ${pattern}`);
  // الاسمان داخل الشعار الكامل، فلا يتكرران نصًا بجانبه: رأس الزائر وصفحات ما قبل الدخول والتذييل وصفحة البداية.
  assert.doesNotMatch(read("src/App.tsx"), /<small>\{BRAND\.latinName\}<\/small>/, "سطر STABLY تحت اسم الإسطبل");
  assert.doesNotMatch(read("src/layers-ui.tsx"), /<b><bdi dir="auto">\{BRAND\.name\}<\/bdi><\/b>/);
  assert.doesNotMatch(read("src/public-site.tsx"), /<b>\{brandName\(\)\}<\/b>/);
  // صفحة اختيار الإسطبل كانت الشعار المربع (logo-*.webp) داخل إطار بني بزوايا مستديرة، فصارت الشعار الكامل الشفاف بلا صندوق.
  ["src/stable-gate.tsx"].forEach((file) => assert.match(read(file), /<BrandSiteLogo className="stable-gate-logo" alt=\{t\("AppText18", \{value1: BRAND\.name\}\)\} width=\{76\} height=\{96\} theme="dark" \/>/, file));
  // شاشة الفتح تبقى الشعار الكامل المربع (logo-*.webp) كما في index.html قبل تحميل التطبيق، فلا يتبدل الشعار بين الشاشتين،
  // وصورته أخف (٢٦ كيلوبايت مقابل ١٥٦) فتظهر أسرع عند فتح التطبيق.
  assert.match(read("src/startup-screen.tsx"), /<BrandLogo className="startup-logo"/);
  assert.match(read("index.html"), /<img src="\/brand\/logo-light\.webp" alt="شعار إسطبلي" width="132" height="132" \/>/);
});

test("الشعار الكامل بلا إطار ولا قص، طولي بالارتفاع وعرضه تلقائي، وبمقاس يُقرأ فيه الاسم", () => {
  // لا حشوة ولا خلفية ولا إطار ولا زوايا مستديرة، فلا يُقص شيء من الحذوة.
  // إسطبلي (الجولة ٣٠، «الشعار مقصوص»): كانت القاعدة لعلامة الموقع والشعار الكامل معًا (img:is([data-brand="site-mark"], …))؛ صارت للشعار وحده.
  assert.match(read("src/brand.css"),
    /img\[data-brand="site-logo"\] \{ padding: 0 !important; background: transparent !important; border: 0 !important; border-radius: 0 !important; object-fit: contain; \}/);
  // إسطبلي (D-135): الإطار لشعار الإسطبل وحده، فيختلف في الشكل عن شعار إسطبلي.
  assert.match(read("src/brand.css"), /\.account-menu-toggle > \.stable-avatar\.small \{[^}]*border: 1\.5px solid var\(--brand-edge\);/);
  const sizes: [string, RegExp][] = [
    // إسطبلي (الجولة ٣٠، طلب أمجد ٣ ديسمبر): الشعار صار داخل الرابط a.brand-home؛ «وحده» صار الرابط وحده في .brand (الزائر).
    // و‎:where()‎ حول الرأس كي لا تغلب مقاس الموقع على الحاسب (٦٦) والجوال (٥٦).
    ["src/brand.css", /:where\(\.app > header > \.brand\) > \.brand-home img\[data-brand="site-logo"\] \{ width: auto; height: 60px; \}/],
    ["src/wide.css", /html\.wide-web \.app:has\(> header > \.site-nav\) > header > \.brand img \{ width: auto; height: 66px; \}/],
    ["src/site-mobile.css", /html\.mobile-site \.app > header:has\(> \.site-menu-button\) > \.brand img \{ width: auto; height: 56px; \}/],
    ["src/wide.css", /html\.wide-web \.site-footer-logo img \{ flex: none; width: auto; height: 96px; \}/],
    ["src/site-mobile.css", /html\.mobile-site \.site-footer-logo img \{ flex: none; width: auto; height: 84px; \}/],
    ["src/wide.css", /\.content\.layer > \.welcome-seal \{ width: auto; height: 96px;/],
    ["src/layers.css", /img\.welcome-seal\[data-brand="site-logo"\] \{ width: auto; height: 96px; \}/],
    ["src/stable-gate.css", /\.stable-gate-logo \{\r?\n[^}]*width: auto;\r?\n\s*height: 96px;/],
    ["src/sign-in.css", /\.sign-in-panel \.login-logo \{ width: auto; height: 96px;/],
    ["src/style.css", /\.login-logo \{\r?\n[^}]*width: auto;\r?\n\s*height: 104px;/],
    ["src/landing.css", /\.landing-brand img \{ display: block; width: auto; height: clamp\(64px, 10\.5vh, 88px\); \}/],
    ["src/tour.css", /\.tour-logo img\{display:block;width:auto;height:100%;object-fit:contain\}/],
    ["src/landing-wide.css", /html\.wide-web \.lw-hero-logo \{ display: block; width: auto; height: 190px;/],
    ["src/site-mobile.css", /html\.mobile-site \.lw-hero-logo \{ display: block; width: auto; height: 150px;/],
  ];
  for (const [file, pattern] of sizes) assert.match(read(file), pattern, `${file}: ${pattern}`);
  // لا قص دائري ولا حلقة دوّارة حول شعار الجولة، ولا صورة دائرية في شارة العبارة.
  assert.doesNotMatch(read("src/tour.css"), /\.tour-logo(?:::before| img)\{[^}]*border-radius:50%/);
  for (const file of ["src/landing-wide.css", "src/site-mobile.css"]) assert.doesNotMatch(read(file), /\.lw-eyebrow img/, file);
});
