// إسطبلي (D-130، T-129): جدول P في permissions-matrix على الخادم نفسه بمفاتيح مغيّرة: ما أوقف يُرفض بلا كتابة، وما فُتح يُقبل، والمقفل يبقى مقفلًا.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PEOPLE, ROLES6, SID, permissionServer } from "./permission-server";
import { BASE, LINES, type Line } from "./permissions-matrix.test";
import { employeeLedger } from "../functions/src/domain";
import { accountRevision } from "../functions/src/accounts";
import { FREE_ACTIONS, SWITCHES, SWITCH_KEYS, switchCell, switchGroup, switchOwner, type SwitchKey, type SwitchValues } from "../functions/src/switches";

type Who = (typeof ROLES6)[number];
type Server = Awaited<ReturnType<typeof permissionServer>>;
const groupOf = (who: Who) => switchGroup(PEOPLE[who]);
/** مفتاح السطر لهذه الفئة: رقمه P وخانة يغيّرها أحد أو مقفلة. «يدعو موظفًا» من «إدارة الأعضاء والموظفين»، والسحب بلا مفتاح. */
const switchOf = (line: Line, who: Who): SwitchKey | undefined => {
  // الزائر يلغي حجزه القائم ولو توقف «حجز موعد بنفسه» (D-143).
  if (line.op && (FREE_ACTIONS.includes(line.op[0]) || (line.op[0] === "booking.cancel" && who === "visitor"))) return undefined;
  const p = line.what === "يدعو موظفًا" ? 59 : Number(line.p.slice(2));
  return SWITCH_KEYS.find((key) => SWITCHES[key].permissions.includes(p) && switchCell(key, groupOf(who)));
};
/** حدود تبقى على الموظف ولو فُتح له المفتاح: لا يدعو موظفًا (P-058)، ولا يسجّل شيئًا في شهر مفتوح للتعديل (P-049، مقفل عليه دائمًا). */
const STILL_LOCKED = ["يدعو موظفًا", "يغيّر مبلغ مصروف متكرر في شهر مفتوح للتعديل وحده"];
const attempt = async (server: Server, line: Line, who: Who, key: SwitchKey, on: boolean) => {
  server.load(typeof line.state === "function" ? line.state(who) : line.state || BASE);
  await line.prepare?.(server);
  const doc = { version: 1, values: { [groupOf(who)]: { [key]: on } }, updatedAt: "2026-12-10T09:00:00.000Z" }, owner = switchOwner(key, groupOf(who));
  // قيمة على فئة مقفلة (owner = null) تُكتب في المكانين: لا تفتحها من أيهما.
  if (owner !== "stable") server.rows.set("platformPublic/switches", doc);
  if (owner !== "platform") server.rows.set(`stables/${SID}/switches/main`, doc);
  // «إنشاء إسطبل» خارج الإسطبل: فئته من فهرس عضوياته.
  if (key === "stableCreate") server.rows.set(`users/${who}/memberships/${SID}`, { role: PEOPLE[who].role, primary: !!PEOPLE[who].primary, disabled: false, stableName: "إسطبل ألفا" });
  const before = server.dump();
  const run = async () => line.call ? line.call(server, who) : server.operate(who, line.op![0], line.op![1](who, server.read()), line.op![2], line.op![3]);
  return { run, before };
};
for (const line of LINES) test(`مفتاح ${line.p} ${line.what}`, async (t) => {
  const server = await permissionServer(t as any);
  for (const who of ROLES6) {
    const def = switchOf(line, who), start = def && SWITCHES[def].groups[groupOf(who)];
    if (!def) continue;
    if (line.allow.includes(who)) {
      const off = await attempt(server, line, who, def, false);
      await assert.rejects(off.run(), (e: Error) => { assert.doesNotMatch(e.message, /Cannot read|undefined|القراءة قبل/); return true; }, `${line.p} ${who}: المفروض موقوف (${def})`);
      assert.equal(server.dump(), off.before, `${line.p} ${who}: الإيقاف لا يكتب شيئًا`);
    } else if (start === 0 && STILL_LOCKED.includes(line.what)) {
      const on = await attempt(server, line, who, def, true);
      await assert.rejects(on.run(), /./, `${line.p} ${who}: يبقى ممنوعًا والمفتاح شغّال`);
      assert.equal(server.dump(), on.before);
    } else if (start === 0) {
      const on = await attempt(server, line, who, def, true);
      assert.ok(await on.run().catch((e: Error) => assert.fail(`${line.p} ${who}: فُتح له ورُفض: ${e.message}`)), `${line.p} ${who}`);
    } else if (start === "L") {
      const on = await attempt(server, line, who, def, true);
      await assert.rejects(on.run(), /./, `${line.p} ${who}: مقفل دائمًا`);
      assert.equal(server.dump(), on.before);
    }
  }
});
test("تغيير المفاتيح: المالك للكل، والنائب لمن تحته ولما يملكه، والباقي لا أحد، والسجل يُكتب", async (t) => {
  const server = await permissionServer(t as any);
  server.load(BASE);
  let n = 0;
  const set = (who: string, expectedVersion: number, id: string, on: boolean) => { const [group, key] = id.split(".");
    return server.call(who, "memberSwitches", { action: "save", requestId: `switch_${++n}`, expectedVersion, changes: [{ group, key, on }] }) as Promise<{ version: number; values: Record<string, Record<string, boolean>> }>; };
  assert.deepEqual((await set("primary", 0, "deputy.publicPage", false)).values, { deputy: { publicPage: false } });
  const second = await set("deputy", 1, "employee.paymentsRecord", false);
  assert.deepEqual([second.version, second.values], [2, { deputy: { publicPage: false }, employee: { paymentsRecord: false } }]);
  assert.equal([...server.rows.keys()].filter((k) => k.startsWith(`stables/${SID}/switchLog/`)).length, 2);
  for (const id of ["deputy.publicPage", "primary.horsesEdit", "visitor.visitBooking", "employee.stableCreate"]) await assert.rejects(set("deputy", 2, id, true), /لا يتغيّر من حسابك/, id);
  await assert.rejects(set("deputy", 2, "employee.publicPage", true), /متوقف عن حسابك/);
  for (const id of ["primary.horsesEdit", "visitor.visitBooking", "employee.financeReports", "employee.monthReopen", "employee.stableCreate"]) await assert.rejects(set("primary", 2, id, true), /لا يتغيّر من حسابك/, id);
  for (const id of ["owner.own", "employee.constructor", "__proto__.horsesEdit"]) await assert.rejects(set("primary", 2, id, true), /غير معروف/, id);
  await assert.rejects(set("primary", 1, "employee.paymentsRecord", true), /من جهاز آخر/);
  for (const who of ["employee", "owner", "viewer", "visitor"]) await assert.rejects(set(who, 2, "employee.paymentsRecord", true), /لمالك الإسطبل ونائبه/, who);
  await assert.rejects(server.operate("employee", "income.pay", {}, "horse_main"), /متوقف لك الآن/);
  await assert.rejects(server.call("deputy", "stablePage", { action: "get" }), /متوقف لك الآن/);
  const logs = [...server.rows].filter(([k]) => k.startsWith(`stables/${SID}/activities/switches_`)).map(([, v]) => [v.action, v.performedBy]);
  assert.deepEqual(logs, [["switches.save", "primary"], ["switches.save", "deputy"]]);
  assert.deepEqual((await set("primary", 2, "deputy.publicPage", true)).values, { employee: { paymentsRecord: false } });
  assert.ok(await server.call("deputy", "stablePage", { action: "get" }));
  // إسطبلي (D-143): نائب توقفت عنه «إدارة الأعضاء والموظفين» لا يغيّر مفتاحًا ولو نادى الخادم مباشرة.
  await set("primary", 3, "deputy.membersManage", false);
  await assert.rejects(set("deputy", 4, "employee.paymentsRecord", true), /متوقف لك الآن/);
});
test("«نقل خيل عليه مبلغ» مفتوح للموظف: النقل يُقبل، ومعه رفع المستحق في الحفظ نفسه يُرفض", async (t) => {
  const server = await permissionServer(t as any), line = LINES.find((x) => x.p === "P-006")!;
  const save = async (extra: Record<string, unknown>) => {
    server.load(typeof line.state === "function" ? line.state("employee") : line.state || BASE);
    server.rows.set(`stables/${SID}/switches/main`, { version: 1, values: { employee: { horsesWithBalance: true } } });
    return server.operate("employee", line.op![0], { ...line.op![1]("employee", server.read()), ...extra }, line.op![2], line.op![3]);
  };
  assert.ok(await save({}), "النقل وحده");
  await assert.rejects(save({ boardingFee: 5000, feeFromMonth: "2026-12" }), "رفع رسوم الشهر الحالي مع النقل");
});
test("المفاتيح العامة: مدير المنصة وحده، ومعها عدد الإسطبلات للتنبيه، وبلا هوية في الوثيقة العامة", async (t) => {
  const server = await permissionServer(t as any);
  server.load(BASE);
  const set = (who: string, expectedVersion: number, group: string, key: string, on: boolean, requestId: string, confirmedStables: number | undefined = 2) =>
    server.call(who, "platformAdmin", { action: "switchesSave", requestId, expectedVersion, confirmedStables, changes: [{ group, key, on }] });
  await assert.rejects(set("primary", 0, "visitor", "visitBooking", false, "general_1"), /لإدارة المنصة/);
  assert.equal((await server.call("chief", "platformAdmin", { action: "switches" })).stables, 2);
  await assert.rejects(set("chief", 0, "employee", "horsesEdit", false, "general_2"), /لا يتغيّر من حسابك/);
  for (const count of [0, 3]) await assert.rejects(set("chief", 0, "visitor", "visitBooking", false, "general_5" + count, count), /عدد الإسطبلات/, "إيقاف بلا العدد الصحيح");
  assert.deepEqual((await set("chief", 0, "visitor", "visitBooking", false, "general_3")).values, { visitor: { visitBooking: false } });
  assert.deepEqual(Object.keys(server.rows.get("platformPublic/switches")!).sort(), ["updatedAt", "values", "version"]);
  await assert.rejects(server.operate("visitor", "booking.create", {}), /من إدارة المنصة/);
  assert.deepEqual((await set("chief", 1, "visitor", "visitBooking", true, "general_4")).values, {});
});

