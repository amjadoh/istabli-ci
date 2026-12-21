// إسطبلي (الجولة ٢٥): توحيد المسميات. كل قرار هنا من القاموس (dl/glossary.md) أو من تدقيق ٣٠ نوفمبر،
// والاستثناءات مكتوبة صراحةً مع سببها حتى لا يعود لفظ ملغى من باب آخر.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { FINANCE, FINANCE_EN } from "../functions/src/finance-terms";
import { serverMessages } from "../functions/src/server-messages";
import { GUIDE_SECTIONS } from "../src/help-content";

type Key = keyof typeof ar;
const arValues = Object.entries(ar) as [Key, string][];
const serverArabic = Object.entries(serverMessages).map(([key, row]) => [key, row.ar] as const);

/** يمنع اللفظ في قيم ar.ts ورسائل الخادم العربية، إلا في المفاتيح المستثناة بالاسم. */
function banned(pattern: RegExp, allowed: Partial<Record<string, string>> = {}) {
  const found = [...arValues, ...serverArabic]
    .filter(([key, value]) => pattern.test(value) && !allowed[key])
    .map(([key, value]) => key + ": " + value.slice(0, 80));
  assert.deepEqual(found, [], String(pattern));
  for (const key of Object.keys(allowed)) assert.ok(key in ar || key in serverMessages, "استثناء لمفتاح غير موجود: " + key);
}

test("المال: الدفعات المستلمة بدل «تحصيل»، ودخل الخيل وصافيه، والشهر المقفل", () => {
  // القاموس: «التحصيل» لا يبقى إلا في مهمة «تحصيل مستحقات الملاك اليوم» (FINANCE.taskCollection).
  banned(/تحصيل|تحصيلات|يحصّل|يحصل المستحقات|المحصّل/u);
  assert.equal(FINANCE.taskCollection, "تحصيل مستحقات الملاك اليوم");
  for (const [key, value] of Object.entries(en)) {
    // «collect» فعلًا في سياسة الخصوصية (جمع البيانات) وفي شروط الإيواء (يستلم المالك خيله) ليس من المال.
    assert.doesNotMatch(value, /\bcollections?\b|\bcollected\b|collects dues/i, key);
  }
  for (const row of Object.values(serverMessages)) assert.doesNotMatch(row.en, /\bcollections?\b|\bcollected\b/i, row.en);
  assert.equal(ar.recordPayment3, "تسجيل دفعة");
  assert.equal(ar.paymentReceived, "دفعة مستلمة");
  assert.equal(ar.receipt, "· سند الدفعة");
  // القاموس: «دخل الخيل»، والفرق «صافي الخيل» على قياس «صافي الشهر»؛ و«أرباح» ممنوعة.
  assert.equal(FINANCE.horseDue, "دخل الخيل");
  assert.equal(FINANCE.result, "صافي الخيل");
  assert.equal(FINANCE_EN.horseDue, "Horse income");
  assert.equal(FINANCE_EN.result, "Horse net");
  banned(/أرباح|(?<![\p{L}])ربح|خسارة/u, {
    termsCopy42: "شروط الاستخدام: حدود المسؤولية القانونية عن الخسارة، لا صافي الإسطبل",
  });
  // «مقفل / إقفال» للشهر، و«مغلق» تبقى لغير الشهر (فترة إقامة الخيل، نافذة، طلب).
  banned(/(?:الشهر|شهر|الأشهر|أشهر)\s+(?:ال)?مغلق|عند إغلاقه|وقت إغلاقه|كما كانت عند\s+الإغلاق/u);
  // «ملك الإسطبل» بدل «ملك خاص» التي توحي بملك مالك خيل.
  banned(/ملك خاص/u);
  assert.equal(ar.stableOwned, "ملك الإسطبل");
  // «غير مسددة» للمصروف (القاموس)، و«السداد الجزئي».
  banned(/لم تُسدّد|لم تسدد|الدفع الجزئي/u);
  // لا يُقال «تم السداد» لخيل لم يُسجَّل له سداد؛ بطاقة المالك تقول «لا متبقي».
  const card = readFileSync("src/owner-collection.tsx", "utf8");
  assert.doesNotMatch(card, /t\("paid3"\)/);
  assert.equal(ar.nothingOutstanding, "لا متبقي");
  assert.equal(en.nothingOutstanding, "Nothing outstanding");
});

