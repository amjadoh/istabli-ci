// إسطبلي (D-143، T-129): ملاحظات المراجعة المستقلة على المفاتيح، كل واحدة بالنتيجة على الخادم نفسه.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PEOPLE, ROLES6, SID, permissionServer } from "./permission-server";
import { BASE, LINES } from "./permissions-matrix.test";
import { SWITCH_KEYS, memberSwitches, switchDefault, switchGroup, withChanges, type SwitchValues } from "../functions/src/switches";
import { HORSE_OWNER_LOCKED_STAFF, type State } from "../functions/src/domain";

type Server = Awaited<ReturnType<typeof permissionServer>>;
const TODAY = "2026-12-10", STABLE = /راجع مالك الإسطبل\.$/, MANAGERS = /راجع مالك الإسطبل أو نائبه\.$/, PLATFORM = /من إدارة المنصة/;
const load = (server: Server, values: SwitchValues = {}, general: SwitchValues = {}, state: State = BASE) => {
  server.load(state);
  server.rows.set(`stables/${SID}/switches/main`, { version: 1, values });
  server.rows.set("platformPublic/switches", { version: 1, values: general });
};
const refused = async (server: Server, run: () => Promise<unknown>, message: RegExp, label: string) => {
  const before = server.dump();
  await assert.rejects(run(), message, label);
  assert.equal(server.dump(), before, label + ": بلا كتابة");
};
const lineOf = (p: string, what?: string) => LINES.find((x) => x.p === p && (!what || x.what === what))!;
const stateOf = (line: ReturnType<typeof lineOf>, who: (typeof ROLES6)[number]) => (typeof line.state === "function" ? line.state(who) : line.state || BASE);

