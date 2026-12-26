// إسطبلي (T-148، D-148): إشعار الدفعة، وسعر الإيواء في التجهيز، وسجل العلاج، وفلاتر الخيل، وأيام الخدمة.
import { screen } from "./screen";
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { eventTag, eventText, INBOX_EVENTS, paymentEvent, paymentIsRecent, paymentTransition, pushRecipients } from "../functions/src/push-events";
import { careEntries, CARE_LOG_LIMIT, careLogHorses, refreshCareLogs } from "../functions/src/care-log";
import { CareLog } from "../src/care-log";
import { storageCollection } from "../functions/src/records";
import { emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { stableSetupData, StableSetupForm } from "../src/stable-setup";
import { ReportDialog } from "../src/report-dialog";
import { activeHorseFilter, horseFilterChips, matchesHorseFilter } from "../src/horse-filters";
import { ar } from "../src/i18n/ar";
import { toggleDay } from "../src/day-picker";
import { trayTopics } from "../src/native-push";

const { boardingDefaultPrice, ServiceCatalogue } = await import("../src/services-ui");
const boss: Actor = { uid: "boss", role: "admin", displayName: "مالك الإسطبل" };
const NOW = "2026-12-24T09:00:00.000Z";
let seq = 0;
const run = (s: State, action: string, id: string | undefined, data: Record<string, any>, actor = boss, now = NOW) =>
  applyCommand(s, actor, { action, id, requestId: "t148_" + ++seq, data } as any, now);
const plain = (x: string) => x.replace(/[\u2066-\u2069\u200e\u200f]/g, "");
const receipt = { status: "collected", ownerId: "khalid", horseName: "نجمة", amount: 1000, paidAt: "2026-12-24" };

test("الدفعة: تسجيل ثم تصحيح ثم إلغاء، وكل كتابة غيرها بلا إشعار", () => {
  assert.equal(paymentTransition(undefined, receipt), "payment_recorded");
  assert.equal(paymentTransition(undefined, { ...receipt, correctsReceiptId: "old" }), "payment_corrected");
  assert.equal(paymentTransition(receipt, { ...receipt, status: "void" }), "payment_voided");
  assert.equal(paymentTransition(receipt, { ...receipt, status: "replaced" }), undefined, "الدفعة الجديدة تحمل الإشعار");
  assert.equal(paymentTransition(receipt, { ...receipt, allocations: [] }), undefined, "تحديث داخلي");
  assert.equal(paymentTransition(undefined, { ...receipt, status: "void" }), undefined);
});
test("الدفعة: النص بالمبلغ والخيل والتاريخ، بالعربي والإنجليزي", () => {
  const e = paymentEvent("payment_recorded", "s1", "r1", receipt);
  assert.equal(plain(eventText(e, "ar").title), "سُجّلت دفعة");
  assert.equal(plain(eventText(e, "ar").body), "استلم الإسطبل 1,000.00 ر.س عن الخيل «نجمة» بتاريخ 24/12/2026.");
  assert.equal(plain(eventText(e, "en").body), "The stable received 1,000.00 SAR for نجمة, dated 24/12/2026.");
  assert.match(plain(eventText({ ...e, kind: "payment_corrected" }, "ar").body), /^المبلغ بعد التصحيح 1,000\.00 ر\.س/);
  assert.match(plain(eventText({ ...e, kind: "payment_voided" }, "ar").body), /^أُلغيت دفعة بمبلغ 1,000\.00 ر\.س/);
});
test("الدفعة: لمالك الخيل ووكيله وحدهما، ولا تصل الإدارة ولا الزائر ولا مالكًا آخر", () => {
  const m = (id: string, role: string, ownerRecordId?: string) => ({ id, role, disabled: false, membershipApproved: true, ...(ownerRecordId ? { ownerRecordId } : {}) });
  const members = [m("boss", "admin"), m("staff", "employee"), m("khalid", "owner"), m("agent", "viewer", "khalid"), m("noura", "owner"), m("guest", "visitor")];
  for (const kind of ["payment_recorded", "payment_corrected", "payment_voided"] as const) {
    assert.deepEqual(pushRecipients(paymentEvent(kind, "s1", "r1", receipt), members), ["khalid", "agent"]);
    assert.equal(INBOX_EVENTS[kind], "request_update", "قواعد Firestore تسمح لصاحبه بهذا النوع");
  }
  assert.notEqual(eventTag(paymentEvent("payment_recorded", "s1", "r1", receipt)), eventTag({ kind: "arrears", stableId: "s1" }), "التذكير لا تغطيه الدفعة");
});
test("الدفعة: إدخال دفتر قديم بلا إشعار تسجيل", () => {
  const recent = (paidAt: string) => paymentIsRecent({ paidAt }, "2026-12-24T18:00:00+03:00");
  assert.deepEqual(["2026-12-24", "2026-11-23", "2026-11-22", "2026-10-01", ""].map(recent), [true, true, false, false, false]);
});

test("التجهيز: يُرسل ما غيّره المستخدم وحده: الفارغ لا يصفّر سعر الإيواء، والصفر سعر، ومسح سعر التشبيه يرجعه", () => {
  const opened = { dueTiming: "start", basis: "per_day", month: "2026-10", price: "1200", breeding: "" }, sent = (x: object, was: object = {}) => stableSetupData({ ...opened, ...was, ...x }, { ...opened, ...was });
  assert.deepEqual([sent({}), sent({ price: "" }), sent({ price: "1200.00" }), sent({ dueTiming: "end" }), sent({ month: "2026-09" })], [{}, {}, {}, { boardingDueTiming: "end" }, { accountingStartMonth: "2026-09" }]);
  const prices = (x: object, was: object = {}) => (sent(x, was) as any).boardingPrices;
  assert.deepEqual([prices({ price: "1500" }), prices({ price: "0" }), prices({ price: "0" }, { price: "" }), prices({ price: "١٢x" })], [{ price: 1500 }, { price: 0 }, { price: 0 }, { price: "١٢x" }]);
  assert.deepEqual([prices({ breeding: "0" }), prices({ breeding: "1800.00" }, { breeding: "1800" }), prices({ breeding: "" }, { breeding: "1800" }), prices({ breeding: "0.01" })], [{ breedingPrice: 0 }, undefined, { breedingPrice: null }, { breedingPrice: 0.01 }]);
});
test("التجهيز: يحفظ سعر الإيواء بنوعيه ثم التجهيز، والوصف يبقى، ونموذج أول خيل يفتح بسعره", async () => {
  let s = run(emptyState(), "service.save", "boarding", { kind: "horse", price: 1200, description: "يشمل التغذية" });
  const calls: string[] = [], props: any = { state: s, onDone: () => calls.push("done"),
    act: async (action: string, id: string, data: any) => { calls.push(action); s = run(s, action, id, data); return true; } };
  const page = screen(StableSetupForm, props);
  assert.equal(page.field("سعر الإيواء بالشهر").value, "1200");
  await page.check(/^أول كل شهر/); await page.check(/^الشهر كاملًا/);
  await page.fill("سعر الإيواء بالشهر", "1500"); await page.fill(/^سعر «إيواء وتشبيه» بالشهر/, "1800");
  await page.press("حفظ التجهيز");
  assert.deepEqual(calls, ["stable.setup", "done"], "أمر واحد: يُحفظ الكل أو لا شيء");
  const row = s.services.find((x) => x.id === "boarding")!;
  assert.deepEqual([row.price, row.breedingPrice, row.description, row.active], [1500, 1800, "يشمل التغذية", true]);
  assert.deepEqual([boardingDefaultPrice(s), boardingDefaultPrice(s, "boarding_breeding")], [1500, 1800]);
  calls.length = 0; props.state = s;
  const again = screen(StableSetupForm, props); await again.press("حفظ التجهيز");
  assert.deepEqual(calls, ["stable.setup", "done"], "بلا تغيير في السعر لا يُرسل");
});
test("التجهيز: السعر اختياري، وسعر التشبيه وحده لا يحفظ سعر إيواء صفرًا، والرفض لا يغلق النموذج", async () => {
  let refused = false; const calls: string[] = [], state: any = { ...emptyState(), settings: [{ id: "boarding", boardingDueTiming: "start", boardingBasis: "per_day" }] };
  const page = screen(StableSetupForm, { state, onDone: () => calls.push("done"), act: async (action: string) => { calls.push(action); return !refused; } });
  await page.press("حفظ التجهيز"); assert.deepEqual(calls, ["stable.setup", "done"]);
  await page.fill(/^سعر «إيواء وتشبيه» بالشهر/, "1800");
  assert.equal(page.button("حفظ التجهيز").disabled, true); assert.match(page.text(), /اكتب سعر الإيواء كذلك/);
  await page.fill("سعر الإيواء بالشهر", "1500"); calls.length = 0; refused = true;
  await page.press("حفظ التجهيز"); assert.deepEqual(calls, ["stable.setup"], "لا إغلاق بعد الرفض");
});
test("التجهيز: الخدمات مطوية بلا سطر إيواء ثانٍ، وزر «التجهيز لاحقًا» قبل أول خيل وحده", () => {
  const html = screen(StableSetupForm, { state: emptyState(), act: async () => true, onDone: () => {}, services: "قائمة الخدمات" }).html();
  assert.match(html, /<details class="billing-start setup-services"><summary>الخدمات \(اختياري\)<\/summary>[^]*قائمة الخدمات/);
  const list = (withoutBoarding: boolean) => screen(ServiceCatalogue, { state: emptyState(), actor: boss, act: async () => true, withoutBoarding }).buttons();
  assert.ok(list(false).includes("تحديد السعر")); assert.ok(!list(true).includes("تحديد السعر"));
  const buttons = (closeLabel?: string) => screen(ReportDialog, { title: "t", children: "x", close: () => {}, closeLabel }).buttons();
  assert.deepEqual([buttons("التجهيز لاحقًا"), buttons()], [["التجهيز لاحقًا"], ["رجوع"]]);
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /closeLabel=\{detail\.stableSetup\?\.before \? message\("setupLater"\) : undefined\}/);
  assert.match(app, /<StableSetupForm state=\{s\} act=\{act\} services=\{a \? <ServiceCatalogue state=\{s\} actor=\{a\} act=\{act\} withoutBoarding \/>/, "من البيانات الحية");
});
const horse = { id: "h1", ownerId: "khalid", name: "نجمة" };
const cost = (id: string, extra: object = {}) => ({ id, name: "زيارة بيطري", frequency: "once", allocationScope: "selected", horseIds: ["h1"], expenseKind: "operating", expenseCategory: "other",
  chargedTo: "owner", cost: 350, incurredAt: "2026-12-10", ...extra });
test("سجل العلاج: ولا مبلغ عند المالك، وما على حساب الإسطبل للإدارة وحدها", () => {
  const s: any = { ownerPeriods: [], horses: [horse], expenses: [cost("a"), cost("b", { chargedTo: "stable", paidBy: "owner_direct", cost: 0, incurredAt: "2026-12-12" }),
    cost("c", { chargedTo: "stable", paidBy: "stable" }), cost("d", { frequency: "monthly" }), cost("e", { horseIds: ["h2"] }), cost("f", { expenseKind: "feed_purchase" }), cost("g", { allocationScope: "all_active", horseIds: [] }),
    // راتب محمّل على الخيل: باسمه، وبتصنيفه، وكما يصل الموظف بلا اسم (P-047).
    cost("i", { name: "راتب السائس" , expenseCategory: undefined }), cost("j", { name: "محمد", expenseCategory: "salary" }), { id: "k", name: "مبلغ محمّل على حساب الخيل", accountChargeOnly: true, frequency: "once", allocations: { h1: 90 }, incurredAt: "2026-12-10" },
    // سجل قديم بلا «من يتحمل» ولا نطاق ولا قائمة خيل، وله توزيع على الخيل: على المالك، كما في كشفه.
    cost("h", { chargedTo: undefined, allocationScope: undefined, horseIds: undefined, allocations: { h1: 350 }, incurredAt: "2026-12-11" })] };
  assert.deepEqual(careEntries(s, horse, true).map((x) => x.id), ["b", "h", "a"]);
  assert.deepEqual(careEntries(s, horse, false).map((x) => x.id), ["b", "h", "c", "a"]);
  const h: any = structuredClone(horse);
  assert.equal(refreshCareLogs(s, [h]), true);
  assert.equal(refreshCareLogs(s, [h]), false, "بلا كتابة ثانية إن لم يتغير شيء");
  assert.doesNotMatch(JSON.stringify(h.careLog), /350|cost|amount/, "ولا مبلغ على وثيقة يقرؤها المالك");
  const many: any = { ...s, expenses: Array.from({ length: 90 }, (_, i) => cost("x" + i)) };
  assert.equal(careEntries(many, horse, true).length, CARE_LOG_LIMIT);
});
test("سجل العلاج: المالك الجديد لا يرى ما قبل ملكيته، والحذف يزيل السطر", () => {
  const s: any = { horses: [{ ...horse, ownerId: "noura", careLog: [{ id: "a", date: "2026-12-10", name: "x", by: "owner" }] }], expenses: [cost("a"), cost("z", { incurredAt: "2026-12-25" })],
    ownerPeriods: [{ id: "h1", horseId: "h1", periods: [{ ownerId: "khalid", ownerName: "خالد", from: "2026-12-20", items: [] }] }] };
  assert.deepEqual(careEntries(s, s.horses[0], true).map((x) => x.id), ["z"]);
  assert.deepEqual(careEntries(s, s.horses[0], false).map((x) => x.id), ["z", "a"]);
  assert.deepEqual(careLogHorses({ ...s, expenses: [] }, "expense.delete", "a").map((h) => h.id), ["h1"], "خيل المصروف المحذوف من سجله المحفوظ");
});
test("سجل العلاج: قواعد المصروفات ما انفتحت لمالك الخيل", () => {
  const rules = readFileSync("firestore.rules", "utf8").split("match /expenses/{expenseId}")[1].slice(0, 700);
  assert.match(rules, /allow read: if isAdmin\(sid\) && memberSwitch\(sid, 'financeReports', true\);/);
});
const vet = (extra: object = {}) => ({ name: "زيارة بيطري", cost: 350, frequency: "once", allocationScope: "selected", horseIds: ["najma_horse"], expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", incurredAt: "2026-12-10", ...extra });
const horseData = (ownerId: string, extra: object = {}) => ({ name: "نجمة", ownerId, status: "boarding", entryDate: "2026-12-01", dueDate: "2027-01-01", boardingFee: 0, billingPolicy: "per_day", paymentTiming: "end", feeding: [], ...extra });
const withHorse = () => {
  const s = { ...emptyState(), owners: [{ id: "khalid", displayName: "خالد" }, { id: "noura", displayName: "نورة" }] } as State;
  const out = applyCommand(s, boss, { action: "horse.save", requestId: "najma_horse", data: horseData("khalid") } as any, "2026-12-01T09:00:00.000Z");
  return out;
};
const log = (s: State) => (s.horses[0].careLog || []).map((x: any) => x.name);
test("سجل العلاج: الخادم يكتبه مع المصروف وتعديله وحذفه، ولا يصل راتب من أي مسار", () => {
  let s = withHorse(); assert.deepEqual(s.horses[0].careLog, []);
  s = run(s, "expense.save", undefined, vet()); const id = s.expenses[0].id;
  assert.deepEqual(s.horses[0].careLog, [{ id, date: "2026-12-10", name: "زيارة بيطري", by: "owner" }]);
  s = run(s, "expense.save", id, vet({ name: "تطعيم" })); assert.deepEqual(log(s), ["تطعيم"]);
  s = run(s, "expense.save", undefined, vet({ name: "راتب السائس", expenseCategory: "salary" })); assert.deepEqual(log(s), ["تطعيم"]);
  const employee: Actor = { uid: "e", role: "employee", displayName: "موظف" }, seen = visibleState(s, employee);
  assert.deepEqual(careEntries(seen, seen.horses[0], false).map((x) => x.name), ["تطعيم"], "الموظف بلا الراتب ولا بديله");
  s = run(s, "expense.delete", id, {}); assert.deepEqual(log(s), []);
});
test("سجل العلاج: نقل بلا مبلغ لا يحفظ فترة للمالك السابق، ومع ذلك لا يرى الجديد ما قبله", () => {
  let s = run(withHorse(), "expense.save", undefined, vet({ chargedTo: "stable", paidBy: "owner_direct", cost: 0 }));
  assert.deepEqual(log(s), ["زيارة بيطري"]);
  s = run(s, "horse.save", "najma_horse", horseData("noura"));
  assert.deepEqual(s.ownerPeriods.map((x) => x.periods), [[]], "الحالة المقصودة: بلا فترة مالية");
  assert.deepEqual(log(s), []); assert.equal(careEntries(s, s.horses[0], false).length, 1, "وتبقى للإدارة");
  s = run(s, "expense.save", undefined, vet({ name: "حدوة", chargedTo: "stable", paidBy: "owner_direct", cost: 0, incurredAt: "2026-12-24" }));
  assert.deepEqual(log(s), ["حدوة"], "ومن يوم صار له يظهر");
});
test("سجل العلاج: لا تنسخه لقطة الشهر (حجمها، L-23)، ولا تعديل خيل في شهر مفتوح للتعديل", () => {
  const s = run(withHorse(), "expense.save", undefined, vet());
  assert.equal(s.horses[0].careLog.length, 1);
  assert.doesNotMatch(JSON.stringify(s.financialPeriods), /careLog/);
  assert.match(readFileSync("functions/src/month-state.ts", "utf8"), /careLog: _care, \.\.\.bare \} = now/);
});
test("بطاقة الخيل: مالك الخيل يقرأ سجل وثيقته، والإدارة من المصروفات، ولا مبلغ عند أحد", () => {
  const s = run(run(withHorse(), "expense.save", undefined, vet()), "expense.save", undefined, vet({ name: "فحص أسنان", chargedTo: "stable", cost: 777 }));
  const card = (staff: boolean) => screen(CareLog, { state: staff ? s : { ...emptyState() } as State, horse: s.horses[0], staff }).text();
  assert.match(card(true), /سجل العلاج والزيارات.*فحص أسنان.*زيارة بيطري 10\/12\/2026/); assert.doesNotMatch(card(false), /فحص أسنان/);
  assert.match(card(false), /زيارة بيطري 10\/12\/2026/);
  for (const x of [card(true), card(false)]) assert.doesNotMatch(x, /350|777|ر\.س/);
  assert.match(readFileSync("src/App.tsx", "utf8"), /<CareLog state=\{s\} horse=\{h\} staff=\{isStaff\} \/>/);
});
test("مشغّل الدفعة على المجموعة التي يكتب فيها الخادم فعلًا، ومصدَّر للنشر", () => {
  const server = readFileSync("functions/src/push-server.ts", "utf8"), index = readFileSync("functions/src/index.ts", "utf8");
  assert.ok(server.includes(`document:"stables/{sid}/${storageCollection("income")}/{id}"`), "incomes لا income");
  assert.match(index, /export const \{[^}]*\bpaymentPush\b[^}]*\} = mobile;/);
});