test("المخزون: المتوفر، والصرف التلقائي، وصرف يدوي، وجرد المخزون، وبرنامج التغذية", () => {
  // القاموس يمنع «الرصيد» لكمية المخزن؛ «رصيد سابق» للمال قبل بدء التطبيق، و«رصيد البنك» نفي صريح في توقع النقد.
  banned(/الرصيد|رصيد(?!ًا افتتاحيًا| البنك| سابق)/u);
  // «الخصم» للمخزون صار «الصرف التلقائي». يبقى «يخصم» للمال (الدفعة المقدّمة، والمصروفات غير المسددة من توقع النقد).
  banned(/الخصم التلقائي|خصم التلقائي|خصم المخزون|وتفعيل الخصم|خُصمت|المخصومة|مواعيد الخصم/u);
  assert.equal(ar.confirmStockAndEnableDeductions, "تأكيد المتوفر وتفعيل الصرف التلقائي");
  assert.equal(ar.AppText25, ar.confirmStockAndEnableDeductions + " · {value1}");
  assert.equal(ar.exceptionalUse, ar.manualUse3);
  assert.equal(en.exceptionalUse, en.manualUse3);
  assert.equal(ar.reconcileActualQuantity, ar.countStock);
  assert.equal(en.reconcileActualQuantity, en.countStock);
  assert.equal(ar.AppText26, ar.countStock + " · {value1}");
  assert.equal(ar.skipAFeedingDay, "تخطي موعد تغذية");
  assert.equal(ar.feedingPlan, "برنامج التغذية");
  banned(/خطة التغذية|خطط التغذية|مطابقة الكمية|صرف استثنائي|مطابقة فعلية/u);
  // التعليمات والجولة تقتبس أسماء الأزرار كما هي.
  assert.ok(ar.ifAutomaticDeductionsAreOffUseConfirm.includes("«" + ar.confirmStockAndEnableDeductions + "»"));
  assert.ok(ar.ifThePhysicalQuantityDiffersFromThe.includes("«" + ar.countStock + "»"));
  assert.ok(ar.reviewFeedSupplementsAndStockCoverageUse.includes("«" + ar.countStock + "»"));
  assert.ok(ar.reviewFeedSupplementsAndStockCoverageUse.includes("«" + ar.mainButtonEditItem.split("|")[1] + "»"));
  const lessons = JSON.parse(readFileSync("src/help-lessons.json", "utf8")) as { id: string; target?: string; en?: { target?: string } }[];
  const issue = lessons.find(row => row.id === "issue")!;
  assert.equal(issue.target, ar.exceptionalUse);
  assert.equal(issue.en?.target, en.exceptionalUse);
});

