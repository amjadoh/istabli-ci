// إسطبلي (الجولة ٣٢، المسار F1): بطاقة الخيل وكشف الحساب و«الدفعات المستلمة» وبداية الاحتساب في نموذج الخيل.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyState, type Actor, type Row } from "../functions/src/domain";
import { businessDay } from "../functions/src/dates";
import { HorseAccount, ReceiptDetails, statementExportOwner, statementHorses } from "../src/account-ui";
import { horseNetText } from "../src/finance-ui";
import { billingPreview, horseOwnerLock, horseOwnerOptions, ownerChangeWarning } from "../src/billing-start";
import { statementRows } from "../src/statement-export";

const app = readFileSync("src/App.tsx", "utf8");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const today = businessDay(new Date().toISOString());
const monthBefore = (m: string, n = 1) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 - n, 1)).toISOString().slice(0, 7);
};
const older = monthBefore(today.slice(0, 7), 2);
const plain = (text: string) => text.replace(/[\u2066-\u2069]/g, "");
const horse = (id: string, ownerId: string, extra: Partial<Row> = {}): Row => ({ id, name: "خيل " + id, ownerId, ownerName: ownerId === "o1" ? "فهد" : "سعد",
  status: "boarding", entryDate: older + "-01", dueDate: older + "-01", paymentTiming: "start", billingPolicy: "full_month", boardingFee: 1000, ...extra });

test("B-10: اسم الخيل أول سطر السند المطوي في «الدفعات المستلمة» وحدها", () => {
  const receipt: Row = { id: "r1", amount: 250, collectedAt: today, horseName: "نجمة", method: "cash", accountVersion: 1, allocations: [] };
  const listed = plain(renderToStaticMarkup(createElement(ReceiptDetails, { receipt, showHorse: true })));
  const inStatement = renderToStaticMarkup(createElement(ReceiptDetails, { receipt }));
  assert.match(listed, /<summary><bdi dir="auto">نجمة<\/bdi> · 250\.00/);
  assert.doesNotMatch(inStatement.slice(0, inStatement.indexOf("</summary>")), /نجمة/);
  assert.match(app, /<ReceiptDetails receipt=\{i\} key=\{i\.id\} showHorse expenses=\{s\.expenses\}>/);
});