/* ---------- حدود لا يغطيها سطر واحد في الجدول ---------- */
const TODAY = "2026-12-10";
const load = (server: Server, values: SwitchValues, general: SwitchValues = {}, state = BASE) => {
  server.load(state);
  server.rows.set(`stables/${SID}/switches/main`, { version: 1, values });
  server.rows.set("platformPublic/switches", { version: 1, values: general });
};
const refused = async (server: Server, run: () => Promise<unknown>, message: RegExp, label: string) => {
  const before = server.dump();
  await assert.rejects(run(), message, label);
  assert.equal(server.dump(), before, label + ": بلا كتابة");
};
const horseData = (id: string, extra: Record<string, unknown> = {}) => {
  const h = BASE.horses.find((x) => x.id === id)!;
  return { name: h.name, ownerId: h.ownerId, status: h.status, entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ...extra };
};
const SALARY = { name: "راتب سالم", cost: 3000, frequency: "monthly", startMonth: "2026-12", expenseKind: "operating", expenseCategory: "salary", chargedTo: "stable", allocationScope: "all_active", horseIds: [] };
const withSalary = async (server: Server) => {
  server.load(BASE);
  await server.operate("primary", "expense.save", SALARY, undefined, undefined, "salary_1");
  await server.operate("primary", "expense.pay", { period: "2026-12", amount: 3000, expectedRemaining: 3000, paidAt: TODAY }, "salary_1", undefined, "salary_pay");
  return server.read();
};

