// إسطبلي (سهولة الاستخدام، شاشات مالك الخيل وبطاقة الخيل): A-12 بطاقة خيل «ملك الإسطبل»، وA-23 رئيسية مالك بلا خيل، وA-25 مكان اختيار الشهر، وA-28 عدد «طلباتك»، وA-33 التبويب الوحيد في الكشف.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, OPEN_REQUEST, type Actor, type Row, type State } from "../functions/src/domain";
import { HorseAccount } from "../src/account-ui";
import { openRequests, requestsOrder } from "../src/list-order";
import { OwnerDueCard, OwnerNoHorses, ownerWithoutHorses } from "../src/owner-collection";
import { collectionStatements } from "../src/owner-statement";

const DAY = "2026-12-24";
mock.timers.enable({ apis: ["Date"], now: new Date(DAY + "T09:00:00Z") });
const app = readFileSync("src/App.tsx", "utf8");
const between = (from: string, to: string) => { const at = app.indexOf(from); assert.ok(at >= 0, from); return app.slice(at, app.indexOf(to, at)); };
const plain = (text: string) => text.replace(/[\u2066-\u2069]/g, "").replace(/\u00a0/g, " ");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
/** «نجمة» لفهد: إيواء 1,500 «أول كل شهر» من ديسمبر. */
const owned = () => applyCommand({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }] } as State, admin, { action: "horse.save", requestId: "horse_najma", data: { name: "نجمة", ownerId: "fahd", status: "boarding",
  entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 1500, billingPolicy: "full_month", paymentTiming: "start", feeding: [] } }, "2026-12-01T06:00:00Z");

test("A-12: بطاقة خيل «ملك الإسطبل» بلا الاستحقاق ولا موعد الرسوم ولا الرسوم ولا أساسها، كنموذجه؛ وخيل الإيواء كما كان", () => {
  const card = between("const renderHorseDetail =", "<TimingChangePanel state={s}"), from = card.indexOf("{!isPrivateHorse(h) && <>"), boarding = card.slice(from, card.indexOf("</>}", from));
  const rows = (text: string) => [...text.matchAll(/<dt>\{message\("(\w+)"\)\}<\/dt>/g)].map((m) => m[1]);
  assert.deepEqual(rows(boarding), ["boardingStartRow", "earliestDueDate", "boardingFeeDueDate", "currentBoardingFees", "boardingFeeBasis"]);
  assert.deepEqual(rows(card.replace(boarding, "")), ["owner", "status", "registration", "entry", "departureDate"], "ما يظهر لكل خيل، والخروج لمن خرج");
});

test("A-23: مالك بلا خيل: بطاقة واحدة «لا خيل بعد» وزر «طلب إيواء» بدل بطاقات الأصفار", () => {
  const html = plain(renderToStaticMarkup(createElement(OwnerNoHorses, { onRequest: () => {} })));
  assert.match(html, /^<section [^>]*><p>لا خيل بعد<\/p><button type="button" class="button">طلب إيواء<\/button><\/section>$/);
  // كان: «المتبقي حتى نهاية الشهر 0.00».
  assert.match(plain(renderToStaticMarkup(createElement(OwnerDueCard, { rows: [], onStatement: () => {}, day: DAY }))), />0<span class="sj-dec">\.00<\/span><small class="sj-cur">\sر\.س<\/small>/);
  const home = between('{a.dataReady !== false && tab === "dashboard" && (', '{tab === "horses" && (');
  assert.match(home, /\{ownerId && noHorses && <OwnerNoHorses onRequest=\{\(\) => newRequest\(\)\}\/>\}/);
  for (const card of ["OwnerDueCard", "OwnerToday", "OwnerHorseCards"]) assert.match(home, new RegExp(`&& !noHorses && <${card} `), card);
  assert.match(app, /const noHorses = !!ownerId && !!a\?\.dataReady && tab === "dashboard" && ownerWithoutHorses\(s\.horses, ownerId, \[\.\.\.statements, \.\.\.transferredDues\]\);/);
});
test("A-23: من له خيل، أو بقي عليه شيء من خيل خرج، تبقى بطاقاته", () => {
  const s = owned(), rows = (x: State) => collectionStatements({ ...x, horses: x.horses.filter((h) => h.ownerId === "fahd") }, DAY);
  assert.equal(ownerWithoutHorses([], "fahd", []), true);
  assert.equal(ownerWithoutHorses(s.horses, "saad", []), true, "خيل غيره ليس له");
  assert.equal(ownerWithoutHorses(s.horses, "fahd", rows(s)), false);
  const left = applyCommand(s, admin, { action: "horse.checkout", id: "horse_najma", requestId: "checkout_1", data: { exitDate: DAY, exitReason: "customer_request" } }, DAY + "T09:00:00Z");
  assert.equal(left.horses[0].status, "archived");
  assert.equal(ownerWithoutHorses(left.horses, "fahd", rows(left)), false, "خرج وعليه 1,500: بطاقة المتبقي تبقى");
  assert.equal(ownerWithoutHorses(left.horses, "fahd", []), true, "خرج وسُدّد ما عليه");
});