test("الدفعة: الضغط على إشعارها يفتح صفحة الحساب عند مالك الخيل ووكيله، لا المخزون، وأيقونتها محفظة", () => {
  const app = readFileSync("src/App.tsx", "utf8"), show = app.slice(app.indexOf("const showAlert ="), app.indexOf("const notifications = useStaffNotifications"));
  const mine = show.indexOf('if(target.page==="income" && (rawActor?.role==="owner" || rawActor?.role==="viewer")){go("income");return;}');
  assert.ok(mine > 0 && mine < show.indexOf('go("inventory")'));
  assert.match(readFileSync("src/notifications.tsx", "utf8"), /a\.event\?\.startsWith\("payment_"\) \? \(\s*<Wallet/);
  assert.match(eventTag(paymentEvent("payment_recorded", "s1", "r1", receipt)), /:payments:/);
  assert.deepEqual(trayTopics("income", false), ["arrears", "payments"]);
  assert.ok(trayTopics("notifications", false).includes("payments"));
});
const fig = (x: object) => ({ privateHorse: false, stableOwned: false, outstanding: 0, late: 0, margin: 10, complete: true, ...x });
test("فلاتر الخيل: عدد كل شريحة، و«الكل» = عليه مبلغ + تم السداد + ملك الإسطبل، وفلاتر المالك ليست للموظف", () => {
  const rows = [fig({ outstanding: 500, late: 200 }), fig({ outstanding: 300 }), fig({}), fig({ privateHorse: true, stableOwned: true, margin: -5 }), fig({ margin: -40, complete: false })];
  const count = (manager: boolean) => Object.fromEntries(horseFilterChips(rows, manager, "all").map((x) => [x.id, x.count]));
  assert.deepEqual(count(true), { all: 5, debt: 2, late: 1, settled: 2, loss: 1, incomplete: 1 });
  assert.deepEqual(count(false), { all: 5, debt: 2, late: 1, settled: 2 });
  assert.equal(matchesHorseFilter(fig({ margin: -40 }), "loss", false), false);
  assert.deepEqual(horseFilterChips([fig({})], true, "loss").map((x) => x.id), ["all", "debt", "late", "settled", "loss"], "المختارة تبقى ولو صار عددها صفرًا");
});
test("فلاتر الخيل: متأخر اليوم عليه مبلغ ولو عُرض شهر سابق متبقيه صفر، ومبلغ باق على خيل صار ملك الإسطبل لا يختفي", () => {
  const past = fig({ outstanding: 0, late: 200 });
  assert.deepEqual(["debt", "late", "settled"].map((f) => matchesHorseFilter(past, f, true)), [true, true, false]);
  const own = fig({ privateHorse: true, stableOwned: true, outstanding: 300 });
  assert.deepEqual(["debt", "late", "settled"].map((f) => matchesHorseFilter(own, f, true)), [true, false, false]);
});
test("فلاتر الخيل: قبل وصول أرقام الشهر للموظف «الكل» وحدها بلا أعداد غير صحيحة، وفلتر الإدارة لا يبقى مختارًا عند الموظف", () => {
  assert.deepEqual(horseFilterChips([fig({}), fig({ outstanding: 5 })], false, "all", false), [{ id: "all", count: 2 }]);
  assert.deepEqual([activeHorseFilter("debt", false, false), activeHorseFilter("debt", false, true), activeHorseFilter("loss", false, true), activeHorseFilter("loss", true, true)], ["all", "debt", "all", "loss"]);
});
test("فلاتر الخيل: الشاشة ترسم الشرائح للإدارة والموظف وحدهم، والعدد والبطاقات من الأرقام نفسها، ونصها من القاموس", () => {
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /\{isStaff && \(\s*<div className="svc-chips horse-filters" role="group" aria-label=\{message\("showHorses"\)\}>/);
  assert.match(app, /horseFilterChips\(\[\.\.\.horseFigures\.values\(\)\], seesNet, shownHorseFilter, !staffMonthWaiting && seesBalances\)/);
  assert.match(app, /const visibleHorseRows = horseRows\.filter\(\(h\) => \{ const f = horseFigures\.get\(h\.id\); return !f \|\| matchesHorseFilter\(f, shownHorseFilter, seesNet\)/);
  assert.deepEqual([ar.horseFilterAll, ar.horseFilterDebt, ar.horseFilterLate, ar.horseFilterSettled], ["الكل", "عليه مبلغ", "متأخر", "تم السداد"]);
});
test("أيام الخدمة: مرتبة من الأحد، وشبكة واحدة في كل الشاشات", () => {
  assert.deepEqual(toggleDay([4, 1], 0), [0, 1, 4]);
  assert.deepEqual(toggleDay([0, 1], 1), [0]);
  for (const file of readdirSync("src").filter((x) => x.endsWith(".tsx")))
    assert.doesNotMatch(readFileSync("src/" + file, "utf8"), /svc-chips">\{(?:DAY_NAMES|\[6, 0)/, file);
});
test("أيام الخدمة: النموذجان يعرضان السبعة من الأحد، وفتح خدمة محفوظة بلا ضغط لا يغيّر جدولها", async () => {
  const sent: any[] = [], week = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"], hours = { from: "08:00", to: "20:00", duration: 60, capacity: 2, visitorPrice: 60, ownerPrice: 0, ownerFree: true, policy: { freeHours: 12, noShow: "full", percent: 0 } };
  const state: any = { ...emptyState(), services: [{ id: "ride", kind: "booking", name: "ركوب", days: [4, 1], active: true, ...hours }, { id: "walk", kind: "horse", name: "جري", billing: "per_use", unit: "session", price: 50, active: true, schedule: { days: [3, 1], time: "08:00", mode: "confirm" } }] };
  const open = async (nth: number) => { const page = screen(ServiceCatalogue, { state, actor: boss, withoutBoarding: true, act: async (_: string, _id?: string, data?: any) => { sent.push(data); return true; } }); await page.press(/^تعديل/, nth); return page; };
  for (const [nth, read] of [[0, (x: any) => x.schedule.days], [1, (x: any) => x.days]] as const) {
    const page = await open(nth);
    assert.deepEqual(page.buttons().filter((x) => week.includes(x)), week);
    await page.press("حفظ الخدمة"); assert.deepEqual(read(sent.at(-1)), nth ? [4, 1] : [3, 1]);
    const again = await open(nth); await again.press("أحد"); await again.press("حفظ الخدمة");
    assert.deepEqual(read(sent.at(-1)), nth ? [0, 1, 4] : [0, 1, 3]);
  }
});
