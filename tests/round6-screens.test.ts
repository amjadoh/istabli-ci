// إسطبلي (الجولة السادسة، الدفعة ب، D-131): قواعد الشاشات ونصوصها (31، 33، 34، 35، 38، 39، 44، 46، 49، 53، 54، 55، 57، 65، 66، 67، وأحكام الدفعة).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { sameNamedHorse, setupBeforeHorse, shownAge } from "../src/app-rules";
import { recordableServices, requestMissing, slotNote } from "../src/service-rules";
import { requestsOrder } from "../src/list-order";
import { stockMovement, stockMovements } from "../src/stock-log";
import { atStableLimit } from "../src/stable-fields";
import { termsTemplate } from "../src/terms-templates";
import { tourSteps } from "../src/tour-steps";
import { ownerChangeWarning } from "../src/billing-start";
import { priceText, zeroChargeNote } from "../src/service-copy";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { applyCommand, emptyState, type State } from "../functions/src/domain";
import { BOOKING_STATUS } from "../functions/src/services";
import { MAX_STABLES_PER_ACCOUNT } from "../functions/src/stables";

// ملفات العرض بلا CSS، و`import.meta.env` (من Vite) فاضي.
registerHooks({ load: (url, context, next) => {
  if (url.endsWith(".css")) return { format: "module", source: "", shortCircuit: true };
  const out = next(url, context);
  return /\/src\/[\w-]+\.tsx?$/.test(url.split("?")[0]) && !url.includes("/functions/") && out.source ? { ...out, source: "import.meta.env ??= {};\n" + String(out.source) } : out;
} });
const plain = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/[\u2066-\u2069]/g, "").replace(/\s+/g, " ");
const read = (path: string) => readFileSync(path, "utf8");
const app = read("src/App.tsx"), services = read("src/services-ui.tsx");
const admin = { uid: "boss", role: "admin" as const, displayName: "المالك" };

