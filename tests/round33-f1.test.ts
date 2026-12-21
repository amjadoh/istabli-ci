// إسطبلي (الجولة ٣٣، مسار الواجهة ١): سؤال «تجاهل ما كتبته؟» أمامك أينما كنت (م١-06)، وزر «حفظ» في الدفعة (م١-05)، وخطأ الحفظ
// يُمرَّر إليه ونوافذ الرجوع (A-13، E-27)، وأزرار الاختيار وترتيب الحقول وزر «شراء» (V-09، V-08، B-07)، وصفة «اختر الإسطبل» (ج-01)،
// والبقاء في الصفحة بعد تغيير اللغة (ج-03)، والجوال في «بيانات العضوية» (B-03)، وربط الوكيل، والتقارير (B-06، B-09)، وقائمة الخيل
// الفارغة وطلب الإيواء للزائر (A-23، C-15)، وعنوان الخدمات، و«أنشئ إسطبلك» (D-08)، ونافذة الدخول للتسجيل (D-02)، وألوان الأخطاء (D-09).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyState, type State } from "../functions/src/domain";
import { businessDay } from "../functions/src/dates";
import { HorseAccount, LEAVE_ASK_STYLE, LeaveAsk, revealLeaveAsk } from "../src/account-ui";
import {
  LANGUAGE_RESUME_KEY, horseListEmpty, inviteOwnerChoices, languageSwitching, membershipRoleLabel, ownerLinkOptions,
  saveLanguageResume, stockItemNeedsPurchase, takeLanguageResume,
} from "../src/stable-fields";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const read = (file: string) => readFileSync(file, "utf8");
const app = read("src/App.tsx");
const between = (text: string, from: string, to: string) => text.slice(text.indexOf(from), text.indexOf(to, text.indexOf(from)));

