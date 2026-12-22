// إسطبلي (الجولة ٣٠، طلب أمجد ٣ ديسمبر): «مو المفروض تكون هالشعار في اليمين دائمًا فوق في المتصفح عشان يرجعني للصفحة الرئيسة؟»
// و«لما يسجل تسجيل دخول ويكون حط لنفسه شعار خلي اسمه وشعاره يطلعون في صفحته».
// الشعار المعتمد الكامل أول عنصر في كل رأس، رابط حقيقي إلى الصفحة الرئيسية: الزائر إلى ‎/‎ كرابط «الرئيسية» في الموقع،
// والداخل إلى أول تبويب في شريطه. وبعده للداخل اسم إسطبله، ومعه شعار إسطبله صغيرًا إن رفعه، بلا سطر «STABLY» تحت الاسم.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { homeTab, isMainTab, RoleNavigation } from "../src/role-navigation";
import { BrandHomeLink } from "../src/public-site";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const read = (path: string) => readFileSync(path, "utf8");

test("الصفحة الرئيسية لكل حساب أول تبويب في شريطه، كما يفتحها زر «الرئيسية»", () => {
  for (const role of ["admin", "employee", "owner", "viewer"]) assert.equal(homeTab(role), "dashboard", role);
  // الزائر ليس له «الرئيسية»؛ أول تبويب له «الخدمات والحجوزات»، وهو ما يعود إليه زر الرجوع في أندرويد أيضًا.
  assert.equal(homeTab("visitor"), "services");
  for (const role of ["admin", "employee", "owner", "viewer", "visitor"]) {
    assert.ok(isMainTab(role, homeTab(role)), role);
    const nav = renderToStaticMarkup(createElement(RoleNavigation, { role, active: "", onOpen: () => {} }));
    assert.match(nav, new RegExp(`^<nav[^>]*><button type="button" data-tour-tab="${homeTab(role)}"`), `${role}: أول زر في الشريط`);
  }
  // زر الرجوع في أندرويد يرجع إلى الصفحة نفسها.
  assert.match(read("src/App.tsx"), /tab !== \(a\?\.role === "visitor" \? "services" : "dashboard"\)/);
});

test("شعار الرأس رابط حقيقي إلى ‎/‎ باسم يقرؤه القارئ الصوتي، وفيه الشعار الكامل", () => {
  const html = renderToStaticMarkup(createElement(BrandHomeLink, {}));
  // React يضيف قبله تلميح تحميل الصورة مسبقًا (link rel=preload)، فيُطابَق الرابط من أوله إلى آخر النص.
  assert.match(html, /<a class="brand-home" href="\/" aria-label="الصفحة الرئيسية — إسطبلي" data-brand-home=""><img [^>]*src="\/brand\/site-logo-light\.webp" data-brand="site-logo"\/><\/a>$/);
  assert.match(html, /width="44" height="56"/);
  assert.equal(ar.brandHomeLink, "الصفحة الرئيسية — {value1}");
  assert.equal(en.brandHomeLink, "Home page — {value1}");
  assert.ok(!("layersuiText1" in ar) && !("layersuiText1" in en), "اسم الزر القديم باقٍ");
  // الزائر: الانتقال نفسه الذي يستعمله رابط «الرئيسية» في الموقع (followSiteLink). الداخل: onHome، والنقر بمفتاح تعديل يبقى للمتصفح.
  const source = read("src/public-site.tsx");
  const link = source.slice(source.indexOf("export function BrandHomeLink"), source.indexOf("const brandName"));
  assert.match(link, /if \(!onHome\) return followSiteLink\(event\);/);
  assert.match(link, /if \(event\.button \|\| event\.ctrlKey \|\| event\.metaKey \|\| event\.shiftKey \|\| event\.altKey\) return;\s*event\.preventDefault\(\);\s*onHome\(\);/);
  assert.match(read("src/public-site-data.ts"), /\{ id: "home", label: "home", href: "\/" \}/, "رابط «الرئيسية» في الموقع");
});

