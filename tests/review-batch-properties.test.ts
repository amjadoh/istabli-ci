// إسطبلي (مراجعة دفعة 21 ديسمبر): اختبارات خصائص (fast-check) لدوال الفلوس اللي لمستها الدفعة.
// كل خاصية جاية من نص القرار، مو من الكود: D-106 (يوم الخروج ما ينحسب)، D-108 (الأقدم أول والتوزيع اليدوي)، D-111 (التوزيع بالتساوي بالهللة)،
// وD-002 (استحق = تم السداد + المتبقي).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { applyCommand, emptyState, shares, type Actor, type Row, type State } from "../functions/src/domain";
import { stayDays, lastStayDay } from "../functions/src/boarding";
import { stayDates } from "../functions/src/service-pause";
import { horseAccount, planPayment, accountRevision } from "../functions/src/accounts";

const DAY = 86400000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const dateArb = fc.integer({ min: Date.UTC(2025, 0, 1) / DAY, max: Date.UTC(2027, 11, 31) / DAY }).map((d) => iso(d * DAY));
const months = (from: string, to: string) => {
  const out: string[] = [];
  for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = iso(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)).slice(0, 7)) out.push(m);
  return out;
};
const diff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

test("D-106: أيام الإقامة بين أي دخول وخروج = الفرق بالأيام (الدخول ينحسب والخروج لا)، موزعة على الشهور", () => {
  fc.assert(fc.property(dateArb, fc.integer({ min: 0, max: 400 }), (entry, len) => {
    const exit = iso(Date.parse(entry) + len * DAY);
    const h = { id: "h", entryDate: entry, exitDate: exit, status: "archived" } as Row;
    const total = months(entry, exit).reduce((n, m) => n + stayDays(h, m), 0);
    const dates = months(entry, exit).reduce((n, m) => n + stayDates(h, m).size, 0);
    assert.equal(total, diff(entry, exit));
    assert.equal(dates, diff(entry, exit), "الإيواء والخدمات نفس العدد");
    if (len > 0) assert.equal(lastStayDay(exit), iso(Date.parse(exit) - DAY));
  }), { numRuns: 400 });
});

test("D-106: فترات إقامة متعددة غير متداخلة = مجموع فروقها", () => {
  fc.assert(fc.property(dateArb, fc.array(fc.tuple(fc.integer({ min: 0, max: 40 }), fc.integer({ min: 1, max: 60 })), { minLength: 1, maxLength: 4 }), (start, gaps) => {
    let cursor = Date.parse(start), expected = 0;
    const stayPeriods = gaps.map(([gap, len]) => {
      const entryDate = iso(cursor + gap * DAY), exitDate = iso(cursor + (gap + len) * DAY);
      cursor += (gap + len) * DAY; expected += len;
      return { entryDate, exitDate };
    });
    const h = { id: "h", stayPeriods } as Row;
    const all = months(stayPeriods[0].entryDate, stayPeriods.at(-1)!.exitDate);
    assert.equal(all.reduce((n, m) => n + stayDays(h, m), 0), expected);
  }), { numRuns: 300 });
});

test("D-111: مجموع حصص الخيول = المبلغ بالهللة، والفرق بين أي حصتين هللة وحدة بالكثير", () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 100_000_000 }), fc.integer({ min: 1, max: 60 }), (cents, n) => {
    const ids = Array.from({ length: n }, (_, i) => "h" + i);
    const parts = Object.values(shares(cents / 100, ids)).map((x) => Math.round(x * 100));
    assert.equal(parts.reduce((a, b) => a + b, 0), cents);
    assert.ok(Math.max(...parts) - Math.min(...parts) <= 1);
    assert.ok(parts.every((x) => x >= 0));
  }), { numRuns: 500 });
});

// كشف خيل حقيقي من الخادم: إيواء شهري من سبتمبر، ودفعات عشوائية بالهللة.
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
function stable(fee: number): State {
  let s: State = emptyState();
  s.owners = [{ id: "o", displayName: "ناصر" }];
  return applyCommand(s, admin, { action: "horse.save", requestId: "prop_horse", data: {
    name: "ريح", ownerId: "o", status: "boarding", entryDate: "2026-09-01", dueDate: "2026-09-01", boardingFee: fee,
    billingPolicy: "full_month", paymentTiming: "start", feeding: [] } }, "2026-09-01T09:00:00Z");
}
const centsArb = fc.integer({ min: 1, max: 1_500_000 });

