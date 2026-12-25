// إسطبلي (الجولة ٣٣، أمر أمجد ٥ ديسمبر): أزرار بطاقات الإسطبلات عند مشرف المنصة انكسرت داخل الكلمة على سامسونج
// («الصفحـ/ـة»، «الشارا/ت»، «الإسطـ/ـبل»). هذا الاختبار يثبت الإصلاح في CSS، ويثبت أن فحص المتصفح يرفض الكلمة المنكسرة في كل الشاشات.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const strip = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "");
const css = strip(readFileSync("src/style.css", "utf8"));
const platform = readFileSync("src/platform-ui.tsx", "utf8");
const check = readFileSync("scripts/mobile-design-check.cjs", "utf8");
const rule = (selector: string) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`(?:^|\\n|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  assert.ok(m, `قاعدة ${selector} موجودة`);
  return m[1];
};

test("صف الأزرار العام يلتف أزرارًا كاملة ولا يكسر الكلمة", () => {
  assert.match(rule(".actions"), /flex-wrap:\s*wrap/);
  const child = rule(".actions > *");
  assert.doesNotMatch(child, /overflow-wrap:\s*anywhere/, "anywhere يكسر الكلمة ويصغّر الزر دون أطول كلمة");
  assert.doesNotMatch(child, /word-break:\s*break-all/);
  assert.doesNotMatch(child, /min-width:\s*0/, "الزر لا يضيق عن أطول كلمة فيه");
  assert.match(child, /max-width:\s*100%/);
  assert.match(child, /overflow-wrap:\s*break-word/);
});

test("بطاقة الإسطبل عند مشرف المنصة: عمود تحت 360 وزران في الصف فوقه، والتسمية لا تنكسر", () => {
  assert.match(platform, /className="actions wrap platform-stable-actions"/);
  assert.match(rule(".actions.wrap > *"), /flex:\s*1 1 140px/);
  const labels = rule(".actions.wrap.platform-stable-actions > *");
  // من 360 (عرض الصف 276px) زران في الصف: أساس 120px، والزر لا يضيق عن أطول كلمة فيه.
  assert.match(labels, /flex-basis:\s*120px/);
  assert.match(labels, /overflow-wrap:\s*normal/);
  assert.match(labels, /word-break:\s*normal/);
  assert.match(css, /@media \(max-width: 359px\) \{ \.actions\.wrap\.platform-stable-actions > \* \{ flex-basis: 100%; \} \}/);
});

test("لا قاعدة CSS تكسر الكلمة داخل أزرار أو شرائح", () => {
  for (const file of ["style.css", "brand.css", "layers.css", "services.css", "follow-up-ui.css", "home-finance.css", "horse-card.css"]) {
    const text = strip(readFileSync(`src/${file}`, "utf8"));
    for (const m of text.matchAll(/([^{}]*)\{([^}]*)\}/g)) {
      if (!/overflow-wrap:\s*anywhere|word-break:\s*break-all/.test(m[2])) continue;
      assert.doesNotMatch(m[1], /button|\.button|\.chip|\.pill|\[role=.?tab|\.actions/, `${file}: ${m[1].trim()}`);
    }
  }
});

test("فحص الجوال يرفض الكلمة المنكسرة داخل الأزرار في كل الشاشات عند 320 و360 و390", () => {
  assert.match(check, /الجولة ٣٣، أمر أمجد ٥ ديسمبر/);
  assert.match(check, /const WORD_WIDTHS = \[320, 360, 390\];/);
  assert.match(check, /async function brokenWords\(page\)/);
  // نطاق لكل كلمة، ومستطيلاته على سطرين = كلمة منكسرة.
  assert.match(check, /document\.createRange\(\)/);
  assert.match(check, /range\.getClientRects\(\)/);
  assert.match(check, /line \/ 2/);
  assert.match(check, /button, a\.button, \.button, \.action-link, \[role=tab\], \.tab, \.chip, \.pill/);
  // كل حساب وكل تبويب (المظهران واللغتان)، و٣٦٠ مضاف إلى المقاسات.
  assert.match(check, /for \(const width of \[320,360,390,430\]\) \{\n\s*await page\.setViewportSize\(\{width,height:844\}\);\n\s*if \(WORD_WIDTHS\.includes\(width\)\) assert\.deepEqual\(await brokenWords\(page\), \[\]/);
  // شاشات إدارة المنصة كلها، وأزرار بطاقة الإسطبل، ونافذة كشف الحساب.
  assert.match(check, /history\.pushState\(\{\}, "", "\/platform"\)/);
  assert.match(check, /checkWords\(page, `\$\{theme\} \$\{language\} إدارة المنصة/);
  assert.match(check, /\.platform-stable-actions/);
  assert.match(check, /checkWords\(page, `\$\{theme\} \$\{language\} نافذة كشف الحساب والدفعات`\)/);
});

// إسطبلي (الجولة ٣٣، ورقة العين): أزرار «من دفع قيمة الفاتورة للطبيب أو الجهة؟» دوائر لا بيضاوية.
test("أزرار الاختيار في fieldset.field-choice دائرة 19px لا ترث min-height والحشوة من .field input", () => {
  const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  const m = /\.field\.field-choice \.check-field input \{([^}]*)\}/.exec(css);
  assert.ok(m, "القاعدة موجودة");
  for (const decl of ["width: 19px", "height: 19px", "min-height: 0", "padding: 0", "border-radius: 50%"]) assert.ok(m![1].includes(decl), decl);
  assert.ok(css.indexOf(".field.field-choice .check-field input") > css.indexOf(".field input,"), "بعد قاعدة .field input");
});