test("الحجوزات والإيواء: طلب إيواء، وحالاته، وإرسال طلب الحجز، والخدمات والحجوزات", () => {
  // «طلب تسجيل خيل» صار «طلب إيواء»؛ «تسجيل الخيل» يبقى لإضافة الفريق خيلًا مباشرة (موافقة وتسجيل الخيل، رقم التسجيل).
  banned(/(?<![\p{L}])طلب تسجيل|طلبات تسجيل|(?<![\p{L}])تسجيل خيل(?!ه)|(?<![\p{L}])سجّل خيلك/u);
  assert.equal(ar.horseRegistrationRequest, "طلب إيواء خيل");
  // محدد الجولة يطابق اسم الزر الفعلي.
  assert.equal(ar.roundAddAriaLabelHorseRegistrationRequest, `.round-add[aria-label="${ar.horseRegistrationRequest}"]`);
  assert.equal(en.roundAddAriaLabelHorseRegistrationRequest, `.round-add[aria-label="${en.horseRegistrationRequest}"]`);
  assert.ok(ar.openYourProfileMenuAndChooseHorse.includes("«" + ar.requests2 + "»"));
  // الحالات: قبل فتح الطلب، وبعده، وبعد قبوله.
  assert.deepEqual([ar.pendingReview, ar.underReview, ar.registered], ["بانتظار المراجعة", "قيد المراجعة", "قُبل الطلب"]);
  banned(/تحت الدراسة/u);
  // الزائر ومالك الخيل يرسلان طلبًا ينتظر التأكيد؛ الفريق وحده «يؤكد الحجز».
  const services = readFileSync("src/services-ui.tsx", "utf8");
  assert.match(services, /mode === "staff" \? message\("confirmBooking"\) : message\("sendBookingRequest"\)/);
  assert.equal(ar.sendBookingRequest, "إرسال طلب الحجز ·");
  assert.equal(ar.servicesBookings, ar.servicesBookings2);
  assert.equal(en.servicesBookings, en.servicesBookings2);
  assert.equal(ar.yourStableVisits, "حجوزاتك في الإسطبل");
  // قرار أمجد د٤: العداد «خدمات تنتظر التأكيد»، و«بانتظار التأكيد» حالة طلب المالك.
  assert.equal(ar.servicesToConfirm, "خدمات تنتظر التأكيد");
  const push = readFileSync("functions/src/push-events.ts", "utf8");
  assert.doesNotMatch(push, /طلبات تسجيل الخيل|horse registration requests/i);
});