test("D-108: الدفعة التلقائية تروح للأقدم أول، ما تتعدى المبلغ ولا تطلع سالب، والزايد دفعة مقدّمة", () => {
  fc.assert(fc.property(fc.integer({ min: 100, max: 500_000 }), centsArb, (feeCents, payCents) => {
    const s = stable(feeCents / 100), h = s.horses[0];
    const plan = planPayment(s, h, { paymentType: "partial", amount: payCents / 100, paidAt: "2026-11-15", periods: [] }, "2026-11-15");
    const parts = plan.allocations.map((x) => Math.round(x.amount * 100));
    assert.ok(parts.every((x) => x > 0));
    assert.equal(parts.reduce((a, b) => a + b, 0) + Math.round(plan.advance * 100), payCents);
    // الأقدم أول: كل بند قبل آخر بند مدفوع انسدد كامل.
    const items = plan.account.items.filter((x) => x.remaining > 0);
    plan.allocations.slice(0, -1).forEach((a) => assert.equal(Math.round(a.amount * 100), Math.round(items.find((x) => x.id === a.id)!.remaining * 100)));
    plan.allocations.forEach((a, i) => assert.equal(a.id, items[i].id, "بالترتيب من الأقدم"));
  }), { numRuns: 200 });
});

test("D-108: التوزيع اليدوي يروح للبنود المختارة بس، وما يتعدى متبقيها", () => {
  fc.assert(fc.property(fc.integer({ min: 100, max: 500_000 }), centsArb, fc.subarray([0, 1, 2], { minLength: 1 }), (feeCents, payCents, pick) => {
    const s = stable(feeCents / 100), h = s.horses[0];
    const items = horseAccount(s, h, "2026-11-15").items.filter((x) => x.remaining > 0);
    const chosen = pick.map((i) => items[i].id);
    const plan = planPayment(s, h, { paymentType: "partial", amount: payCents / 100, paidAt: "2026-11-15", periods: [], itemIds: chosen }, "2026-11-15");
    assert.ok(plan.allocations.every((a) => chosen.includes(a.id)));
    const sum = plan.allocations.reduce((n, a) => n + Math.round(a.amount * 100), 0);
    assert.equal(sum, Math.min(payCents, Math.round(plan.selectedBalance * 100)));
    // والخادم يرفض أكثر من متبقي البنود المختارة.
    const run = () => applyCommand(s, admin, { action: "income.pay", id: h.id, requestId: "prop_pay", data: { paymentType: "partial",
      amount: payCents / 100, paidAt: "2026-11-15", method: "cash", periods: [], itemIds: chosen, expectedRevision: accountRevision(s, h) } }, "2026-11-15T09:00:00Z");
    if (payCents > Math.round(plan.selectedBalance * 100)) assert.throws(run, /يتجاوز متبقي البنود المحددة/);
    else assert.doesNotThrow(run);
  }), { numRuns: 120 });
});

test("D-002: بعد أي سلسلة دفعات: كل بند استحق = تم السداد + المتبقي، والمجموع = المدفوع − الدفعة المقدّمة", () => {
  fc.assert(fc.property(fc.integer({ min: 100, max: 500_000 }), fc.array(centsArb, { minLength: 1, maxLength: 5 }), (feeCents, pays) => {
    let s = stable(feeCents / 100);
    pays.forEach((p, i) => {
      const h = s.horses[0];
      s = applyCommand(s, admin, { action: "income.pay", id: h.id, requestId: "prop_seq_" + i, data: { paymentType: "partial", amount: p / 100,
        paidAt: "2026-11-1" + i, method: "cash", periods: [], expectedRevision: accountRevision(s, h) } }, `2026-11-1${i}T09:00:00Z`);
    });
    const acc = horseAccount(s, s.horses[0], "2026-11-30");
    for (const x of acc.items) {
      assert.equal(Math.round(x.amount * 100), Math.round(x.paid * 100) + Math.round(x.remaining * 100), x.id);
      assert.ok(x.paid >= 0 && x.remaining >= 0);
    }
    const paid = acc.items.reduce((n, x) => n + Math.round(x.paid * 100), 0);
    assert.equal(paid + Math.round(acc.credit * 100), pays.reduce((a, b) => a + b, 0));
    assert.equal(Math.round(acc.outstanding * 100), acc.items.reduce((n, x) => n + Math.round(x.remaining * 100), 0));
  }), { numRuns: 120 });
});
