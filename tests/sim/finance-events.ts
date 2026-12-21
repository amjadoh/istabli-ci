// يوميات مصطنعة. مبالغ الأوامر بالريال كما يدخلها المستخدم.
export type Entry = {
  action: string;
  requestId: string;
  id?: string;
  data: Record<string, any>;
  day: string;
  at: string;
  by?: "owner";
};
export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}
export function lastDay(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
export function journal(first: string, seed: number, linkedOwner = "audit-owner", rayyan = false, months = 3) {
  let random = seed >>> 0;
  const draw = (max: number) => {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    return Math.floor(random / 4294967296 * max);
  };
  const events: Entry[] = [];
  const add = (day: string, action: string, requestId: string, data: Entry["data"] = {}, id?: string, time = "12:00:00", by?: "owner") => {
    events.push({ day, at: new Date(day + "T" + time + "+03:00").toISOString(), action, requestId, data, id, by });
  };
  const h = (key: string) => "seed-horse-" + key;
  const owners = [linkedOwner, "seed-owner-khalid", "seed-owner-sara", "seed-owner-majed"];
  const names = rayyan ? ["ريح الشمال", "نجمة الصحراء", "فارس", "وضحى", "صقر", "غيث"] : ["سحاب", "مزن", "جواد", "نسيم", "برق", "وسام"];
  const ids = ["rayah", "najmah", "fares", "wadha", "saqr", "ghaith"];
  const fees = [1500, 1800, 1500, 1600, 350.5, 1400];
  const meal = "seed-feed-barley", riding = "audit-riding";
  const start = first + "-01";
  for (const [i, name] of ["خالد الشمري", "سارة القحطاني", "ماجد الدوسري"].entries())
    add(start, "owner.save", owners[i + 1], { displayName: name });
  add(start, "meal.save", meal, { name: "شعير", unit: "كيس 40 كجم", minThreshold: 8, currentStock: 0 });
  add(start, "service.save", riding, { kind: "booking", name: "تدريب الميدان", duration: 30, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6],
    from: "14:00", to: "16:00", capacity: 2, ownerPrice: 33.33, ownerFree: false, visitorPrice: 60, policy: { freeHours: 12, noShow: "percent", percent: 50 } });
  add(start, "meal.save", "seed-feed-alfalfa", { name: "برسيم", unit: "بالة", currentStock: 0, minThreshold: 8 });
  add(start, "meal.save", "seed-feed-pellets", { name: "مركزات", unit: "كيس 25 كجم", currentStock: 0, minThreshold: 5 });
  if (rayyan) {
    for (const [key, name, price] of [["walker", "التمشية الآلية", 50], ["pool", "المسبح", 80], ["shoe", "الحذوة", 150]] as const)
      add(start, "service.save", "seed-svc-" + key, { kind: "horse", name, billing: "per_use", unit: "session", price });
  }
  const horse = (i: number, date: string) => ({ name: names[i], ownerId: owners[[0, 0, 1, 2, 3, 1][i]], status: i === 1 ? "boarding_breeding" : "boarding",
    entryDate: date, dueDate: date, boardingFee: fees[i], billingPolicy: i === 4 ? "per_day" : "full_month", paymentTiming: i === 3 ? "start" : "end",
    feeding: [{ mealTypeId: meal, quantity: 2 }, { mealTypeId: "seed-feed-alfalfa", quantity: 0.25 }] });
  for (let j = 0; j < months; j++) {
    const m = shiftMonth(first, j), day = (n: number) => m + "-" + String(n).padStart(2, "0"), end = lastDay(m);
    const pay = (n: number, key: string, idx: number, amount: number, paymentType = "partial", periods: string[] = []) => add(day(n), "income.pay", key, { paidAt: day(n), method: "bank", amount, paymentType, periods }, h(ids[idx]), n === 1 ? "00:00:01" : "18:00:00");
    // حركة عند أول ثانية وحركة عند آخر ثانية من كل شهر.
    if (j > 0)
      add(day(1), "finance.rollover", "audit-open-" + j, {}, undefined, "00:00:00");
    const quantity = months === 4 ? 30 + draw(14) : 45 + draw(20), total = quantity * (60 + draw(8));
    add(day(1), "stock.purchase", "audit-purchase-" + j, { amount: quantity, total, paidAt: day(1), method: "bank" }, meal, j ? "00:00:01" : "12:00:00");
    add(day(1), "stock.purchase", "audit-hay-" + j, { amount: 60, total: 2280, method: "cash", paidAt: day(1) }, "seed-feed-alfalfa");
    if (j === 0) {
      add(start, "stock.purchase", "seed-purchase-pellets", { amount: 30, total: 2700, method: "cash", paidAt: start }, "seed-feed-pellets");
      add(start, "stock.reconcile", "audit-activate", { actualQuantity: 60, activate: true, reason: "مطابقة الرصيد الافتتاحي" }, "seed-feed-alfalfa");
      for (let i = 0; i < ids.length; i++) {
        const entry = day(i === 4 ? 15 : 1);
        add(entry, "horse.save", h(ids[i]), horse(i, entry));
      }
      add(start, "expense.save", "seed-expense-salary", { name: "راتب العامل", frequency: "monthly", cost: 2000, startMonth: first, expenseCategory: "salary" });
      add(start, "expense.save", "seed-expense-power", { name: "الكهرباء والماء", frequency: "monthly", cost: 350.5, startMonth: first, expenseCategory: "other" });
      pay(3, "audit-advance", 2, 3600); // يترك ٢١٠٠، ثم ٦٠٠، ثم صفراً.
      pay(5, "audit-full", 3, 1600, "monthly");
      pay(7, "audit-original", 1, 120);
      add(day(8), "income.correct", "audit-correction", { amount: 80.55, paidAt: day(7), paymentType: "partial", method: "cash", reason: "تصحيح قيمة السند" }, "audit-original");
      pay(9, "audit-cancelled", 1, 33.33);
      add(day(10), "income.void", "audit-void", { reason: "إلغاء السند الزائد" }, "audit-cancelled");
    }
    else {
      pay(1, "audit-ongoing-" + j, 1, 230 + draw(80) + 0.33);
    }
    if (months === 4) {
      if (j > 0)
        pay(15, "demo-full-" + j, 3, 1600, "monthly");
      pay(24, "demo-boarder-" + j, 1, 1450 + draw(120));
    }
    add(day(3), "stock.purchase.correct", "audit-fix-purchase-" + j, { amount: quantity + 1, total: total + 33.33, expectedCorrectionId: "audit-purchase-" + j, reason: "مطابقة الفاتورة" }, "audit-purchase-" + j);
    add(day(4), "stock.move", "audit-consume-" + j, { type: "remove", amount: 12 + draw(8), reason: "استهلاك العلف" }, meal);
    add(day(6), "expense.save", "audit-vet-" + j, { name: "زيارة بيطرية", frequency: "once", chargedTo: "owner", horseIds: [h(ids[0])], cost: 33.33, incurredAt: day(6) });
    add(day(12 + draw(5)), "expense.save", "audit-maint-" + j, { name: "صيانة الحظائر", frequency: "once", chargedTo: "stable", cost: 120 + draw(300) + 0.5 });
    add(day(18), "expense.pay", "audit-payroll-" + j, { amount: 2000, period: m, paidAt: day(18), expectedRemaining: 2000 }, "seed-expense-salary");
    for (const n of [5, 10, 15, 20, 25, 28])
      add(day(n), "finance.rollover", "audit-sync-" + j + "-" + n, {});
    if (rayyan) {
      add(day(4), "service.record", "audit-walker-" + j, { serviceId: "seed-svc-walker", horseId: h(ids[0]), date: day(4), quantity: 1, expectedUnitPrice: 50 });
      add(day(9), "service.record", "audit-shoe-" + j, { serviceId: "seed-svc-shoe", horseId: h(ids[2]), date: day(9), quantity: 1, expectedUnitPrice: 150 });
    }
    const slot = day(21), booking = "audit-booking-" + j;
    add(day(20), "booking.create", booking, { serviceId: riding, horseId: h(ids[0]), date: slot, time: "14:00", acceptPolicy: true, expectedPrice: 33.33 });
    if (j === 1)
      add(slot, "booking.cancel", "audit-late-cancel", { expectedFee: 16.67 }, booking, "13:00:00", "owner");
    else
      add(slot, "booking.attendance", "audit-attendance-" + j, { attended: j === 0 }, booking, "14:01:00");
    if (j === 1)
      // إسطبلي (الجولة ٣٠، ق-3): تغيير الرسوم يسري افتراضيًا من الشهر القادم؛ بيانات العرض تختار الشهر الحالي صراحة (لم يُسدَّد
      // منه شيء ولم يحل موعده)، فتبقى أرقامها المرجعية كما في صور السامسونج.
      add(day(16), "horse.save", "audit-change-rate", { ...horse(4, first + "-15"), boardingFee: 490.75, feeFromMonth: m }, h(ids[4]));
    if (j === 2) {
      pay(7, "audit-late-payment", 0, 1500, "arrears", [first]);
      add(day(10), "horse.checkout", "audit-exit", { exitDate: day(10), exitReason: "customer_request" }, h(ids[4]));
    }
    add(end, "income.pay", "audit-month-end-" + j, { amount: 99.99, paidAt: end, method: "cash", paymentType: "partial" }, h(ids[5]), "23:59:58");
    add(end, "finance.snapshot", "audit-snapshot-" + j, { month: m }, undefined, "23:59:59");
  }
  return events.sort((a, b) => a.at.localeCompare(b.at));
}