test("نموذج الخيل: مالك جديد من داخله ورسوم الإيواء كلٌّ بمفتاحه، وبقية الحفظ تمر", async (t) => {
  const server = await permissionServer(t as any);
  const newOwner = { name: "ريم", ownerId: "own_new1", newOwner: { id: "own_new1", displayName: "ناصر" } };
  load(server, { employee: { ownersEdit: false, boardingFees: false } });
  await refused(server, () => server.operate("employee", "horse.save", horseData("horse_main", newOwner)), /متوقف لك الآن/, "مالك جديد من نموذج الخيل");
  await refused(server, () => server.operate("employee", "horse.save", horseData("horse_main", { boardingFee: 1200, feeFromMonth: "2027-01" }), "horse_main"), /متوقف لك الآن/, "الرسوم");
  assert.ok(await server.operate("employee", "horse.save", horseData("horse_main", { notes: "ملاحظة" }), "horse_main"));
  load(server, {});
  assert.ok(await server.operate("employee", "horse.save", horseData("horse_main", newOwner)), "الافتراضي كما كان");
});
test("الرواتب مقفلة على الموظف ولو فُتح له «تعديل مبالغ المصروفات وحذفها»، وعلى نائب أُوقفت عنه", async (t) => {
  const server = await permissionServer(t as any), state = await withSalary(server);
  const actions: [string, Record<string, unknown>, string][] = [["expense.save", { ...SALARY, name: "صيانة", expenseCategory: "other" }, "salary_1"], ["expense.start", { startDate: "2026-12-05", reason: "تصحيح" }, "salary_1"],
    ["expense.delete", {}, "salary_1"], ["expense.payment.void", { reason: "خطأ" }, "salary_pay"], ["expense.pay", { period: "2026-12", amount: 1, expectedRemaining: 0, paidAt: TODAY }, "salary_1"]];
  // قيمة محفوظة غلط على مفتاح مقفل لا تفتحه.
  load(server, { employee: { expensesAmend: true, financeReports: true, monthReopen: true } }, {}, state);
  for (const [action, data, id] of actions) await refused(server, () => server.operate("employee", action, data, id), /الرواتب لمالك الإسطبل فقط/, action);
  for (const action of ["finance.snapshot", "finance.reopen", "finance.reclose", "expense.salary.settle-history"]) await refused(server, () => server.operate("employee", action, { month: "2026-11", reason: "تصحيح" }, "salary_1"), /لمالك الإسطبل/, action);
  load(server, { deputy: { financeReports: false } }, {}, state);
  for (const [action, data, id] of actions) await refused(server, () => server.operate("deputy", action, data, id), /متوقف لك الآن/, "النائب " + action);
  load(server, {}, {}, state);
  assert.ok(await server.operate("deputy", "expense.payment.void", { reason: "خطأ" }, "salary_pay"), "الافتراضي: النائب يلغي سداد الراتب");
});
test("بداية احتساب المصروف للموظف بمفتاح «تعديل مبالغ المصروفات»", async (t) => {
  const server = await permissionServer(t as any), rent = { ...SALARY, name: "إيجار", expenseCategory: "other" };
  server.load(BASE);
  await server.operate("primary", "expense.save", rent, undefined, undefined, "rent_1");
  const state = server.read(), start = () => server.operate("employee", "expense.start", { startDate: "2026-12-05", reason: "تصحيح" }, "rent_1");
  load(server, {}, {}, state);
  await refused(server, start, /لمالك الإسطبل فقط/, "الافتراضي");
  load(server, { employee: { expensesAmend: true } }, {}, state);
  assert.ok(await start());
  assert.equal(server.read().expenses.find((x) => x.id === "rent_1")!.accrualStartDate, "2026-12-05");
});
test("مبلغ مصروف في شهر مفتوح للتعديل يحتاج المفتاحين: المبالغ وفتح الشهر", async (t) => {
  const server = await permissionServer(t as any), line = LINES.find((x) => x.what === STILL_LOCKED[1])!, state = line.state as typeof BASE;
  const save = () => server.operate("deputy", "expense.save", line.op![1]("deputy", server.read()), line.op![2]);
  for (const key of ["expensesAmend", "monthReopen"]) { load(server, { deputy: { [key]: false } }, {}, state); await refused(server, save, /متوقف لك الآن/, key); }
  load(server, {}, {}, state);
  assert.ok(await save());
});
test("P-087: الموظف لا يعدّل عرضًا أُرسل ولو فُتح له كل مفتاح", async (t) => {
  const server = await permissionServer(t as any), line = LINES.find((x) => x.p === "P-087")!, all = Object.fromEntries(SWITCH_KEYS.map((key) => [key, true]));
  load(server, { employee: all }, {}, line.state as typeof BASE);
  await refused(server, () => server.operate("employee", "request.review", line.op![1]("employee", server.read()), line.op![2]), /تعديل عرض أُرسل/, "P-087");
});
test("موظف فُتحت له «إدارة الأعضاء والموظفين» لا يمس الإدارة ولا نفسه، ولا يرقّي أحدًا لنائب، ولا يفتح المفاتيح", async (t) => {
  const server = await permissionServer(t as any);
  load(server, { employee: { membersManage: true } });
  const manage = (id: string, action: string, data = {}) => () => server.call("employee", "manageMember", { action, id, data });
  for (const id of ["primary", "deputy"]) for (const action of ["disable", "delete", "update"]) await refused(server, manage(id, action, { role: "visitor", displayName: "سابق" }), /./, `${action} ${id}`);
  await refused(server, manage("employee2", "update", { role: "admin", displayName: "نائب" }), /إدارة النواب/, "ترقية");
  await refused(server, manage("employee", "update", { role: "admin", displayName: "نائب" }), /نوع عضويتك/, "نفسه");
  await refused(server, () => server.call("employee", "memberSwitches", { action: "save", requestId: "switch_x1", expectedVersion: 1, changes: [{ group: "employee", key: "paymentsCorrect", on: true }] }), /لمالك الإسطبل ونائبه/, "المفاتيح");
  assert.ok(await manage("employee2", "disable")());
});
test("كشف التشغيل بلا رواتب: للموظف، ولنائب أُوقفت عنه التقارير وحده", async (t) => {
  const server = await permissionServer(t as any), state = await withSalary(server);
  const ledger = (who: string, view = "employeeLedger") => server.call(who, "ensureProfile", { view, part: "income", month: "2026-12" });
  load(server, {}, {}, state);
  await assert.rejects(ledger("deputy"), /للموظف فقط/);
  await assert.rejects(ledger("primary"), /للموظف فقط/);
  assert.ok(await ledger("employee"));
  load(server, { deputy: { financeReports: false } }, {}, state);
  for (const view of ["employeeLedger", "employeeMonth"]) assert.doesNotMatch(JSON.stringify(await ledger("deputy", view)), /راتب|3000/, view);
  await assert.rejects(ledger("primary"), /للموظف فقط/);
  for (const who of ["owner", "viewer", "visitor"]) await assert.rejects(ledger(who), /للموظف فقط/, who);
});
test("الدعوات: إيقاف «دعوة مالك خيل أو وكيل» عن النائب لا يوقف دعوة الموظف، والعكس، ودعوة النائب بلا مفتاح", async (t) => {
  const server = await permissionServer(t as any), invite = (who: string, role: string) => server.call(who, "stableInvites", { action: "create", role, label: "ناصر", recipientEmail: role === "admin" ? "x@example.test" : "" });
  load(server, { deputy: { invites: false } });
  await refused(server, () => invite("deputy", "owner"), /متوقف لك الآن/, "مالك خيل");
  await refused(server, () => server.call("deputy", "stableInvites", { action: "list" }), /متوقف لك الآن/, "القائمة");
  assert.ok(await invite("deputy", "employee"));
  load(server, { deputy: { membersManage: false } });
  await refused(server, () => invite("deputy", "employee"), /متوقف لك الآن/, "موظف");
  assert.ok(await invite("deputy", "owner"));
  load(server, {}, { primary: { invites: false, membersManage: false } });
  assert.ok(await invite("primary", "admin"), "P-060 لا يوقفها أحد");
});
test("«إنشاء إسطبل خاص به»: حساب بلا عضوية يتبع مالك الإسطبل، ومن له عضويتان تكفيه المفتوحة", async (t) => {
  const server = await permissionServer(t as any), create = (requestId: string) => server.call("visitor", "createStable", { requestId, name: "إسطبل جديد", city: "جدة" });
  load(server, {}, { primary: { stableCreate: false } });
  await refused(server, () => create("create_a1"), /من إدارة المنصة/, "بلا عضوية");
  server.rows.set(`users/visitor/memberships/${SID}`, { role: "visitor", primary: false, disabled: false, stableName: "إسطبل ألفا" });
  assert.ok(await create("create_a2"));
});
test("إلغاء دفعة وتصحيحها لمن لا يرى الرواتب: بصمة الكشف من كشف التشغيل كما حسبها جهازه", async (t) => {
  const server = await permissionServer(t as any);
  server.load(BASE);
  // راتب محمّل على الخيل: اسمه في كشف الموظف «مبلغ محمّل على حساب الخيل»، فتختلف البصمتان.
  await server.operate("primary", "expense.save", { ...SALARY, frequency: "once", startMonth: "", incurredAt: TODAY, chargedTo: "owner", allocationScope: "selected", horseIds: ["horse_main"], cost: 300 }, undefined, undefined, "salary_h");
  const first = server.read(), revision = (state: typeof BASE, limited: boolean) => accountRevision(limited ? { ...state, ...employeeLedger(state) } : state, state.horses.find((h) => h.id === "horse_main")!);
  await server.operate("primary", "income.pay", { paymentType: "partial", amount: 100, paidAt: TODAY, method: "cash", periods: [], expectedRevision: revision(first, false) }, "horse_main", undefined, "receipt_9");
  const state = server.read();
  assert.notEqual(revision(state, true), revision(state, false), "المثال يفرّق بينهما");
  for (const [who, values] of [["employee", { employee: { paymentsCorrect: true } }], ["deputy", { deputy: { financeReports: false } }]] as const)
    for (const [action, extra] of [["income.void", {}], ["income.correct", { paymentType: "partial", amount: 90, paidAt: TODAY, method: "cash", periods: [] }]] as const) {
      load(server, values, {}, state);
      await refused(server, () => server.operate(who, action, { ...extra, reason: "خطأ", expectedRevision: revision(state, false) }, "receipt_9"), /تغير كشف الحساب/, `${who} ${action}: بصمة فيها الراتب`);
      assert.ok(await server.operate(who, action, { ...extra, reason: "خطأ", expectedRevision: revision(state, true) }, "receipt_9"), `${who} ${action}`);
    }
});
test("«جهّز إسطبلك» بأسعار الإيواء: أمر واحد بمفتاح التجهيز، والرفض لا يحفظ السعر", async (t) => {
  const server = await permissionServer(t as any), setup = (who: string) => server.operate(who, "stable.setup", { boardingDueTiming: "end", boardingBasis: "per_day", boardingPrices: { price: 900 } });
  load(server, {});
  await refused(server, () => setup("employee"), /لمالك الإسطبل فقط/, "الافتراضي");
  load(server, { deputy: { stableSetup: false } });
  await refused(server, () => setup("deputy"), /متوقف لك الآن/, "النائب");
  load(server, { employee: { stableSetup: true } });
  assert.ok(await setup("employee"));
  assert.ok(server.read().services.some((x) => x.price === 900), "السعر حُفظ مع التجهيز");
});
