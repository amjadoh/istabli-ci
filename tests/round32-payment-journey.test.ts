// إسطبلي (الجولة ٣٢، A-01 وA-02 وB-27 وV-07): رحلة الدفعة من بطاقة الخيل (الصف 101): الزر في البطاقة للإدارة والموظف وحدهم،
// والنموذج يُفتح مباشرة بملء الشاشة على الجوال، وبعد الحفظ السند الجديد مفتوحًا أعلى السجل، والإغلاق يعيد البطاقة نفسها.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { accountRevision } from "../functions/src/accounts";
import { businessDay } from "../functions/src/dates";
import { HorseAccount, HorseCardAccountActions, LeaveAsk, ReceiptDetails, canRecordPayment, receiptsWithOpenFirst } from "../src/account-ui";

const app = readFileSync("src/App.tsx", "utf8");
const css = readFileSync("src/horse-card.css", "utf8");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const today = businessDay(new Date().toISOString());
const monthBefore = (m: string, n = 1) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 - n, 1)).toISOString().slice(0, 7);
};
const current = today.slice(0, 7), previous = monthBefore(current), older = monthBefore(current, 2);
/** خيل دخل قبل شهرين، رسومه 1000 أول كل شهر: عليه متأخر شهرين ومستحق الشهر الحالي. */
function stable(): State {
  const s = emptyState();
  s.horses = [{ id: "h1", name: "نجمة", ownerId: "o1", ownerName: "فهد", status: "boarding", entryDate: older + "-01",
    dueDate: older + "-01", paymentTiming: "start", billingPolicy: "full_month", boardingFee: 1000 }];
  return s;
}
const pay = (s: State, periods: string[], amount: number, requestId: string) => applyCommand(s, admin, { action: "income.pay", id: "h1", requestId,
  data: { amount, paidAt: today, paymentType: "arrears", periods, method: "bank", expectedRevision: accountRevision(s, s.horses[0]) } }, today + "T09:00:00Z");
const render = (s: State, props: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(HorseAccount, {
  state: s, horse: s.horses[0], canPay: true, onPay: async () => {}, ...props } as Parameters<typeof HorseAccount>[0]));

test("A-01: «تسجيل دفعة» لمالك الإسطبل ونائبه والموظف، ولا يظهر لمالك الخيل ولا لوكيله ولا للزائر", () => {
  assert.equal(canRecordPayment({ role: "admin", dataReady: true }), true);
  assert.equal(canRecordPayment({ role: "employee", dataReady: true }), true);
  for (const role of ["owner", "viewer", "visitor"]) assert.equal(canRecordPayment({ role, dataReady: true }), false, role);
  assert.equal(canRecordPayment({ role: "admin", dataReady: false }), false, "قبل تحميل السجلات");
  assert.equal(canRecordPayment(null), false);
  const staff = renderToStaticMarkup(createElement(HorseCardAccountActions, { canPay: true, onPay: () => {}, onStatement: () => {} }));
  const owner = renderToStaticMarkup(createElement(HorseCardAccountActions, { canPay: false, onPay: () => {}, onStatement: () => {} }));
  assert.match(staff, /تسجيل دفعة/);
  assert.doesNotMatch(owner, /تسجيل دفعة/);
  // A-02 (الصف 154): «كشف الحساب والدفعات» آخر زر، و«تسجيل دفعة» بجانبه.
  assert.ok(staff.indexOf("تسجيل دفعة") < staff.indexOf("كشف الحساب والدفعات"));
  assert.match(staff, /كشف الحساب والدفعات<\/button><\/div>$/);
  assert.match(owner, /كشف الحساب والدفعات<\/button><\/div>$/);
});