test("الأعضاء: مالك الإسطبل ونائبه، ونوع العضوية، وإزالة العضو، وصندوق البلاغات، وتسجيل الدخول", () => {
  // القاموس: «مالك الإسطبل / نائب مالك الإسطبل»؛ «مدير» و«صاحب الإسطبل» ممنوعتان. «إدارة المنصة» جهة أخرى وتبقى.
  banned(/(?<![\p{L}])(?:ال|لل|و|ل)?مدير|صاحب الإسطبل/u);
  assert.equal(ar.stableOwner2, "مالك الإسطبل أو نائبه");
  // قرار أمجد د٣: «نوع العضوية» في كل موضع ظاهر، و«Membership type» بالإنجليزية.
  banned(/صفة العضو|صفتك|صفة معروفة|نوع حسابك|(?<![\p{L}])الصفة(?![\p{L}])/u, {
    toJoinAs: "«للانضمام بصفة» تعبير عربي معناه «بوصف»، لا اسم للمفهوم",
    onlyThePlatformAdministratorSeesThisAdd: "«بصفتك مشرف المنصة» بمعنى «بوصفك»، وهي شاشة مشرف المنصة لا عضوية إسطبل",
  });
  assert.equal(ar.changeMembershipType2, "تغيير نوع العضوية");
  assert.equal(ar.searchByNameEmailOrMembershipType, "ابحث بالاسم أو البريد أو نوع العضوية");
  // القاموس: «موظف» نوع العضوية، وبالاسم نفسه في الدعوة.
  assert.equal(ar.staffMember, "موظف");
  banned(/موظف التشغيل/u);
  // «إزالة العضو» زر واحد ونافذته.
  assert.equal(ar.removeMember, "إزالة العضو");
  banned(/حذف العضو/u);
  // صندوق البلاغات: الزر والقسم والتعليمات باسم واحد؛ وحالة البلاغ «تم الحل» في كل مكان.
  assert.equal(ar.appReports, ar.reportsInbox);
  assert.equal(en.appReports, en.reportsInbox);
  assert.deepEqual([ar.resolved2, ar.resolved3], [ar.resolved, ar.resolved]);
  banned(/بلاغات التطبيق|عولج|تمت المعالجة/u);
  // إيقاف الإسطبل مؤقتًا وحالته، والصفحة غير المنشورة «مسودة».
  assert.deepEqual([ar.suspendStable, ar.suspended], ["إيقاف الإسطبل مؤقتًا", "موقوف مؤقتًا"]);
  banned(/تعليق الإسطبل|سبب التعليق|(?<![\p{L}])تعليق \{/u);
  assert.equal(ar.unpublished2, "مسودة");
  // «تسجيل الدخول» واحد في الرأس وشريط التنقل، و«الدخول بالبصمة».
  assert.equal(ar.memberSignIn, ar.signIn);
  assert.equal(en.memberSignIn, en.signIn);
  assert.equal(ar.restoringYourAccount, ar.restoreAccount + "…");
  assert.equal(ar.continueWithBiometrics, "متابعة " + ar.renewSignInWithBiometrics);
  banned(/ملف المالك/u);
});

test("التنقل والجولة: عنوان الصفحة باسم زرها، والجولة تسمي أزرار الشريط والقائمة كما هي", () => {
  const nav = readFileSync("src/role-navigation.tsx", "utf8");
  const app = readFileSync("src/App.tsx", "utf8");
  // الشريط الفعلي لكل فئة كما في role-navigation.tsx.
  assert.match(nav, /role==="owner" \|\| role==="viewer"\) return \["dashboard","horses","stables","services","more"\]/);
  assert.match(nav, /role==="visitor"\) return \["services","bookings","stables","more"\]/);
  assert.match(nav, /return \["dashboard","horses","inventory","services","expenses"\]/);
  const list = (names: string[]) => names.slice(0, -1).join("، و") + "، و" + names[names.length - 1];
  const owner = [ar.home, ar.myHorses, ar.stableDirectory, ar.servicesBookings2, ar.myAccount];
  assert.equal(ar.useTheBottomBarForHomeMy2, "من شريط التنقل: " + list(owner) + ".");
  assert.equal(ar.useTheBottomBarForHomeMy, ar.useTheBottomBarForHomeMy2);
  assert.equal(ar.useTheBottomBarForServicesMy, "من شريط التنقل: " + list([ar.servicesBookings2, ar.myBookings, ar.stableDirectory, ar.myAccount]) + ".");
  const staff = [ar.home, ar.horses, ar.inventory, ar.servicesBookings2, ar.finance];
  assert.equal(ar.useTheBottomBarForHomeHorses, "من شريط التنقل تنتقل بين " + staff.slice(0, -1).join(" و") + " و" + staff[4] + ".");
  // قائمة الاسم لغير الفريق: كل عنصر يُذكر باسم زره.
  for (const label of [ar.activityLog, ar.notifications, ar.sendAReport, ar.accountDetailsAndSettings, ar.help, ar.appTour, ar.stableDirectory])
    assert.ok(ar.tapYourNameToOpenHelpApp.includes(label), label);
  // القاموس: أسماء الصفحات الرئيسية، المالية، الإشعارات، حسابي؛ والعنوان يساوي اسم زر الشريط.
  assert.match(app, /dashboard: message\("home"\),/);
  assert.match(app, /expenses: message\("finance"\),/);
  assert.equal(ar.alerts, ar.notifications);
  assert.equal(en.alerts, en.notifications);
  assert.equal(ar.headerAriaLabelAlerts, `header [aria-label="${ar.alerts}"]`);
  assert.equal(en.headerAriaLabelAlerts, `header [aria-label="${en.alerts}"]`);
  assert.equal(ar.accountDetailsAndSettings, ar.myAccount);
  assert.equal(en.accountDetailsAndSettings, en.myAccount);
  // رابط الرجوع من صفحة الإسطبل باسم «دليل الإسطبلات».
  assert.doesNotMatch(readFileSync("src/layers-ui.tsx", "utf8"), /label=\{t\("stables"\)\}/);
  banned(/بيانات حسابي والإعدادات|تنبيهاتك|التنبيهات وآخر|الحساب والمساعدة|المصاريف|دخول الأعضاء|استعادة الحساب|استعادة حسابك|تجديد الدخول|المتابعة بالبصمة/u, {
    label1FeesMonthlyBoardingFeesAreDue: "نموذج شروط إيواء يحرره الإسطبل بلغته («على حساب المالك… المصاريف»)، ليس اسم صفحة",
  });
  for (const [key, value] of Object.entries(en)) assert.doesNotMatch(value, /Account details and settings|Renew sign-in with biometrics|Member sign-in|Your alerts/, key);
});

