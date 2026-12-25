// إسطبلي (الجولة السادسة، العطل 37، D-129 وD-131): نقل «يبقى» حُفظ قبل كتابة يوم الاستلام على وثيقة الخيل: المالك الجديد يرى 1,000.00 متأخرة والإدارة لا، حتى أول
// عملية على الخيل. المزامنة كل ساعة تكتبه، فيتطابقان بلا انتظار عملية.
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { applyCommand, emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { notificationFunctions } from "../functions/src/notification-server";
import { ownerOutstanding } from "../src/owner-statement";

const DAY = "2026-12-22", H = "wisam_horse", base = "stables/test-stable";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
function moved(): State {
  let s: State = { ...emptyState(), settings: [{ id: "main", stableName: "إسطبل" }] as any, owners: [{ id: "fahd", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] as any };
  const data = { name: "وسام", ownerId: "fahd", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 3100, billingPolicy: "per_day", paymentTiming: "start", feeding: [] };
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data }, "2026-12-01T06:00:00Z");
  // 3,100 × 10 ÷ 31 = 1,000.00 على سعد من يوم النقل 22/12.
  return applyCommand(s, admin, { action: "horse.save", id: H, requestId: "r6o_move", data: { ...data, ownerId: "saad", ownerTransfer: "keep" } }, DAY + "T06:00:00Z");
}
/** ما يراه سعد (من وثيقة خيله) وما تراه الإدارة (من فترات الملاك). */
const late = (s: State) => [ownerOutstanding(visibleState(s, { uid: "u", role: "owner", displayName: "سعد", ownerRecordId: "saad" }), "saad", DAY).late, ownerOutstanding(s, "saad", DAY).late];

test("37: قبل المزامنة رقمان، وبعدها رقم واحد، ووثائق غير الخيل المنقول لا تُكتب، والتكرار بلا أثر", async () => {
  const s = moved();
  assert.deepEqual(late(s), [0, 0]);
  delete s.horses[0].priorOwnerShares.dueFrom;                      // كما حفظتها النسخة السابقة
  assert.deepEqual(late(s), [1000, 0], "العطل");

  const rows = new Map<string, any>([["stables/test-stable", {}]]), written: string[] = [];
  for (const name of ["horses", "ownerPeriods", "settings"] as const) for (const { id, ...x } of (s as any)[name]) rows.set(`${base}/${name}/${id}`, x);
  rows.set(base + "/horses/other", { name: "غيمة", ownerId: "fahd", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 100, feeding: [], careLog: [] });
  const ref = (path: string): any => ({ path, id: path.split("/").at(-1), get: async () => ({ exists: rows.has(path), data: () => rows.get(path), ref: ref(path) }) });
  const collection = (path: string) => {
    const q: any = { get: async () => { const docs = [...rows.keys()].filter((p) => p.slice(0, p.lastIndexOf("/")) === path).map((p) => ({ ...ref(p), ref: ref(p), data: () => rows.get(p) })); return { docs, size: docs.length }; } };
    for (const key of ["orderBy", "limit", "startAfter", "where"]) q[key] = () => q;
    return q;
  };
  const db: any = { doc: ref, collection, runTransaction: (fn: any) => fn({ get: (r: any) => r.get(), set: (r: any, v: any) => { written.push(r.path); rows.set(r.path, v); }, create: (r: any, v: any) => rows.set(r.path, v), delete: (r: any) => rows.delete(r.path) }) };
  const functions = notificationFunctions(db, "(default)", { region: "us-central1", maxInstances: 1 }, async () => ({}));
  mock.timers.enable({ apis: ["Date"], now: new Date(DAY + "T12:05:00Z") });
  try {
    await (functions.synchronizeFeeding as any).run({});
    assert.deepEqual(written.filter((p) => !p.includes("stockAlertState")), [`${base}/horses/${H}`]);
    const after: State = { ...s, horses: [{ id: H, ...rows.get(`${base}/horses/${H}`) }] as any };
    assert.deepEqual(late(after), [0, 0]);
    assert.doesNotMatch(JSON.stringify(after.horses), /fahd|فهد/, "لا اسم للمالك السابق على وثيقة يقرؤها الجديد");
    await (functions.synchronizeFeeding as any).run({});
    assert.equal(written.length, 1);
    // إسطبلي (T-148، P-090): خيل حُفظ قبل «سجل العلاج والزيارات» يُكتب سجله مرة، بلا أي مبلغ، ولا تُكتب المصروفات ولا يُعاد.
    const { careLog: _care, ...older } = rows.get(base + "/horses/other"); rows.set(base + "/horses/other", older);
    rows.set(base + "/expenses/vet", { name: "زيارة بيطري", cost: 350, frequency: "once", chargedTo: "owner", allocationScope: "selected", horseIds: ["other"], allocations: { other: 350 }, incurredAt: "2026-12-10" });
    written.length = 0;
    await (functions.synchronizeFeeding as any).run({});
    assert.deepEqual(written, [base + "/horses/other"]);
    assert.deepEqual(rows.get(base + "/horses/other").careLog, [{ id: "vet", date: "2026-12-10", name: "زيارة بيطري", by: "owner" }]);
    await (functions.synchronizeFeeding as any).run({});
    assert.equal(written.length, 1);
  } finally { mock.timers.reset(); }
});
