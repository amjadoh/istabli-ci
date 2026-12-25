// إسطبلي (M2، أمر أمجد ٥ ديسمبر): الموظف لا يقرأ من عضويات الإسطبل إلا مالكي الخيل والزوار (firestore.rules، ويفحصها
// scripts/member-privacy-rules-check.cjs على المحاكي). هنا: شاشات الموظف الثلاث تعمل بما يصله فعلًا — خيارات مالك الخيل،
// بريد صاحب طلب الإيواء، وجوال صاحب الحجز لواتساب — واستعلامه يطابق القاعدة.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyState, type State } from "../functions/src/domain";
import { horseOwnerOptions } from "../src/billing-start";
import { bookingPhone } from "../src/whatsapp-messages";
import { EMPLOYEE_MEMBER_ROLES, withOwnProfile } from "../src/member-scope";

const read = (file: string) => readFileSync(file, "utf8");
const all = [
  { id: "founder", role: "admin", primary: true, displayName: "مالك الإسطبل", email: "founder@example.test", phoneNumber: "0500000001" },
  { id: "deputy", role: "admin", primary: false, displayName: "النائب", email: "deputy@example.test", phoneNumber: "0500000002" },
  { id: "staff", role: "employee", displayName: "الموظف", email: "staff@example.test", phoneNumber: "0500000003" },
  { id: "staff2", role: "employee", displayName: "موظف آخر", email: "staff2@example.test", phoneNumber: "0500000004" },
  { id: "agent", role: "viewer", ownerRecordId: "rec1", displayName: "الوكيل", email: "agent@example.test", phoneNumber: "0500000005" },
  { id: "linked", role: "owner", ownerRecordId: "rec1", displayName: "مالك مربوط", email: "linked@example.test", phoneNumber: "0551111111" },
  { id: "free", role: "owner", displayName: "مالك بلا سجل", email: "free@example.test", phoneNumber: "0552222222" },
  { id: "guest", role: "visitor", displayName: "زائر", email: "guest@example.test", phoneNumber: "0553333333" },
];
/** ما يصل الموظف: نتيجة استعلامه (role in EMPLOYEE_MEMBER_ROLES) ووثيقته. */
const employeeState = () => {
  const s = emptyState() as State;
  s.users = withOwnProfile(all.filter((u) => (EMPLOYEE_MEMBER_ROLES as readonly string[]).includes(u.role)), all.find((u) => u.id === "staff")) as State["users"];
  s.owners = [{ id: "rec1", displayName: "سجل المالك", phoneNumber: "0559999999", linkedUserId: "linked" }] as State["owners"];
  return s;
};

test("M2: ما يصل الموظف من العضويات مالكو الخيل والزوار ووثيقته فقط، بلا بريد مالك الإسطبل ونائبه والموظفين والوكلاء", () => {
  const s = employeeState();
  assert.deepEqual(s.users.map((u) => u.id), ["staff", "linked", "free", "guest"]);
  for (const hidden of ["founder@example.test", "deputy@example.test", "staff2@example.test", "agent@example.test"])
    assert.ok(!JSON.stringify(s.users).includes(hidden), hidden);
  assert.deepEqual(withOwnProfile([{ id: "a" }, { id: "me" }], { id: "me" }).map((r) => r.id), ["me", "a"]);
});

test("M2: خيارات مالك الخيل عند الموظف كما كانت، وخيل «ملك الإسطبل» يبقى مالكها باسمه المحفوظ", () => {
  const s = employeeState(), label = (n: string) => n;
  assert.deepEqual(horseOwnerOptions(s, label).map(([id]) => id), ["rec1", "free", "guest"]);
  // مالك الإسطبل مالك الخيل الحالي: عضويته لا تصل الموظف، فيُعرض باسم الخيل المحفوظ ولا يفرغ الحقل الإلزامي.
  assert.deepEqual(horseOwnerOptions(s, label, "founder", "مالك الإسطبل").at(-1), ["founder", "مالك الإسطبل"]);
  assert.equal(horseOwnerOptions(s, label, "founder").some(([id]) => id === "founder"), false);
  assert.match(read("src/App.tsx"), /horseOwnerOptions\(s, \(name\) => message\("AppText36", \{value1: name\}\), String\(h\?\.ownerId \|\| ""\), String\(h\?\.ownerName \|\| ""\)\)/);
});

test("M2: بريد صاحب طلب الإيواء وجوال صاحب الحجز يصلان الموظف", () => {
  const s = employeeState();
  // App.tsx: بريد صاحب الطلب من s.users بمعرّف ownerId (زائر أو مالك خيل).
  assert.match(read("src/App.tsx"), /isStaff && s\.users\.find\(\(u\) => u\.id === r\.ownerId\)\?\.email/);
  for (const ownerId of ["guest", "free"]) assert.ok(s.users.find((u) => u.id === ownerId)?.email, ownerId);
  assert.equal(bookingPhone(s, { id: "b1", who: "visitor", visitorId: "guest" }), "0553333333");
  assert.equal(bookingPhone(s, { id: "b2", who: "owner", ownerId: "rec1" }), "0551111111");
  assert.equal(bookingPhone(s, { id: "b3", who: "owner", ownerId: "free" }), "0552222222");
});

test("M2: استعلام الموظف يطابق القاعدة، ومالك الإسطبل ونائبه يقرآن العضويات كلها كما كانا", () => {
  const service = read("src/service.ts"), rules = read("firestore.rules");
  assert.match(service, /c === "users" && a\.role === "employee" \? query\(ref, where\("role", "in", \[\.\.\.EMPLOYEE_MEMBER_ROLES\]\)\)/);
  assert.match(service, /else if \(c === "users" && a\.role === "employee"\) state\.users = withOwnProfile\(rows,/);
  assert.match(rules, /resource\.data\.role in \['owner', 'visitor'\]/);
  assert.match(rules, /allow list: if isAdmin\(sid\) \|\| employeeSeesMember\(sid\);/);
  assert.deepEqual([...EMPLOYEE_MEMBER_ROLES], ["owner", "visitor"]);
});
