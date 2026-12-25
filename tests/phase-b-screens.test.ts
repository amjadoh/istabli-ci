// T-132 ب، البند 5: زر ظاهر يقبله الخادم، وما لا يقبله مكانه سببه. الشاشات كما يقرؤها المستخدم.
import { screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyState, type Actor, type Row, type State } from "../functions/src/domain";

mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-10T12:00:00Z") });
const { HorseServicesPanel, MyBookings } = await import("../src/services-ui");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const act = async () => true;

test("«حجوزاتي» وعليه رسوم غير مسددة: لا «تغيير موعد»، والسبب مكانه، ويبقى «إلغاء» (P-029)", () => {
  const b: Row = { id: "b1", serviceId: "ride", serviceName: "ركوب", who: "visitor", visitorId: "v", date: "2026-12-20", time: "16:00", duration: 60, status: "confirmed", price: 0, policy: { freeHours: 24, noShow: "full", percent: 50, text: "الإلغاء مجاني قبل الموعد بـ 24 ساعة." } };
  const fee = { id: "f1", kind: "no_show", amount: 50, date: "2026-12-01" };
  const show = (payments: Row[]) => screen(MyBookings, { state: { ...emptyState(), bookings: [b], visitorAccounts: [{ id: "v", visitorId: "v", charges: [fee], payments }] } as State, act });
  const owing = show([]), paid = show([{ id: "p1", amount: 50, paidAt: "2026-12-02" }]);
  assert.deepEqual(owing.buttons(), ["إلغاء"]);
  assert.match(owing.text(), /عليك رسوم غير مسددة\. يمكنك تغيير الموعد بعد سدادها في الإسطبل\./);
  assert.deepEqual(paid.buttons(), ["تغيير الموعد", "إلغاء"]);
  assert.doesNotMatch(paid.text(), /عليك رسوم/);
});
test("خدمة مسجّلة في شهر مقفل: لا «إلغاء التسجيل»، ومكانه السبب، ويرجع الزر حين يُفتح الشهر وما بعده", () => {
  const horse: Row = { id: "h", name: "برق", ownerId: "o", status: "boarding", entryDate: "2026-10-01", serviceCharges: [{ id: "c1", source: "record", name: "حدادة", unit: "session", quantity: 1, unitPrice: 100, amount: 100, date: "2026-10-15", createdAt: "2026-10-15T09:00:00Z", createdBy: "admin" }] };
  const show = (...financialPeriods: Row[]) => screen(HorseServicesPanel, { state: { ...emptyState(), horses: [horse], financialPeriods } as State, horse, actor: admin, act });
  const has = (x: ReturnType<typeof show>) => x.buttons().includes("إلغاء التسجيل");
  const shut = show({ id: "2026-10", closed: true }), later = show({ id: "2026-10", closed: false, reopened: true }, { id: "2026-11", closed: true }), open = show({ id: "2026-10", closed: false, reopened: true });
  assert.deepEqual([has(shut), has(later), has(open)], [false, false, true]);
  assert.match(shut.text(), /هذه الخدمة في شهر مقفل\. لإلغائها افتح الشهر للتعديل من «التقارير»\./);
  assert.match(later.text(), /شهر 11\/2026 بعد هذا التاريخ محفوظ ومقفل/);
});
test("المصروفات وبطاقة الخيل: كل زر بشرط الخادم، ومكانه سببه", () => {
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /inClosedMonth\(closing, businessDay\(p\.paidAt\)\)\s*\? <p className="muted small">\{message\("paymentInClosedMonth"\)\}<\/p>/);
  assert.match(app, /expenseMonthClosed \|\| !live \|\|\s*expenseHasReceipt\(e\) \|\|/);
  assert.match(app, /isStaff && month === today\(\)\.slice\(0,7\) && \(skipDates\(h,meal\)\.length \? <button className="button outline" onClick=\{\(\)=>skipFeeding\(h,meal\)\}/);
  assert.match(app, /const skipDates = [\s\S]{0,300}const current = today\(\)\.slice\(0, 7\);/);
  assert.match(app, /if \(!s\.mealTypes\.some\(\(m\) => m\.id === t\.mealTypeId\)\) return <p className="muted small">\{message\("purchaseItemDeleted"\)\}/);
});
