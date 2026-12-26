// إسطبلي (الجولة ٣٢، المسار F2): بنود الواجهة في App.tsx: الجرس (A-24)، مجموع مهام اليوم (A-35)، «الطلبات» (C-14 وV-14)،
// «وكيل عن…» (V-17)، شاشة تعذر الفتح (V-02)، حجز المالك (C-39)، رسائل النجاح والتأكيد (E-24 وDC-01)، الطبقة العليا (E-25)،
// وبطاقة المصروف (B-01 وB-39).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyState, type State } from "../functions/src/domain";
import { actionDoneText, agentOwnerName, requestsCount, requestsPageEmpty } from "../src/app-rules";
import { TopLayerStatus } from "../src/report-dialog";
import { StartupScreen } from "../src/startup-screen";

const app = readFileSync("src/App.tsx", "utf8");
const css = readFileSync("src/style.css", "utf8");

test("A-24 (الصف 186): نقطة الجرس لكل عضو عنده إشعار غير مقروء، لا للفريق وحده", () => {
  assert.match(app, /\{notifications\.unread > 0 && <i \/>\}/);
  assert.doesNotMatch(app, /notifications\.unread > 0 && isStaff/);
});

test("A-35 (الصف 105): مجموع «تفاصيل مهام اليوم» ظاهر للموظف أيضًا (الافتراضي showTotal=true)، ولا شيء آخر يتغير له", () => {
  assert.match(app, /<TodayActions followUp=\{seesAccounts \? followUp : [^\n]*\n/);
  assert.doesNotMatch(app, /showTotal=\{isAdmin\}/);
  assert.match(readFileSync("src/follow-up-ui.tsx", "utf8"), /showTotal=true/);
  // الرواتب والتقارير ما زالت للإدارة وحدها.
  assert.match(app, /\{isAdmin && tab==="reports" && <>/);
  assert.match(app, /expenseSummary = seesNet && tab === "expenses" \? financialSummary\(s, month\) : null/);
});

function requests(): State {
  const s = emptyState();
  s.registrationRequests = [
    { id: "r1", status: "pending", requestType: "boarding" },
    { id: "r2", status: "awaiting_owner_approval", requestType: "boarding" },
    { id: "r3", status: "pending", requestType: "service_add" },
    { id: "r4", status: "cancelled", requestType: "timing_change" },
  ];
  s.bookings = [{ id: "b1", status: "pending" }, { id: "b2", status: "confirmed" }];
  return s;
}

test("C-14 وV-14: عدد «الطلبات» من دالة واحدة في الشريحة و«حسابي» وسجل العمليات", () => {
  const s = requests();
  assert.equal(requestsCount(s, "admin"), 3, "طلبان معلّقان وحجز معلّق");
  assert.equal(requestsCount(emptyState(), "admin"), 0);
  assert.match(app, /const requestCount = requestsCount\(s, a\?\.role\);/);
  assert.match(app, /<b>\{displayNumber\(requestCount\)\}<\/b><span className="chip-label">\{message\("requests"\)\}<\/span>/);
  assert.match(app, /label=\{message\("horseRegistrationRequests"\)\}\s*count=\{requestCount\}/);
  assert.match(app, /countText\(requestCount, /);
  assert.doesNotMatch(app, /pending\.length\+s\.bookings/);
});

test("C-14: «لا توجد طلبات حاليًا» للفريق حين كل أقسام الصفحة فارغة وحدها، و«ليس لديك…» لمالك الخيل والزائر", () => {
  assert.equal(requestsPageEmpty(emptyState()), true);
  const onlyBooking = emptyState();
  onlyBooking.bookings = [{ id: "b1", status: "pending" }];
  assert.equal(requestsPageEmpty(onlyBooking), false, "حجز معلّق بلا طلب إيواء");
  const cancelledTiming = emptyState();
  cancelledTiming.registrationRequests = [{ id: "t", requestType: "timing_change", status: "cancelled" }];
  assert.equal(requestsPageEmpty(cancelledTiming), true, "طلب موعد ملغى لا يُعرض");
  assert.equal(requestsPageEmpty(requests()), false);
  assert.match(app, /\{isStaff && requestsPageEmpty\(s\) && <Empty text=\{message\("noRequestsRightNow"\)\} \/>\}/);
  assert.match(app, /\{isStaff && !requestsPageEmpty\(s\) && <PendingBookings /);
  assert.match(app, /\{!isStaff && !listed\.length && \(\s*<Empty text=\{message\("youHaveNoRegistrationRequestsYet"\)\} \/>/);
});

test("V-17 (الصف 178): وكيل المالك يرى «وكيل عن {الاسم}» في رئيسيته و«حسابي»", () => {
  const s = emptyState();
  s.owners = [{ id: "o1", displayName: "فهد العتيبي" }];
  s.horses = [{ id: "h1", ownerId: "o2", ownerName: "سعد" }];
  assert.equal(agentOwnerName(s, { role: "viewer", ownerRecordId: "o1" }), "فهد العتيبي");
  assert.equal(agentOwnerName(s, { role: "viewer", ownerRecordId: "o2" }), "سعد", "من اسم المالك على خيله");
  assert.equal(agentOwnerName(s, { role: "owner", ownerRecordId: "o1" }), "");
  assert.equal(agentOwnerName(s, null), "");
  const lines = app.match(/\{agentFor && <p className="muted agent-for">\{message\("agentForOwner", \{ name: agentFor \}\)\}<\/p>\}/g) || [];
  assert.equal(lines.length, 2, "الرئيسية و«حسابي»");
});

test("V-02: في شاشة تعذر الفتح «إعادة المحاولة» الفعل الرئيسي و«تسجيل الخروج» ثانوي", () => {
  assert.match(app, /<button className="button gold" onClick=\{\(\)=>retryLoginSession\(\)\}>\{message\("retry"\)\}<\/button>\s*<button className="button outline" onClick=\{\(\)=>void logout\(\)\}>/);
  const html = renderToStaticMarkup(createElement(StartupScreen, { progress: 50, issue: "تعذر الاتصال", onRetry: () => {}, onLogout: () => {} }));
  assert.match(html, /<button class="button gold">إعادة المحاولة<\/button>/);
  assert.match(html, /<button class="button outline">تسجيل الخروج<\/button>/);
});

test("C-39 (الصف 177): لا مدخل حجز لمالك الخيل ووكيله في App.tsx؛ الزائر وحده يُفتح له الحجز", () => {
  assert.match(app, /if \(intent === "book"\) \{ if \(a\.role === "visitor"\) setPushTab\("book"\); setTab\("services"\); return; \}/);
  assert.doesNotMatch(app, /bookAnAppointmentForYouAndYour/);
  // حجوزاتهما السابقة تبقى في صفحة الخدمات (ServicesPage)، والزائر يحجز من BookingFlow.
  assert.match(app, /<BookingFlow state=\{s\} actor=\{a\} act=\{act\} mode="visitor" \/>/);
});

test("E-24 (الجدول، الصف 12): رسالة النجاح باسم الإجراء، والافتراضي «تم» لا «تم الحفظ بنجاح»", () => {
  assert.equal(actionDoneText("booking.cancel"), "أُلغي الحجز");
  assert.equal(actionDoneText("request.create"), "أُرسل طلبك للإسطبل");
  assert.equal(actionDoneText("request.review", { status: "awaiting_owner_approval" }), "أُرسل العرض");
  assert.equal(actionDoneText("request.review", { status: "rejected" }), "تم");
  assert.equal(actionDoneText("booking.create"), "", "شاشة الحجز تعرض نتيجتها");
  assert.equal(actionDoneText("service.save"), "تم");
  assert.match(app, /await run\(async \(\) => \{ await execute\(\{ action, id, data, [^\n]*\}\); ok = true; \}, false, actionDoneText\(action, data\), ticket\?\.onSaved\);/);
  assert.match(app, /const perform = \(action: string, id\?: string, data\?: Record<string, any>, done = message\("done2"\)\) =>/);
  for (const [action, done] of [["expense.delete", "doneExpenseDeleted"], ["meal.delete", "doneItemDeleted"]])
    assert.match(app, new RegExp(`action: "${action.replace(".", "\\.")}",?[^]{0,240}?\\{ danger: true, done: message\\("${done}"\\) \\}`), action);
  assert.match(app, /member\("delete", u\.id\),\s*\{ danger: true, done: message\("doneMemberRemoved"\) \},/);
  assert.match(app, /selectStable\(null\); \},\s*\{ danger: true, done: message\("doneLeftStable"\) \},/);
  assert.match(app, /decision:"decline",expectedOffer:offerVersion\(r\)\}\}\),\{danger:true,done:message\("doneOfferDeclined"\)\}\)/);
  assert.equal(actionDoneText("request.accept", {}), "سُجّل الخيل");
});

test("DC-01: التأكيد الخطر زر danger باسم الفعل، وكل تأكيد معه «تراجع»", () => {
  const confirm = app.slice(app.indexOf("const confirm = ("), app.indexOf("const openStableSettings"));
  assert.match(confirm, /\{ done = message\("done2"\), danger = false \}: \{ done\?: string; danger\?: boolean \} = \{\}/);
  assert.match(confirm, /<Button kind=\{danger \? "danger" : "gold"\} onClick=\{\(\) => void run\(fn, true, done\)\}>\s*\{danger \? title : message\("confirmAction"\)\}/);
  assert.match(confirm, /<Button kind="outline" onClick=\{closeDetail\}>\s*\{message\("goBack"\)\}/);
});

test("E-25 وA-04: الرسالة والخطأ ومؤشر التنفيذ في الطبقة العليا فوق النافذة المفتوحة", () => {
  const html = renderToStaticMarkup(createElement(TopLayerStatus, { className: "toast", role: "status", children: "تم" }));
  assert.equal(html, '<div popover="manual" class="toast" role="status">تم</div>');
  assert.match(app, /<TopLayerStatus key=\{"toast:" \+ toast\} className="toast" role="status">/);
  assert.match(app, /<TopLayerStatus key="error" className="error-banner" role="alert">/);
  assert.match(app, /<TopLayerStatus key="busy" className="busy" role="status">/);
  assert.doesNotMatch(app, /<div className="(toast|busy|error-banner)"/);
  // قيم المتصفح الافتراضية لـ[popover] لا تغيّر أماكنها.
  assert.match(css, /\.toast\[popover\], \.error-banner\[popover\], \.busy\[popover\] \{ margin: 0; border: 0; overflow: visible; \}/);
  assert.match(css, /\.toast\[popover\] \{ top: auto; right: auto; height: auto; \}/);
});

test("B-01 وB-39 (الصف 59): بطاقة المصروف «دُفع:» و«غير مسدد {المبلغ} ر.س» و«دُفع بالكامل»، والرقم البارز تكلفة الشهر", () => {
  const card = app.slice(app.indexOf("const plan = expensePlan(ms, e, month)"), app.indexOf('<h2>{message("expensePayments")}'));
  assert.match(card, /<b className="expense-month-cost">\{money\(plan\)\}<Currency \/><\/b>/);
  assert.match(card, /\{!direct && <>: \{money\(e\.cost\)\}\{message\("sar2"\)\}<\/>\}/, "التكلفة الأساسية سطر ثانوي");
  assert.match(card, /\{message\("paid"\)\}: \{money\(paidNow\)\}/);
  assert.match(card, /<b className="value-positive">\{message\("paidInFullExpense"\)\}<\/b>/);
  assert.match(card, /<b className="value-negative">\{message\("unpaidAmount", \{ amount: money\(Math\.max\(0, plan - paidNow\)\) \}\)\}<\/b>[\s\S]*const pay = !direct && [^;]*plan > paidNow && !coveredFeedPlan\(expenseState, e, month\)[\s\S]*\{pay && <button type="button" className="button sj-tone" onClick=\{\(\) => payExpense\(e\)\}>/);
  for (const old of ['message("paid2")', 'message("outstanding")', 'message("paidInFull")', '<Button kind="gold" onClick={() => payExpense(e)}>'])
    assert.ok(!card.includes(old), old);
});
