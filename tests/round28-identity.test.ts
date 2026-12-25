// إسطبلي (الجولة ٢٨): هوية «إسطبلي / Stably» المعتمدة (قرارات أمجد ١ ديسمبر ٢٠٢٦، dl/approved-decisions.md):
// الشعار الجديد (الحصان في الحذوة) بدل الختم الفحمي، والاسم الإنجليزي Stably، وثيما «كريمي» و«قهوة»،
// والمظهر «حسب الجوال» افتراضيًا مع خيار يدوي. هذا الملف يمنع عودة الهوية القديمة إلى ما يُشحن، ويثبت منطق المظهر والتباين.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseThemePreference, resolveTheme, THEME_KEY, THEME_PREFERENCES } from "../src/theme-preference";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { serverMessages } from "../functions/src/server-messages";
import { FINANCE_EN } from "../functions/src/finance-terms";

const brand = JSON.parse(readFileSync("brand.json", "utf8")) as {
  name: string; latinName: string; latinTagline: string; logo: string; colors: Record<"light" | "dark", Record<string, string>>;
};

// ── ما يُشحن: الواجهة ووظائف الخادم والصفحة وملفات الموقع العامة وموارد أندرويد ──
const TEXT = /\.(tsx?|css|html|json|webmanifest|xml|md|mjs|cjs)$/;
function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : TEXT.test(name) ? [path.replace(/\\/g, "/")] : [];
  });
}
const shipped = [
  ...walk("src"), ...walk("functions/src"), ...walk("public"),
  ...walk("android-native/app/src/main/res"), ...walk("android/app/src"),
  "index.html", "brand.json", "capacitor.config.ts", "vite.config.ts",
  "android-native/app/src/main/AndroidManifest.xml",
];
const read = (path: string) => readFileSync(path, "utf8");

// ألوان الهوية الفحمية/الفضية القديمة (brand.json قبل الجولة ٢٨، عدا الأبيض) وأشهر رماديات الواجهة القديمة.
const OLD_PALETTE = [
  "F5F4F2", "ECEBE8", "1F2124", "6A6D72", "DFDDD9", "7D8187", "3B7355", "AE3B29", "A3A6AB",
  "111214", "1A1B1E", "232528", "2E3034", "C9CDD2", "7FC79F", "F08F7C", "34373B", "1C1D20", "D6DADF",
  "171819", "131314", "C3C7CC", "9A9FA5", "F1F1F2", "212325",
];

test("لا يبقى في ما يُشحن لون من لوحة الفحمي/الفضي القديمة", () => {
  const pattern = new RegExp(`#(?:${OLD_PALETTE.join("|")})\\b`, "i");
  const found = shipped.filter((path) => pattern.test(read(path))).map((path) => `${path}: ${read(path).match(pattern)![0]}`);
  assert.deepEqual(found, []);
});

