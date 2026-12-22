// إسطبلي (الجولة ٢٨): هوية «إسطبلي / Stably» في الموقع العام (الرأس والتعريف والتذييل وموقع الجوال).
// قرارات أمجد ١ ديسمبر ٢٠٢٦ (dl/approved-decisions.md): الشعار الجديد بدل الختم، والاسم الإنجليزي Stably، وكريمي/قهوة يتبعان الجوال،
// ولا رمادي ولا فضي؛ الصور كما هي بإطارات وطبقات دافئة. الفحص الحي في scripts/wide-web-check.cjs («هوية الموقع»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { en } from "../src/i18n/en";
import { ar } from "../src/i18n/ar";

const read = (path: string) => readFileSync(path, "utf8");
const brand = JSON.parse(read("brand.json")) as { name: string; latinName: string; colors: Record<"light" | "dark", Record<string, string>> };
const SITE_CSS = ["src/landing-wide.css", "src/site-mobile.css"];
const SITE_TSX = ["src/public-site.tsx", "src/landing-wide.tsx"];

test("شعار الموقع من مكوّن الهوية (يتبع المظهر)، لا صورة ثابتة ولا الختم القديم", () => {
  for (const path of SITE_TSX) {
    const source = read(path);
    // إسطبلي (الجولة ٢٨): التعريف يأخذ من المكوّن نفسه المظهر المرسوم أيضًا (useDrawnTheme) لاختيار لقطاته.
    // إسطبلي (الجولة ٣٠، طلب أمجد «وضح الشعار في الويب»): كان يشترط BrandMark؛ الموقع صار يأخذ BrandSiteMark من المكوّن نفسه
    // (يتبع المظهر كذلك)، وهي العلامة الأوضح والكاملة بلا قص. الشرط نفسه باق: من مكوّن الهوية لا مسار ثابت.
    // إسطبلي (الجولة ٣٠، «الشعار مقصوص»): حُذفت BrandSiteMark، فالموقع كله BrandSiteLogo (الشعار الكامل).
    assert.match(source, /import \{ BrandSiteLogo(?:, useDrawnTheme)? \} from "\.\/brand-logo"/, path);
    assert.doesNotMatch(source, /\/brand\/(?:seal|logo|mark)[^"]*\.(?:png|webp)/, `${path}: مسار شعار ثابت`);
    assert.doesNotMatch(source, /seal/i, `${path}: الختم`);
  }
  // إسطبلي (الجولة ٣٠، طلب أمجد): كان التذييل BrandMark بـ٤٨ والتعريف BrandMark بـ٣٠ داخل شارة العبارة. صار التذييل علامة الموقع
  // بـ٥٢، والتعريف الشعار المعتمد الكامل كبيرًا فوق العبارة (والشارة نص وحده).
  // إسطبلي (الجولة ٣٠، طلب أمجد «في الويب الشعار مقصوص»): كان التذييل BrandSiteMark بـ٥٢؛ صار الشعار الكامل (BrandSiteLogo)
  // بارتفاع ٨٨ ونصه البديل اسم التطبيق (الاسم داخل الشعار فلا يتكرر نصًا بجانبه).
  assert.match(read("src/public-site.tsx"), /<BrandSiteLogo alt=\{brandName\(\)\} width=\{70\} height=\{88\} \/>/, "شعار التذييل");
  assert.match(read("src/landing-wide.tsx"), /<BrandSiteLogo className="lw-hero-logo" alt=\{brand\} width=\{150\} height=\{190\} \/>\s*<p className="lw-eyebrow">\{tagline\}<\/p>/, "شعار التعريف");
});

test("الاسم: إسطبلي بالعربية و Stably بالإنجليزية في الرأس والتذييل ونصوص الموقع", () => {
  assert.equal(brand.name, "إسطبلي");
  assert.equal(brand.latinName, "Stably");
  // الموقع يأخذ الاسم من brand.json حسب اتجاه الواجهة، فلا يُكتب في نصوصه.
  assert.match(read("src/public-site.tsx"), /const brandName = \(\) => \(direction === "rtl" \? BRAND\.name : BRAND\.latinName\);/);
  assert.match(read("src/landing-wide.tsx"), /const brand = direction === "rtl" \? BRAND\.name : BRAND\.latinName;/);
  const site = (Object.keys(en) as (keyof typeof en)[]).filter((key) => /^lw/.test(key));
  assert.ok(site.length > 60, "نصوص الموقع");
  for (const key of site) {
    assert.doesNotMatch(en[key], /istabli|Stably/i, `en.${key}: الاسم مكتوب بدل {brand}`);
    assert.doesNotMatch(ar[key as keyof typeof ar] ?? "", /istabli/i, `ar.${key}`);
  }
  for (const key of ["lwFootRights", "lwPhoneTitle", "lwExploreTitle", "lwHeroLead", "lwHeroAppShot"] as const) assert.match(en[key], /\{brand\}/, key);
});

test("لا رمادي ولا فضي في أنماط الموقع: صور الحسابات بلون دافئ، والظلال والستار بلون الحبر", () => {
  for (const path of SITE_CSS) {
    const css = read(path);
    assert.doesNotMatch(css, /gr[ae]yscale/, `${path}: صورة بالأبيض والأسود`);
    // ظلال وستائر بالأسود المحايد صارت بلون الحبر (#2b1a10) بالشفافية نفسها.
    assert.doesNotMatch(css, /#000000[0-9a-f]{2}\b/i, `${path}: ظل أسود محايد`);
    assert.doesNotMatch(css, /background: #000\b|#000 0|#fff;/i, `${path}: أسود أو أبيض خالص في الموقع`);
    assert.doesNotMatch(css, /الفضي المعدني|خلفية فضية|الأسود خلف صورة الخيل/, `${path}: وصف الهوية القديمة`);
    assert.match(css, /\.lw-audience-art img \{[^}]*filter: sepia\(0\.55\) saturate\(0\.75\) contrast\(1\.02\);/, `${path}: صور الحسابات`);
  }
  assert.match(read("src/site-mobile.css"), /\.site-menu-backdrop \{[^}]*background: var\(--overlay\);/, "ستار قائمة ☰ من لون الهوية");
});

test("الشريط الختامي بلون «قهوة» في المظهرين، وصورة الخيل تذوب فيه، ونصه كريمي", () => {
  const espresso = brand.colors.dark.paper, cream = brand.colors.dark.ink;
  assert.deepEqual([espresso, cream], ["#1E140D", "#F4ECE3"]);
  const wide = read("src/landing-wide.css"), mobile = read("src/site-mobile.css");
  assert.match(wide, new RegExp(`html\\.wide-web \\.lw-closing \\{[^}]*background: ${espresso}; --text-color: ${cream}; \\}`));
  assert.match(mobile, new RegExp(`html\\.mobile-site \\.landing-wide > \\.lw-closing \\{[^}]*background: ${espresso}; --text-color: ${cream}; \\}`));
  for (const css of [wide, mobile]) {
    assert.match(css, new RegExp(`\\.lw-closing-art \\{[^}]*background: ${espresso}; \\}`));
    assert.match(css, /\.lw-closing-art img \{[^}]*mix-blend-mode: lighten; \}/);
  }
  // الطبقة المتدرجة فوق الصورة (الحاسب) من لون الشريط نفسه في الاتجاهين.
  assert.equal(wide.match(new RegExp(`linear-gradient\\(to (?:right|left), ${espresso} 0, transparent 38%\\)`, "g"))?.length, 2);
});

test("الموقع يتبع المظهر المرسوم: لا يحفظ مظهرًا ولا يكتب data-theme بنفسه", () => {
  for (const path of [...SITE_TSX, "src/public-site-data.ts", "src/wide-web.ts"]) {
    const source = read(path);
    assert.doesNotMatch(source, /stables\.theme|dataset\.theme|prefers-color-scheme/, `${path}: المظهر من src/theme.ts وحده`);
  }
});

// ---- إسطبلي (الجولة ٢٨، قرار أمجد ١ ديسمبر): الموقع في الفاتح أفتح من التطبيق، ولقطاته بمظهر الزائر، وصور خيل الإسطبل. ----
const hexLuminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** قواعد الفاتح في ملف أنماط: كل ما بعد بداية كتلة «أفتح من التطبيق» ويحمل [data-theme="light"]. */
const lightRules = (css: string) => css.split(/\r?\n/).filter((line) => /\[data-theme="light"\]/.test(line));

test("الموقع في الفاتح أفتح من التطبيق: رموز الموقع وحده، وأغمق مساحة بلون ورق التطبيق، وبلا color-mix", () => {
  const paper = brand.colors.light.paper;
  assert.equal(paper, "#FAF6F1", "ورق التطبيق كما هو في brand.json");
  for (const [path, scope] of [["src/landing-wide.css", "html.wide-web"], ["src/site-mobile.css", "html.mobile-site"]] as const) {
    const css = read(path);
    const tokens = css.match(new RegExp(`${scope.replace(".", "\\.")}\\[data-theme="light"\\](?: \\.app)? \\{\\s*--site-ivory: (#\\w{6}); --site-cream: (#\\w{6}); --site-floor: (#\\w{6});`));
    assert.ok(tokens, `${path}: رموز الموقع`);
    const [, ivory, cream, floor] = tokens;
    assert.deepEqual([ivory, cream, floor], ["#FFFDF9", "#FCF9F5", paper], path);
    assert.ok(hexLuminance(ivory) > hexLuminance(cream) && hexLuminance(cream) > hexLuminance(paper), `${path}: العاجي أفتح من الكريمي، والكريمي أفتح من ورق التطبيق`);
    // التوهجات خفيفة بما يبقي كل مساحة أفتح من ورق التطبيق (يقيسه الفحص الحي بالبكسل).
    const glows = [...css.matchAll(/--site-glow-\w+: rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/g)].map((m) => Number(m[4]));
    assert.equal(glows.length, 2, path);
    for (const alpha of glows) assert.ok(alpha <= 0.07, `${path}: توهج أقوى من اللازم ${alpha}`);
    const rules = lightRules(css);
    assert.ok(rules.length >= 10, `${path}: قواعد الفاتح`);
    // لا خلفية من السطح الثاني أو ورق التطبيق في الفاتح إلا التذييل (أغمق مساحة = ورق التطبيق نفسه).
    for (const line of rules) {
      assert.doesNotMatch(line, /color-mix\(/, `${path}: color-mix لا يعمل في WebView 108`);
      assert.doesNotMatch(line, /background: var\(--(?:surface-2|paper)\)/, `${path}: شريط أغمق من العاجي ${line.trim()}`);
    }
    assert.match(css, new RegExp(`${scope.replace(".", "\\.")}\\[data-theme="light"\\] \\.lw-hero \\{\\s*background:\\s*radial-gradient`), `${path}: تعريف بطبقات ضوء`);
    assert.match(css, new RegExp(`${scope.replace(".", "\\.")}\\[data-theme="light"\\] \\.site-footer \\{ background: linear-gradient\\(180deg, var\\(--site-cream\\), var\\(--site-floor\\)\\); \\}`), `${path}: التذييل`);
    // الداكن «قهوة» لا يتغير: لا قاعدة بـ[data-theme="dark"] في أنماط الموقع.
    assert.doesNotMatch(css, /\[data-theme="dark"\]/, path);
  }
});

test("لقطات الموقع والترحيب بمظهرين بالأسماء نفسها: «كريمي» للفاتح و«قهوة» للداكن، وتتبدل مع المظهر", async () => {
  const { LANDING_FILES, TOUR_FILES, tourDir, jpegSize } = await import(new URL("../scripts/tour-shots.mjs", import.meta.url).href);
  const { existsSync, readdirSync } = await import("node:fs");
  const { explorerImage, explorerSmallImage, phoneImage, heroWebImage, EXPLORER } = await import("../src/landing-explorer-data");
  const { landingShot, landingImage } = await import("../src/landing-image");
  for (const language of ["ar", "en"] as const) {
    for (const kind of ["web", "phone", "web-720"]) {
      const dark = `${LANDING_FILES.dir(language)}/${kind}`, light = `${LANDING_FILES.dir(language, "light")}/${kind}`;
      assert.equal(light, `public/landing/${language}/light/${kind}`);
      assert.deepEqual(readdirSync(light).sort(), readdirSync(dark).filter((f: string) => f.endsWith(".jpg")).sort(), light);
      for (const file of readdirSync(light)) {
        const [a, b] = [readFileSync(`${dark}/${file}`), readFileSync(`${light}/${file}`)];
        assert.deepEqual(jpegSize(b), jpegSize(a), `${light}/${file}: مقاس الفاتحة كالداكنة`);
        assert.notDeepEqual(a, b, `${light}/${file}: نسخة من الداكنة`);
      }
    }
    const dark = tourDir(language), light = tourDir(language, "light");
    assert.equal(light, `${TOUR_FILES[language].dir}/light`);
    assert.deepEqual(readdirSync(light).sort(), TOUR_FILES[language].names.map((name: string) => name + ".jpg").sort(), light);
    for (const name of TOUR_FILES[language].names) assert.deepEqual(jpegSize(readFileSync(`${light}/${name}.jpg`)), jpegSize(readFileSync(`${dark}/${name}.jpg`)), `${light}/${name}`);
    // المسارات: الداكن كما كان، والفاتح بالاسم نفسه في light.
    const item = EXPLORER.stable[1];
    assert.equal(explorerImage("stable", item, language, "light"), `/landing/${language}/light/web/stable-${item.id}.jpg`);
    assert.equal(explorerSmallImage("stable", item, language, "light"), `/landing/${language}/light/web-720/stable-${item.id}.jpg`);
    assert.equal(phoneImage("home", language, "light"), `/landing/${language}/light/phone/home.jpg`);
    assert.equal(heroWebImage(language, "dark"), `/landing/${language}/web/stable-home.jpg`);
    for (const name of ["stable-home", "owner-home", "visitor-directory", "stable-horses"]) {
      const darkSrc = landingImage(name, language), lightSrc = landingShot(name, language, "light");
      assert.equal(landingShot(name, language, "dark"), darkSrc);
      if (darkSrc.startsWith("/tour/")) assert.equal(lightSrc, darkSrc.replace(/^\/tour\/(en\/)?/, "/tour/$1light/"));
      else assert.equal(lightSrc, darkSrc, `${name}: صور التعليمات واحدة للمظهرين`);
      assert.ok(existsSync("public" + lightSrc), lightSrc);
    }
  }
  // الصفحة تختار المجموعة من المظهر المرسوم (useDrawnTheme) فتتبدل معه فورًا، ولا تكتب مسار مجموعة بيدها.
  const wide = read("src/landing-wide.tsx"), explorer = read("src/landing-explorer.tsx"), slides = read("src/landing.tsx");
  for (const [path, source] of [["landing-wide", wide], ["landing-explorer", explorer], ["landing", slides]]) {
    assert.match(source, /const theme = useDrawnTheme\(\);/, path);
    assert.doesNotMatch(source, /\/light\/|"light"/, `${path}: مسار مجموعة مكتوب باليد`);
  }
  assert.equal(wide.match(/phoneImage\([^)]*, language, theme\)/g)?.length, 2);
  assert.match(wide, /src=\{heroWebImage\(language, theme\)\}/);
  assert.equal(explorer.match(/explorer(?:Small)?Image\(audience, item, language, theme\)/g)?.length, 3);
  assert.match(slides, /src=\{landingShot\(feature\.image,language,theme\)\}/);
  // السكربت يلتقط بالمظهر المطلوب ويتحقق منه، ويعلّم «ما الجديد» مقروءًا للإصدار الحالي.
  const shots = read("scripts/tour-shots.mjs");
  assert.match(shots, /colorScheme: theme,/);
  assert.match(shots, /localStorage\.setItem\("stables\.theme", theme\)/);
  assert.match(shots, /getAttribute\("data-theme"\), theme\)/);
  assert.match(shots, /localStorage\.setItem\("stables\.release\.read\." \+ version, "yes"\)/);
});

test("صور خيل الإسطبل: من النسخ المنظفة، بمقاس ونص بديل لكل صورة، وخفيفة", async () => {
  const { existsSync, readdirSync, statSync } = await import("node:fs");
  const { HERO_HORSE, CLOSING_HORSE, GALLERY_HORSES, horseSrc, horseSrcSet } = await import("../src/public-site-data");
  const photos = [HERO_HORSE, CLOSING_HORSE, ...GALLERY_HORSES];
  const expected = photos.flatMap((photo) => photo.widths.map((width) => `${photo.file}-${width}.webp`)).sort();
  assert.deepEqual(readdirSync("public/horses").sort(), expected, "لا ملف زائد أو ناقص في public/horses");
  let total = 0;
  for (const photo of photos) {
    assert.equal(photo.widths[photo.widths.length - 1], photo.width, `${photo.file}: width مقاس أكبر ملف`);
    assert.equal(horseSrc(photo), `/horses/${photo.file}-${photo.width}.webp`);
    assert.equal(horseSrcSet(photo).split(", ").length, photo.widths.length);
    for (const language of ["ar", "en"] as const) {
      assert.ok(photo.alt[language].length > 20, `${photo.file}: نص بديل ${language}`);
      assert.doesNotMatch(photo.alt[language], language === "ar" ? /[A-Za-z]/ : /[؀-ۿ]/, `${photo.file}: نص بديل بلغة أخرى`);
    }
    for (const width of photo.widths) {
      const file = `public/horses/${photo.file}-${width}.webp`, bytes = readFileSync(file);
      assert.equal(bytes.subarray(0, 4).toString("latin1") + bytes.subarray(8, 12).toString("latin1"), "RIFFWEBP", file);
      // بلا بيانات وصفية (لا EXIF ولا XMP ولا موقع).
      assert.doesNotMatch(bytes.toString("latin1"), /EXIF|XMP |GPS/, `${file}: بيانات وصفية`);
      total += statSync(file).size;
    }
  }
  // التحميل الأول: صورة التعريف وحدها (الباقي lazy)، والمجموع كله أقل من ٦٠٠ ك.ب.
  assert.ok(statSync(`public/horses/${HERO_HORSE.file}-${HERO_HORSE.width}.webp`).size < 120 * 1024, "صورة التعريف");
  assert.ok(total < 600 * 1024, `مجموع صور الخيل ${Math.round(total / 1024)}KB`);
  // كل <img> في الصفحة الرئيسية بمقاس ونص بديل، وصور الخيل خارج الشاشة الأولى lazy.
  const wide = read("src/landing-wide.tsx");
  const images = wide.match(/<img\b[^>]*\/>/g) || [];
  assert.ok(images.length >= 6, "صور الصفحة الرئيسية");
  for (const img of images) {
    assert.match(img, /\swidth=/, img);
    assert.match(img, /\sheight=/, img);
    assert.match(img, /\salt=\{/, img);
  }
  const horseImages = images.filter((img) => /horseSrc\(/.test(img));
  assert.equal(horseImages.length, 3, "التعريف والشريط والختام");
  for (const img of horseImages) assert.match(img, /srcSet=\{horseSrcSet\(\w+\)\} sizes=/, img);
  assert.equal(horseImages.filter((img) => /loading="lazy"/.test(img)).length, 2, "الشريط والختام lazy، والتعريف لا");
  assert.doesNotMatch(wide, /\/brand\/mare\.jpg/, "صورة الدعوة الختامية من خيل الإسطبل");
  // لا اسم من أسماء الصور الأصلية (صور واتساب) في المستودع، ولا مجلد الأصول؛ والسكربت يقرأ النسخ المنظفة وحدها.
  const original = new RegExp(["Whats", "App Image"].join("") + "|" + ["صور خيل", "اسطبلنا"].join(" "));
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.name === "node_modules" || entry.name.startsWith(".") ? [] : entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]);
  for (const file of ["src", "scripts", "tests", "public", "docs"].filter((dir) => existsSync(dir)).flatMap(walk)) {
    assert.doesNotMatch(file, original, `${file}: اسم صورة أصلية`);
    if (/\.(?:tsx?|mjs|cjs|js|css|json|md|py|html)$/.test(file)) assert.doesNotMatch(read(file), original, `${file}: يشير إلى صورة أصلية`);
  }
  const maker = read("scripts/make-horse-photos.py");
  assert.match(maker, /"dl", "horse-photos-clean"/);
  for (const photo of photos) assert.match(maker, new RegExp(`"${photo.file}": \\("[\\w-]+\\.jpg"`), `${photo.file}: في سكربت الصور`);
});

test("إسطبلي (الجولة ٣٢، D-01، الصف 53): «اختر نوع العضوية» عنوان ظاهر في الترحيب، ولا «اختر حسابك» في الموقع", () => {
  const landing = read("src/landing.tsx");
  assert.match(landing, /<section className="welcome" aria-labelledby="welcome-title">\s*<h2 id="welcome-title" className="welcome-title">\{t\("chooseYourAccountType"\)\}<\/h2>\s*<div className="choices">/);
  assert.doesNotMatch(landing, /aria-label=\{t\("chooseYourAccountType"\)\}/);
  // العنوان سطر واحد صغير، فيبقى الترحيب شاشة واحدة على 320 (الصورة تأخذ ما يتبقى من الارتفاع).
  assert.match(read("src/landing.css"), /\.landing \.welcome-title \{ margin: 0 0 clamp\(6px, 1\.2vh, 12px\); font-size: clamp\(14px, 2vh, 16px\); line-height: 1\.4;/);
  assert.equal(ar.chooseYourAccountType, "اختر نوع العضوية");
  for (const [key, value] of Object.entries(ar)) assert.doesNotMatch(value, /اختر حسابك|يراه كل حساب/, key);
  assert.match(ar.lwExploreLead, /اختر نوع العضوية/);
  assert.match(en.lwExploreLead, /Choose your membership type/);
  for (const [key, value] of Object.entries(en)) assert.doesNotMatch(value, /Each account sees the same stable|Choose yours\b/, key);
});