test("م١-06: «تجاهل ما كتبته؟» ملتصق بأعلى ما يُرى من النافذة، ويُمرَّر إليه ويُركَّز «متابعة الكتابة» عند فتحه", () => {
  const html = renderToStaticMarkup(createElement(LeaveAsk, { onKeep: () => {}, onDiscard: () => {} }));
  assert.deepEqual(LEAVE_ASK_STYLE, { position: "sticky", top: 0, zIndex: 5 });
  assert.match(html, /^<div style="position:sticky;top:0;z-index:5" class="notice warning leave-ask" role="alertdialog"/);
  assert.match(html, /<button type="button" class="button outline" data-leave-keep="">متابعة الكتابة<\/button>/);
  // عند الفتح: تمرير إليه ثم تركيز الزر الآمن.
  const calls: string[] = [];
  const keep = { focus: (o: unknown) => calls.push("focus:" + JSON.stringify(o)) };
  revealLeaveAsk({
    scrollIntoView: ((o: unknown) => calls.push("scroll:" + JSON.stringify(o))) as HTMLElement["scrollIntoView"],
    querySelector: ((selector: string) => selector === "[data-leave-keep]" ? keep : null) as HTMLElement["querySelector"],
  });
  assert.deepEqual(calls, ['scroll:{"block":"nearest"}', 'focus:{"preventScroll":true}']);
  revealLeaveAsk(null);
  const source = read("src/account-ui.tsx");
  assert.match(source, /useEffect\(\(\) => \{ revealLeaveAsk\(box\.current\); \}, \[\]\);/);
  assert.match(source, /<div ref=\{box\} style=\{LEAVE_ASK_STYLE\}/);
  // المكون نفسه في نماذج FormView وفي نموذج الدفعة (داخل الكشف وعلى نافذته).
  assert.match(app, /\{formLeave && <LeaveAsk /);
  assert.match(app, /\{accountLeave !== null && <LeaveAsk /);
  assert.match(source, /\{leaveAsk && <LeaveAsk /);
});

test("م١-05: زر حفظ نموذج الدفعة «حفظ» (المفتاح save)، وتصحيح الدفعة كما هو", () => {
  const s: State = emptyState();
  const day = businessDay(new Date().toISOString());
  s.horses = [{ id: "h1", name: "نجمة", ownerId: "o1", ownerName: "فهد", status: "boarding", entryDate: day.slice(0, 7) + "-01",
    dueDate: day.slice(0, 7) + "-01", paymentTiming: "start", billingPolicy: "full_month", boardingFee: 1000 }];
  const html = renderToStaticMarkup(createElement(HorseAccount, { state: s, horse: s.horses[0], canPay: true, initialView: "pay", onPay: async () => {} } as Parameters<typeof HorseAccount>[0]));
  assert.match(html, /<button class="button gold"[^>]*type="submit">حفظ<\/button>/);
  assert.doesNotMatch(html, /تأكيد استلام المبلغ/);
  assert.match(read("src/account-ui.tsx"), /\{busy \? t\("saving"\) : editing \? t\("savePaymentCorrection"\) : t\("save"\)\}/);
});

test("A-13 وE-20: بعد فشل الحفظ يُمرَّر إلى رسالة الخطأ في النموذج، وهي بلون الخطأ", () => {
  assert.match(app, /const formErrorRef = useRef<HTMLParagraphElement>\(null\);/);
  assert.match(app, /useEffect\(\(\) => \{ if \(form && error\) formErrorRef\.current\?\.scrollIntoView\(\{ block: "nearest" \}\); \}, \[error, form\]\);/);
  assert.match(app, /<p ref=\{formErrorRef\} className="notice error" role="alert">/);
});

test("E-27: الجولة والبلاغ والدخول ونافذة الصنف في overlays وcloseTop ومعالج أندرويد بالترتيب نفسه", () => {
  assert.match(app, /const overlays = \[tourOpen, reportOpen, loginOpen, helpOpen, feedbackOpen, releaseOpen, accountMenuOpen, !!accountHorseId, !!form, !!detail, stockItemOpen\];/);
  assert.match(app, /const stockItemOpen = !!stockItem && tab === "inventory";/);
  const order = (text: string, names: string[]) => names.map((name) => text.indexOf(name)).every((at, i, all) => at >= 0 && (i === 0 || at > all[i - 1]));
  const top = between(app, "closeTop.current = () => {", "return true;\n");
  // إسطبلي (الجولة ٣٣ الإصلاح، D-02): إغلاق نافذة الدخول بلا دخول عبر closeLogin (يُنسي نية «إسطبل») بدل setLoginOpen(false) مباشرة.
  assert.match(app, /const closeLogin = \(\) => \{ startIntent\.set\(""\); setLoginOpen\(false\); \};/);
  assert.ok(order(top, ["if (tourOpen) closeTour()", "else if (reportOpen) setReportOpen(false)", "else if (loginOpen) { if (signInBusy) return false; closeLogin(); }",
    "else if (helpOpen)", "else if (detail) setDetail(null)", "else if (stockItemOpen) setStockItem(\"\")"]), top);
  const back = between(app, 'NativeApp.addListener("backButton"', "return () => {");
  assert.ok(order(back, ["if (tourOpen) { closeTour(); return; }", "if (reportOpen) { setReportOpen(false); return; }",
    "if (loginOpen) { if (!signInBusy) closeLogin(); return; }", "if (helpOpen)", "else if (detail) setDetail(null);",
    "else if (stockItemOpen) setStockItem(\"\");", "else void NativeApp.minimizeApp();"]), back);
  assert.match(app, /accountDirty, tourOpen, reportOpen, loginOpen, signInBusy, stockItemOpen\]\);/);
});

test("«من دفع قيمة الفاتورة للطبيب أو الجهة؟» أزرار اختيار بالخيارات والقيم نفسها؛ V-09: النوع قبل الاسم؛ V-08: الكمية قبل الجداول", () => {
  assert.match(app, /fields: horseExpenseFields\(h, \(day\) => ownerOnDate\(s, h, day\)\?\.name \|\| ""\)\.map\(\(f\) => f\.name === "paidBy" \? \{ \.\.\.f, choice: true \} : f\),/);
  assert.match(app, /execute\(\{ action: "expense\.save", data: horseExpensePayload\(h\.id, d, \(day\) => ownerOnDate\(s, h, day\)\?\.name \|\| ""\) \}\)/);
  const view = between(app, "function FormView(", "\n}\n");
  assert.match(view, /f\.choice && f\.options && !f\.readOnly && !locks\[f\.name\] \? \(/);
  assert.match(view, /<fieldset className="field field-choice" key=\{f\.name\}>/);
  assert.match(view, /<input type="radio" name=\{"choice-" \+ f\.name\} value=\{id\} checked=\{String\(v\[f\.name\] \?\? f\.options!\[0\]\?\.\[0\] \?\? ""\) === id\} onChange=\{\(\) => update\(f\.name, id\)\} \/>/);
  // V-09: «＋ مصروف»: نوع المصروف ثم الاسم.
  const expense = between(app, "const expenseForm = (e?: Row) =>", "values: e");
  assert.ok(expense.indexOf('name: "expenseKind"') < expense.indexOf('name: "name"'));
  assert.ok(expense.indexOf('name: "name"') < expense.indexOf('name: "mealTypeId"'));
  // V-08: جداول تواريخ «صرف يدوي» تحت الحقول (extraBelow) قبل زر الحفظ.
  const move = between(app, "const move = (m: Row, type: string) =>", "const reconcileStock");
  assert.match(move, /extraBelow: type === "remove" && m\.autoFeedingFrom \?/);
  assert.doesNotMatch(move, /\bextra:/);
  assert.ok(view.indexOf("{form.extraBelow}") > view.indexOf("{form.fields") && view.indexOf("{form.extraBelow}") < view.indexOf('type="submit"'));
});

test("B-07: نافذة صنف حالته «يحتاج شراء» فيها زر «شراء» يستدعي purchase(m) نفسه", () => {
  assert.equal(stockItemNeedsPurchase(5, { shortage: 2 }), true);
  assert.equal(stockItemNeedsPurchase(5, { shortage: 0 }), false);
  assert.equal(stockItemNeedsPurchase(0, { shortage: 3 }), false, "«نفد المخزون»");
  assert.equal(stockItemNeedsPurchase(-1, { shortage: 3 }), false, "«نقص يحتاج تحقق»");
  assert.equal(stockItemNeedsPurchase(5, undefined), false);
  // إسطبلي (الجولة ٣٣ الإصلاح، المراجع ٧): الزر بشرط «للشراء» (stockItemToBuy) فيظهر لما «نفد» أيضًا؛ stockItemNeedsPurchase بقي لنص الحالة وحده.
  assert.match(app, /\{stockItemToBuy\(m, stockNeeds\.items\.find\(i => i\.id === m\.id\)\) && <Button kind="gold" onClick=\{\(\) => purchase\(m\)\}>\{message\("buy"\)\}<\/Button>\}/);
  assert.match(app, /: stockItemNeedsPurchase\(m\.currentStock, stockNeeds\.items\.find\(i => i\.id === m\.id\)\) \? message\("purchaseNeeded"\) :/);
});

test("ج-01: «اختر الإسطبل»: primary true «مالك الإسطبل»، وfalse «نائب مالك الإسطبل»، وبلا قيمة بلا تسمية", () => {
  assert.equal(membershipRoleLabel({ role: "admin", primary: true }), "مالك الإسطبل");
  assert.equal(membershipRoleLabel({ role: "admin", primary: false }), "نائب مالك الإسطبل");
  assert.equal(membershipRoleLabel({ role: "admin" }), "");
  assert.equal(membershipRoleLabel({ role: "admin", primary: undefined }), "");
  const service = read("src/service.ts");
  assert.match(service, /export const membershipPrimary = \(value: unknown\): boolean \| undefined => value === true \? true : value === false \? false : undefined;/);
  assert.match(service, /primary: membershipPrimary\(d\.data\(\)\.primary\)/);
});

test("ج-03: تغيير اللغة يحفظ الصفحة المفتوحة، ويعود إليها الحساب نفسه في الإسطبل نفسه (ولا يُنقل مشرف المنصة إلى «إدارة المنصة»)", () => {
  const store = new Map<string, string>();
  const session = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } };
  assert.equal(languageSwitching("en", { getItem: () => "ar" }), true, "اختار العربية والواجهة بالإنجليزية");
  assert.equal(languageSwitching("ar", { getItem: () => "ar" }), false, "إعادة تحميل عادية");
  assert.equal(languageSwitching("ar", { getItem: () => null }), false);
  assert.equal(languageSwitching("ar", { getItem: () => { throw new Error("blocked"); } }), false);
  const href = "https://app.example/";
  saveLanguageResume({ who: "u1|s1", tab: "more", stableViewUid: "u1", href }, session);
  assert.equal(JSON.parse(store.get(LANGUAGE_RESUME_KEY)!).tab, "more");
  assert.deepEqual(takeLanguageResume(session, href), { who: "u1|s1", tab: "more", stableViewUid: "u1", href });
  assert.equal(takeLanguageResume(session, href), null, "تُقرأ مرة واحدة");
  saveLanguageResume({ who: "u1|s1", tab: "more", stableViewUid: "u1", href }, session);
  assert.equal(takeLanguageResume(session, href + "stables"), null, "فتح عنوان آخر لا يعيد الصفحة");
  assert.equal(store.has(LANGUAGE_RESUME_KEY), false, "ويُمحى");
  store.set(LANGUAGE_RESUME_KEY, "{broken");
  assert.equal(takeLanguageResume(session, href), null);
  // App: الحفظ عند مغادرة الصفحة بسبب اللغة وحدها، والقراءة مرة عند التحميل، والعودة للصفحة والبقاء في الإسطبل.
  assert.match(app, /const languageResumeAtLoad = takeLanguageResume\(\);/);
  assert.match(app, /const \[stableViewUid, setStableViewUid\] = useState\(\(\) => languageResumeAtLoad\?\.stableViewUid \|\| ""\);/);
  assert.match(app, /if \(prevUid\.current && languageSwitching\(language\)\) saveLanguageResume\(\{ who: prevUid\.current, tab: tabRef\.current, stableViewUid: stableViewRef\.current, href: location\.href \}\);/);
  assert.match(app, /window\.addEventListener\("pagehide", keepPage\);/);
  assert.match(app, /const resumed = who && resumeTab\.current\?\.who === who \? resumeTab\.current\.tab : who && lang\?\.who === who \? lang\.tab : "";/);
  assert.match(app, /const platformHome = isPlatformAdmin && route\.name === "home" && stableViewUid !== stables\.uid;/);
});