test("الشعار أول عنصر في رأس التطبيق ورأس الصفحات العامة، والداخل يرى بعده اسم إسطبله وشعاره", () => {
  const app = read("src/App.tsx");
  const header = app.slice(app.indexOf("      <header>"), app.indexOf("      </header>"));
  // أول ما في الرأس .brand، وأول ما فيه الرابط؛ الداخل إلى أول تبويب في شريطه بالدالة نفسها التي يستعملها الشريط (openPage).
  assert.match(header, /^      <header>\r?\n\s*<div className="brand">\r?\n(?:\s*\{\/\*[\s\S]*?\*\/\}\r?\n)?\s*<BrandHomeLink onHome=\{a \? \(\) => openPage\(homeTab\(a\.role\)\) : undefined\} \/>/);
  assert.match(header, /\{a && \(\r?\n\s*<div className="brand-stable">\r?\n\s*\{card\?\.logo && <img src=\{card\.logo\} alt=\{message\("AppText19", \{value1: name\}\)\}[^\n]*\/>\}\r?\n\s*<b>\{name\}<\/b>\r?\n\s*<\/div>\r?\n\s*\)\}/);
  assert.doesNotMatch(header, /<small>|BRAND\.latinName/, "سطر STABLY تحت الاسم");
  assert.match(app, /const openPage = \(page: string\) => \{/);
  assert.match(app, /onOpen=\{openPage\}/, "الشريط يفتح صفحاته بـ openPage");
  // الصفحات العامة (الدليل، صفحة الإسطبل، المعرفة…): الرابط نفسه، والداخل يعود إلى أول تبويب في شريطه.
  assert.match(app, /<LayerRoutes [\s\S]*?onHome=\{a \? \(\) => openPage\(homeTab\(a\.role\)\) : undefined\}/);
  const layers = read("src/layers-ui.tsx");
  assert.match(layers, /<header>\r?\n\s*<div className="brand">\r?\n(?:\s*\{\/\*[\s\S]*?\*\/\}\r?\n)?\s*<BrandHomeLink onHome=\{session\.signedIn \? onHome : undefined\} \/>\r?\n\s*<\/div>/);
  assert.match(layers, /<LayerShell [^\n]*onHome=\{onHome\}/);
});

test("مقاسات الرأس: الشعار لا ينكمش، والاسم يُختصر بنقاط، وشعار الإسطبل صغير", () => {
  const css = read("src/brand.css");
  assert.match(css, /\.app > header > \.brand \{ min-width: 0; \}/);
  assert.match(css, /\.app > header > \.brand > \.brand-home \{ flex: none; display: flex;/);
  assert.match(css, /\.app > header > \.brand > \.brand-stable \{ display: flex; align-items: center; gap: 8px; min-width: 0; \}/);
  assert.match(css, /\.app > header > \.brand > \.brand-stable > img \{ flex: none; width: 32px; height: 32px;/);
  assert.match(css, /\.app > header > \.brand > \.brand-stable > b \{ min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; \}/);
  // حلقة التركيز ظاهرة على الرابط (القاعدة العامة)، ولا قاعدة تخفيها في الرأس.
  assert.match(read("src/style.css"), /button:focus-visible,\r?\na:focus-visible \{\r?\n  outline: 3px solid #8a7564;/);
  for (const file of ["src/brand.css", "src/style.css", "src/wide.css", "src/site-mobile.css", "src/layers.css"])
    assert.doesNotMatch(read(file), /brand-home[^{]*\{[^}]*outline:\s*(?:0|none)/, file);
  // الشريط الجانبي في الحاسب يبقي الاسم في سطرين كما كان.
  assert.match(read("src/wide.css"), /> header > \.brand b \{\r?\n[^}]*-webkit-line-clamp: 2;[^}]*white-space: normal;/);
});