test("التعليمات المصورة تسمي الأزرار بأسمائها بعد التوحيد", () => {
  // إسطبلي: زر «سجل الملاك» صار بالإنجليزية «Owner records» في الجولة ٢٥، فبقيت التعليمة على «Owners» ولم يجد التقاط الصور الزر.
  const lessons = JSON.parse(readFileSync("src/help-lessons.json", "utf8")) as { id: string; target?: string; en?: { target?: string } }[];
  for (const row of lessons.filter(row => row.id === "owners")) {
    assert.equal(row.target, ar.owners);
    assert.equal(row.en?.target, en.owners);
  }
});

test("«المستحق حتى اليوم» لبطاقة مالك الخيل، و«استحق» للوحة مالك الإسطبل وتعليماتها", () => {
  // إسطبلي: كان الإيداع 876f208 قد جعل FINANCE.due «استحق»، فصار لفظ واحد برقمين: بطاقة مالك الخيل والتصدير
  // يعرضان غير المسدَّد مما حلّ (HorseStatement.due)، ولوحة «مستحقات ملاك الخيل» تعرض بـ«استحق» كل ما حلّ مسدَّدًا وغير مسدَّد.
  // اسم البطاقة اعتمده أمجد ٢٩ نوفمبر، وتعارضه مع القاموس معروض عليه ولم يُحسم؛ فلا يُحظر هنا.
  assert.equal(FINANCE.due, "المستحق حتى اليوم");
  assert.equal(FINANCE_EN.due, "Due to date");
  assert.equal(ar.due, "استحق");
  assert.notEqual(FINANCE.due, ar.due);
  // تعليمات اللوحة تسمي «استحق» بلفظها في الشاشة، لا باسم بطاقة مالك الخيل.
  const home = GUIDE_SECTIONS.find(s => s.id === "home")!;
  const step = home.topics.flatMap(topic => topic.steps).find(text => text.startsWith("في «مستحقات ملاك الخيل»"));
  assert.ok(step, "خطوة تعليمات «مستحقات ملاك الخيل»");
  assert.ok(step.includes("«استحق»"), step);
  assert.doesNotMatch(step, /المستحق حتى اليوم/u);
  assert.match(readFileSync("src/help-content.ts", "utf8"), /t\("helpcontentText6", \{value1: t\("due"\)/);
  // لوحة مالك الإسطبل لا تستعمل اسم بطاقة مالك الخيل.
  const board = readFileSync("src/home-finance.tsx", "utf8");
  assert.match(board, /t\("due"\)/);
  assert.doesNotMatch(board, /FINANCE\.due/);
});

test("أرقام الواجهة لاتينية: لا تنسيق بأرقام هندية في الشاشات", () => {
  // إسطبلي (الجولة ٢٥): عنوان التقرير الشهري ورصيد الزائر وعدد الأشخاص كانت وحدها بأرقام هندية بجوار مبالغ لاتينية.
  const files = (readdirSync("src", { recursive: true }) as string[]).filter(f => /\.(ts|tsx)$/.test(f)).map(f => "src/" + f.replace(/\\/g, "/"));
  assert.ok(files.length > 50);
  for (const file of files) assert.doesNotMatch(readFileSync(file, "utf8"), /nu-arab/, file);
});
