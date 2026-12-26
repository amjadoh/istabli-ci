// إسطبلي (T-141، D-144): شكل «سرج»: تباينه، وقواعد الأرقام، وألسنة المالية، وكل تبويب بصورة وعنوان.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pageBackStep, type UnderDirectory } from "../src/back-step";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Amount, bigSize, Label, Stitch } from "../src/look-sarj";
import { displayAmount } from "../src/format";
import { t } from "../src/i18n";
const css = readFileSync("src/look-sarj.css", "utf8"), app = readFileSync("src/App.tsx", "utf8");
const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test("سرج: كل زوج نص وخلفية ٤٫٥ فأكثر في المظهرين", () => {
  const pairs = [["#6E5A4B", "#FAF6F1"], ["#6E5A4B", "#F3EBE1"], ["#BFA993", "#1E140D"], ["#BFA993", "#302116"], ["#8A5A1E", "#FAF6F1"], ["#D2A55A", "#1E140D"],
    ["#F4ECE3", "#3A2516"], ["#DCCBB9", "#3A2516"], ["#D2A55A", "#3A2516"], ["#8CCB98", "#3A2516"], ["#F6A98F", "#3A2516"], ["#D3C1AF", "#2A1A10"], ["#2A1A10", "#D2A55A"], ["#2B1A10", "#EADCCB"], ["#E6D8C6", "#3A2516"]];
  for (const [fg, bg] of pairs) {
    assert.ok(ratio(fg, bg) >= 4.5, `${fg} على ${bg}: ${ratio(fg, bg).toFixed(2)}`);
    assert.ok(css.toUpperCase().includes(fg), "لون الاختبار غير مستعمل: " + fg);
  }
});
test("سرج: النص بـ--text-color، ولا حجم خط يتبع عرض المربع (D-133)", () => {
  assert.doesNotMatch(css, /[;{]\s*color\s*:/);
  assert.doesNotMatch(css, /font-size:[^;}]*cq/);
  assert.doesNotMatch(css, /color-mix\(|grayscale\(/);
});
test("سرج: درجة الرقم الكبير بعدد خاناته", () => {
  assert.equal(bigSize("4,370.00"), "sj-l"); assert.equal(bigSize("12,400.00"), "sj-m"); assert.equal(bigSize("124,000.00"), "sj-m");
  assert.equal(bigSize("1,234,567.89"), "sj-s"); assert.equal(bigSize("−1,234,567.89"), "sj-s");
});
test("سرج: الخياطة زخرفة لا تُقرأ، وواحدة في كل شاشة", () => {
  assert.match(renderToStaticMarkup(createElement(Stitch)), /aria-hidden="true"/);
  assert.equal((app.match(/<Stitch \/>/g) || []).length, 2, "المصروفات والدفعات فقط في App.tsx");
});
test("سرج: صور الرأس والأرقام موجودة وخفيفة", () => {
  for (const name of ["home", "horses", "finance", "stock", "owner", "services"]) { const f = `public/look/top-${name}.webp`; assert.ok(existsSync(f), f); assert.ok(statSync(f).size < 130_000, f); assert.ok(css.includes(`/look/top-${name}.webp`)); }
  assert.ok(existsSync("public/fonts/readex-digits.woff2"));
});
test("سرج: ألسنة المالية بترتيبها، والتقارير للمالك ونائبه وحدهما (P-048)", () => {
  assert.match(app, /sj-flaps[\s\S]{0,200}can\("expensesRecord"\)\?\[\["expenses"[\s\S]{0,80}can\("statementsView"\)\?\[\["income"[\s\S]{0,80}isAdmin && can\("financeReports"\)\?\[\["reports"/);
  assert.equal((app.match(/financeFlaps/g) || []).length, 5, "التعريف، والمصروفات بعرضيها، والدفعات، والتقارير");
});
test("سرج: الدليل وحسابي تبويبان، فلهما رأس الصفحات بصورة وعنوان (D-144)", () => {
  const layers = readFileSync("src/layers-ui.tsx", "utf8");
  assert.match(layers, /page=\{route\.name === "stables" \? "directory" : route\.name === "platform" \? "platform" : undefined\}/);
  // من فتح إسطبله: نفس الجرس والإسطبل وقائمته في الدليل، و«الرئيسية» لمن ليس له شريط صفحات وحده.
  assert.match(layers, /\{!isTab && <BackLink to="\/" label=\{t\("home"\)\} \/>\}/);
  assert.match(layers, /: account \? account : session\.signedIn \? \(/);
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /account=\{route\.name === "stables" && accountBar\} accountMenu=\{route\.name === "stables" && accountMenu\}/);
  assert.match(app, /const leaveLayer = \(\) => \{ if \(a && route\.name !== "home"\) openPage\(homeTab\(a\.role\)\); \};/);
  assert.match(layers, /<div className="section-heading"><div>\s*<p className="eyebrow">[^\n]*\s*<h1 className="is-long">\{t\("stableDirectory"\)\}<\/h1>/);
  for (const page of ["directory", "more"]) assert.match(css, new RegExp(`\\.content\\[data-page="${page}"\\]\\{--sj-photo:url`));
});
test("سرج: يوم «بلا تسجيل حضور» يتميز بأكثر من اللون وينطقه القارئ، وأول الشهر تحت اسم يومه", () => {
  const services = readFileSync("src/services-ui.tsx", "utf8");
  assert.match(services, /\{late && <><span aria-hidden="true">!<\/span><span className="visually-hidden"> \{message\("attendanceMissing"\)\}<\/span><\/>\}/);
  assert.match(css, /\.svc-days \.has-late\{border:1px dashed/);
  assert.match(services, /"--day-col": weekday\(d\) \+ 1/);
  assert.match(css, /\.svc-cal\[data-week="yes"\] > button\{grid-column-start:var\(--day-col,auto\)\}/);
});
test("سرج: الأحجام الكبيرة وأسماء الشريط تقف عند 1.3 من خط الجوال (عطل 109)", () => {
  assert.match(css, /--sj-cap:max\(1,var\(--text-zoom,1\)\/1\.3\)/);
  for (const name of [".sj-l", ".sj-m", ".sj-s", ".sj-name h2", ".bottom-nav > button span"]) assert.match(css, new RegExp(name.replace(/[.]/g, "\\.") + "\\{font-size:calc\\([^}]*var\\(--(?:sj-cap|text-zoom)"), name);
  assert.match(readFileSync("src/main.tsx", "utf8"), /^watchTextZoom\(\);$/m);
});
test("سرج: المبلغ الكبير يُقرأ بنصه نفسه: الهللات و«ر.س» أصغر في الشكل وحده", () => {
  const words = (html: string) => html.replace(/<[^>]*>/g, "");
  for (const value of [0, 4370, -1234567.89, 0.1]) assert.equal(words(renderToStaticMarkup(createElement(Amount, { value }))), displayAmount(value) + t("sar2"), String(value));
  assert.match(renderToStaticMarkup(createElement(Amount, { value: 4370, currency: false })), />\u20664,370<span class="sj-dec">\.00\u2069<\/span><\/span>$/);
});
test("سرج: فاصل التسمية «·» يبقى للقارئ ولا يُرسم", () => {
  const words = (text: string) => renderToStaticMarkup(createElement(Label, { text })).replace(/<[^>]*>/g, "");
  for (const text of ["· القيمة", "التغذية والمستلزمات ·", "تم السداد"]) assert.equal(words(text), text);
});
test("سرج: أيقونة التقويم بلا قوس يشبه الحذوة (D-137)", () => {
  assert.doesNotMatch(readFileSync("src/look-sarj.tsx", "utf8"), /17\.6c-1\.2-2\.2/);
});
test("سرج: «رجوع» من صفحة فُتحت من رأس الدليل يرجع إليه، وغيرها كما كان", () => {
  const under: UnderDirectory = { page: "notifications", tab: "horses", history: ["dashboard"], under: null };
  const at = { tab: "notifications", under, history: [] as string[], home: "dashboard" };
  // ما يعود تحت الدليل هو الصفحة التي سبقته، لا «الإشعارات» نفسها: رجوع أندرويد مرتين لا يفتحها من جديد.
  assert.deepEqual(pageBackStep(at), { to: "directory", restore: under });
  assert.deepEqual(pageBackStep({ ...at, tab: under.tab, history: under.history, under: null }), { to: "page", page: "dashboard" });
  assert.deepEqual(pageBackStep({ ...at, history: ["owners"] }), { to: "page", page: "owners" });
  assert.deepEqual(pageBackStep({ ...at, tab: "owners", history: ["notifications"] }), { to: "page", page: "notifications" });
  assert.deepEqual(pageBackStep({ ...at, under: null, home: "services" }), { to: "page", page: "services" });
  // نسخة من السجل قبل go: لو حُفظ السجل نفسه لأضاف go إليه الصفحة الحالية، فتُعاد مكررة وتضيع ضغطة رجوع.
  assert.match(app, /const under = [^\n]*history: \[\.\.\.pageHistory\.current\]/);
});
test("سرج: مراجعة ثانية: الوقت في كل صف حجز، والتخطي قبل زره، و«عجز» أحمر، وشعار إسطبلي بلا تغيير", () => {
  assert.doesNotMatch(readFileSync("src/services-ui.tsx", "utf8"), /underSlot/);
  assert.doesNotMatch(css, /[{;]order:/);
  assert.match(css, /:is\(\.sj-net\[data-net="shortfall"\],\.sj-net\.shortfall\)/);
  assert.match(readFileSync("src/style.css", "utf8"), /\.brand img \{[^}]*border-radius: 13px;/);
  assert.match(readFileSync("src/layers.css", "utf8"), /\.welcome-seal \{[^}]*border-radius: 20px;/);
});
