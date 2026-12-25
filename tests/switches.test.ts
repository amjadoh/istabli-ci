// إسطبلي (D-130، T-129): جدول المفاتيح يطابق docs/PERMISSIONS.md، والحساب: العام ∩ الإسطبل ∩ من أعطى.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { needs } from "../functions/src/operate-needs";
import { ACTION_SWITCHES, BY_BOOKER, FREE_ACTIONS, SWITCHES, SWITCH_GROUPS, SWITCH_KEYS, can, memberSwitches, stopped, switchCell, switchDefault, switchOn, switchOwner, withChanges,
  type SwitchDoc, type SwitchGroup, type SwitchKey, type SwitchSection, type SwitchValues } from "../functions/src/switches";

const MEMBER: Record<SwitchGroup, { role: string; primary?: boolean }> = { primary: { role: "admin", primary: true }, deputy: { role: "admin" }, employee: { role: "employee" },
  owner: { role: "owner" }, viewer: { role: "viewer" }, visitor: { role: "visitor" } };
const SECTION: Record<SwitchSection, string> = { horses: "الخيل", requests: "الطلبات والخدمات", bookings: "الحجوزات", payments: "الدفعات والكشوف", expenses: "المصروفات والتقارير",
  stock: "المخزون", members: "الأعضاء والإسطبل", general: "عام في التطبيق" };
const NAME: Record<SwitchKey, string> = {
  horsesEdit: "إضافة الخيل وتعديل بياناته", boardingFees: "تغيير رسوم الإيواء", horsesExit: "إخراج الخيل وإرجاعه", horsesWithBalance: "نقل خيل عليه مبلغ", ownersEdit: "إضافة ملاك الخيل وتعديل بياناتهم",
  horsePhoto: "تغيير صورة خيله", requestsReview: "مراجعة الطلبات", servicesEdit: "إضافة الخدمات وتحديد أسعارها", servicesRecord: "تسجيل الخدمات المنفذة وتصحيحها",
  boardingRequest: "إرسال طلب إيواء", serviceRequest: "طلب خدمة للخيل", timingRequest: "طلب تغيير موعد الدفع", bookingsManage: "إدارة الحجوزات", bookingFeeWaive: "إلغاء رسوم عدم الحضور، وإلغاء «حضر» المسجّل بالغلط",
  visitBooking: "حجز موعد بنفسه", visitBoarding: "إرسال طلب إيواء", paymentsRecord: "تسجيل الدفعات", paymentsCorrect: "تصحيح الدفعات وإلغاؤها", statementsView: "الاطلاع على كشوف الملاك",
  statementsExport: "تنزيل كشف الحساب", expensesRecord: "تسجيل المصروفات وسدادها", expensesAmend: "تعديل مبالغ المصروفات وحذفها", financeReports: "الرواتب وصافي الشهر والتقارير",
  monthReopen: "فتح شهر مقفل للتعديل", stockManage: "إدارة المخزون والتغذية", stockValue: "اعتماد قيمة مخزون قديم", invites: "دعوة مالك خيل أو وكيل", membersManage: "إدارة الأعضاء والموظفين",
  stableDetails: "تعديل بيانات الإسطبل وشعاره", stableSetup: "تجهيز الحسابات وكتابة الشروط", publicPage: "نشر الصفحة العامة", messages: "إرسال الإشعارات والرد على البلاغات",
  activityLog: "الاطلاع على سجل العمليات", stableCreate: "إنشاء إسطبل خاص به",
};
const RIGHTS = ["الاطلاع على كشفه وما عليه", "إرسال بلاغ أو اقتراح", "مغادرة الإسطبل", "تعديل بيانات حسابه وحذفه"];
const CELL: Record<string, unknown> = { "✅": 1, "⛔": 0, "🔒": "L" };
const one = (group: SwitchGroup, key: SwitchKey, on: boolean): SwitchValues => ({ [group]: { [key]: on } });
const doc = (...values: SwitchValues[]): SwitchDoc => ({ version: 1, values: Object.assign({}, ...values) });