test("A-25: مالك الخيل يختار «شهر الحساب» داخل البطاقة المفتوحة فوق أرقامها، والفريق فوق القائمة كما كان", () => {
  const card = between("const renderHorseDetail =", "<HorseFinancialPanel");
  assert.match(card, /\{!isStaff && horseMonth\}\s*\{staffMonthWaiting \? <p className="muted" role="status">[^\n]*<\/p> : $/);
  const list = between('{tab === "horses" && (', '{tab === "requests" && (');
  assert.match(list, /\{isStaff && horseMonth\}/);
  assert.doesNotMatch(list, /<MonthSelect/, "لا منتقي للشهر فوق قائمة مالك الخيل");
  assert.equal(app.split("horseMonth}").length - 1, 2);
  assert.match(app, /const horseMonth = <label className="period">\s*\{message\("accountMonth"\)\}\{" "\}\s*<MonthSelect label=\{message\("horseAccountMonth"\)\}[^>]* value=\{month\} onChange=\{setMonth\} \/>\s*<\/label>;/);
});

test("A-28: «طلباتك» فوق «خيلي» يعدّ المفتوح وحده: ما ينتظر الإسطبل وما ينتظر موافقته", () => {
  const requests = ["pending", "reviewing", "awaiting_owner_approval", "approved", "rejected", "cancelled"].map((status, i) => ({ id: status, status, createdAt: `2026-12-0${i + 1}` })) as Row[];
  assert.deepEqual(openRequests(requests).map((r) => r.id), ["pending", "reviewing", "awaiting_owner_approval"]);
  assert.deepEqual(openRequests(requests).map((r) => r.status), OPEN_REQUEST, "تعريف الخادم نفسه للطلب المفتوح");
  // ترتيب «طلباتي» كما هو: المفتوح ثم المنتهي، وكلٌّ بالأحدث أولًا.
  assert.deepEqual(requestsOrder(requests).map((r) => r.id), ["awaiting_owner_approval", "reviewing", "pending", "cancelled", "rejected", "approved"]);
  assert.match(app, /value2: displayNumber\(openRequests\(s\.registrationRequests\.filter\(request => request\.ownerId === ownerId\)\)\.length\)/);
});

test("A-33: كشف مالك الخيل بلا شريط تبويبات (كان زرًا وحيدًا باسم النافذة)، ومن يسجّل الدفعات يرى التبويبين", () => {
  const s = owned(), show = (canPay: boolean) => renderToStaticMarkup(createElement(HorseAccount, { state: s, horse: s.horses[0], canPay, onPay: async () => {} }));
  assert.doesNotMatch(show(false), /class="tabs"/);
  assert.match(show(false), /<p class="eyebrow">.*<\/p><\/div><div class="account-balance sj-patch">/, "الكشف نفسه أول النافذة");
  const tabs = show(true).match(/<div class="tabs">(.*?)<\/div>/)![1];
  assert.deepEqual([...tabs.matchAll(/<button class="(\w*)">([^<]+)<\/button>/g)].map((m) => [m[1], m[2]]), [["selected", "كشف الحساب والدفعات"], ["", "تسجيل دفعة"]]);
});
