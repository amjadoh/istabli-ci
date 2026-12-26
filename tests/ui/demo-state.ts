// إسطبلي (T-141، T-108): إسطبل مثال كامل ببيانات مخترعة، تصنعه أوامر التطبيق نفسها، فكل رقم فيه محسوب بقواعده.
// للتصميم والصور والتسويق: ‎?scenario=demo&role=admin|employee|owner‎ والساعة ثابتة على DEMO_NOW.
import { applyCommand, emptyState, type Actor, type State } from "../../functions/src/domain";
import { accountRevision } from "../../functions/src/accounts";
import { consumeScheduledFeeding } from "../../functions/src/feeding-stock";
import { agreedSchedule, recordDueServices } from "../../functions/src/service-schedule";
import { bookingPolicy } from "../../functions/src/services";

export const DEMO_NOW = "2026-12-24T09:00:00Z";
const boss: Actor = { uid: "demo_admin", role: "admin", displayName: "محمد العتيبي" };
export const DEMO_ACTORS: Record<string, Actor> = {
  admin: { ...boss, dataReady: true, tourVersion: 99 } as Actor,
  employee: { uid: "demo_staff", role: "employee", displayName: "عامر خان", dataReady: true, tourVersion: 99 } as Actor,
  owner: { uid: "demo_owner", role: "owner", displayName: "فهد السبيعي", ownerRecordId: "o_fahd", dataReady: true, tourVersion: 99 } as Actor,
  viewer: { uid: "demo_agent", role: "viewer", displayName: "ماجد السبيعي", ownerRecordId: "o_fahd", dataReady: true, tourVersion: 99 } as Actor,
  visitor: { uid: "demo_visitor", role: "visitor", displayName: "ريم الشهري", dataReady: true, tourVersion: 99 } as Actor,
};
const addDays = (day: string, n: number) => new Date(Date.parse(day + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);

export function demoState(): State {
  let s = { ...emptyState(),
    settings: [{ id: "main", stableName: "إسطبل الواحة", accountingStartDate: "2026-10-01", inventoryPurchasesFromExpenses: true }],
    users: [{ id: "demo_admin", displayName: "محمد العتيبي", email: "owner@example.test", role: "admin", primary: true, disabled: false, membershipApproved: true },
      { id: "demo_staff", displayName: "عامر خان", email: "staff@example.test", role: "employee", disabled: false, membershipApproved: true },
      { id: "demo_owner", displayName: "فهد السبيعي", email: "fahd@example.test", role: "owner", ownerRecordId: "o_fahd", disabled: false, membershipApproved: true }],
    owners: [{ id: "o_fahd", displayName: "فهد السبيعي", phoneNumber: "+966550000101" }, { id: "o_noura", displayName: "نورة القحطاني", phoneNumber: "+966550000102" },
      { id: "o_saad", displayName: "سعد الدوسري", phoneNumber: "+966550000103" }],
  } as unknown as State;
  let n = 0, day = "2026-10-01";
  const run = (action: string, data: any, id?: string, who = boss) => { s = applyCommand(s, who, { action, ...(id ? { id } : {}), requestId: "demo_" + String(++n).padStart(6, "0"), data }, `${day}T0${n % 10}:30:00Z`); };
  /** يمشي الأيام: الصرف التلقائي كل ليلة، وإقفال الشهر المنقضي. */
  const until = (to: string) => { while (day < to) { const month = day.slice(0, 7); day = addDays(day, 1); s = consumeScheduledFeeding(s, addDays(day, -1), day + "T01:00:00Z"); if (day.slice(0, 7) !== month) run("finance.rollover", {}); } };
  const meal = (name: string) => s.mealTypes.find((m) => m.name === name)!.id, horse = (name: string) => s.horses.find((h) => h.name === name)!, service = (name: string) => s.services.find((x) => x.name === name)!;
  const buy = (name: string, amount: number, total: number) => run("stock.purchase", { amount, total, paidAt: day, method: "bank" }, meal(name));
  const pay = (name: string, amount: number, method = "bank") => run("income.pay", { paymentType: "partial", periods: [], amount, paidAt: day, method, notes: "", expectedRevision: accountRevision(s, horse(name)) }, horse(name).id);
  const did = (name: string, what: string, quantity = 1) => run("service.record", { serviceId: service(what).id, horseId: horse(name).id, date: day, quantity, expectedUnitPrice: service(what).price });
  const cost = (name: string, amount: number, extra: object = {}) => run("expense.save", { name, cost: amount, frequency: "once", startMonth: day.slice(0, 7), expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", allocationScope: "all_active", horseIds: [], incurredAt: day, ...extra });
  const settle = (name: string, amount: number) => { const e = s.expenses.find((x) => x.name === name)!; run("expense.pay", { period: day.slice(0, 7), expectedRemaining: amount, amount, paidAt: day }, e.id); };

  for (const [name, unit, min, amount, total] of [["شعير", "كيس 40 كجم", 6, 30, 2250], ["برسيم", "ربطة", 40, 180, 2520], ["نخالة", "كيس 30 كجم", 4, 14, 630]] as const) {
    run("meal.save", { name, unit, minThreshold: min }); buy(name, amount, total);
    run("stock.reconcile", { actualQuantity: amount, reason: "بداية", activate: true, costMode: "price", unitPrice: Math.round((total / amount) * 100) / 100 }, meal(name));
  }
  run("service.save", { price: 1800, description: "إقامة وتغذية ورعاية يومية" }, "boarding");
  run("service.save", { kind: "horse", name: "تركيب حدوة", billing: "per_use", unit: "time", price: 250, inRegistration: true });
  run("service.save", { kind: "horse", name: "استحمام", billing: "per_use", unit: "time", price: 60, inRegistration: true });
  run("service.save", { kind: "horse", name: "التمشية الآلية", billing: "monthly", price: 300, inRegistration: true });
  for (const [name, price, duration] of [["ركوب الخيل", 150, 60], ["درس ركوب", 200, 60], ["جولة في الإسطبل", 80, 30]] as const)
    run("service.save", { kind: "booking", name, description: "", visitorPrice: price, ownerFree: false, ownerPrice: price - 30, duration, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "13:00", to: "20:00", capacity: 4, policy: { freeHours: 12, noShow: "percent", percent: 50 } });
  const feeding = [{ mealTypeId: meal("شعير"), quantity: 4, frequency: "daily" }, { mealTypeId: meal("برسيم"), quantity: 0.75, frequency: "daily" }, { mealTypeId: meal("نخالة"), quantity: 1, frequency: "daily" }];
  for (const [name, ownerId, fee, photoURL] of [["شامخ", "o_fahd", 1800, "/horses/bay-trot-720.webp"], ["الجوهرة", "o_fahd", 2200, "/horses/grey-head-400.webp"], ["برق", "o_saad", 1800, "/horses/bay-standing-480.webp"],
    ["نجمة", "o_noura", 2000, "/horses/grey-profile-480.webp"], ["سلطان", "o_saad", 1800, "/brand/hero.jpg"], ["وضحى", "o_noura", 2000, "/brand/mare.jpg"]] as const) {
    run("horse.save", { name, ownerId, status: "boarding", entryDate: day, dueDate: day, boardingFee: fee, billingPolicy: "full_month", paymentTiming: "end", feeding });
    horse(name).photoURL = photoURL;
  }
  run("horse.save", { name: "هبوب", status: "private", entryDate: day, feeding }); // بلا صورة عمدًا: شكل الخيل الذي لم تُرفع صورته.
  run("horse.services.save", { services: [{ serviceId: service("التمشية الآلية").id, price: 300, startDate: day }] }, horse("الجوهرة").id);
  cost("رواتب العمال", 5400, { frequency: "monthly", expenseCategory: "salary" });
  cost("كهرباء وماء", 640, { frequency: "monthly" });
  until("2026-10-12"); did("شامخ", "تركيب حدوة"); did("نجمة", "تركيب حدوة"); cost("صيانة الحواجز", 850); settle("صيانة الحواجز", 850);
  until("2026-10-30"); settle("رواتب العمال", 5400); settle("كهرباء وماء", 640);
  until("2026-11-02"); for (const [name, amount] of [["شامخ", 2050], ["الجوهرة", 2500], ["برق", 1800], ["نجمة", 2250], ["سلطان", 1800], ["وضحى", 2000]] as const) pay(name, amount);
  until("2026-11-05"); buy("شعير", 24, 1848); buy("برسيم", 170, 2380); buy("نخالة", 9, 414);
  until("2026-11-16"); did("برق", "تركيب حدوة"); did("وضحى", "استحمام", 2);
  run("expense.save", { name: "زيارة بيطرية", cost: 400, frequency: "once", expenseKind: "operating", chargedTo: "owner", allocationScope: "selected", horseIds: [horse("سلطان").id], incurredAt: day });
  until("2026-11-29"); settle("رواتب العمال", 5400); settle("كهرباء وماء", 640);
  until("2026-12-02"); pay("شامخ", 1800); pay("الجوهرة", 2500, "card"); pay("نجمة", 2000); pay("وضحى", 1000, "cash");
  until("2026-12-04"); buy("شعير", 18, 1404); buy("برسيم", 150, 2175);
  until("2026-12-10"); did("شامخ", "تركيب حدوة"); did("نجمة", "استحمام"); pay("برق", 1000);
  until("2026-12-18"); cost("صيانة المضخة", 420); did("الجوهرة", "تركيب حدوة");
  until("2026-12-23");
  const book = (horseName: string, what: string, date: string, time: string) => { const svc = service(what), price = Number(svc.ownerPrice); run("booking.create", { who: "owner", horseId: horse(horseName).id, serviceId: svc.id, date, time, acceptPolicy: true, expectedPrice: price, expectedPolicy: bookingPolicy(svc, price, "owner").text }); };
  const guest = (visitorName: string, what: string, date: string, time: string) => { const svc = service(what), price = Number(svc.visitorPrice); run("booking.create", { who: "visitor", visitorName, visitorPhone: "0550000201", serviceId: svc.id, date, time, acceptPolicy: true, expectedPrice: price, expectedPolicy: bookingPolicy(svc, price, "visitor").text }); };
  book("شامخ", "درس ركوب", "2026-12-24", "16:00"); guest("سارة الحربي", "ركوب الخيل", "2026-12-24", "17:00"); guest("عبدالله المطيري", "جولة في الإسطبل", "2026-12-24", "15:00");
  run("request.create", { horseName: "ياقوت", age: "5", requestType: "boarding", services: [] }, undefined, { uid: "demo_owner", role: "owner", displayName: "فهد السبيعي", ownerRecordId: "o_fahd" } as Actor);
  until("2026-12-24"); settle("رواتب العمال", 5400);
  // خميس: استحمام «نجمة» الأسبوعي ينتظر تأكيد من نفّذه.
  run("horse.services.save", { services: [{ serviceId: service("استحمام").id, price: 60 }] }, horse("نجمة").id);
  Object.assign(horse("نجمة").services.find((x: any) => x.serviceId === service("استحمام").id), agreedSchedule({ mode: "confirm", days: [4], time: "08:00" }, "2026-12-24T00:00:00Z"));
  recordDueServices(s, DEMO_NOW);
  return s;
}