test("A-02: أزرار الكشف والدفعة آخر عنصر في بطاقة الخيل المفتوحة، والزر القديم «كشف الحساب» حُذف من البطاقة", () => {
  const start = app.indexOf("const renderHorseDetail");
  const end = app.indexOf("useEffect(", start);
  const card = app.slice(start, end);
  const actions = card.indexOf("<HorseCardAccountActions");
  assert.ok(actions > card.indexOf("checkHorseOut"), "بعد أزرار الإدارة");
  assert.ok(actions > card.indexOf("<QRCodeSVG"), "بعد رمز QR");
  assert.ok(actions > card.indexOf("feedingPlanAndHorseSupplies"), "بعد التغذية");
  assert.match(card.slice(actions), /^<HorseCardAccountActions[^]*?\/>\}\s*<\/>\s*\);\s*\};\s*$/, "لا شيء بعده في البطاقة");
  assert.match(card, /canPay=\{canRecordPayment\(a\)\}/);
  assert.match(card, /collect\(h, \{ fromCard: true, view: "pay" \}\)/);
  assert.doesNotMatch(app, /FINANCE\.statement\b/, "لا «كشف الحساب» وحده في التطبيق");
});

test("A-01: الكشف المفتوح من البطاقة يحفظها، وإغلاقه يعيد فتحها", () => {
  assert.match(app, /accountReturn\.current = open\.fromCard \? h\.id : null;/);
  const close = app.slice(app.indexOf("function closeAccount"), app.indexOf("const openOwnerStatement"));
  assert.match(close, /if \(back\) horseDetail\(back\);/);
  assert.match(close, /if \(busy\) return false;/, "لا يُغلق أثناء الحفظ");
  // زر الرجوع في المتصفح وأندرويد وإغلاق النافذة كلها تمر بالدالة نفسها.
  assert.match(app, /else if \(accountHorseId\) closeAccount\(\);/);
  assert.match(app, /else if \(accountHorseId\) return closeAccount\(\);/);
  assert.match(app, /close=\{\(\) => \{ closeAccount\(\); \}\}/);
  assert.doesNotMatch(app, /close=\{\(\) => !busy && setAccountHorseId\(null\)\}/);
});

test("A-01: الكشف يُفتح من الزر على نموذج الدفعة مباشرة، ولمن لا يسجل يبقى على الكشف", () => {
  const s = stable();
  const payView = render(s, { initialView: "pay" });
  assert.match(payView, /data-view="pay"/);
  assert.match(payView, /type="submit"/);
  const ownerView = render(s, { initialView: "pay", canPay: false });
  assert.match(ownerView, /data-view="statement"/);
  assert.doesNotMatch(ownerView, /type="submit"/);
  assert.match(app, /initialView=\{accountView\}/);
});

test("A-01: بعد الحفظ السند الجديد مفتوح أعلى السجل", () => {
  let s = stable();
  s = pay(s, [older], 1000, "receipt_old");
  s = pay(s, [previous], 1000, "receipt_new");
  // الموظف يرى سندات الكشف بترتيبها؛ السند المفتوح ينتقل أعلاها.
  const html = render(s, { openReceiptId: "receipt_old" });
  const first = html.indexOf('data-receipt="receipt_old"'), second = html.indexOf('data-receipt="receipt_new"');
  assert.ok(first > 0 && second > 0 && first < second, "السند المفتوح أولًا");
  assert.match(html, /<details class="account-receipt" data-receipt="receipt_old" open="">/);
  assert.doesNotMatch(html, /data-receipt="receipt_new" open/);
  assert.deepEqual(receiptsWithOpenFirst([{ id: "a" }, { id: "b" }, { id: "c" }], "c").map((r) => r.id), ["c", "a", "b"]);
  assert.deepEqual(receiptsWithOpenFirst([{ id: "a" }, { id: "b" }], null).map((r) => r.id), ["a", "b"]);
  // السند الجديد معرّفه معرّف الطلب نفسه؛ يُحفظ قبل تفريغ الطلب.
  const source = readFileSync("src/account-ui.tsx", "utf8");
  assert.match(source, /setOpenReceipt\(receiptRequest\.current\);\s*receiptRequest\.current = null;\s*setView\("statement"\);/);
});

