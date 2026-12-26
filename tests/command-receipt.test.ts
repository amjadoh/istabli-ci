// إسطبلي (T-157): بصمة الإيصال في الخادم: تصنيف كل حقل في نموذج مبلغ، وكل أمر يحرسه رقم الملكية يُعاد بعد بيع بلا أثر، ومحتوى آخر بالمعرّف نفسه يُرفض، ولا يصل من ذلك شيء إلى مالك الخيل.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { commandContent, CONTENT_FIELDS, FORM_ONLY, GUARD_FIELDS, RECEIPT_REASON } from "../functions/src/command-receipt";
import { applyCommand, visibleState, type Row, type State } from "../functions/src/domain";
import { OWNER_COMMANDS } from "../functions/src/owner-guard";
import { accountRevision } from "../functions/src/accounts";
import { bookingPolicy } from "../functions/src/services";
import { SID, permissionServer } from "./permission-server";
import { ownershipNow } from "./ownership";

const content = (action: string, data: any, id?: string) => commandContent({ action, data, id });
test("البصمة من المحتوى بعد توحيده: الأرقام والتواريخ والترتيب والفارغ والحراس لا تغيّرها، والمبلغ والتاريخ والاختيار تغيّرها", () => {
  const base = { name: "علاج", cost: 100, incurredAt: "2026-12-05", horseIds: ["a", "b"], chargedTo: "owner", billedOwner: "" };
  for (const same of [{ ...base, cost: "100.00" }, { ...base, name: " علاج " }, { ...base, incurredAt: "2026-12-05T09:00:00.000Z" }, { ...base, horseIds: ["b", "a"] }, { ...base, billedOwner: undefined }, Object.fromEntries(Object.entries(base).reverse()),
    { ...base, ownership: { a: 3 }, countedMonth: "2026-12", updatedAt: "x" }]) assert.equal(content("expense.save", same), content("expense.save", base));
  for (const other of [{ ...base, cost: 100.01 }, { ...base, incurredAt: "2026-12-06" }, { ...base, billedOwner: "current" }, { ...base, horseIds: ["a"] }, { ...base, name: "علاج 2" }]) assert.notEqual(content("expense.save", other), content("expense.save", base));
  assert.notEqual(content("expense.save", base, "e1"), content("expense.save", base), "سجل آخر");
  assert.notEqual(content("stock.purchase", { invoiceNumber: "0012" }), content("stock.purchase", { invoiceNumber: "12" }), "رقم الفاتورة نص");
  assert.notEqual(content("expense.save", { ...base, tip: 5 }), content("expense.save", base), "حقل بلا تصنيف يدخل البصمة ولا يمر بصمت");
});
test("كل حقل يقرؤه الخادم من أمر يكتب مبلغًا مصنّف: محتوى أو حارس", () => {
  const missing: string[] = [];
  for (const file of ["functions/src/domain.ts", "functions/src/service-commands.ts"]) {
    const parts = readFileSync(file, "utf8").split(/\n    case ['"]([a-z.-]+)['"]:/);
    for (let i = 1; i < parts.length; i += 2) {
      let action = parts[i], j = i; while (!parts[j + 1].trim() && j + 2 < parts.length) j += 2; // حالتان بجسم واحد.
      for (const [, field] of parts[j + 1].split("\n    default:")[0].matchAll(/(?<![\w.])d\.([A-Za-z_]\w*)/g))
        if (CONTENT_FIELDS[action] && !(field in CONTENT_FIELDS[action]) && !(GUARD_FIELDS as readonly string[]).includes(field)) missing.push(`${action}: ${field}`);
    }
  }
  assert.deepEqual([...new Set(missing)].filter((x) => x !== "visitor.payment.void: services" && x !== "visitor.payment.void: serviceTimes"), []);
  for (const action of Object.keys(CONTENT_FIELDS)) for (const field of [...Object.keys(CONTENT_FIELDS[action]), ...(FORM_ONLY[action] || [])]) assert.ok(!(GUARD_FIELDS as readonly string[]).includes(field), `${action}: ${field} حارس ومحتوى معًا`);
  for (const [action, rule] of Object.entries(OWNER_COMMANDS)) if (rule.check === "version") assert.ok(CONTENT_FIELDS[action], action + " يلمس مبلغ مالك بلا قائمة محتوى");
});

const H = "najma_horse", HORSE = { name: "نجمة", ownerId: "fahd", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 900, billingPolicy: "per_day", paymentTiming: "end", feeding: [] }, NOW = "2026-12-10T09:00:00.000Z";
const RIDE = { kind: "booking", name: "ركوب", description: "", visitorPrice: 150, ownerPrice: 200, ownerFree: false, duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "14:00", to: "20:00", capacity: 9, policy: { freeHours: 12, noShow: "full", percent: 0 } };
type Server = Awaited<ReturnType<typeof permissionServer>>;
/** إسطبل فيه كل ما تحتاجه الأوامر، ومعرّفات ما فيه. */
async function stable(t: any) {
  const server = await permissionServer(t); server.load({ ...(await import("../functions/src/domain")).emptyState(), owners: [{ id: "fahd", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] } as State);
  let n = 0; const go = (action: string, data: any, id?: string, at = NOW, requestId = `setup_${++n}_req`) => server.operate("primary", action, { ...data, ownership: ownershipNow(server.read()) }, id, at, requestId).then(() => requestId);
  await go("horse.save", HORSE, undefined, "2026-11-01T06:00:00.000Z", H);
  await go("service.save", RIDE, undefined, "2026-11-02T06:00:00.000Z", "ride_service"); await go("service.save", { kind: "horse", name: "حدوة", billing: "per_use", unit: "time", price: 85.75 }, undefined, "2026-11-02T06:00:01.000Z", "hoof_service");
  await go("service.save", { kind: "horse", name: "تدريب", billing: "monthly", unit: "month", price: 620 }, undefined, "2026-11-02T06:00:02.000Z", "train_service");
  await go("service.save", { kind: "horse", name: "سباحة", billing: "per_use", unit: "time", price: 40, schedule: { days: [0, 1, 2, 3, 4, 5, 6], time: "07:00", mode: "confirm" } }, undefined, "2026-11-02T06:00:03.000Z", "swim_service");
  await go("horse.services.save", { services: [{ serviceId: "train_service", price: 620 }, { serviceId: "swim_service", price: 40 }] }, H, "2026-12-01T06:00:00.000Z");
  const book = (date: string, time: string) => go("booking.create", { who: "owner", horseId: H, serviceId: "ride_service", date, time, acceptPolicy: true, expectedPrice: 200, expectedPolicy: bookingPolicy(RIDE as any, 200, "owner").text }, undefined, "2026-12-03T06:00:00.000Z");
  const ids = { past: await book("2026-12-05", "15:00"), missed: await book("2026-12-06", "15:00"), next: await book("2026-12-20", "15:00") };
  await go("booking.attendance", { attended: false }, ids.missed, "2026-12-07T06:00:00.000Z");
  const expense = await go("expense.save", { name: "علاج", cost: 100, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: "2026-12-05" }), hoof = await go("service.record", { horseId: H, serviceId: "hoof_service", quantity: 1, date: "2026-12-04", expectedUnitPrice: 85.75 });
  const pay = (s = server.read()) => ({ paymentType: "partial", periods: [], amount: 50, paidAt: "2026-12-09", method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }), income = await go("income.pay", pay(), H);
  return { server, go, ids, expense, hoof, pay, income };
}
/** لكل أمر يحرسه رقم الملكية: ما يُرسل، ومحتوى آخر بالمعرّف نفسه. أمر جديد بلا سطر هنا يُطيح الاختبار. */
const RUNS: Record<string, (x: Awaited<ReturnType<typeof stable>>, s: State) => { id?: string; data: any; other: any; before?: () => Promise<unknown> }> = {
  "expense.save": () => ({ data: { name: "بيطري", cost: 60, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: "2026-12-08" }, other: { cost: 90 } }),
  "expense.delete": (x) => ({ id: x.expense, data: {}, other: null }),
  "service.record": () => ({ data: { horseId: H, serviceId: "hoof_service", quantity: 2, date: "2026-12-10", expectedUnitPrice: 85.75 }, other: { quantity: 3 } }),
  "service.record.cancel": (x) => ({ id: H, data: { chargeId: x.hoof, reason: "خطأ" }, other: { reason: "سبب آخر" } }),
  "service.performance": (_x, s) => { const c = (s.horses[0].serviceCharges as Row[]).find((y) => y.source === "scheduled" && y.serviceId === "swim_service")!; return { id: H, data: { chargeId: c.id, version: c.version, decision: "done", quantity: 1, reason: "" }, other: { quantity: 2 } }; },
  "service.add.review": () => ({ id: "ask_1", data: { decision: "approve", price: 30, startDate: "2026-12-10" }, other: { price: 35 } }),
  "service.add.respond": () => ({ id: "ask_2", data: { decision: "accept", expectedPrice: 30, startDate: "2026-12-10" }, other: { decision: "reject" } }),
  "booking.create": () => ({ data: { who: "owner", horseId: H, serviceId: "ride_service", date: "2026-12-21", time: "16:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: bookingPolicy(RIDE as any, 200, "owner").text }, other: { time: "17:00" } }),
  "booking.attendance": (x) => ({ id: x.ids.past, data: { attended: true }, other: { attended: false } }),
  "booking.fee.waive": (x) => ({ id: x.ids.missed, data: { reason: "ظرف" }, other: { reason: "آخر" } }),
  "booking.cancel": (x) => ({ id: x.ids.next, data: { reason: "ظرف", expectedFee: 0 }, other: { reason: "آخر" } }),
  "income.pay": (x) => ({ id: H, data: x.pay(), other: { amount: 70 } }),
  "income.correct": (x) => ({ id: x.income, data: { ...x.pay(), amount: 60, reason: "تصحيح" }, other: { amount: 70 } }),
  "income.void": (x, s) => ({ id: x.income, data: { reason: "خطأ", expectedRevision: accountRevision(s, s.horses[0]) }, other: { reason: "آخر" } }),
  "horse.services.save": () => ({ id: H, data: { services: [{ serviceId: "train_service", price: 700 }, { serviceId: "swim_service", price: 40 }] }, other: { services: [{ serviceId: "train_service", price: 800 }, { serviceId: "swim_service", price: 40 }] } }),
  "horse.service.pause": () => ({ id: H, data: { serviceId: "train_service", from: "2026-12-12", to: "2026-12-14", reason: "راحة", feeRule: "deduct" }, other: { to: "2026-12-15" } }),
  "horse.service.resume": (_x, s) => ({ id: H, data: { serviceId: "train_service", pauseId: (s.horses[0].services as Row[]).find((e) => e.serviceId === "train_service")!.pauses?.[0]?.id }, other: { pauseId: "another" } }),
  "horse.checkout": () => ({ id: H, data: { exitDate: "2026-12-10", exitReason: "customer_request", prepaidExit: "credit" }, other: { exitDate: "2026-12-09" } }),
  "horse.restore": () => ({ id: H, data: { entryDate: "2026-12-10" }, other: { entryDate: "2026-12-09" } }),
};
test("كل أمر برقم ملكية (22 ناقص ما يُغلق أو يُبصم في نموذجه): نُفّذ، ثم بيع، ثم أُعيد بمعرّفه: بلا أثر؛ وبمحتوى آخر: رفض مرمّز بلا كتابة", async (t) => {
  const { EXIT_REASONS } = await import("../functions/src/domain") as any, actions = Object.entries(OWNER_COMMANDS).filter(([, x]) => x.check === "version").map(([a]) => a);
  assert.deepEqual(actions.filter((a) => !RUNS[a]), [], "أمر بلا سطر في RUNS"); assert.deepEqual(Object.keys(RUNS).filter((a) => !actions.includes(a)), []);
  let done = 0;
  for (const action of actions) {
    const x = await stable(t), { server } = x;
    if (action === "horse.service.resume") await x.go("horse.service.pause", RUNS["horse.service.pause"](x, server.read()).data, H);
    if (action === "horse.restore") await x.go("horse.checkout", { exitDate: "2026-12-10", exitReason: EXIT_REASONS?.[0] || "customer_request", prepaidExit: "credit" }, H);
    if (action.startsWith("service.add.")) { const ask = (id: string, status: string, more = {}) => server.rows.set(`stables/${SID}/registrationRequests/${id}`, { requestType: "service_add", horseId: H, horseName: "نجمة", ownerId: "fahd", ownerName: "فهد", applicantId: "owner", serviceId: "wash_service", serviceName: "غسيل", billing: "monthly", unit: server.rows.get(`stables/${SID}/services/wash_service`)?.unit || "", requestedPrice: 30, status, createdAt: NOW, updatedAt: NOW, ...more });
      await x.go("service.save", { kind: "horse", name: "غسيل", billing: "monthly", unit: "month", price: 30 }, undefined, NOW, "wash_service"); ask("ask_1", "pending"); ask("ask_2", "awaiting_owner_approval", { offeredPrice: 30, offeredStartDate: "2026-12-10" });
      server.rows.set(`stables/${SID}/users/owner`, { ...server.rows.get(`stables/${SID}/users/owner`), ownerRecordId: "fahd" }); }
    const s = server.read(), { id, data, other } = RUNS[action](x, s), who = action === "service.add.respond" ? "owner" : "primary", ownership = ownershipNow(s);
    if (action === "horse.checkout") data.exitReason = EXIT_REASONS?.[0] || data.exitReason;
    const send = (d: any) => server.operate(who, action, d, id, NOW, "again_req_1");
    await send({ ...data, ownership }).catch((e: Error) => assert.fail(`${action}: ${e.message}`));
    const h = server.read().horses[0];
    if (h.status !== "archived") await x.go("horse.save", { ...HORSE, dueDate: h.dueDate, ownerId: "saad", ownerTransfer: "keep" }, H, "2026-12-10T10:00:00.000Z");
    const before = server.dump(), again = await send({ ...data, ownership });
    assert.equal(again.saved?.match, "same", action); assert.equal(server.dump(), before, action + ": إعادته كتبت شيئًا");
    assert.ok(!JSON.stringify(again).match(/fingerprint|content/), action + ": البصمة في الرد");
    if (other) { await assert.rejects(send({ ...data, ...other, ownership }), (e: any) => e.details?.reason === RECEIPT_REASON && /حُفظت العملية الأولى/.test(e.message), action); assert.equal(server.dump(), before, action + ": الرفض كتب شيئًا"); }
    done++; t.mock.restoreAll();
  }
  assert.equal(done, 19);
});
test("الإيصال لصاحبه وحده، والرد بلا مبلغ ولا اسم، والبصمة في مجموعة لا يقرؤها أحد", async (t) => {
  const x = await stable(t), { server } = x, data = { ...RUNS["service.record"](x, server.read()).data, ownership: ownershipNow(server.read()) };
  await server.operate("employee", "service.record", data, undefined, NOW, "private_req_1");
  await assert.rejects(server.operate("deputy", "service.record", data, undefined, NOW, "private_req_1"), /معرف عملية مستخدم/);
  const again = await server.operate("employee", "service.record", data, undefined, NOW, "private_req_1"); assert.deepEqual(again, { ok: true, saved: { match: "same", record: { kind: "charge", id: "private_req_1", horseId: H } } });
  const mark = server.rows.get(`stables/${SID}/commandReceipts/private_req_1`)!; assert.match(mark.fingerprint, /^[0-9a-f]{64}$/); assert.deepEqual(Object.keys(mark).sort(), ["createdAt", "fingerprint", "record"]);
  assert.ok(![...server.rows].some(([path, row]) => !path.includes("/commandReceipts/") && JSON.stringify(row).includes(mark.fingerprint)), "البصمة في وثيقة أخرى");
  assert.match(readFileSync("firestore.rules", "utf8"), /match \/commandReceipts\/\{receiptId\} \{ allow read, write: if false; \}/);
  const s = applyCommand(server.read(), { uid: "admin", role: "admin", displayName: "م" }, { action: "service.record", requestId: "local_req_1", data }, NOW);
  for (const role of ["owner", "viewer", "employee", "admin"] as const) assert.equal("commandReceipts" in visibleState(s, { uid: "u", role, displayName: "", ownerRecordId: "fahd" }), false, role);
});
test("موافقة على عرض تغيّرت خدمته ترجعه إلى الإسطبل، وإعادتها تقول ذلك (D-142)", async (t) => {
  const x = await stable(t), { server } = x; await x.go("service.save", { kind: "horse", name: "غسيل", billing: "monthly", unit: "month", price: 30 }, undefined, NOW, "wash_service");
  server.rows.set(`stables/${SID}/users/owner`, { ...server.rows.get(`stables/${SID}/users/owner`), ownerRecordId: "fahd" });
  server.rows.set(`stables/${SID}/registrationRequests/ask_3`, { requestType: "service_add", horseId: H, horseName: "نجمة", ownerId: "fahd", ownerName: "فهد", applicantId: "owner", serviceId: "wash_service", serviceName: "غسيل", billing: "per_use", unit: "time", requestedPrice: 30, status: "awaiting_owner_approval", offeredPrice: 30, createdAt: NOW, updatedAt: NOW });
  const send = () => server.operate("owner", "service.add.respond", { decision: "accept" }, "ask_3", NOW, "returned_req_1"), first = await send(); assert.equal(first.returned, true);
  // أعاد الإسطبل إرساله قبل أن تُعاد الموافقة: الإيصال يحفظ ما قيل له.
  server.rows.set(`stables/${SID}/registrationRequests/ask_3`, { ...server.rows.get(`stables/${SID}/registrationRequests/ask_3`), returned: undefined, status: "awaiting_owner_approval" });
  const again = await send(); assert.deepEqual([again.returned, again.saved?.match], [true, "same"]);
});
