import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync, readdirSync} from "node:fs";

test("العناصر المختارة في الحجز تأخذ سطح الوضع الواضح لا خلفية فاتحة تحت نص أبيض", () => {
  // إسطبلي: اليوم المختار في «احجز موعدًا» ظهر مربعًا أبيض فارغًا على الجوال (مراجعة Claude، ٢٨ نوفمبر).
  const css = readFileSync("src/brand.css", "utf8");
  // إسطبلي (الجولة ٢٨): هوية Stably: العنصر المختار صار معبّأً بلون الزر الأساسي ونصه معه (كريمي على بني في الفاتح،
  // بني على كريمي في الداكن) بدل السطح الثاني بإطار فضي. المهم نفسه: الخلفية والنص زوج واحد من brand.json فلا يختفي النص.
  const start = css.indexOf('.app.clear-light :is(.svc-tabs button[aria-pressed="true"]');
  assert.ok(start >= 0, "لم أجد قاعدة العناصر المختارة");
  const rule = css.slice(start, css.indexOf("}", start));
  for (const sel of ['.svc-days button[aria-pressed="true"]', '.svc-slots button[aria-pressed="true"]', '.svc-chips button[aria-pressed="true"]', '.platform-tabs button[aria-selected="true"]'])
    assert.ok(rule.includes(sel), `ينقص ${sel}`);
  assert.match(rule, /--text-color: var\(--primary-ink\)/);
  assert.match(rule, /background: var\(--primary-bottom\) linear-gradient\(180deg, var\(--primary-top\), var\(--primary-bottom\)\)/);
});

// إسطبلي (الجولة ٣٢، الدفعة ١): ألوان النص والحالة والاختيار والتركيز من brand.json، بتباين يُقرأ في المظهرين.
const brand = JSON.parse(readFileSync("brand.json", "utf8")) as { colors: Record<"light" | "dark", Record<string, string>> };
const brandCss = readFileSync("src/brand.css", "utf8");
const channel = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b); };
const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** نص القاعدة التي يبدأ محددها بالنص المعطى (حتى أول «}»). */
const ruleAt = (css: string, start: string) => { const i = css.indexOf(start); assert.ok(i >= 0, "لم أجد: " + start); return css.slice(i, css.indexOf("}", i)); };

test("A-43: «صافي الخيل» و«تكلفة الخيل» (.hc-result) يُقرآن في الفاتح والداكن (تباين ٤٫٥ فأكثر)", () => {
  // الفاتح: السطح الثاني بإطار خفيف، والنص بلون الحبر (brand.css:4)، والسالب بلون الخطر.
  const light = ruleAt(brandCss, ".app.clear-light.theme-light :is(header,");
  assert.match(light, /\.hc-result\)/);
  assert.match(light, /background: var\(--surface-2\); border-color: var\(--line\);/);
  assert.match(brandCss, /\.app\.clear-light\.theme-light \.hc-result \{ border: 1px solid var\(--line\); \}/);
  const L = brand.colors.light;
  assert.ok(contrast(L.ink, L.surface2) >= 4.5, "نص الفاتح " + contrast(L.ink, L.surface2));
  assert.ok(contrast(L.danger, L.surface2) >= 4.5, "السالب في الفاتح " + contrast(L.danger, L.surface2));
  // الداكن: يبقى التدرج البني من theme.css، والنص بلون الحبر الكريمي (‎--gold = ink في brand.ts) أو بلون horse-card.css.
  const theme = readFileSync("src/theme.css", "utf8"), card = readFileSync("src/horse-card.css", "utf8");
  const hero = ["--hero-a", "--hero-b"].map((name) => theme.match(new RegExp(name + ":(#[0-9a-fA-F]{6})"))![1]);
  const D = brand.colors.dark;
  assert.match(card, /\.hc-result small \{ color: var\(--ink\); \}/); // T-141: اللون من brand.json لا بالرقم
  const small = D.ink;
  for (const bg of hero) for (const [label, fg] of [["الرقم", D.ink], ["التسمية", small], ["السالب", D.danger]] as const)
    assert.ok(contrast(fg, bg) >= 4.5, `${label} في الداكن على ${bg}: ${contrast(fg, bg).toFixed(2)}`);
});