test("B-03: الجوال إلزامي عند تسجيل عضو جديد وحده، لا في «بيانات العضوية»", () => {
  const form = between(app, "const memberForm = (u?: Row, o?: Row) =>", "submit: (d) => member(");
  assert.match(form, /name: "phoneNumber",\s*label: message\("mobileNumber2"\),\s*type: "tel",\s*required: !u,/);
  assert.match(form, /\.\.\.\(!u\s*\?\s*\[\s*\{\s*name: "email",[^]*?required: true,/);
});

test("ربط الوكيل: «وكيل المالك» يرى سجلات الملاك المربوطة بحساب في نموذج العضوية وفي الدعوة، وغيره غير المربوطة وحدها", () => {
  const owners = [
    { id: "o1", displayName: "فهد", linkedUserId: "u_fahad" },
    { id: "o2", displayName: "سعد" },
    { id: "o3", displayName: "خالد", linkedUserId: "u_member" },
  ];
  assert.deepEqual(ownerLinkOptions(owners, "viewer", "u_member").map(([id]) => id), ["", "o1", "o2", "o3"]);
  assert.deepEqual(ownerLinkOptions(owners, "owner", "u_member").map(([id]) => id), ["", "o2", "o3"]);
  assert.deepEqual(ownerLinkOptions(owners, "owner", undefined).map(([id]) => id), ["", "o2"]);
  assert.equal(ownerLinkOptions(owners, "owner")[0][1], "بدون ربط");
  const form = between(app, "const memberForm = (u?: Row, o?: Row) =>", "submit: (d) => member(");
  assert.match(form, /options: ownerLinkOptions\(s\.owners, "owner", u\?\.id\),\s*optionsFor: \(v\) => ownerLinkOptions\(s\.owners, v\.role, u\?\.id\),/);
  assert.match(between(app, "function FormView(", "\n}\n"), /\.map\(\(f\) => f\.optionsFor \? \{ \.\.\.f, options: f\.optionsFor\(v\) \} : f\)/);
  // الدعوة (InvitesPanel): بعد اختيار «وكيل المالك» تظهر السجلات المربوطة، والمحذوف والمعطّل لا يظهران.
  const invites = [...owners, { id: "o4", displayName: "محذوف", deleted: true }, { id: "o5", displayName: "معطّل", disabled: true, linkedUserId: "x" }];
  assert.deepEqual(inviteOwnerChoices(invites, "viewer").map((o) => o.id), ["o1", "o2", "o3"]);
  assert.deepEqual(inviteOwnerChoices(invites, "owner").map((o) => o.id), ["o2"]);
  assert.match(read("src/stable-admin-ui.tsx"), /const free = inviteOwnerChoices\(owners, role\);/);
});

test("B-06 وB-09: التقارير: سطر الإقفال التلقائي للشهر الجاري، وزر الحفظ خارج الطي، والتأكيد يقول «مرة واحدة»؛ و«سندات الشهر»", () => {
  const reports = between(app, '{isAdmin && tab==="reports" && <>', "</>}");
  // إسطبلي (الجولة ٣٣ الإصلاح، B-06): السطر لا يظهر لشهر حُفظ تقريره أو أُقفل (الشرط نفسه الذي يخفي زر الحفظ).
  assert.match(reports, /\{month === inventoryDay\.slice\(0, 7\) && monthReportOpen\(s, month\) && <p className="small muted report-auto-lock">\{message\("theCurrentMonthIsOpenItWill"\)\}<\/p>\}/);
  assert.match(reports, /\{monthReportOpen\(s, month\) &&\s*<Button kind="outline" onClick=\{saveMonthReport\}>/);
  assert.match(reports, /<Button kind="outline" onClick=\{saveMonthReport\}>\{message\("saveMonthlyReport"\)\}<\/Button>/);
  assert.ok(reports.indexOf("onClick={saveMonthReport}") < reports.indexOf("<MonthlyReports"), "قبل «تقرير الشهر» المطوي");
  assert.match(reports, /<MonthlyReports[^]*?admin=\{false\}[^]*?onSave=\{saveMonthReport\}/);
  assert.match(app, /message\("saveTodaySFiguresAndCostBreakdown"\) \+ " " \+ message\("reportSavedOnce"\),/);
  assert.match(app, /\{isStaff \? message\("monthReceiptsTab"\) : FINANCE\.payments\}/);
  assert.match(app, /income: isStaff \? message\("paymentsReceived"\) : FINANCE\.ownerStatement,/);
  assert.equal(ar.monthReceiptsTab, "سندات الشهر");
});

test("A-23 وC-15: «لا خيل بعد» مع زر الإضافة أو «طلب إيواء» حين لا بحث ولا تصفية، وطلب إيواء مباشر للزائر", () => {
  const base = { rows: 0, search: "", archived: false, horseFilter: "all", horseOwner: "all" };
  assert.equal(horseListEmpty(base), "none");
  assert.equal(horseListEmpty({ ...base, rows: 2 }), "");
  assert.equal(horseListEmpty({ ...base, search: "نج" }), "filtered");
  assert.equal(horseListEmpty({ ...base, horseFilter: "debt" }), "filtered");
  assert.equal(horseListEmpty({ ...base, horseOwner: "فهد" }), "filtered");
  assert.equal(horseListEmpty({ ...base, archived: true }), "filtered");
  assert.match(app, /<Empty text=\{message\("noHorsesYet"\)\} \/>\s*\{isStaff \? <Button kind="gold" onClick=\{\(\) => horseForm\(\)\}>\{message\("addHorse"\)\}<\/Button>\s*: ownerId \? <Button kind="gold" onClick=\{\(\) => newRequest\(\)\}>\{message\("boardingRequest"\)\}<\/Button> : null\}/);
  assert.match(app, /<Empty text=\{message\("noHorsesMatchYourSearchAndFilters"\)\} \/>/);
  // C-15: أسفل صفحة الخدمات للزائر.
  assert.match(app, /<BookingFlow state=\{s\} actor=\{a\} act=\{act\} mode="visitor" \/>\s*\{!previewing && <Button kind="outline" onClick=\{\(\) => \{ go\("requests"\); newRequest\(\); \}\}>\{message\("boardingRequest"\)\}<\/Button>\}/);
  assert.equal(ar.boardingRequest, "طلب إيواء");
  // V-19: زر بطاقة «ابدأ بإضافة أول خيل» (HomeFinance) يفتح نموذج إضافة الخيل.
  assert.match(app, /onReports=\{\(\)=>go\("reports"\)\} onAddHorse=\{\(\) => horseForm\(\)\} \/>\}/);
});

test("عنوان صفحة الخدمات للفريق «الخدمات والحجوزات» كاسمها في القاموس", () => {
  assert.equal(ar.servicesBookings2, "الخدمات والحجوزات");
  assert.match(app, /: <>\{heading\(message\("servicesBookings2"\)\)\}/);
  assert.doesNotMatch(app, /message\("servicesAndBookingsForOwnersAndVisitors"\)/);
});

test("«أنشئ إسطبلك»: «*» على كل حقل مطلوب، وحلقة تركيز واحدة بـ--brand-edge، و«الموقع على الخريطة» (D-08)", () => {
  const gate = read("src/stable-gate.tsx");
  const create = between(gate, '{shown === "create" && (', '{shown === "owner" && (');
  for (const key of ["stableName", "city", "logo", "locationOnMap"])
    // إسطبلي (الجولة ٣٣، فحص الواجهة ui-check/layers-ui-check): «*» من CSS (.stable-gate-req::after) لا نصًا في الوسم، فيبقى اسم الحقل «المدينة» كما هو.
    assert.match(create, new RegExp(`<span className="stable-gate-req">\\{t\\("${key}"\\)\\}</span>`), key);
  assert.match(read("src/stable-gate.css"), /\.stable-gate-req::after\{content:" \*";/);
  assert.match(create, /<span>\{t\("districtOptional"\)\}<\/span>/, "الحي اختياري بلا «*»");
  assert.match(create, /<DescriptionField label=\{t\("stableDescriptionAndServices"\)\}/);
  assert.doesNotMatch(gate, /t\("stableLocation"\)/);
  assert.equal(ar.locationOnMap, "الموقع على الخريطة");
  assert.equal(en.locationOnMap, "Location on map");
  assert.match(read("src/stable-gate.css"), /\.stable-gate \.stable-gate-card \.field :is\(input, textarea\):focus-visible \{\r?\n  outline: 3px solid var\(--brand-edge\);/);
});

test("D-02: أزرار إنشاء الإسطبل تفتح نافذة الدخول على «إنشاء حساب جديد» بملاحظة «أنشئ حسابك أولًا، ثم أنشئ إسطبلك.»", () => {
  const signIn = read("src/sign-in-ui.tsx");
  assert.match(signIn, /initialMode = "signin", onDemo, onDone, onBusy \}/);
  assert.match(signIn, /const \[mode, setMode\] = useState<Mode>\(initialMode\),/);
  // الملاحظة تظهر في وضع «إنشاء حساب جديد» حين يُفتح عليه (كانت في وضع الدخول وحده).
  // إسطبلي (الجولة ٣٣ الإصلاح، المراجع ٤): ملاحظتان كل واحدة بوضعها (registerNote للتسجيل وnote للدخول)، فمن انتقل إلى الدخول يرى ملاحظة الدخول.
  assert.match(between(signIn, '{mode === "register" && (', '{mode === "reset" && ('), /\{registerNote && <p className="muted small sign-in-note">\{registerNote\}<\/p>\}/);
  assert.doesNotMatch(between(signIn, '{mode === "register" && (', '{mode === "reset" && ('), /\{note\}/);
  assert.match(app, /startIntent\.set\(audience\); setLoginRegister\(audience === "stable"\); setLoginOpen\(true\);/);
  assert.match(app, /onStart=\{\(\) => \{ startIntent\.set\("stable"\); setLoginRegister\(true\); setLoginOpen\(true\); \}\}/);
  // إسطبلي (الجولة ٣٣ الإصلاح، المراجع ٤): ملاحظة الدخول ثابتة، وملاحظة التسجيل من «سجّل إسطبلك» وحده.
  assert.match(app, /note=\{message\("alreadyAMemberSignInWithThe"\)\} registerNote=\{loginRegister \? message\("createAccountThenStable"\) : undefined\}\s*initialMode=\{loginRegister \? "register" : "signin"\}/);
  // (الجولة ٣٣ الإصلاح، D-02): «تسجيل الدخول» في الرأس والشريط ينسى نية «إسطبل».
  assert.equal(app.match(/startIntent\.set\(""\); setLoginRegister\(false\); setLoginOpen\(true\)/g)!.length, 2);
  // كل فتح آخر لنافذة الدخول بوضع الدخول.
  const opens = app.match(/setLoginOpen\(true\)/g)!.length, explicit = app.match(/setLoginRegister\((false|true|audience === "stable")\); setLoginOpen\(true\)/g)!.length;
  assert.equal(opens, explicit);
  assert.equal(ar.createAccountThenStable, "أنشئ حسابك أولًا، ثم أنشئ إسطبلك.");
});

test("D-09: رسائل الخطأ role=\"alert\" في ملفات المسار بصنف «notice error»", () => {
  for (const file of ["src/stable-gate.tsx", "src/sign-in-ui.tsx", "src/account-ui.tsx", "src/stable-admin-ui.tsx"]) {
    const alerts = read(file).match(/<p[^>]*role="alert"[^>]*>/g) || [];
    assert.ok(alerts.length > 0, file);
    for (const tag of alerts) assert.match(tag, /className="notice error"/, `${file}: ${tag}`);
  }
  for (const tag of app.match(/<p[^>]*role="alert"[^>]*>/g) || [])
    assert.match(tag, /className="(notice error|notice warning|value-negative)"/, tag);
});

// إسطبلي (D-021، T-036، ٢١ ديسمبر): حكم قائد الجولة ٣٣ (عدّ كل مؤكد) انلغى: التنبيه يعدّ الحجوزات الجاية برسوم بدالة الخادم نفسها.
test("مراجعة ٨ (انلغت بـT-036): التنبيه يعدّ الحجوزات بدالة الخادم (ownerTransferNeed)، لا عدّ المؤكد في الواجهة", () => {
  const ui = read("src/billing-start.tsx");
  assert.match(ui, /const need = ownerTransferNeed\(state, old, today\);/);
  assert.doesNotMatch(ui, /b\.status === "confirmed"\)\.length/);
});

test("مربعات بطاقة الخيل بعملتها «ر.س» كبقية المربعات، وأزرار «شراء <صنف>» تلتف (B-40)", () => {
  const finance = read("src/finance-ui.tsx");
  assert.match(finance, /<small>\{label\}<\/small>\s*\{\/\*[^*]*\*\/\}\s*<b>\{amount\(value\)\} <small>\{t\("currency"\)\}<\/small><\/b>/);
  assert.match(finance, /<b>\{amount\(f\.total\)\} <small>\{t\("currency"\)\}<\/small><\/b>/);
  assert.doesNotMatch(finance, /<b>\{amount\((value|f\.total)\)\}<\/b>/);
  assert.match(app, /<section className="card stock-purchase-entry"><div className="actions wrap">/);
});