test("لا لون رمادي محايد في أنماط الواجهة (كل رمادي صار من السلّم الدافئ)", () => {
  // التشبع (HSL) تحت ٠٫١٠ = رمادي. الأسود والأبيض الخالصان مسموحان (الظلال وخلفيات الصور ورمز QR).
  const grey = (hex: string) => {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    if (max === min) return max !== 0 && max !== 1;
    const s = l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
    return s < 0.1;
  };
  const found: string[] = [];
  for (const path of shipped.filter((p) => p.endsWith(".css"))) {
    for (const match of read(path).matchAll(/#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/gi)) {
      const v = match[1].length === 3 ? [...match[1]].map((c) => c + c).join("") : match[1].slice(0, 6);
      if (grey(v)) found.push(`${path}: #${match[1]}`);
    }
  }
  assert.deepEqual(found, []);
  // إسطبلي (الجولة ٢٨، المراجعة): ولا مرشح رمادي على الصور (كانت دوائر الحسابات في شاشة الترحيب grayscale(1))، في كل src/*.css.
  const filters = readdirSync("src").filter((f) => f.endsWith(".css")).filter((f) => /grayscale\(/.test(read("src/" + f)));
  assert.deepEqual(filters, []);
  assert.match(read("src/landing.css"), /\.landing \.choice-art img \{[^}]*filter: sepia\(0\.55\) saturate\(0\.75\) contrast\(1\.02\);/);
});

test("شريط الحالة في أندرويد وخلفية WebView يتبعان المظهر، لا لون ثابت", () => {
  // إسطبلي (الجولة ٢٨، المراجعة): أيقونات شريط الحالة تتبع المظهر المرسوم («فاتح» على جوال داكن كانت بيضاء فوق الكريمي).
  const theme = read("src/theme.ts");
  assert.match(theme, /import \* as capacitor from "@capacitor\/core";/);
  const apply = theme.slice(theme.indexOf("export function applyTheme"), theme.indexOf("/** نمط أيقونات شريط الحالة"));
  assert.match(apply, /if \(capacitor\.Capacitor\.isNativePlatform\(\)\) systemBars\(\)\?\.setStyle\(\{ style: systemBarsStyle\(theme\) \}\)/);
  assert.match(theme, /return theme === "dark" \? "DARK" : "LIGHT";/);
  // القيمتان هما SystemBarsStyle.Dark (أيقونات فاتحة على خلفية داكنة) و.Light في Capacitor 8 نفسه، وSystemBars مُصدَّر منه.
  const enums = read("node_modules/@capacitor/core/types/core-plugins.d.ts");
  assert.match(enums, /Light system bar content on a dark background\.[^=]*Dark = "DARK"/);
  assert.match(enums, /dark system bar content on a light background\.[^=]*Light = "LIGHT"/);
  assert.match(read("node_modules/@capacitor/core/types/index.d.ts"), /export \{ SystemBars,/);
  // خلفية WebView قبل أول رسم من app_background (كريمي، وقهوة في values-night)، لا من لون ثابت في capacitor.config.ts.
  assert.match(read("capacitor.config.ts"), /android: \{ path: "android-native", minWebViewVersion: 108,/);
  assert.doesNotMatch(read("capacitor.config.ts"), /backgroundColor:/);
  for (const flavor of ["play", "direct"])
    assert.match(read(`android-native/app/src/${flavor}/java/com/stablesplatform/app/MainActivity.java`),
      /super\.onCreate\(savedInstanceState\);[\s\S]*getBridge\(\)\.getWebView\(\)\.setBackgroundColor\(ContextCompat\.getColor\(this, R\.color\.app_background\)\);/, flavor);
  const color = (file: string) => /<color name="app_background">(#[0-9A-F]{6})<\/color>/.exec(read(file))?.[1];
  assert.deepEqual([color("android-native/app/src/main/res/values/colors.xml"), color("android-native/app/src/main/res/values-night/colors.xml")],
    [brand.colors.light.paper, brand.colors.dark.paper]);
  // الغلاف القديم: كريمي بأيقونات داكنة، وقهوة بأيقونات فاتحة ليلًا.
  const legacy = read("android/app/src/main/res/values/styles.xml"), night = read("android/app/src/main/res/values-night/styles.xml");
  assert.match(legacy, /statusBarColor">@color\/cream</); assert.match(legacy, /windowLightStatusBar">true</);
  assert.match(legacy, /<color name="cream">#FFFAF6F1<\/color>/);
  assert.match(night, /statusBarColor">@color\/espresso</); assert.match(night, /windowLightStatusBar">false</);
  // شريط تقدم شاشة الفتح من متغيرات الفتح التي يضبطها applyTheme للمظهرين.
  assert.match(read("src/style.css"), /\.startup-track \{[^}]*background: var\(--opening-line\);/);
  assert.match(read("src/style.css"), /\.startup-track span \{[^}]*background: var\(--opening-ink\);/);
  assert.match(apply, /setProperty\("--opening-line", palette\.line\)/);
  // التبويب المختار في الشريط السفلي بحد واضح (٣:١ فأكثر على السطح الثاني في المظهرين، يُفحص في اختبار التباين).
  assert.match(read("src/brand.css"), /\.bottom-nav button\.active, \.bottom-nav button\[aria-current="page"\]\) \{\r?\n  background: var\(--surface-2\); border: 1\.5px solid var\(--brand-edge\);/);
});

test("الختم القديم لا يُشار إليه في ما يُشحن، وصور الهوية الجديدة موجودة بأحجام معقولة", () => {
  // إسطبلي: صور التعليمات القديمة بالهوية الفضية (public/help/*.webp خارج مجلدي اللغتين) حُذفت، ولا تعود.
  assert.deepEqual(readdirSync("public/help").filter((f) => f.endsWith(".webp")), []);
  const pattern = /seal-(?:256|512)\.png|\/brand\/seal|seal\.png|seal-graphite/;
  assert.deepEqual(shipped.filter((path) => pattern.test(read(path))), []);
  for (const file of ["seal-256.png", "seal-512.png"]) assert.ok(!existsSync(join("public/brand", file)), file);
  const limits: Record<string, number> = {
    "public/brand/logo-light.webp": 80_000, "public/brand/logo-dark.webp": 80_000,
    "public/brand/mark-light.webp": 30_000, "public/brand/mark-dark.webp": 30_000,
    "public/brand/stably-og.jpg": 120_000, "public/icons/icon-512.png": 260_000, "public/icons/icon-maskable-512.png": 160_000,
    "public/icons/icon-192.png": 60_000, "public/icons/icon-180.png": 60_000, "public/icons/icon-64.png": 12_000, "public/icons/icon-32.png": 6_000,
    "android-native/app/src/main/res/drawable-nodpi/splash_mark.png": 400_000,
    "android-native/app/src/main/res/drawable-night-nodpi/splash_mark.png": 400_000,
  };
  for (const [file, limit] of Object.entries(limits)) {
    assert.ok(existsSync(file), "ناقص " + file);
    assert.ok(statSync(file).size <= limit, `${file} أكبر من ${limit} بايت`);
  }
  // إسطبلي (الجولة ٢٨، مراجعة اللقطات): الشعار الداكن بخلفية شفافة (WebP موسّع فيه قناة شفافية)، فلا يظهر مربعه
  // بلون مختلف قليلًا حول الشعار على شاشة الفتح أو أي سطح داكن. والمولّد يصنعه بـ transparent_background.
  const dark = readFileSync("public/brand/logo-dark.webp");
  assert.equal(dark.toString("latin1", 12, 16), "VP8X");
  assert.ok((dark[20] & 0x10) !== 0, "logo-dark.webp بلا قناة شفافية");
  assert.ok(dark.includes(Buffer.from("ALPH")), "logo-dark.webp بلا بيانات شفافية");
  assert.match(read("scripts/make-identity-assets.py"), /transparent_background\(logo\)/);
  assert.equal(brand.logo, "stably-horseshoe");
  // الشعار يتبع المظهر: صورة لكل مظهر، والعلامة بلا كتابة للمواضع الصغيرة.
  const logo = read("src/brand.ts");
  for (const path of ["/brand/logo-light.webp", "/brand/logo-dark.webp", "/brand/mark-light.webp", "/brand/mark-dark.webp"]) assert.ok(logo.includes(path), path);
  const html = read("index.html");
  assert.match(html, /<meta property="og:image" content="\/brand\/stably-og\.jpg" \/>/);
  assert.match(html, /"\/brand\/logo-dark\.webp"/);
  assert.match(read("functions/src/preview-text.ts"), /\/brand\/stably-og\.jpg/);
});

test("الاسم الإنجليزي Stably في كل نص إنجليزي، والعربي «إسطبلي» كما هو", () => {
  assert.equal(brand.name, "إسطبلي");
  assert.equal(brand.latinName, "Stably");
  const word = /(?<![\w./@:-])istabli(?![\w.-])/i;
  const english: [string, string][] = [
    ...Object.entries(en).map(([key, value]) => ["en." + key, value] as [string, string]),
    ...Object.entries(serverMessages).map(([key, row]) => ["server." + key, row.en] as [string, string]),
    ...Object.entries(FINANCE_EN).map(([key, value]) => ["finance." + key, String(value)] as [string, string]),
  ];
  assert.deepEqual(english.filter(([, value]) => /istabli/i.test(value)).map(([key]) => key), []);
  // الصفحة والبيان وأندرويد وكل ما يُشحن: لا «ISTABLI» ولا «Istabli» كلمةً ظاهرة (المعرّفات التقنية والروابط مستثناة بطبيعتها).
  // إسطبلي (الجولة ٢٨، المراجعة): حمولة رمز QR الاحتياطية صارت Stably:horse:، فبقي استثناء اسم الحدث istabli:section وحده.
  const allowed = new Set(["src/public-site.tsx"]); // istabli:section (اسم حدث)
  const found = shipped.filter((path) => !allowed.has(path) && word.test(read(path).replace(/https?:\/\/\S+/g, "")));
  assert.deepEqual(found, []);
  for (const path of allowed) {
    const words = [...read(path).matchAll(/(?<![\w./@-])istabli(?![\w.-])\S*/gi)].map((m) => m[0]);
    assert.ok(words.every((w) => /^istabli:section/.test(w)), path + ": " + words.join(" "));
  }
  assert.match(read("src/App.tsx"), /: `Stably:horse:\$\{h\.id\}`/);
  // بيان التطبيق بالإنجليزية، واسم تطبيق أندرويد بالإنجليزية.
  const manifest = JSON.parse(read("public/manifest.en.webmanifest"));
  assert.deepEqual([manifest.name, manifest.short_name, manifest.lang], ["Stably", "Stably", "en"]);
  assert.deepEqual([JSON.parse(read("public/manifest.webmanifest")).name], ["إسطبلي"]);
  assert.match(read("index.html"), /link\[rel="manifest"\]'\)\.href = "\/manifest\.en\.webmanifest"/);
  const androidEn = read("android-native/app/src/main/res/values-en/strings.xml");
  assert.match(androidEn, /<string name="app_name">Stably<\/string>/);
  assert.match(read("android-native/app/src/main/res/values/strings.xml"), /<string name="app_name">إسطبلي<\/string>/);
  // الحروف الكبيرة المتباعدة تُكتب STABLY بالأنماط، والاسم نفسه Stably.
  assert.match(read("index.html"), /initial-name[^}]*text-transform:uppercase/);
  assert.match(read("src/style.css"), /\.startup-english \{[^}]*text-transform: uppercase/);
  assert.equal(ar.matchPhone, "حسب الجوال");
});

test("المظهر: «حسب الجوال» افتراضي، والمحفوظ القديم «فاتح» و«داكن» يبقى كما هو", () => {
  assert.equal(THEME_KEY, "stables.theme");
  assert.deepEqual(THEME_PREFERENCES, ["system", "light", "dark"]);
  // تثبيت جديد (لا قيمة) أو قيمة تالفة = حسب الجوال؛ «light» و«dark» المحفوظان من النسخ السابقة يبقيان.
  assert.equal(parseThemePreference(null), "system");
  assert.equal(parseThemePreference(undefined), "system");
  assert.equal(parseThemePreference("system"), "system");
  assert.equal(parseThemePreference("sepia"), "system");
  assert.equal(parseThemePreference("light"), "light");
  assert.equal(parseThemePreference("dark"), "dark");
  // الربط: حسب الجوال يتبع وضع الجوال، واليدوي يغلبه.
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
});

test("المظهر: الخيارات الثلاثة بالعربية والإنجليزية، في مكان زر المظهر السابق، ويتبع تغيّر الجوال وهو مفتوح", () => {
  assert.deepEqual([ar.appearance, ar.matchPhone, ar.light, ar.dark], ["المظهر", "حسب الجوال", "فاتح", "داكن"]);
  assert.deepEqual([en.appearance, en.matchPhone, en.light, en.dark], ["Appearance", "Match phone", "Light", "Dark"]);
  const app = read("src/App.tsx");
  assert.match(app, /\[\["system", message\("matchPhone"\)\], \["light", message\("light"\)\], \["dark", message\("dark"\)\]\]/);
  assert.match(app, /aria-pressed=\{themePreference === key\}/);
  assert.match(app, /useEffect\(\(\) => watchSystemTheme\(setSystemDark\), \[\]\)/);
  assert.match(read("src/theme.ts"), /addEventListener\("change"/);
  // الصفحة قبل تحميل التطبيق ترسم المظهر نفسه: نشغّل سطرها بقيم مزيّفة.
  const script = read("index.html").match(/<script>(\{ let saved;[\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, "سطر المظهر في index.html");
  const run = (saved: string | null, dark: boolean) => {
    const root = { dataset: {} as Record<string, string> }, meta = { content: "" };
    new Function("localStorage", "matchMedia", "document", script!)(
      { getItem: () => saved }, () => ({ matches: dark }),
      { documentElement: root, querySelector: () => meta },
    );
    return [root.dataset.theme, meta.content];
  };
  assert.deepEqual(run(null, true), ["dark", "__OPENING_dark_paper__"]);
  assert.deepEqual(run(null, false), ["light", "__OPENING_light_paper__"]);
  assert.deepEqual(run("light", true), ["light", "__OPENING_light_paper__"]);
  assert.deepEqual(run("dark", false), ["dark", "__OPENING_dark_paper__"]);
  assert.deepEqual(run("system", true), ["dark", "__OPENING_dark_paper__"]);
});

test("ألوان الثيمين كما اعتُمدت (كريمي وقهوة) ولون شريط الجوال يتبع المظهر", () => {
  const { light, dark } = brand.colors;
  assert.deepEqual([light.paper, light.surface, light.surface2, light.ink, light.muted, light.accent, light.accentInk, light.ok, light.danger, light.warn],
    // إسطبلي: الكريمي أفتح بقرار أمجد (١ ديسمبر بعد المراجعة): الصفحة #FAF6F1، والبطاقة #FFFDFA، والصف الداخلي #F5EEE6.
    // الحبر والنص الثانوي والزر الأساسي ونصه كما هي، والقهوة لم تتغير.
    ["#FAF6F1", "#FFFDFA", "#F5EEE6", "#2B1A10", "#7A6656", "#3A2516", "#F4ECE3", "#2E7046", "#B0371F", "#8F5A0E"]);
  // نسخ لون الصفحة الفاتحة خارج brand.json تتبعه: خلفية الصفحة، والمانيفست، وخلفية تطبيق أندرويد، وإطار الشعار.
  for (const [file, pattern] of [
    ["src/theme.css", /html\[data-theme="light"\],html\[data-theme="light"\] body\{background:#FAF6F1;/],
    ["public/manifest.webmanifest", /"background_color":"#FAF6F1","theme_color":"#FAF6F1"/],
    ["public/manifest.en.webmanifest", /"background_color":"#FAF6F1","theme_color":"#FAF6F1"/],
    ["android-native/app/src/main/res/values/colors.xml", /<color name="app_background">#FAF6F1<\/color>/],
    ["src/brand.css", /img\[data-brand="logo"\] \{ background: #FAF6F1 !important; \}/],
  ] as const) assert.match(read(file), pattern, file);
  assert.deepEqual([dark.paper, dark.surface, dark.surface2, dark.ink, dark.muted, dark.primaryTop, dark.primaryBottom, dark.accentInk, dark.ok, dark.danger, dark.warn, dark.chart],
    ["#1E140D", "#2A1C13", "#36261A", "#F4ECE3", "#BFA993", "#F4ECE3", "#D9C7B2", "#2B1A10", "#8CCB98", "#F29A80", "#E9B66C", "#B48C68"]);
  assert.match(read("src/theme.ts"), /querySelector\('meta\[name="theme-color"\]'\)\?\.setAttribute\("content", palette\.paper\)/);
  // إسطبلي: تطبيق أندرويد يقبل WebView من الإصدار 108 (capacitor.config.ts)، وcolor-mix لا يعمل قبل 111،
  // فسطوح ألوان الحالة الخفيفة تُحسب ألوانًا ثابتة في brand.ts، ولا color-mix في أنماط التطبيق على الجوال.
  assert.match(read("capacitor.config.ts"), /minWebViewVersion: 108/);
  assert.doesNotMatch(read("src/brand.ts"), /color-mix\(/);
  for (const file of readdirSync("src").filter((f) => f.endsWith(".css") && !["wide.css", "landing-wide.css", "site-mobile.css"].includes(f)))
    assert.doesNotMatch(read("src/" + file), /color-mix\(/, file);
  // لا تدرج فضي ولا ذهبي: البطاقة سطح واحد بظل دافئ.
  const css = read("src/brand.css");
  assert.doesNotMatch(css, /radial-gradient\(130% 120% at 15% 0%,var\(--metal-top\)/);
  assert.match(css, /background:var\(--surface\);\r?\n  box-shadow:var\(--card-shadow\);/);
});

// ── التباين (WCAG AA): النص ٤٫٥ على كل سطح، وحلقة التركيز ٣ ──
const channel = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (rgb: number[]) => { const [r, g, b] = rgb.map((v) => channel(v / 255)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const mix = (color: string, share: number, base: string) => rgbOf(color).map((v, i) => Math.round(v * share + rgbOf(base)[i] * (1 - share)));

test("التباين: النص وألوان الحالة مقروءة (AA) على كل سطح في الثيمين", () => {
  const failures: string[] = [];
  for (const theme of ["light", "dark"] as const) {
    const c = brand.colors[theme];
    const need = (label: string, fg: number[], bg: number[], min = 4.5) => {
      const ratio = contrast(fg, bg);
      if (ratio < min) failures.push(`${theme} ${label}: ${ratio.toFixed(2)}`);
    };
    for (const surface of ["paper", "surface", "surface2"]) {
      for (const text of ["ink", "ok", "danger", "warn"]) need(`${text}/${surface}`, rgbOf(c[text]), rgbOf(c[surface]));
      need(`edge/${surface}`, rgbOf(c.edge), rgbOf(c[surface]), 3);
      need(`chart/${surface}`, rgbOf(c.chart), rgbOf(c[surface]), 3);
    }
    need("muted/paper", rgbOf(c.muted), rgbOf(c.paper));
    need("muted/surface", rgbOf(c.muted), rgbOf(c.surface));
    // إسطبلي: النص الثانوي على الصف الداخلي الكريمي الجديد (#F5EEE6) ما زال ٤٫٥ فأكثر، فلم يُغمَّق.
    need("muted/surface2", rgbOf(c.muted), rgbOf(c.surface2));
    need("mutedOnSurface2/surface2", rgbOf(c.mutedOnSurface2), rgbOf(c.surface2));
    need("primaryInk/primaryTop", rgbOf(c.accentInk), rgbOf(c.primaryTop));
    need("primaryInk/primaryBottom", rgbOf(c.accentInk), rgbOf(c.primaryBottom));
    // الشارات الخفيفة: لون الحالة على مزيجه الخفيف فوق سطح البطاقة (src/brand.ts).
    need("ok/teal-soft", rgbOf(c.ok), mix(c.ok, 0.14, c.surface));
    need("danger/coral-soft", rgbOf(c.danger), mix(c.danger, 0.13, c.surface));
    need("warn/amber-soft", rgbOf(c.warn), mix(c.warn, 0.13, c.surface));
  }
  assert.deepEqual(failures, []);
});

// إسطبلي (الجولة ٢٨، الفحص الكامل ٢ ديسمبر): في الفاتح خلفية «تم الحفظ بنجاح» وشريط الخطأ بلون الحبر،
// والقاعدة العامة تلوّن كل نص بالحبر، فصار النص بلون خلفيته. يلزم استثناء صريح بلون الورق، وتباينه ٤٫٥ فأكثر.
test("رسالة الحفظ وشريط الخطأ يُقرآن في الفاتح", () => {
  const css = readFileSync("src/brand.css", "utf8");
  assert.match(css, /\.app\.clear-light\.theme-light :is\(\.toast, \.error-banner\)[^{]*\{ color: var\(--paper\) !important; \}/);
  const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (c: number[]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const a = lum(hex(brand.colors.light.paper)), b = lum(hex(brand.colors.light.ink));
  assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5);
});

test("عدّاد التبويب المختار في لوحة المنصة يُقرأ في المظهرين", () => {
  // إسطبلي (الفحص الكامل ٢ ديسمبر): العدّاد له خلفيته الخاصة، فلا يرث لون نص التبويب المختار.
  const css = readFileSync("src/brand.css", "utf8");
  assert.match(css, /\.app\.clear-light \.platform-tabs button i \{ --text-color: var\(--ink\); \}/);
});