test("D-27: زر الخطر نصه بلون الخطر (--status-bad) لا بلون الحبر", () => {
  const rule = ruleAt(brandCss, ".app.clear-light :is(.pill.red,");
  assert.match(rule, /\.button\.danger\)/);
  assert.match(brandCss, /\.task-tag\.urgent,\.button\.danger\) \* \{ color: var\(--status-bad\) !important; \}/);
  assert.ok(contrast(brand.colors.light.danger, "#F3DFD8") >= 4.5, "نص زر الخطر على خلفيته في الفاتح");
});

test("DC-15 وV-12: لون واحد لمربعات الاختيار في brand.css، ولا accent-color ثابت ولا ذهبي #946719 في غيره", () => {
  assert.match(brandCss, /input\[type=checkbox\],input\[type=radio\],progress\{accent-color:var\(--ink\)\}/);
  const files = (readdirSync("src") as string[]).filter((f) => f.endsWith(".css") && f !== "brand.css");
  assert.ok(files.length > 10);
  for (const file of files) {
    const css = readFileSync("src/" + file, "utf8");
    assert.doesNotMatch(css, /accent-color\s*:\s*(?:#|rgb|var\(--gold)/i, file);
    assert.doesNotMatch(css, /946719/i, file);
  }
  for (const file of ["design/theme/stably.py", "src/brand.css"]) assert.doesNotMatch(readFileSync(file, "utf8").replace(/.*946719.*مرفوض.*\n?/g, ""), /accent-color:\s*#946719/i, file);
  // المولّد يحذف accent-color الثابت ويرفض الذهبي، فلا يعود عند إعادة التوليد.
  const generator = readFileSync("design/theme/stably.py", "utf8");
  assert.match(generator, /ACCENT = re\.compile/);
  assert.match(generator, /raise SystemExit\("الذهبي #946719 مرفوض/);
  // V-12: غير المختار حلقة فارغة (خلفية شفافة)، والمختار نقطة بلون الحبر، في المظهرين.
  assert.match(brandCss, /input\[type=radio\]\{appearance:none;[^}]*border:2px solid var\(--brand-edge,currentColor\) !important;border-radius:50%;background:transparent !important\}/);
  assert.match(brandCss, /input\[type=radio\]:checked\{[^}]*background:radial-gradient\(circle,var\(--ink,currentColor\)/);
  for (const theme of ["light", "dark"] as const)
    assert.ok(contrast(brand.colors[theme].edge, brand.colors[theme].paper) >= 3, "حلقة غير المختار " + theme);
});

test("D-03: حلقة التركيز في الداكن بالبني الواضح (‎--brand-edge) بتباين ٣ فأكثر على الورق", () => {
  const dark = readFileSync("src/theme-dark.generated.css", "utf8");
  assert.match(dark, /\.app\.theme-dark button:focus-visible,\.app\.theme-dark a:focus-visible\{outline:3px solid var\(--brand-edge\)\}/);
  assert.doesNotMatch(dark, /2e3622/i);
  assert.match(readFileSync("design/theme/stably.py", "utf8"), /FOCUS\.sub\(r"\\1var\(--brand-edge\)"/);
  assert.ok(contrast(brand.colors.dark.edge, brand.colors.dark.paper) >= 3, String(contrast(brand.colors.dark.edge, brand.colors.dark.paper)));
});

test("V-05: المبلغ لا ينفصل عن عملته", async () => {
  const { ar } = await import("../src/i18n/ar");
  const { en } = await import("../src/i18n/en");
  assert.equal(ar.sar2, "\u00a0ر.س");
  assert.equal(en.sar2, "\u00a0SAR");
  assert.match(readFileSync("src/style.css", "utf8"), /\.movement-line strong, \.hf-tiles b, \.amount-components li > :last-child, \.svc-price \{ white-space: nowrap; \}/);
  // لوحة «الحركة المالية» في الرئيسية: كل مبلغ ملتصق بعملته.
  const home = readFileSync("src/home-finance.tsx", "utf8");
  assert.doesNotMatch(home, /\{amount\([^)]*\)\} \{t\("currency"\)\}/);
});