test("A-01: نافذة الكشف والدفعة بملء الشاشة تحت 768px", () => {
  const rule = css.slice(css.indexOf("@media (max-width: 767.98px)"));
  assert.match(rule, /dialog:has\(\.horse-account\) \{[^}]*width: 100%;[^}]*height: 100dvh;[^}]*margin: 0;[^}]*border-radius: 0;/);
});

test("B-27 (الصف 102): لا تحديد تلقائي للأشهر، و«تحديد كل الأشهر» زر صريح فوق القائمة", () => {
  const html = render(stable(), { initialView: "pay" });
  assert.match(html, /aria-pressed="true"[^>]*>سداد المتأخر</, "النوع الافتراضي مع وجود متأخر");
  assert.doesNotMatch(html, /type="checkbox"[^>]*checked/, "لا شهر محدد عند الفتح");
  const button = html.indexOf("تحديد كل الأشهر"), list = html.indexOf('type="checkbox"');
  assert.ok(button > 0 && button < list, "الزر فوق قائمة الأشهر");
});

test("B-27: «تجاهل ما كتبته؟» بزرين قبل ترك مدخلات الدفعة", () => {
  const html = renderToStaticMarkup(createElement(LeaveAsk, { onDiscard: () => {}, onKeep: () => {} }));
  assert.match(html, /تجاهل ما كتبته؟/);
  assert.match(html, />تجاهل<\/button>/);
  assert.match(html, />متابعة الكتابة<\/button>/);
  const source = readFileSync("src/account-ui.tsx", "utf8");
  assert.match(source, /onClick=\{\(\) => guard\(openPay\)\}/);
  assert.match(source, /guard\(\(\) => \{ setView\("statement"\)/);
  // إغلاق الكشف وتبديل الخيل من المنتقي يسألان قبل ترك المدخلات.
  assert.match(app, /if \(accountDirty && !discard\) \{ setAccountLeave\(""\); return false; \}/);
  assert.match(app, /accountDirty \? setAccountLeave\(e\.target\.value\) : setAccountHorseId\(e\.target\.value\)/);
});

test("V-07: تنبيه المتأخر لا يطلب تحديد شهر الاستلام وهو مسدد", () => {
  const unpaid = render(stable(), { initialView: "pay" });
  assert.match(unpaid, /حدد الأشهر المتأخرة والشهر الحالي من «سداد المتأخر»/);
  const s = pay(stable(), [current], 1000, "receipt_current");
  const paid = render(s, { initialView: "pay" });
  assert.match(paid, /على المالك متأخر/);
  assert.doesNotMatch(paid, /والشهر الحالي/);
  assert.match(paid, /حدد الأشهر المتأخرة من «سداد المتأخر»/);
});

test("A-15: نموذج إلغاء الدفعة داخل السند المستهدف", () => {
  const source = readFileSync("src/account-ui.tsx", "utf8");
  const receipt = source.slice(source.indexOf("<ReceiptDetails key={r.id}"), source.indexOf("</ReceiptDetails>"));
  assert.match(receipt, /\{voidId === r\.id && <form onSubmit=\{e => void cancelReceipt\(e\)\}/);
  assert.match(receipt, /open=\{r\.id === openReceipt \|\| r\.id === voidId\}/);
  assert.equal(source.match(/cancelReceipt\(e\)/g)?.length, 1, "نموذج واحد فقط، لا نموذج بعد كل السندات");
  const row: Row = { id: "r1", amount: 100, collectedAt: today, horseName: "نجمة", method: "cash", accountVersion: 1, allocations: [] };
  const html = renderToStaticMarkup(createElement(ReceiptDetails, { receipt: row, open: true }, createElement("form", { id: "void" })));
  assert.match(html, /<details[^>]*open=""><summary>[^]*<form id="void"><\/form>[^]*<\/details>$/);
});
