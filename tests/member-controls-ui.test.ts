// إسطبلي (D-130، T-129): شاشة «التحكم بالأعضاء»: ما يعرضه كل مفتاح لكل من يفتحها، ومن أوقفه، وما يرجع عند «إرجاع للافتراضي».
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { SWITCHES, SWITCH_GROUPS, SWITCH_KEYS, can, memberSwitches, switchCell, switchDefault, switchOwner, type SwitchKey, type SwitchValues } from "../functions/src/switches";
import {
  GROUPS, GROUP_TEXT, FIXED_TEXT, SECTION_TEXT, titleOf, noteOf, controlsOf, cell, isEdited, resetList, fallout, pageControl, pageInstead,
  type ControlsData,
} from "../src/member-controls-view";
import { readsStaffLedger } from "../src/member-scope";

const data = (general: SwitchValues = {}, stable: SwitchValues = {}): ControlsData => ({ general: { version: 1, values: general }, stable: { version: 1, values: stable }, stables: 12 });
const def = (key: SwitchKey) => ({ key, section: SWITCHES[key].section });
const names = (rows: { group: string; key: string; on: boolean }[]) => rows.map((x) => `${x.group}.${x.key}:${x.on}`).sort();

test("كل مفتاح وقسم وفئة له نص باللغتين، ولا نص لمفتاح غير موجود", () => {
  const rows = SWITCH_GROUPS.flatMap((group) => controlsOf(group)), real = new Set<string>(rows.flatMap((row) => [titleOf(row), noteOf(row)]));
  for (const row of rows) for (const key of [titleOf(row), SECTION_TEXT[row.section]]) assert.ok(ar[key]?.trim() && en[key]?.trim(), row.key + " " + key);
  for (const row of rows) if (noteOf(row) in ar) assert.ok(en[noteOf(row)].trim(), row.key);
  for (const group of SWITCH_GROUPS) for (const key of [GROUP_TEXT[group], FIXED_TEXT[group]]) assert.ok(ar[key] && en[key], key);
  const other = ["mcTitle", "mcTurnedOn", "mcTurnedOff", "mcNothingEdited"];
  assert.deepEqual(Object.keys(ar).filter((key) => /^mc[TN][A-Z]/.test(key) && !real.has(key)), []);
  for (const key of other) assert.ok(key in ar, key);
});
test("مدير المنصة: مفاتيح مالك الإسطبل والزائر والعام ملوّنة، والباقي رمادي يعرض الافتراضي أو وضع إسطبل", () => {
  for (const group of SWITCH_GROUPS) for (const row of controlsOf(group)) {
    const here = cell("platform", group, row, data());
    assert.equal(here.fixed, !!row.right || switchOwner(row.key as SwitchKey, group) !== "platform", group + "." + row.key);
    assert.equal(here.on, !!row.right || switchDefault(row.key as SwitchKey, group), group + "." + row.key);
  }
  const off = data({}, { employee: { paymentsRecord: false } });
  assert.equal(cell("platform", "employee", def("paymentsRecord"), off).on, true);
  assert.equal(cell("platform", "employee", def("paymentsRecord"), off, "stable").on, false);
});
test("مالك الإسطبل ونائبه: يغيّران من تحتهما وحدهم، وما يخصهما رمادي ومعه من يتحكم فيه", () => {
  assert.deepEqual(cell("primary", "employee", def("paymentsCorrect"), data()), { on: false, fixed: false });
  assert.deepEqual(cell("primary", "deputy", def("paymentsCorrect"), data()), { on: true, fixed: false });
  assert.equal(cell("primary", "primary", def("paymentsCorrect"), data()).why, "mcWhyPlatform");
  assert.equal(cell("primary", "employee", def("financeReports"), data()).why, "mcWhyLocked");
  assert.equal(cell("primary", "employee", def("stableCreate"), data()).why, "mcWhyPlatform");
  assert.deepEqual(cell("deputy", "employee", def("paymentsCorrect"), data()), { on: false, fixed: false });
  assert.equal(cell("deputy", "deputy", def("paymentsCorrect"), data()).why, "mcWhyOwner");
  assert.equal(cell("deputy", "employee", def("paymentsCorrect"), data({}, { deputy: { paymentsCorrect: false } })).why, "mcWhyNotYours");
  assert.ok(!GROUPS.primary.includes("visitor") && !GROUPS.deputy.includes("visitor") && !GROUPS.deputy.includes("primary"));
});
test("الأثر: المنصة على من تحت المالك، ومالك الخيل على وكيله، والمفتاح على ما يحتاجه. والحق الثابت لا يتوقف", () => {
  const off = data({ primary: { paymentsRecord: false } });
  for (const group of ["deputy", "employee"] as const) assert.deepEqual(cell("primary", group, def("paymentsRecord"), off), { on: false, fixed: true, why: "mcWhyPlatformOff" });
  assert.equal(cell("primary", "viewer", def("serviceRequest"), data({}, { owner: { serviceRequest: false } })).why, "mcWhyHorseOwnerOff");
  for (const key of ["boardingRequest", "serviceRequest", "timingRequest"] as const)
    assert.deepEqual(cell("primary", "owner", def(key), data({ primary: { requestsReview: false } })), { on: false, fixed: true, why: "mcWhyPlatformOff" }, key);
  for (const [key, need] of [["visitBooking", "bookingsManage"], ["visitBoarding", "requestsReview"]] as const)
    assert.deepEqual(cell("platform", "visitor", def(key), data({ primary: { [need]: false } })), { on: false, fixed: true, why: "mcWhyNoReviewer" }, key);
  assert.deepEqual(cell("primary", "employee", def("paymentsRecord"), data({}, { employee: { statementsView: false } })), { on: true, fixed: false });
  for (const row of controlsOf("owner").filter((x) => x.right)) for (const viewer of ["platform", "primary", "deputy"] as const)
    assert.deepEqual(cell(viewer, "owner", row, data()), { on: true, fixed: true, why: "mcWhyRight" });
  assert.deepEqual(controlsOf("owner").filter((x) => x.right).map((x) => x.key), ["own", "rep", "leave", "me"]);
  assert.ok(!controlsOf("primary").some((x) => x.key === "leave"));
});
test("الرجوع للافتراضي: ما عدّله من فتح الشاشة وحده، فزر المنصة لا يمس اختيار إسطبل", () => {
  const mixed = data({ primary: { publicPage: false }, visitor: { visitBooking: false } }, { employee: { paymentsCorrect: true }, deputy: { messages: false } });
  assert.deepEqual(names(resetList("platform", mixed)), ["primary.publicPage:true", "visitor.visitBooking:true"]);
  assert.deepEqual(names(resetList("primary", mixed)), ["deputy.messages:true", "employee.paymentsCorrect:false"]);
  assert.deepEqual(names(resetList("deputy", mixed)), ["employee.paymentsCorrect:false"]);
  assert.equal(isEdited("primary", "employee", def("paymentsCorrect"), mixed), true);
  assert.deepEqual(resetList("platform", data()), []);
});
test("تنبيه الإيقاف العام يذكر من يتوقف معه، بلا المقفل دائمًا", () => {
  assert.deepEqual(fallout("primary", def("requestsReview")), ["deputy", "employee", "owner", "viewer", "visitor"]);
  assert.deepEqual(fallout("primary", def("bookingsManage")), ["deputy", "employee", "visitor"]);
  assert.deepEqual(fallout("primary", def("paymentsRecord")), ["deputy", "employee"]);
  assert.deepEqual(fallout("primary", def("financeReports")), ["deputy"]);
  assert.deepEqual(fallout("primary", def("activityLog")), ["deputy", "employee", "owner", "viewer"]);
  assert.deepEqual(fallout("visitor", def("visitBooking")), []);
});
test("صفحة متوقفة: يرجع لصفحة متاحة، وكشف مالك الخيل لا يتوقف", () => {
  assert.equal(pageControl("income", false), undefined);
  assert.equal(pageControl("income", true), "statementsView");
  assert.equal(pageInstead("expenses", (key) => key === "statementsView"), "income");
  assert.equal(pageInstead("expenses", () => false), "dashboard");
  assert.equal(pageInstead("inventory", () => true), "dashboard");
});
test("كل مفتاح يحكم زرًا أو صفحة في الشاشات", () => {
  const source = readdirSync("src").filter((name) => name.endsWith(".tsx")).map((name) => readFileSync("src/" + name, "utf8")).join("\n");
  const pages = ["members", "reports", "activity", "inventory", "expenses", "income"].map((page) => pageControl(page, true));
  // «stableCreate» يحكمه رد الخادم: الشاشة قبل اختيار إسطبل.
  assert.deepEqual(SWITCH_KEYS.filter((key) => key !== "stableCreate" && !pages.includes(key) && !source.includes(`can("${key}")`)), []);
  assert.ok(SWITCH_KEYS.every((key) => SWITCH_GROUPS.some((group) => switchCell(key, group))));
});
test("بلا مفتاح محفوظ: كل زر لمن كان له قبل المفاتيح بالضبط (شرط main: مالك الإسطبل ونائبه، أو الفريق، أو مالك الخيل ووكيله، أو الزائر)", () => {
  const managers: SwitchKey[] = ["horsesWithBalance", "paymentsCorrect", "expensesAmend", "financeReports", "monthReopen", "stockValue", "membersManage", "stableSetup", "publicPage", "messages"];
  const ownerSide: SwitchKey[] = ["horsePhoto", "boardingRequest", "serviceRequest", "timingRequest"], visitor: SwitchKey[] = ["visitBooking", "visitBoarding"], alsoOwner: SwitchKey[] = ["statementsExport", "activityLog"];
  const before = (key: SwitchKey, role: string) => {
    const admin = role === "admin", team = admin || role === "employee", owner = role === "owner" || role === "viewer";
    return key === "stableCreate" || (managers.includes(key) ? admin : ownerSide.includes(key) ? owner : visitor.includes(key) ? role === "visitor" : team || (owner && alsoOwner.includes(key)));
  };
  for (const member of [{ role: "admin", primary: true }, { role: "admin" }, { role: "employee" }, { role: "owner" }, { role: "viewer" }, { role: "visitor" }]) for (const key of SWITCH_KEYS) {
    const label = `${member.role}${member.primary ? " (مالك الإسطبل)" : ""} ${key}`;
    assert.equal(can({ ...member, switches: memberSwitches(member) }, key), before(key, member.role), label);
    assert.equal(can(member, key), before(key, member.role), label + " بلا تحميل");
  }
});
test("كشف التشغيل من الخادم للموظف، وللإدارة حين تتوقف عنها الرواتب وحدها", () => {
  assert.deepEqual([{ role: "admin" }, { role: "admin", switches: { financeReports: true } }, { role: "admin", switches: { financeReports: false } }, { role: "employee", switches: { financeReports: false } }, { role: "owner", switches: { financeReports: false } }].map(readsStaffLedger), [false, false, true, true, false]);
});
test("قائمة الأعضاء تبقى للنائب ولو توقفت إدارتها، وشاشة المفاتيح لا (D-143، 13)", () => {
  assert.deepEqual([pageControl("members", true, true), pageControl("members", true), pageControl("controls", true, true)], [undefined, "membersManage", "membersManage"]);
});