test("31: الخدمة المجدولة على الخيل لا تُعرض للتسجيل اليدوي، والخادم يرفضها، وغير المجدولة تُعرض", () => {
  const shoe = { id: "shoe", kind: "horse", billing: "per_use", name: "حدوة", price: 150, unit: "time" }, wash = { ...shoe, id: "wash", name: "غسيل" };
  const horse = { id: "h", ownerId: "o", status: "boarding", services: [{ serviceId: "shoe", schedule: { days: [1], time: "08:00", mode: "confirm" } }, { serviceId: "wash" }] };
  const catalogue = [shoe, wash, { ...shoe, id: "off", active: false }, { ...shoe, id: "month", billing: "monthly" }];
  assert.deepEqual(recordableServices(catalogue, horse).map((x) => x.id), ["wash"]);
  assert.deepEqual(recordableServices(catalogue, { id: "h2" }).map((x) => x.id), ["shoe", "wash"]);
  const s = emptyState(); s.services = catalogue; s.horses = [{ ...horse, entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 100, feeding: [] }];
  assert.throws(() => applyCommand(s, admin, { action: "service.record", requestId: "record_1", data: { horseId: "h", serviceId: "shoe", quantity: 1, date: "2026-12-10", expectedUnitPrice: 150 } }, "2026-12-10T09:00:00Z"), /موعد الخدمة المجدولة/);
  assert.match(services, /const perUse = recordableServices\(catalogue, horse\);/);
});
test("33: ما ينتظر قرارًا فوق المنتهي أيًّا كان نوعه، وكل قسم بالأحدث", () => {
  const r = (id: string, requestType: string, status: string, createdAt: string) => ({ id, requestType, status, createdAt });
  const order = requestsOrder([r("old-service", "service_add", "approved", "2026-12-20"), r("timing", "timing_change", "pending", "2026-12-01"), r("boarding", "boarding", "awaiting_owner_approval", "2026-12-05"),
    r("new-done", "boarding", "rejected", "2026-12-22"), r("reviewing", "boarding", "reviewing", "2026-11-01")]).map((x) => x.id);
  assert.deepEqual(order, ["boarding", "timing", "reviewing", "new-done", "old-service"]);
  assert.match(app, /listedRequests\(s\.registrationRequests\)/);
});
test("44: سجل الصنف بالأحدث أولًا، والنقص باسمه وإشارته لا «صرف»", () => {
  const move = (id: string, at: string, extra: object) => ({ id, mealTypeId: "m", createdAt: at, amount: 1, ...extra });
  const rows = [move("c", "2026-12-22T10:00:00Z", { movementKind: "reconciliation", type: "remove", amount: 0.5 }), move("a", "2026-12-20T10:00:00Z", { movementKind: "purchase", type: "add" }),
    move("x", "2026-12-25T10:00:00Z", { mealTypeId: "other" }), move("b", "2026-12-24T10:00:00Z", { type: "remove", movementKind: "manual_issue" })];
  assert.deepEqual(stockMovements(rows, "m").map((x) => x.id), ["b", "c", "a"]);
  assert.deepEqual(stockMovement(rows[0]), { label: "نقص في الجرد", sign: "−" });
  assert.deepEqual(stockMovement(move("d", "", { movementKind: "reconciliation", type: "add", amount: 0 })), { label: "جرد مطابق", sign: "" });
  assert.equal(stockMovement(move("e", "", { movementKind: "feeding_activation", type: "add", previousBalance: 0 })).label, "تأكيد المتوفر");
  assert.equal(stockMovement(move("f", "", { movementKind: "feeding_activation", type: "remove", previousBalance: 27.5 })).label, "نقص في الجرد");
  assert.equal(stockMovement(rows[3]).label, ar.used2);
  assert.match(app, /displayQuantity\(t\.balance\)\} <Unit value=\{t\.unit \|\| m\.unit\} \/>/, "بوحدتها");
});
test("53: «متاح» لموعد قادم في خدمة غير موقوفة وفيه مكان، والفايت «انتهى»", () => {
  const now = Date.parse("2026-12-23T12:00:00+03:00"), s = { id: "v", capacity: 2 };
  assert.equal(slotNote(s, "2026-12-23", "11:00", 0, 0, now), "ended");
  assert.equal(slotNote(s, "2026-12-23", "13:00", 0, 0, now), "available");
  assert.equal(slotNote({ ...s, active: false }, "2026-12-23", "13:00", 0, 0, now), "slotClosed");
  assert.equal(slotNote(s, "2026-12-23", "13:00", 0, 2, now), "");
  assert.equal(slotNote(s, "2026-12-23", "11:00", 1, 1, now), "", "الحجز نفسه معروض");
});
test("46 و65: زر الطلب يقول ما ينقصه، والموعد يُسأل حين يختاره مالك الخيل وحده، والنموذج يتبع إعداد الإسطبل حين يصل", () => {
  const v = { horseName: "", age: "", timing: "", termsReady: true };
  assert.deepEqual(requestMissing(v), ["اسم الخيل", ar.age2]);
  const full = { ...v, horseName: "برق", age: "5 سنوات" };
  for (const dueTiming of ["start", "end", "", undefined]) assert.deepEqual(requestMissing({ ...full, dueTiming }), [], String(dueTiming));
  assert.deepEqual(requestMissing({ ...full, dueTiming: "owner_choice" }), [ar.boardingFeeDueDate]);
  assert.deepEqual(requestMissing({ ...full, dueTiming: "owner_choice", timing: "end" }), []);
  assert.deepEqual(requestMissing({ ...full, termsReady: false }), ["الموافقة على الشروط"]);
  assert.match(services, /loadingTiming = dueTiming === undefined;/); assert.match(services, /disabled=\{loadingTiming \|\| missing\.length > 0\}/);
  // العطل 65: كان النموذج يُنشأ مرة قبل وصول بطاقة الإسطبل ويبقى. الآن يُرسم مع كل تحديث، و«لم يصل بعد» غير «بلا إعداد».
  assert.match(app, /title: waitlist \? [^\n]+\n\s*boardingRequest: \{ waitlist \},/);
  assert.match(app, /dueTiming=\{stableSetup\(s\)\.dueTiming \|\| \(cardReady \? card\?\.boardingDueTiming \|\| "" : undefined\)\}/);
});
test("العطل 71: موعد مجدول بلا مبلغ يذكر سببه بدل «0.00»، وما له مبلغ أو أُلغي كما كان", () => {
  const slot = { id: "c", source: "scheduled", billing: "per_use", amount: 0, version: 0 };
  assert.equal(zeroChargeNote({ ...slot, coveredBy: "record_1" }), "محتسبة بالتسجيل اليدوي في اليوم نفسه");
  assert.equal(zeroChargeNote({ ...slot, pending: true }), "تنتظر التأكيد");
  assert.equal(zeroChargeNote({ ...slot, billing: "monthly" }), "شهرية ثابتة");
  for (const row of [{ ...slot, amount: 60, coveredBy: "record_1" }, { ...slot, amount: 60 }, { ...slot, cancelled: true }, { id: "r", source: "record", amount: 60 }, { id: "b", source: "booking", amount: 0 }]) assert.equal(zeroChargeNote(row), "");
  assert.match(services, /\{zeroChargeNote\(c\) \? <small className="muted">\{zeroChargeNote\(c\)\}<\/small> : <b/);
});
test("57: العمر كما كُتب يظهر للجميع، والرقم بتنسيقه", () => {
  assert.equal(shownAge("5 سنوات"), "5 سنوات"); assert.equal(shownAge(" 5 "), shownAge(5)); assert.match(shownAge("5"), /5/);
  assert.equal(shownAge(""), "—"); assert.equal(shownAge(undefined), "—");
  assert.doesNotMatch(app, /displayNumber\(r\.age\)/);
});
test("38: أول خيل في إسطبل لم يُجهَّز يمر على «جهّز إسطبلك»؛ والمجهّز، ومن له خيل، والموظف مباشرة", () => {
  const s = emptyState();
  assert.equal(setupBeforeHorse(s, true), true);
  assert.equal(setupBeforeHorse(s, false), false, "التجهيز لمالك الإسطبل ونائبه (P-065)");
  assert.equal(setupBeforeHorse({ ...s, settings: [{ id: "boarding", boardingDueTiming: "start" }] }, true), false);
  assert.equal(setupBeforeHorse({ ...s, horses: [{ id: "h" }] }, true), false);
  assert.doesNotMatch(app, /onClick=\{\(\) => horseForm\(\)\}/, "كل أزرار الإضافة تمر بالبوابة");
});
test("49: الحد يظهر قبل نموذج الإنشاء، لمن أنشأ ثلاثة إسطبلات وحده", () => {
  assert.equal(MAX_STABLES_PER_ACCOUNT, 3);
  const mine = { primary: true }, other = { primary: false };
  assert.equal(atStableLimit([mine, mine, mine, other]), true);
  assert.equal(atStableLimit([mine, mine, other, other, {}]), false);
  const gate = read("src/stable-gate.tsx");
  assert.ok(gate.indexOf("{limited ? <p") > 0 && gate.indexOf("{limited ? <p") < gate.indexOf("<form\n"));
});
test("عضو موقوف: رسالة باسم إسطبله قبل «أنشئ إسطبلك»", () => {
  const gate = read("src/stable-gate.tsx");
  assert.ok(gate.indexOf('t("membershipSuspendedOne"') < gate.indexOf('{shown === "create" && ('));
  assert.match(ar.membershipSuspendedOne, /موقوفة\. تواصل مع إدارة الإسطبل/);
  assert.match(read("src/service.ts"), /disabledStables = snap\.docs\.filter\(d => validStableId\(d\.id\) && d\.data\(\)\.disabled === true\)/);
});
test("خيلان بالاسم نفسه للمالك نفسه: تنبيه، ومالك آخر أو مؤرشف أو تعديل لا يغيّر الاسم بلا تنبيه", () => {
  const horses = [{ id: "a", name: "برق", ownerId: "o1", status: "boarding" }, { id: "b", name: "ريح", ownerId: "o1", status: "archived" }, { id: "c", name: "نجم", status: "private" }];
  const v = { name: "  برق ", ownerId: "o1", status: "boarding" };
  assert.equal(sameNamedHorse(horses, v)?.id, "a");
  assert.equal(sameNamedHorse(horses, { ...v, ownerId: "o2" }), undefined);
  assert.equal(sameNamedHorse(horses, { ...v, name: "ريح" }), undefined);
  assert.equal(sameNamedHorse(horses, v, "a"), undefined, "نفسه");
  assert.equal(sameNamedHorse([...horses, { id: "d", name: "برق", ownerId: "o1", status: "boarding" }], v, "d"), undefined, "اسم قائم لم يتغيّر");
  assert.equal(sameNamedHorse(horses, { name: "نجم", status: "private" })?.id, "c");
  assert.equal(sameNamedHorse(horses, { name: "", ownerId: "o1" }), undefined);
});
test("52 والأحكام: سؤال قبل الحفظ، ونوع العضوية للقراءة لمن له خيل، والسؤال يسقط إن تغيّرت القيم", () => {
  assert.match(app, /ask: \(d\) => u\?\.membershipApproved && d\.role !== u\.role \?/);
  assert.match(app, /memberTypeLocked\(live\.horses, live\.users\.find\(\(x\) => x\.id === u\.id\) \|\| u\) \? errorText\(new Error\(MEMBER_TYPE_HAS_HORSES\)\)/);
  assert.match(app, /const asking = !!asked && form\.ask\?\.\(\{ \.\.\.v, \.\.\.lockedValues \}, form\.requestId \|\| ""\) === asked;/);
  assert.match(app, /if \(!question\) onSubmit\(/);
});
test("تخطي الوجبة يظهر في بطاقة الخيل للإدارة والموظف وحدهما (P-056)", () => {
  assert.match(app, /\{isStaff && <SkippedMeals horse=\{h\} mealTypeId=\{meal\.id\} month=\{month\}\/>\}/);
});

test("34: جولة الموظف بلا صافي الخيل ولا تصحيح الدفعات، ودعوته لمالك خيل أو وكيله", () => {
  const body = (role: string, id: string) => tourSteps({ role, primary: true }).find((x) => x.id === id)!.body;
  assert.doesNotMatch(body("employee", "horse"), /صافي|تكلفة/); assert.match(body("admin", "horse"), /صافي/);
  assert.match(body("employee", "statement"), /لمالك الإسطبل أو نائبه/); assert.match(body("admin", "statement"), /لتصحيح دفعة أو إلغائها/);
  assert.doesNotMatch(ar.staffNoOpenInvitations, /موظف/);
  assert.match(read("src/stable-admin-ui.tsx"), /t\(staff \? "staffNoOpenInvitations" : "noOpenInvitationsCreateALinkFor"\)/);
});
test("35: خيل منتقل بلا «عليك»، ومبلغ منع الحجز بمنزلتين، ومن لم يدفع لا يُقال «ما دفعه»", () => {
  assert.doesNotMatch(ar.transferredHorseLine, /المتبقي عليك/);
  const s: State = emptyState();
  s.services = [{ id: "v", kind: "booking", name: "جولة", visitorPrice: 100, ownerPrice: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "20:00", duration: 60, breakMinutes: 0, capacity: 2, policy: { freeHours: 12, noShow: "full", percent: 50 } }];
  s.visitorAccounts = [{ id: "guest", visitorId: "guest", displayName: "سامي", charges: [{ id: "c", name: "رسوم عدم حضور: جولة", kind: "no_show", amount: 50.2, date: "2026-12-20" }], payments: [] }];
  assert.throws(() => applyCommand(s, { uid: "guest", role: "visitor", displayName: "سامي" }, { action: "booking.create", requestId: "book_1", data: { serviceId: "v", date: "2026-12-24", time: "10:00", acceptPolicy: true } }, "2026-12-23T09:00:00Z"), /بقيمة 50\.20 ر\.س/);
  // نقل يوم دخول الخيل: على ناصر رسوم اليوم الأول وحدها وتنتقل حصتها كلها، ولم يدفع شيئًا.
  s.owners = [{ id: "o1", displayName: "ناصر" }, { id: "o2", displayName: "نورة" }];
  s.horses = [{ id: "h", name: "شامخ", ownerId: "o1", ownerName: "ناصر", status: "boarding", boardingFee: 3100, billingPolicy: "per_day", paymentTiming: "start", entryDate: "2026-12-23", dueDate: "2026-12-23", accountAnchor: "2026-12-23", feeding: [] }];
  const text = ownerChangeWarning(s, { ...s.horses[0], ownerId: "o2", ownerTransfer: "keep" }, "2026-12-23", "admin");
  assert.equal(text, "لا يبقى على ناصر مبلغ من هذا الخيل، ويبدأ حساب نورة من صفر من اليوم. ويُحتسب على نورة من يوم النقل 900.00 ر.س عن أيامه وما تاريخه بعد اليوم.");
});
test("39: خدمة وحدتها «جلسة» سعرها «لكل جلسة»", () => {
  assert.match(priceText({ id: "s", kind: "horse", billing: "per_use", unit: "session" }, 60), /لكل جلسة$/);
  assert.match(priceText({ id: "s", kind: "horse", billing: "per_use", unit: "time" }, 60), /لكل مرة$/);
});
test("65: نموذج الإيواء يعرض سؤال الموعد حين يصل إعداد «يختاره مالك الخيل»، والثابت نصًا، وقبل وصوله ينتظر", async () => {
  const { RegistrationRequestForm } = await import("../src/services-ui");
  const form = (dueTiming?: string) => renderToStaticMarkup(createElement(RegistrationRequestForm, { state: emptyState(), act: async () => true, onDone: () => {}, dueTiming } as any));
  assert.match(form("owner_choice"), /name="requestPaymentTiming"/);
  assert.match(plain(form("owner_choice")), new RegExp("لإرسال الطلب أكمل: اسم الخيل، " + ar.age2));
  for (const fixed of ["start", "end"]) { assert.doesNotMatch(form(fixed), /requestPaymentTiming/); assert.match(form(fixed), /request-due-timing/); }
  assert.doesNotMatch(form(""), /request-due-timing|جارٍ التحميل/);
  assert.match(plain(form(undefined)), new RegExp(ar.loading)); assert.match(form(undefined), /<button type="button" class="button gold" disabled=""/);
  assert.equal([...form("start").matchAll(/aria-required="true"/g)].length, 2, "الاسم والعمر بعلامة الإلزام");
});
test("49 وعضو موقوف: بوابة الإسطبل كما تُرسم", async () => {
  const { StableGate } = await import("../src/stable-gate");
  const gate = (list: object[], disabledStables?: object[]) => plain(renderToStaticMarkup(createElement(StableGate, { stables: { list, current: null, email: "a@example.test", uid: "u" + list.length, disabledStables },
    theme: "light", intent: list.length ? "stable" : "", onCreate: async () => {}, onSelect: () => {}, onInvite: () => {}, onBrowse: () => {}, onLogout: () => {} } as any)));
  const mine = (n: number) => Array.from({ length: n }, (_, i) => ({ id: "stable_" + i, name: "نجد " + i, role: "admin", primary: true }));
  assert.match(gate(mine(3)), /وصل حسابك إلى الحد: 3 إسطبلات/); assert.doesNotMatch(gate(mine(3)), new RegExp(ar.locationOnMap));
  assert.match(gate(mine(2)), new RegExp(ar.locationOnMap));
  const suspended = gate([], [{ id: "stable_x", name: "الريان" }]);
  assert.match(suspended, /عضويتك في «الريان» موقوفة\. تواصل مع إدارة الإسطبل لمراجعتها\./);
  // إسطبلي (T-141، ٢٦ ديسمبر): العنوان صار في رأس الصورة، فالسبب أول سطر تحته وقبل دعوة الإنشاء.
  assert.ok(suspended.indexOf("موقوفة") < suspended.indexOf(ar.startWithYourStableSNameLogo.slice(0, 20)));
  assert.doesNotMatch(gate([]), /موقوفة/);
});
test("55: الشروط بموعد الإسطبل، و«كل يوم جمعة»، و«ملغى»، و«سؤال»، ومال الملاك بلا «غير مسددة»، وصنف سليم بلا شارة", async () => {
  const { FeedingPlanSummary } = await import("../src/feeding-editor");
  assert.match(termsTemplate("boarding", "end"), /رسوم الإيواء شهرية، تستحق في آخر كل شهر، وتشمل/);
  assert.match(termsTemplate("boarding", "start"), /أول كل شهر/); assert.match(termsTemplate("boarding", "owner_choice"), /يختاره المالك/);
  assert.doesNotMatch(termsTemplate("boarding"), /أول كل شهر|آخر كل شهر|الرعاية|\{/);
  const plan = renderToStaticMarkup(createElement(FeedingPlanSummary, { plan: { frequency: "weekly", weekday: 5, quantity: 3 }, meal: { id: "m", name: "شعير", unit: "كجم" }, month: "2026-12" }));
  assert.match(plan, /كل يوم جمعة/);
  assert.equal(ar.cancelledStatus, "ملغى"); assert.equal(BOOKING_STATUS.cancelled, ar.cancelledStatus);
  assert.match(ar.helloIHaveAQuestionAboutMy, /لدي سؤال/);
  for (const key of ["ownerTransferQuestion", "ownerTransferQuestionAmount"] as const) assert.doesNotMatch(ar[key], /غير مسدد/);
  for (const [key, text] of Object.entries(ar)) assert.doesNotMatch(text, /ويبدأ \{newOwner\}/, key);
  assert.match(services, /\{money\(monthly\)\} <small>/);
  assert.doesNotMatch(app, /<span hidden=\{m\.currentStock/);
});
test("66: الإنجليزي والبحث ورقم واتساب واسم العضوية في «تبديل المستخدم»", () => {
  assert.equal(en.remainingThroughMonthEnd, "Outstanding through month-end");
  assert.match(app, /tab === "inventory" \? "searchByItemName" : tab === "members" \? "searchMembers"/);
  assert.match(read("src/layers-ui.tsx"), /\{stable\.whatsapp && <p className="muted">\{t\("theStableWillSeeYourNumberWhen"\)\}<\/p>\}/);
  assert.match(app, /ownType = message\(isPrimaryAdmin \? "stableOwner" : "deputyStableOwner"\)/);
  assert.match(read("src/help-content.ts"), /value1: t\("remainingThroughMonthEnd"\)/);
});
test("67: عدّاد التبويب المختار بلون الحبر، وخانة البحث الداكنة لون واحد، وبطاقة الاسم مستديرة", () => {
  assert.match(read("src/services.css"), /\.svc-tabs button \.svc-n\{--text-color:var\(--ink\)\}/);
  assert.match(read("src/theme.css"), /\.app\.theme-dark \.search input\{background:transparent\}/);
  assert.match(read("src/style.css"), /\.account-card \{\s*text-align: center;\s*border-radius: var\(--r-lg\);/);
});
test("32 و54: قائمة الدعوات تُحدَّث مع تغيّر الأعضاء والسجل وعند العودة للتطبيق، ورابط قُبل يختفي", () => {
  const panel = read("src/stable-admin-ui.tsx");
  assert.match(panel, /useEffect\(\(\) => \{ void refresh\(\); \}, \[changes\]\);/);
  assert.match(panel, /setFresh\(\(shown\) => shown && next\.open\.some/);
  assert.equal(app.split("changes={inviteChanges}").length - 1, 2);
});
