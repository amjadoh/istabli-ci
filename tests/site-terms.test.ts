import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { PAGE_TITLES, SECTION_TITLES, SITE_MENU, SITE_NAV, FOOTER_COLUMNS, type SiteLink } from "../src/public-site-data";

// إسطبلي: ألفاظ الموقع قبل الدخول موحّدة مع التطبيق (تدقيق توحيد المسميات ٢٠٢٦-١١-٣٠، قسم الموقع).
// نصوص الموقع: مفاتيح lw* وkn* ومعها ما يعرضه الموقع من مفاتيح أخرى في الروابط.
const siteKeys = (Object.keys(ar) as (keyof typeof ar)[]).filter((key) => /^(lw|kn)[A-Z0-9]/.test(key));
const linkKeys = [...SITE_MENU, ...FOOTER_COLUMNS.flatMap((column) => column.links)].map((link) => link.label);

test("نصوص الموقع بلا ألفاظ ممنوعة", () => {
  assert.ok(siteKeys.length > 150, "لم أجد مفاتيح الموقع");
  // «دور» و«صلاحية» و«قريبًا» ممنوعة في الواجهة كلها، و«مدير» صار «مالك الإسطبل»، و«الفئات» صارت «أنواع العضوية»،
  // و«تسجيل خيل» صار «طلب إيواء»، و«من ينوب عنه» صار «وكيل المالك»، و«خدمات للتأكيد» صارت «خدمات تنتظر التأكيد».
  const banned = [/(^|[\s«(،])(ال)?(دور|أدوار)([\s»)،.]|$)/, /صلاحي/, /قريب(ًا|اً|ا)/, /مدير/, /الفئات/, /تسجيل خيل/, /ينوب عنه/, /خدمات للتأكيد/, /أرشفت/];
  const found: string[] = [];
  for (const key of [...siteKeys, ...linkKeys]) for (const word of banned) if (word.test(ar[key])) found.push(`${key}: ${ar[key]}`);
  assert.deepEqual(found, []);
  const bannedEn = [/\brole\b/i, /\bpermission/i, /coming soon/i, /\bmanager\b/i, /register (a|the) (new )?horse/i, /acts for the owner/i];
  const foundEn: string[] = [];
  for (const key of [...siteKeys, ...linkKeys]) for (const word of bannedEn) if (word.test(en[key])) foundEn.push(`${key}: ${en[key]}`);
  assert.deepEqual(foundEn, []);
});

test("عناوين الموقع بلا نقطة في آخرها", () => {
  const titles = siteKeys.filter((key) => /Title$|Kicker$|Q$/.test(key));
  assert.ok(titles.length > 20);
  for (const key of titles) {
    assert.doesNotMatch(ar[key], /\.\s*$/, key);
    assert.doesNotMatch(en[key], /\.\s*$/, key);
  }
});

test("ألفاظ الموقع كما في التطبيق والقرارات المعتمدة", () => {
  assert.equal(ar.lwS1Title, ar.home, "اسم الصفحة في شريط التنقل");
  assert.equal(en.lwS1Title, en.home);
  assert.match(ar.lwS1P1, /خدمات تنتظر التأكيد/);
  assert.match(ar.lwS1P2, /نسبة السداد/);
  for (const row of ["استحق", "تم السداد", "المتبقي"]) assert.ok(ar.lwS1P2.includes(row) && ar.knStatementP2.includes(row), row);
  assert.match(ar.lwS1Text, /مستحقات ملاك الخيل/);
  assert.equal(ar.lwAudiences, "أنواع العضوية");
  assert.equal(en.lwAudiences, "Membership types");
  assert.match(ar.lwO1P3, /طلب إيواء/);
  assert.match(ar.lwO3P3, /طلب إيواء/);
  assert.match(ar.lwO3Title, /^الخدمات والحجوزات/);
  assert.match(ar.knRecordP3, /وكيل المالك/);
  assert.match(ar.lwS2P1, /إخراجه/);
  assert.match(ar.lwO4P2, /^تذكير/);
  // المستكشف: الحسابات الثلاثة بالمفرد، وعنوان التبويبات «أنواع العضوية».
  const explorer = readFileSync("src/landing-explorer.tsx", "utf8");
  assert.match(explorer, /label: "visitor"/);
  assert.doesNotMatch(explorer, /"visitors"|"accountTypes"/);
  assert.match(explorer, /aria-label=\{t\("lwAudiences"\)\}/);
});

test("شاشة الترحيب في التطبيق تسمي أنواع العضوية بلفظ الموقع نفسه", () => {
  // إسطبلي: قرار مدير المشروع بعد اعتماد أمجد «نوع العضوية»: «الفئات» ← «أنواع العضوية»، «اختر فئتك» ← «اختر نوع العضوية»، «الزوّار» ← «الزائر».
  assert.equal(ar.accountTypes, ar.lwAudiences);
  assert.equal(en.accountTypes, en.lwAudiences);
  assert.equal(ar.chooseYourAccountType, "اختر نوع العضوية");
  assert.equal(en.chooseYourAccountType, "Choose your membership type");
  const landing = readFileSync("src/landing.tsx", "utf8");
  assert.match(landing, /label: t\("visitor"\)/);
  assert.match(landing, /aria-label=\{t\("accountTypes"\)\}/);
  assert.equal(ar.visitor, "الزائر");
  assert.equal(en.visitor, "Visitor");
  assert.ok(!("visitors" in ar) && !("visitors" in en), "مفتاح «الزوّار» الملغى عاد");
  // «فئة» لم تعد اسمًا لنوع المستخدم في أي نص ظاهر.
  for (const [key, value] of Object.entries(ar)) assert.doesNotMatch(value, /فئت|الفئات|(?<![\p{L}])فئة(?![\p{L}])/u, key);
});

test("أسماء القائمة ☰ تطابق عناوين الأقسام والصفحات التي تفتحها", () => {
  const title = (link: SiteLink) => {
    const [path, hash = ""] = link.href.split("#");
    return hash ? SECTION_TITLES[hash as keyof typeof SECTION_TITLES] : PAGE_TITLES[path];
  };
  for (const link of [...SITE_MENU, ...SITE_NAV, ...FOOTER_COLUMNS.flatMap((column) => column.links)]) {
    const expected = title(link);
    if (link.id === "home" || !expected) continue; // الرئيسية صفحة لا قسم، وروابط التبويبات تفتح تبويبًا لا قسمًا.
    assert.equal(link.label, expected, `${link.id}: «${ar[link.label]}» يفتح «${ar[expected]}»`);
  }
  // كل رابط في القائمة له عنوان معروف يطابقه (عدا الرئيسية).
  for (const link of SITE_MENU) if (link.id !== "home") assert.ok(title(link), link.id);
  // والعناوين نفسها هي ما يرسمه الموقع: الأقسام في الصفحة الرئيسية والصفحتان العامتان.
  const source = readFileSync("src/landing-wide.tsx", "utf8") + readFileSync("src/landing-explorer.tsx", "utf8");
  for (const [section, key] of Object.entries(SECTION_TITLES))
    assert.match(source, new RegExp(`id="lw-${section}-title">\\{t\\(SECTION_TITLES\\.${section}\\b`), `${section} → ${key}`);
  assert.match(readFileSync("src/layers-ui.tsx", "utf8"), new RegExp(`<h1 className="is-long">\\{t\\("${PAGE_TITLES["/stables"]}"\\)\\}</h1>`));
  assert.match(readFileSync("src/knowledge.tsx", "utf8"), new RegExp(`<h1>\\{t\\("${PAGE_TITLES["/knowledge"]}"\\)\\}</h1>`));
});