test("جدول المفاتيح يطابق docs/PERMISSIONS.md: ٣٤ مفتاحًا و٤ حقوق ثابتة، بالاسم والفئات والأرقام", () => {
  const text = readFileSync("docs/PERMISSIONS.md", "utf8"), part = text.slice(text.indexOf("## المفاتيح"));
  const rows = part.split("\n").filter((line) => line.startsWith("| ") && !line.startsWith("| القسم")).map((line) => line.split("|").slice(1, -1).map((x) => x.trim())).filter((r) => r.length === 9);
  const fixed = rows.filter((r) => r.slice(2, 8).includes("ثابت")), table = new Map(rows.filter((r) => !fixed.includes(r)).map((r) => [`${r[0]}|${r[1]}`, r]));
  assert.deepEqual(fixed.map((r) => r[1]).sort(), [...RIGHTS].sort());
  assert.deepEqual([...table.keys()].sort(), SWITCH_KEYS.map((key) => `${SECTION[SWITCHES[key].section]}|${NAME[key]}`).sort());
  for (const key of SWITCH_KEYS) {
    const def = SWITCHES[key], r = table.get(`${SECTION[def.section]}|${NAME[key]}`)!;
    const groups = Object.fromEntries(SWITCH_GROUPS.map((g, n) => [g, r[n + 2]] as const).filter(([, cell]) => cell).map(([g, cell]) => [g, CELL[cell] ?? assert.fail(`${r[1]}: ${cell}`)]));
    assert.deepEqual({ ...def.groups }, groups, key);
    assert.deepEqual(def.permissions.map((p) => `P-${String(p).padStart(3, "0")}`), r[8].split("،").map((x) => x.replace(/^\s*و?/, "").trim()), key);
  }
});
test("كل أمر في operate له مفتاح أو حق ثابت، ولا مفتاح لأمر غير موجود", () => {
  assert.deepEqual([...Object.keys(ACTION_SWITCHES), ...FREE_ACTIONS, ...Object.keys(BY_BOOKER)].sort(), Object.keys(needs).sort());
});
test("بلا وثائق: الفعلي هو الافتراضي لكل فئة، ومثله من لا مفاتيح محمّلة له", () => {
  for (const group of SWITCH_GROUPS) for (const key of SWITCH_KEYS) {
    assert.equal(memberSwitches(MEMBER[group])[key], switchDefault(key, group), `${group}.${key}`);
    assert.equal(can(MEMBER[group], key), switchDefault(key, group));
  }
});
test("كل مفتاح × كل فئة × مفتوح ومطفي: يتغيّر من مكانه وحده، والمقفل لا يتغيّر", () => {
  for (const key of SWITCH_KEYS) for (const group of SWITCH_GROUPS) for (const on of [true, false]) {
    const map = doc(one(group, key, on)), id = `${group}.${key}=${on}`, held = switchOwner(key, group);
    if (!held) { assert.equal(switchOn(key, group, map, map), false, id); continue; }
    assert.equal(held === "platform" ? switchOn(key, group, map) : switchOn(key, group, undefined, map), on, id);
    assert.equal(held === "platform" ? switchOn(key, group, undefined, map) : switchOn(key, group, map), switchDefault(key, group), id + ": من مكانه وحده");
  }
});
test("ما توقف عن مالك الإسطبل يتوقف عمّن تحته، ومالك الخيل يوقف وكيله، والنائب لا يوقف الموظف", () => {
  for (const key of SWITCH_KEYS) for (const group of ["deputy", "employee", "owner", "viewer"] as const) {
    if (switchOwner(key, group) !== "stable") continue;
    const open = one(group, key, true), needed = SWITCHES[key].needs, id = `${group}.${key}`;
    if (switchCell(key, "primary")) assert.equal(switchOn(key, group, doc(one("primary", key, false)), doc(open)), false, id);
    if (needed) assert.equal(switchOn(key, group, doc(one("primary", needed, false)), doc(open)), false, id);
    if (group === "viewer") assert.equal(switchOn(key, group, undefined, doc(open, one("owner", key, false))), false, id);
    if (group === "employee") assert.equal(switchOn(key, group, undefined, doc(open, one("deputy", key, false))), true, id);
  }
});
test("الرفض: ما أوقفه أحد يُرفض قبل القراءة، والمتوقف افتراضيًا لرسالته القديمة، والحق الثابت يمر", () => {
  const me = (group: SwitchGroup, general: SwitchValues = {}, stable: SwitchValues = {}) => ({ ...MEMBER[group], switches: memberSwitches(MEMBER[group], doc(general), doc(stable)) });
  assert.equal(stopped(me("employee"), "income.void"), false);
  assert.equal(stopped(me("employee", {}, one("employee", "paymentsRecord", false)), "income.pay"), true);
  assert.equal(stopped(me("visitor", one("visitor", "visitBooking", false)), "booking.create"), true);
  assert.equal(stopped(me("visitor", one("visitor", "visitBooking", false)), "booking.move"), true);
  assert.equal(stopped(me("visitor", one("visitor", "visitBooking", false)), "booking.cancel"), false, "الإلغاء يبقى");
  assert.equal(stopped(me("primary", one("visitor", "visitBooking", false)), "booking.create"), false);
  assert.equal(stopped(me("owner", {}, one("owner", "serviceRequest", false)), "request.withdraw"), false, "السحب يبقى");
  assert.equal(stopped(me("owner", one("primary", "requestsReview", false)), "service.add.request"), true, "لا أحد يراجع الطلب");
  assert.equal(stopped(me("employee", {}, one("employee", "horsesEdit", false)), "profile.save"), false);
});
test("المحفوظ فرق عن الافتراضي وحده، والرجوع للافتراضي يمسحه", () => {
  const values = withChanges({}, [{ group: "employee", key: "paymentsRecord", on: false }, { group: "employee", key: "paymentsCorrect", on: true }]);
  assert.deepEqual(values, { employee: { paymentsRecord: false, paymentsCorrect: true } });
  assert.deepEqual(withChanges(values, [{ group: "employee", key: "paymentsRecord", on: true }, { group: "employee", key: "paymentsCorrect", on: false }]), {});
});
