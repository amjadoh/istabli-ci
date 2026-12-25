// إسطبلي (سهولة الاستخدام، الدخول والموقع): D-04 وD-14 وD-16 وD-17 وD-30، وB-35 وB-36، وE-19 وE-21 وE-23، وD-09 وD-18 وD-21 وD-25.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { translate } from "../src/i18n";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { tourKey, tourSwipe } from "../src/tour-keys";

const read = (path: string) => readFileSync(path, "utf8"), layers = read("src/layers-ui.tsx"), app = read("src/App.tsx");

test("E-19: أسهم الجولة وسحبها باتجاه القراءة: بالعربي اليسار والسحب لليمين «التالي»، وبالإنجليزي العكس", () => {
  assert.deepEqual([tourKey("ArrowLeft", false, "rtl"), tourKey("ArrowRight", false, "rtl")], ["next", "back"]);
  assert.deepEqual([tourKey("ArrowRight", false, "ltr"), tourKey("ArrowLeft", false, "ltr")], ["next", "back"]);
  assert.deepEqual([tourSwipe(80, "rtl"), tourSwipe(-80, "rtl"), tourSwipe(80, "ltr"), tourSwipe(-80, "ltr")], ["next", "back", "back", "next"]);
  assert.equal(tourSwipe(50, "rtl"), "", "لمسة قصيرة ليست سحبًا");
});
test("E-21: Enter على زر «السابق» أو «تخطي» لا يقدّم الجولة، وعلى البطاقة «التالي»", () => {
  assert.equal(tourKey("Enter", true), "");
  assert.equal(tourKey("Enter", false), "next");
  assert.equal(tourKey("Escape", true), "close");
  assert.match(read("src/tour.tsx"), /tourKey\(e\.key, !!\(e\.target as Element \| null\)\?\.closest\?\.\("button, a"\)\)/);
});
test("D-04: لا نتائج مع خدمة مكتوبة أو «توجد أماكن للإيواء»: الجملة تقول غيّر الفلتر لا الاسم", () => {
  assert.match(layers, /\{service\.trim\(\) \|\| openOnly \? t\("noResultsWithFilters", \{ spaces: t\("boardingSpacesAvailable"\) \}\) : t\("tryADifferentNameOrCity"\)\}/);
  assert.equal(translate("ar", "noResultsWithFilters", { spaces: ar.boardingSpacesAvailable }), "غيّر الخدمة المكتوبة، أو ألغِ خيار «توجد أماكن للإيواء».");
  assert.equal(translate("en", "noResultsWithFilters", { spaces: en.boardingSpacesAvailable }), "Change the service you typed, or turn off “Boarding spaces available”.");
});
test("D-14: «حسابي» في رأس الدليل يفتح صفحة «حسابي» لمن إسطبله مفتوح، وإدارة المنصة على قسمها", () => {
  assert.match(layers, /onClick=\{\(\) => \(onAccount \|\| openMyAccount\)\(\)\}>\{t\("myAccount"\)\}/);
  assert.match(layers, /<LayerShell onAccount=\{onAccount\} account=\{account\} accountMenu=\{accountMenu\} /);
  assert.match(app, /onAccount=\{a && route\.name !== "platform" \? \(\) => openPage\("more"\) : undefined\}/);
});
test("D-16: «اسأل الإسطبل» يقول حد السؤال ما دام أقصر منه، والزر على الحد نفسه", () => {
  assert.match(layers, /\{question\.trim\(\)\.length<5 && <small className="muted">\{t\("signinuiText2",\{value1:displayNumber\(5\)\}\)\}<\/small>\}<\/label>/);
  assert.match(layers, /disabled=\{busy \|\| question\.trim\(\)\.length<5\}/);
  assert.equal(translate("ar", "signinuiText2", { value1: "5" }), "5 أحرف على الأقل");
});
test("D-17: «الدخول بحساب آخر» في الدعوة يخرج ثم يفتح نافذة الدخول، في المكانين", () => {
  const invite = layers.slice(layers.indexOf("function InviteScreen("), layers.indexOf("function AboutPage("));
  assert.match(invite, /await logout\(\); onLogin\(t\("signInToAcceptTheInvitation"\)\);/);
  assert.equal(invite.split("onClick={() => void switchAccount()}").length - 1, 2);
  assert.doesNotMatch(invite, /onClick=\{\(\) => void logout\(\)\}/);
});
test("D-30: بطاقة الدليل رابط حقيقي بالانتقال الداخلي نفسه", () => {
  assert.match(layers, /<a className="directory-card" href=\{`\/s\/\$\{stable\.id\}`\} data-stable=\{stable\.id\} onClick=\{followSiteLink\}>/);
  assert.doesNotMatch(layers, /<button[^>]*className="directory-card"/);
  assert.match(read("src/layers.css"), /\.directory-card \{[^}]*text-decoration: none;/);
});
test("B-35: رسالة حفظ الشروط داخل قسمها تحت زرها", () => {
  const ui = read("src/terms-ui.tsx"), section = ui.slice(ui.indexOf('<div className="actions">'), ui.indexOf("</section>", ui.indexOf('<div className="actions">')));
  assert.match(section, /<\/div>\s*\{savedAt === kind && outcome\}/);
  assert.match(ui, /setBusy\(kind\); setSavedAt\(kind\);/);
  assert.match(ui, /\{!savedAt && outcome\}/);
});
test("B-36: دعوة «وكيل المالك» بلا سجل مالك: السبب تحت النموذج، والزر يتبعه", () => {
  const ui = read("src/stable-admin-ui.tsx");
  assert.match(ui, /free\.length \? t\("chooseOwnerRecord"\) : t\("agentInviteNeedsOwner", \{ owners: t\("owners"\) \}\)/);
  assert.match(ui, /\{ownerMissing && !busy && <p className="small muted" id="invite-owner-reason" role="status">\{ownerMissing\}<\/p>\}/);
  assert.match(ui, /aria-describedby=\{emailProblem \? "invite-email-reason" : ownerMissing \? "invite-owner-reason" : undefined\}/);
  assert.equal(translate("ar", "agentInviteNeedsOwner", { owners: ar.owners }), "أضف المالك في «سجل الملاك» أولًا، ثم ادعُ وكيله.");
});
test("E-23: الجرس يقول لقارئ الشاشة إن فيه جديدًا", () => {
  assert.match(app, /aria-label=\{message\(notifications\.unread > 0 \? "alertsUnread" : "alerts"\)\}/);
  assert.ok(ar.alertsUnread.startsWith(ar.alerts) && en.alertsUnread.startsWith(en.alerts), "الاسم نفسه أولًا");
});
test("D-09: كل رسالة خطأ بلون الخطأ لا بشكل الإرشاد", () => {
  // نافذة «تأكيد الإزالة» في stable-admin-ui سؤال لا خطأ (div)، فتبقى بلون الإرشاد.
  for (const file of ["src/terms-ui.tsx", "src/session-renew-ui.tsx", "src/layers-ui.tsx", "src/stable-admin-ui.tsx"]) assert.doesNotMatch(read(file), /<p className="notice" role="alert"/, file);
});
test("D-18 وD-21 وD-25: «إلغاء» بنمط الأزرار، والزر المعطّل بلا مؤشر انتظار، ومساحة اللمس 44", () => {
  assert.match(layers, /<button type="button" className="button outline" disabled=\{busy\} onClick=\{\(\)=>navigate\("\/"\)\}>\{t\("cancel"\)\}/);
  const css = read("src/style.css");
  assert.match(css, /button:disabled \{\r?\n  opacity: 0\.5;\r?\n  cursor: not-allowed;/);
  assert.match(css, /\.error-banner > button \{[^}]*min-width: 44px;\r?\n  min-height: 44px;/);
  assert.match(css, /\.account-close\{[^}]*min-height:44px;min-width:44px;/);
  assert.match(read("src/landing.css"), /\.landing-dots button \{ width: 44px; height: 44px;/);
});