test("A-17: منتقي الكشف للإدارة والموظف ومالك الخيل، بخيل المالك نفسه وحده", () => {
  const s = emptyState();
  s.horses = [horse("a", "o1"), horse("b", "o1"), horse("c", "o2"), horse("p", "o1", { status: "private" })];
  assert.deepEqual(statementHorses(s, s.horses[0]).map((h) => h.id), ["a", "b"]);
  assert.deepEqual(statementHorses(s, s.horses[2]).map((h) => h.id), ["c"]);
  assert.match(app, /const siblings = statementHorses\(s, accountHorse, accountViewed\);/);
  assert.match(app, /\{siblings\.length > 1 &&/);
  assert.doesNotMatch(app, /\{ownerId && s\.horses\.filter\(h => h\.ownerId === ownerId && !isPrivateHorse\(h\)\)\.length > 1/);
});

test("B-21: التصدير لمالك الإسطبل ونائبه والموظف (D-128، P-038) بمالك الخيل المفتوح", () => {
  const h = horse("c", "o2");
  assert.equal(statementExportOwner({ role: "admin", uid: "admin" }, h), "o2");
  assert.equal(statementExportOwner({ role: "employee", uid: "emp" }, h), "o2");
  assert.equal(statementExportOwner({ role: "owner", uid: "u1", ownerRecordId: "o1" }, h), "o1");
  assert.equal(statementExportOwner({ role: "viewer", uid: "u2", ownerRecordId: "o1" }, h), "o1");
  const s = emptyState();
  s.horses = [horse("a", "o1"), horse("b", "o1"), horse("c", "o2")];
  assert.deepEqual([...new Set(statementRows(s, statementExportOwner(admin, s.horses[2])!, today).map((r) => r[0]))], ["خيل c"]);
  const html = renderToStaticMarkup(createElement(HorseAccount, { state: s, horse: s.horses[2], canPay: true, onPay: async () => {},
    onExport: () => {}, exportScope: "owner" }));
  assert.match(html, /تصدير كل خيل المالك/);
  assert.doesNotMatch(html, /تصدير جميع خيلي/);
  assert.match(app, /onExport=\{exportOwner \?/);
});

test("A-21 (الصف 60): صافي الخيل «فائض / عجز {المبلغ}» و«توازن» بلا مبلغ في البطاقة وقائمة الخيل", () => {
  assert.equal(horseNetText(0), "توازن");
  assert.equal(horseNetText(0.004), "توازن");
  assert.match(plain(horseNetText(250)), /^فائض 250\.00\s?ر\.س$/u);
  assert.match(plain(horseNetText(-300)), /^عجز 300\.00\s?ر\.س$/u);
  const panel = readFileSync("src/finance-ui.tsx", "utf8");
  // سرج (T-141): الكلمة بجانب الاسم والرقم وحده الكبير، و«توازن» بلا مبلغ.
  assert.match(panel, /<i className="sj-net" data-net=\{netState\(result\)\}>\{netWords\(result, \(\) => ""\)\.trim\(\)\}<\/i>/);
  assert.match(panel, /<b>\{netState\(result\) === "balanced" \? netWords\(result, \(\) => ""\)\.trim\(\) : <Amount value=\{Math\.abs\(result\)\} \/>\}<\/b>/);
  assert.match(app, /`\$\{FINANCE\.result\} \$\{horseNetText\(f\.margin\)\}`/);
  assert.doesNotMatch(app, /message\("AppText13"/);
});

test("A-08 وA-09 (الصف 157): اسم واحد «كشف الحساب والدفعات»، وزر «خيلي» هو زر الرئيسية، ومالك الخيل لا يرى «الدفعات المستلمة»", () => {
  assert.match(app, /title=\{FINANCE\.ownerStatement\}/);
  assert.doesNotMatch(app, /message\("horseAccountStatement"\)/);
  // إسطبلي (الجولة الخامسة، البند 14، D-021): ومع كشوف خيله ما بقي عليه من خيل انتقلت إلى غيره.
  assert.match(app, /<OwnerDueCard rows=\{\[\.\.\.statements, \.\.\.transferredDues\]\} onStatement=\{openOwnerStatement\}\/>/);
  assert.match(app, /<Button kind="outline" onClick=\{openOwnerStatement\}>\{FINANCE\.ownerStatement\}<\/Button>/);
  assert.match(app, /income: isStaff \? message\("paymentsReceived"\) : FINANCE\.ownerStatement,/);
  // إسطبلي (الجولة ٣٣، B-09): التبويب الداخلي للفريق «سندات الشهر» (monthReceiptsTab)؛ مالك الخيل يبقى «دفعاتي».
  assert.match(app, /\{isStaff \? message\("monthReceiptsTab"\) : FINANCE\.payments\}/);
  const s = emptyState();
  s.horses = [horse("a", "o1")];
  // إسطبلي (A-33): التبويبان لمن يسجّل الدفعات؛ لمالك الخيل اسم الكشف عنوان النافذة وحده (كان معه زر بالاسم نفسه لا يفعل شيئًا).
  const statement = (canPay: boolean) => renderToStaticMarkup(createElement(HorseAccount, { state: s, horse: s.horses[0], canPay, onPay: async () => {} }));
  assert.match(statement(true), />كشف الحساب والدفعات<\/button>/);
  assert.doesNotMatch(statement(false), />كشف الحساب والدفعات<\/button>/);
});

test("A-10: قائمة «المالك» في نموذج الخيل بلا مالك الإسطبل ولا الموظف ولا وكيل المالك", () => {
  const s = emptyState();
  s.owners = [{ id: "o1", displayName: "فهد" }];
  s.users = [
    { id: "admin", role: "admin", displayName: "مالك الإسطبل" }, { id: "emp", role: "employee", displayName: "موظف" },
    { id: "agent", role: "viewer", displayName: "وكيل" }, { id: "own", role: "owner", displayName: "مالك جديد" },
    { id: "vis", role: "visitor", displayName: "زائر" }, { id: "off", role: "owner", displayName: "موقوف", disabled: true },
    { id: "linked", role: "owner", displayName: "مرتبط", ownerRecordId: "o1" },
  ];
  assert.deepEqual(horseOwnerOptions(s, (n) => n + "*").map(([id]) => id), ["o1", "own", "vis"]);
  // إسطبلي (M2، ٥ ديسمبر): يُمرَّر اسم المالك المحفوظ في الخيل أيضًا (الموظف لا يقرأ عضوية مالك الإسطبل)؛ المعرّف كما كان.
  assert.match(app, /\.\.\.horseOwnerOptions\(s, \(name\) => message\("AppText36"[^\n]*String\(h\?\.ownerId \|\| ""\), String\(h\?\.ownerName \|\| ""\)\)/);
  // إسطبلي (الجولة ٣٢، A-10، إصلاح البناء): خيل «ملك الإسطبل» مالكه حساب مالك الإسطبل: يبقى مالكه الحالي خيارًا (وإلا فرغ الحقل الإلزامي
  // ولم يُحفظ تعديل الخيل)، ولا يُضاف غيره من المستبعدين، ولا يتكرر من هو في القائمة أصلًا.
  assert.deepEqual(horseOwnerOptions(s, (n) => n + "*", "admin"), [["o1", "فهد"], ["own", "مالك جديد*"], ["vis", "زائر*"], ["admin", "مالك الإسطبل*"]]);
  assert.deepEqual(horseOwnerOptions(s, (n) => n + "*", "own").map(([id]) => id), ["o1", "own", "vis"]);
  assert.deepEqual(horseOwnerOptions(s, (n) => n + "*", "gone").map(([id]) => id), ["o1", "own", "vis"]);
});

test("V-06 وB-08 وB-51 وB-15: «الدفعات المستلمة» بمنتقي شهر، ودفعات الملاك تحت عنوانها، و«ملاك متأخرون» يصفّي المتأخر، وشهر سداد المصروف باسمه", () => {
  const income = app.slice(app.indexOf('{tab === "income" && ('), app.indexOf('{tab === "expenses" && isStaff && ('));
  assert.match(income, /<MonthSelect label=\{message\("month"\)\} min=\{accountingStart\(s\)\.slice\(0,7\)\|\|undefined\} max=\{inventoryDay\.slice\(0,7\)\}/);
  assert.ok(income.indexOf("<MonthSelect") < income.indexOf("income-summary"), "تحت العنوان");
  assert.match(income, /<section className="card owner-payments"><h2>\{message\("horseOwnerPayments"\)\}<\/h2>\{rows\}/);
  assert.match(income, /\(!lateOnly \|\| !isStaff \|\| row\.late > 0\)/);
  assert.match(income, /onClick=\{\(\) => setLateOnly\(false\)\}>\{message\("all"\)\}/);
  assert.match(app, /setIncomeTab\("pending"\);setLateOnly\(true\);go\("income"\);\}\}><b>/);
  assert.match(app, /message\("AppText21", \{value1: displayMonth\(period\)/);
});

test("N-02 (صار T-036 بقرار D-021، ٢١ ديسمبر): سؤال وتنبيه تغيير المالك من مالك الإسطبل ونائبه، والأثر من نفس الاختيار، ويُحذف الجزء الذي قيمته صفر", () => {
  const s = emptyState();
  s.owners = [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }];
  s.horses = [horse("a", "o1")];
  const values = { ...s.horses[0], ownerId: "o2" };
  assert.match(ownerChangeWarning(s, values, today, "admin"), /اختر ما يحدث للمبلغ قبل الحفظ/);
  const move = { ...values, ownerTransfer: "move" };
  assert.match(ownerChangeWarning(s, move, today, "admin"), /ينتقل إلى سعد: المتبقي على هذا الخيل 3,000\.00 ر\.س\. ويبقى لدى فهد ما دفعه فقط\./);
  // T-036: الحجوزات الجاية اللي عليها رسوم بس (المؤكد بدون رسوم والملغي ما ينعدون).
  s.bookings = [{ id: "b1", horseId: "a", who: "owner", status: "confirmed", date: "2199-01-01", time: "17:00", price: 100 }, { id: "b2", horseId: "a", who: "owner", status: "confirmed", date: "2199-01-01", time: "17:00", price: 100 },
    { id: "b3", horseId: "a", who: "owner", status: "cancelled", price: 100 }, { id: "b4", horseId: "a", who: "owner", status: "confirmed", date: "2199-01-01", time: "17:00", price: 0 }];
  assert.match(ownerChangeWarning(s, move, today, "admin"), /المتبقي على هذا الخيل 3,000\.00 ر\.س، و2 من الحجوزات القادمة برسوم/);
  assert.match(ownerChangeWarning(s, { ...values, ownerTransfer: "keep" }, today, "admin"), /يبقى على فهد: المتبقي 3,000\.00 ر\.س، و2 من الحجوزات القادمة برسوم باسمه/);
  const free = emptyState();
  free.owners = s.owners;
  free.horses = [horse("a", "o1", { entryDate: "2099-01-01", dueDate: "2099-01-01" })];
  free.bookings = [{ id: "b1", horseId: "a", who: "owner", status: "confirmed", date: "2199-01-01", time: "17:00", price: 100 }];
  assert.match(ownerChangeWarning(free, { ...free.horses[0], ownerId: "o2", ownerTransfer: "move" }, today, "admin"), /تنتقل إلى سعد: 1 من الحجوزات القادمة برسوم/);
  free.bookings = [{ id: "b1", horseId: "a", who: "owner", status: "confirmed", date: "2199-01-01", time: "17:00", price: 0 }];
  assert.equal(ownerChangeWarning(free, { ...free.horses[0], ownerId: "o2" }, today, "admin"), "", "بلا بنود ولا حجوزات برسوم");
  assert.equal(ownerChangeWarning(s, { ...s.horses[0] }, today, "admin"), "", "المالك لم يتغير");
  assert.equal(ownerChangeWarning(s, values, today, "employee"), "", "للإدارة وحدها");
  assert.match(app, /ownerChangeWarning\(state, \{ \.\.\.v, \.\.\.lockedValues \}, today\(\), form\.ownerChangeRole\)/);
  assert.match(app, /<OwnerTransferQuestion state=\{state\} values=\{\{ \.\.\.v, \.\.\.lockedValues \}\} update=\{update\}/);
});

test("N-03 (م١٥): معاينة بداية قادمة «بعدد أيام الإقامة» تذكر البند الأول من الكشف ثم الرسم الشهري؛ والشهر الكامل كما هو", () => {
  const s = emptyState();
  const [y, m] = today.slice(0, 7).split("-").map(Number);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  const days = new Date(Date.UTC(Number(next.slice(0, 4)), Number(next.slice(5)), 0)).getUTCDate();
  const base = { status: "boarding", entryDate: next + "-16", dueDate: next + "-16", boardingFee: days * 10, paymentTiming: "end" };
  const perDay = billingPreview(s, { ...base, billingPolicy: "per_day" }, today)!.lines.join(" ");
  assert.ok(perDay.includes(String((days - 15) * 10)), perDay);
  assert.ok(perDay.includes(String(days * 10)), perDay);
  const fullMonth = billingPreview(s, { ...base, billingPolicy: "full_month", entryDate: next + "-01", dueDate: next + "-01" }, today)!.lines.join(" ");
  assert.match(fullMonth, /ر\.س شهريًا، وأول استحقاق في/);
});

test("N-05: قفل حقل المالك يُحسب من الحالة الحية عند كل عرض، والحقل المقفل يُرسل بقيمته المحفوظة", () => {
  const s = emptyState();
  s.horses = [horse("a", "o1", { entryDate: "2099-01-01", dueDate: "2099-01-01" })];
  assert.equal(horseOwnerLock(s, s.horses[0], today, "employee"), "", "عند الفتح: لا بنود");
  const later = structuredClone(s);
  later.bookings = [{ id: "b1", horseId: "a", who: "owner", status: "confirmed", date: "2199-01-01", time: "17:00", price: 75 }];
  assert.notEqual(horseOwnerLock(later, later.horses[0], today, "employee"), "", "بعد الفتح: حجز برسوم");
  assert.match(app, /lock: \(live: State\) => horseOwnerLock\(live, live\.horses\.find\(\(x\) => x\.id === h\.id\) \|\| h, today\(\), horseRole\)/);
  assert.match(app, /const locks = Object\.fromEntries\(form\.fields\.filter\(\(f\) => f\.lock\)\.map\(\(f\) => \[f\.name, f\.lock!\(state\)\]\)\);/);
  assert.match(app, /onSubmit\(\{ \.\.\.v, \.\.\.lockedValues, \.\.\.\(late \? \{ countedMonth: late\.counted \} : \{\}\) \}, owner\?\.ownership \|\| \{\}\)/);
  assert.doesNotMatch(app, /readOnly: true, hint: horseOwnerLock/);
});