test("1: سداد راتب لا يتغيّر من finance.setup لمن لا يرى الرواتب، والمبلغ الغلط يرد الرد نفسه", async (t) => {
  const server = await permissionServer(t as any);
  server.load(BASE);
  await server.operate("primary", "expense.save", { name: "راتب سالم", cost: 3000, frequency: "monthly", startMonth: "2026-12", expenseKind: "operating", expenseCategory: "salary", chargedTo: "stable", allocationScope: "all_active", horseIds: [] }, undefined, undefined, "salary_1");
  await server.operate("primary", "expense.pay", { period: "2026-12", amount: 3000, expectedRemaining: 3000, paidAt: TODAY }, "salary_1", undefined, "salary_pay");
  const state = server.read(), setup = (who: string, amount: number) => () => server.operate(who, "finance.setup", { expectedStartDate: "2026-12-01", accrualPaymentId: "salary_pay", expectedPaymentDate: TODAY, expectedPaymentAmount: amount });
  for (const amount of [3000, 2999]) {
    load(server, { employee: { stableSetup: true } }, {}, state);
    await refused(server, setup("employee", amount), /^(Error: )?الرواتب لمالك الإسطبل فقط/, "الموظف " + amount);
    load(server, { deputy: { financeReports: false } }, {}, state);
    await refused(server, setup("deputy", amount), /متوقف لك الآن/, "النائب " + amount);
  }
  load(server, {}, {}, state);
  assert.ok(await setup("deputy", 3000)(), "الافتراضي كما كان");
});
test("2: نائب أُوقفت عنه الرواتب يأخذ السندات من الخادم باسم مخفي، ولو كان السند قديمًا", async (t) => {
  const server = await permissionServer(t as any);
  load(server, { deputy: { financeReports: false } });
  server.rows.set(`stables/${SID}/expenses/salary_h`, { name: "راتب سالم", expenseCategory: "salary", cost: 300, frequency: "once" });
  server.rows.set(`stables/${SID}/incomes/old_1`, { status: "collected", amount: 300, horseId: "horse_main", ownerId: "o1", allocations: [{ expenseId: "salary_h", name: "راتب سالم", amount: 300 }] });
  const found = await server.call("deputy", "ensureProfile", { view: "employeeLedger", part: "income" });
  assert.equal(found.income.length, 1);
  assert.doesNotMatch(JSON.stringify(found), /راتب/);
});
test("3: أسعار الإيواء من التجهيز بمفتاح أسعار الخدمات، وبقية التجهيز تمر", async (t) => {
  const server = await permissionServer(t as any), setup = (extra = {}) => server.operate("deputy", "stable.setup", { boardingDueTiming: "end", boardingBasis: "per_day", ...extra });
  load(server, { deputy: { servicesEdit: false } });
  await refused(server, () => setup({ boardingPrices: { price: 900 } }), STABLE, "السعر");
  assert.ok(await setup());
  load(server);
  assert.ok(await setup({ boardingPrices: { price: 900 } }));
});
test("5: صاحب الطلب يرفض عرضًا وصله ولو أُوقف طلبه، والقبول متوقف", async (t) => {
  const server = await permissionServer(t as any), accept = lineOf("P-015");
  const cases = [["owner", { owner: { boardingRequest: false } }, {}], ["owner", {}, { primary: { requestsReview: false } }], ["viewer", { owner: { boardingRequest: false } }, {}], ["visitor", {}, { visitor: { visitBoarding: false } }]] as const;
  for (const [who, stable, general] of cases) {
    load(server, stable, general, stateOf(accept, who));
    const label = who + JSON.stringify([stable, general]), data = accept.op![1](who, server.read());
    await refused(server, () => server.operate(who, "request.accept", data, "ask_board"), /متوقف/, label);
    assert.ok(await server.operate(who, "request.accept", { ...data, decision: "decline" }, "ask_board"), label);
    assert.equal(server.read().registrationRequests.find((x) => x.id === "ask_board")!.status, "rejected");
  }
  const offer = lineOf("P-017", "يغيّر سعر طلب خدمة");
  server.load(stateOf(offer, "primary"));
  await server.operate("primary", offer.op![0], offer.op![1]("primary", server.read()), offer.op![2]);
  const state = server.read(), respond = (who: string, decision: string) => server.operate(who, "service.add.respond", { decision }, "ask_walk");
  for (const who of ["owner", "viewer"]) {
    load(server, { owner: { serviceRequest: false } }, {}, state);
    await refused(server, () => respond(who, "accept"), /متوقف/, who);
    assert.ok(await respond(who, "reject"), who);
  }
  // الاستثناء للرفض وحده: من ليس صاحبه، وطلب جديد، يبقيان مرفوضين.
  load(server, { owner: { serviceRequest: false } }, {}, state);
  await refused(server, () => server.operate("employee", "service.add.respond", { decision: "reject" }, "ask_walk"), /لمالك الخيل/, "الموظف");
  await refused(server, () => server.operate("owner", "service.add.request", { serviceId: "svc_walk", expectedPrice: 300, decision: "reject" }, "horse_main"), /متوقف/, "طلب جديد");
});
test("6: البلاغ والسؤال يصلان من له «الإشعارات والبلاغات» وحده، ومنهم موظف فُتحت له", async (t) => {
  const server = await permissionServer(t as any);
  const who = () => ["primary", "deputy", "employee", "employee2", "owner"].filter((uid) => server.alerts(uid).some((x) => x.kind === "app_feedback"));
  const publish = () => server.rows.set(`publicStables/${SID}`, { name: "إسطبل ألفا" });
  const sends: [string, () => Promise<unknown>][] = [
    ["بلاغ عضو", () => server.call("owner", "reportProblem", { kind: "problem", destination: "stable", text: "الباب مكسور", requestId: "report_1" })],
    ["سؤال", () => { publish(); return server.call("visitor", "reportProblem", { action: "inquiry", kind: "note", destination: "stable", text: "هل تستقبلون الأطفال؟", requestId: "question_1" }); }],
    ["بلاغ الإدارة", async () => { const id = "note_123"; await server.call("primary", "appFeedback", { action: "create", id, text: "عطل", files: [], version: "1.0.0" }); return server.call("primary", "appFeedback", { action: "submit", id }); }],
  ];
  for (const [label, send] of sends) {
    server.load(BASE); await send(); assert.deepEqual(who(), ["primary", "deputy"], label + ": الافتراضي");
    load(server, { deputy: { messages: false }, employee: { messages: true } }); await send(); assert.deepEqual(who(), ["primary", "employee", "employee2"], label);
    load(server, { employee: { messages: true } }, { primary: { messages: false } }); await send(); assert.deepEqual(who(), [], label + ": المنصة");
  }
});
test("7: قائمة الدعوات: كل صف بمفتاح نوعه", async (t) => {
  const server = await permissionServer(t as any);
  const seen = async (who: string, values: SwitchValues, general: SwitchValues = {}) => {
    load(server);
    for (const role of ["employee", "owner", "admin"]) await server.call("primary", "stableInvites", { action: "create", role, label: "ناصر", recipientEmail: role === "admin" ? "x@example.test" : "" });
    server.rows.set(`stables/${SID}/switches/main`, { version: 1, values }); server.rows.set("platformPublic/switches", { version: 1, values: general });
    return ((await server.call(who, "stableInvites", { action: "list" })).open as { role: string }[]).map((x) => x.role).sort();
  };
  assert.deepEqual(await seen("deputy", {}), ["admin", "employee", "owner"]);
  assert.deepEqual(await seen("deputy", { deputy: { invites: false } }), ["admin", "employee"]);
  assert.deepEqual(await seen("deputy", { deputy: { membersManage: false } }), ["admin", "owner"]);
  assert.deepEqual(await seen("employee", {}), ["owner"]);
  assert.deepEqual(await seen("employee", { employee: { membersManage: true } }), ["owner"], "P-058: الموظف لا يرى دعوة موظف ولا يدعوه");
  await assert.rejects(seen("deputy", { deputy: { invites: false, membersManage: false } }), STABLE);
  assert.deepEqual(await seen("primary", {}, { primary: { invites: false, membersManage: false } }), ["admin"], "دعوة النائب بلا مفتاح (P-060)");
});
test("8: إعادة أمر حُفظ وضاع رده تنجح ولو أُوقف مفتاحه بعده، لصاحبه وحده وبلا كتابة ثانية", async (t) => {
  const server = await permissionServer(t as any), pay = lineOf("P-034");
  load(server);
  const data = pay.op![1]("employee", server.read()), send = (who: string, id = "retry_req_1") => server.operate(who, "income.pay", data, "horse_main", undefined, id);
  await send("employee");
  server.rows.set(`stables/${SID}/switches/main`, { version: 2, values: { employee: { paymentsRecord: false } } });
  const before = server.dump();
  assert.deepEqual(await send("employee"), { ok: true, saved: { match: "same", record: { kind: "income", id: "retry_req_1" } } });
  assert.equal(server.dump(), before);
  await refused(server, () => send("employee2"), /متوقف لك الآن/, "موظف آخر");
  await refused(server, () => send("deputy"), /معرف عملية مستخدم/, "النائب");
  await refused(server, () => send("employee", "retry_req_2"), /متوقف لك الآن/, "أمر جديد");
  server.rows.set(`stables/${SID}/users/employee`, { ...server.rows.get(`stables/${SID}/users/employee`), disabled: true });
  await refused(server, () => send("employee"), /معطل/, "عضوية موقوفة");
});
test("9: من لا يرسل الإشعارات يُرفض قبل فحص نصه", async (t) => {
  const server = await permissionServer(t as any), blank = (who: string) => () => server.call(who, "sendManagementMessage", { body: "", requestId: "message_1", recipientIds: ["owner"] });
  load(server);
  for (const who of ["employee", "owner", "visitor"]) await refused(server, blank(who), /متاح لمالك الإسطبل ونائبه فقط/, who);
  await refused(server, blank("deputy"), /من 1 إلى 500 حرف/, "النائب");
  load(server, { deputy: { messages: false } });
  await refused(server, blank("deputy"), STABLE, "نائب متوقف عنه");
  load(server, { employee: { messages: true } });
  await refused(server, blank("employee"), /من 1 إلى 500 حرف/, "موظف فُتح له");
});
test("10: رسالة الإيقاف تدل على من يقدر يفتحه الآن", async (t) => {
  const server = await permissionServer(t as any), pay = lineOf("P-034");
  const attempt = (who: string) => () => server.operate(who, "income.pay", pay.op![1](who as "employee", server.read()), "horse_main");
  const cases: [string, SwitchValues, SwitchValues, RegExp][] = [
    ["employee", { employee: { paymentsRecord: false } }, {}, MANAGERS],
    ["employee", { employee: { paymentsRecord: false }, deputy: { paymentsRecord: false } }, {}, STABLE],
    ["employee", { employee: { paymentsRecord: false }, deputy: { membersManage: false } }, {}, STABLE],
    ["deputy", { deputy: { paymentsRecord: false } }, {}, STABLE],
    ["deputy", {}, { primary: { paymentsRecord: false } }, PLATFORM],
    ["employee", { employee: { paymentsRecord: false } }, { primary: { paymentsRecord: false } }, PLATFORM],
    ["primary", {}, { primary: { paymentsRecord: false } }, PLATFORM],
  ];
  for (const [who, stable, general, text] of cases) { load(server, stable, general); await refused(server, attempt(who), text, who + JSON.stringify([stable, general])); }
  const ask = (who: string) => () => server.operate(who, "service.add.request", { serviceId: "svc_walk", expectedPrice: 300 }, "horse_main");
  load(server, {}, { primary: { requestsReview: false } });
  await refused(server, ask("owner"), PLATFORM, "لا أحد يراجع الطلب");
  load(server, { owner: { serviceRequest: false } });
  for (const who of ["owner", "viewer"]) await refused(server, ask(who), MANAGERS, who);
  // نائب متوقف عنه تعديل المبالغ يعدّل فاتورة سجّلها غيره: يعرف أنه أُوقف، لا «لمالك الإسطبل أو نائبه».
  const vet = lineOf("P-044", "يعدّل فاتورة سجّلها الموظف اليوم"), edit = (who: string) => () => server.operate(who, vet.op![0], vet.op![1]("deputy", server.read()), vet.op![2]);
  load(server, { deputy: { expensesAmend: false } }, {}, stateOf(vet, "deputy"));
  await refused(server, edit("deputy"), STABLE, "فاتورة غيره");
  load(server, {}, {}, stateOf(vet, "employee"));
  await refused(server, edit("employee2"), /لمالك الإسطبل أو نائبه/, "رسالة الموظف كما كانت");
});
test("11: حجز الزائر وطلب إيوائه يتوقفان لو لا أحد يراجعهما، والإلغاء والرفض يبقيان", async (t) => {
  const server = await permissionServer(t as any), book = lineOf("P-026"), ask = lineOf("P-013"), cancel = lineOf("P-028", "يلغي حجز الزائر");
  const run = (line: typeof book) => () => server.operate("visitor", line.op![0], line.op![1]("visitor", server.read()), line.op![2]);
  for (const [line, key, other] of [[book, "bookingsManage", ask], [ask, "requestsReview", book]] as const) {
    load(server, {}, { primary: { [key]: false } });
    await refused(server, run(line), PLATFORM, key);
    assert.ok(await run(other)(), key + " لا يوقف غيره");
  }
  load(server, {}, { primary: { bookingsManage: false } }, stateOf(cancel, "visitor"));
  await refused(server, run(lineOf("P-029")), PLATFORM, "تغيير الموعد يرجع للمراجعة");
  assert.ok(await run(cancel)());
});
test("12: وثيقة تالفة تمشي على الافتراضي، والحفظ فوقها يصلحها", async (t) => {
  const server = await permissionServer(t as any), path = `stables/${SID}/switches/main`;
  for (const broken of [{ version: "أول", values: { employee: null, deputy: "نص" } }, { version: null, values: "نص" }, { version: 1, values: { employee: { paymentsRecord: "لا", unknown: false } } }]) {
    server.load(BASE); server.rows.set(path, broken);
    for (const who of ROLES6) for (const key of SWITCH_KEYS) assert.equal(memberSwitches(PEOPLE[who], undefined, broken as never)[key], switchDefault(key, switchGroup(PEOPLE[who])), `${who} ${key}`);
    const version = Number(broken.version) || 0;
    const saved = await server.call("primary", "memberSwitches", { action: "save", requestId: "switch_1", expectedVersion: version, changes: [{ group: "deputy", key: "messages", on: false }] });
    assert.deepEqual([saved.version, saved.values.deputy], [version + 1, { messages: false }]);
  }
  assert.deepEqual(withChanges({ deputy: "نص" } as never, [{ group: "deputy", key: "messages", on: false }]), { deputy: { messages: false } });
});
test("14: أول رسوم لخيل كان ملك الإسطبل كخيل جديد، وخيل حُسبت رسومه من قبل يبقى بمفتاحه", async (t) => {
  const server = await permissionServer(t as any);
  const data = (extra: object) => ({ name: "ليل", ownerId: "o1", status: "boarding", entryDate: "2026-12-01", dueDate: "2027-01-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...extra });
  server.load(BASE);
  await server.operate("primary", "horse.save", data({ status: "private", ownerId: "", boardingFee: 0, dueDate: "" }), undefined, undefined, "horse_own");
  const state = server.read(), off = { employee: { boardingFees: false } }, save = (extra = {}) => server.operate("employee", "horse.save", data(extra), "horse_own");
  load(server, off, {}, state);
  assert.ok(await save(), "أول رسوم");
  await refused(server, () => save({ boardingFee: 1200, feeFromMonth: "2027-02" }), /متوقف لك الآن/, "ثم تغييرها");
  load(server, off, {}, { ...state, horses: state.horses.map((h) => h.id === "horse_own" ? { ...h, previousBillingStart: "2026-12-01", boardingFee: 800 } : h) });
  await refused(server, () => save({ boardingFee: 1200, feeFromMonth: "2027-02" }), /متوقف لك الآن/, "حُسبت من قبل: لا التفاف بحفظتين");
});
test("15: فحص المفتاح قبل قراءة أي مجموعة، ومرة واحدة في كل أمر", async (t) => {
  const server = await permissionServer(t as any), pay = lineOf("P-034"), feedback = lineOf("P-070"), general = "platformPublic/switches";
  load(server, { employee: { paymentsRecord: false } });
  server.reads.length = 0;
  await assert.rejects(server.operate("employee", "income.pay", pay.op![1]("employee", BASE), "horse_main", undefined, "read_req_1"));
  assert.deepEqual([...server.reads].sort(), [general, `stables/${SID}/activities/read_req_1`, `stables/${SID}/switches/main`, `stables/${SID}/users/employee`].sort());
  load(server);
  await feedback.prepare!(server); server.reads.length = 0;
  await feedback.call!(server, "deputy");
  assert.equal(server.reads.filter((x) => x === general).length, 1, "حالة البلاغ");
  server.reads.length = 0;
  await server.call("deputy", "manageMember", { action: "disable", id: "employee2" });
  assert.equal(server.reads.filter((x) => x === general).length, 1, "إدارة الأعضاء");
  // ونائب أُوقفت عنه لا ينشئ عضوًا ولا يغيّره.
  load(server, { deputy: { membersManage: false } });
  await refused(server, () => server.call("deputy", "manageMember", { action: "disable", id: "employee2" }), /متوقف لك الآن/, "نائب متوقف عنه");
});
test("15: بلا إدارة: حالة بلاغ غير موجود تُرفض بالعضوية لا بوجوده", async (t) => {
  const server = await permissionServer(t as any);
  load(server);
  for (const id of ["report_1", "report_missing"]) await refused(server, () => server.call("employee", "appFeedback", { action: "status", id, status: "x" }), /لمالك الإسطبل ونائبه فقط/, id);
  await refused(server, () => server.call("deputy", "appFeedback", { action: "status", id: "report_missing", status: "x" }), /غير موجودة/, "الإدارة");
});
test("15: مالك خيل له بنود لا يغيّره الموظف، ونائب أُوقف عنه «نقل خيل عليه مبلغ» يعرف أنه أُوقف", async (t) => {
  const server = await permissionServer(t as any), line = lineOf("P-006"), move = (who: string) => () => server.operate(who, line.op![0], line.op![1]("deputy", server.read()), line.op![2]);
  load(server);
  await refused(server, move("employee"), new RegExp(HORSE_OWNER_LOCKED_STAFF.replace(/[.]/g, "\\.")), "الموظف");
  load(server, { deputy: { horsesWithBalance: false } });
  await refused(server, move("deputy"), STABLE, "النائب");
});
