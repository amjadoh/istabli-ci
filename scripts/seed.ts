// بيانات العرض المصطنعة لإسطبلي: تُنشأ عبر وظائف الخادم نفسها (createStable و operate و manageMember) بحسابات
// Google مصطنعة، كما يفعل مستخدم حقيقي. كل الأسماء والأرقام هنا مختلَقة، ولا شيء منها منقول من الأثيل.
//   tsx scripts/seed.ts
// حساب المدير التجريبي ينشئ إسطبل العرض (فيصير مديره الأساسي)، وكل البيانات تحت stables/{معرّفه}/.
// آمن لإعادة التشغيل: كل عملية لها معرّف طلب ثابت، والخادم يتجاهل الطلب المكرر (وإنشاء الإسطبل يعيد نفس المعرّف).
// حفظ الإعدادات آخر خطوة، فوجود إيصالها يعني أن التجهيز اكتمل؛ وإن توقف التجهيز في المنتصف يكمله التشغيل التالي.
import { signIn as signInAccount } from "./emulator-client";
import { doc, getDoc } from "firebase/firestore";
import { DEMO_ACCOUNTS } from "../src/demo-accounts";
import { businessDay } from "../functions/src/dates";
import { nextMonth } from "../functions/src/domain";
import { seedLayers } from "./seed-layers";

const STABLE_NAME = "إسطبل الريان";
const signIn = (key: string) => signInAccount(DEMO_ACCOUNTS.find((a) => a.sub === key)!);

// تواريخ نسبية لليوم بتوقيت السعودية، فتبقى البيانات منطقية متى شُغّل العرض.
const today = businessDay(new Date().toISOString());
const day = (offset: number) => {
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
};
/** الشهر السابق لشهر اليوم (YYYY-MM). */
const lastMonth = () => {
  const [y, m] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
};

const founder = await signIn("demo-founder");
// إسطبل العرض: ينشئه حساب المدير التجريبي عبر الخادم. معرّف الطلب ثابت، فإعادة التشغيل تعيد الإسطبل نفسه.
const { stableId } = await founder.call("createStable", { requestId: "seed-stable", name: STABLE_NAME, city: "الرياض", district: "الثمامة" });
founder.use(stableId);
await founder.call("ensureProfile", {});
const marker = await getDoc(doc(founder.db, founder.path("activities/seed-settings")));
if (marker.exists()) { // إيصال آخر خطوة (حفظ الإعدادات)؛ اسم الإسطبل قد يغيّره أمجد أثناء التجربة
  console.log("بيانات العرض موجودة من قبل؛ لم يتغير شيء.");
  // إسطبلي (المرحلة ٣): طبقات ما قبل الدخول تُكمَّل إن نقصت (كل خطوة فيها تفحص حالتها أولاً).
  await seedLayers(founder);
  process.exit(0);
}

// الأعضاء: يدخلون بحساب Google المصطنع أولاً، ثم يضيفهم المدير بصلاحياتهم.
const staff = (await signIn("demo-staff")).use(stableId);
const ownerUser = (await signIn("demo-owner")).use(stableId);
const visitor = (await signIn("demo-visitor")).use(stableId);
async function member(u: { email: string; name: string }, role: string, phone: string) {
  try {
    await founder.call("manageMember", { action: "create", data: { email: u.email, displayName: u.name, phoneNumber: phone, role } });
  } catch (e) {
    if (!/مسجل بالفعل/.test((e as Error).message)) throw e; // من تشغيل سابق لم يكتمل
  }
}
await member(staff, "employee", "0551111111");
await member(ownerUser, "owner", "0552222222");
await member(visitor, "visitor", "0553333333");
console.log("✓ الأعضاء: مدير، موظف، مالك، زائر");

// الملاك (غير المالك صاحب الحساب).
const owners: Record<string, string> = { fahad: ownerUser.uid };
for (const [key, name, phone] of [
  ["khalid", "خالد الشمري", "0554444444"],
  ["sara", "سارة القحطاني", "0555555555"],
  ["majed", "ماجد الدوسري", "0556666666"],
] as const) {
  await founder.op("owner.save", `owner-${key}`, { displayName: name, phoneNumber: phone });
  owners[key] = `seed-owner-${key}`;
}
console.log("✓ الملاك");

// أصناف التغذية وأول شراء لكل صنف.
for (const [key, name, unit, price, amount, threshold] of [
  ["barley", "شعير", "كيس 40 كجم", 65, 50, 8],
  ["alfalfa", "برسيم", "بالة", 38, 120, 15],
  ["pellets", "مركزات", "كيس 25 كجم", 90, 30, 5],
] as const) {
  await founder.op("meal.save", `feed-${key}`, { name, unit, minThreshold: threshold, currentStock: 0 });
  await founder.op("stock.purchase", `purchase-${key}`, {
    amount, total: amount * price, paidAt: day(-20), method: "cash",
    supplier: "مؤسسة الأعلاف المصطنعة", invoiceNumber: `DEMO-${key}`,
  }, `seed-feed-${key}`);
}
console.log("✓ المخزون: شعير، برسيم، مركزات");

// الخيل. الكميات اليومية بوحدة التغذية: الشعير والمركزات بالكيلو، والبرسيم بالبالة.
const feeding = (barley: number, alfalfa: number, pellets = 0) => [
  { mealTypeId: "seed-feed-barley", quantity: barley },
  { mealTypeId: "seed-feed-alfalfa", quantity: alfalfa },
  ...(pellets ? [{ mealTypeId: "seed-feed-pellets", quantity: pellets }] : []),
];
const horses: [string, string, string, string, number, number, ReturnType<typeof feeding>][] = [
  ["rayah", "ريح الشمال", "fahad", "boarding", 1500, -120, feeding(3, 0.3, 2)],
  ["najmah", "نجمة الصحراء", "fahad", "boarding_breeding", 1800, -90, feeding(3, 0.3)],
  ["fares", "فارس", "khalid", "boarding", 1500, -75, feeding(3, 0.3, 2)],
  ["wadha", "وضحى", "sara", "boarding", 1600, -60, feeding(2.5, 0.3)],
  ["saqr", "صقر", "majed", "boarding", 1500, -45, feeding(3, 0.25, 1.5)],
  ["ghaith", "غيث", "khalid", "boarding", 1400, -30, feeding(3, 0.3)],
];
for (const [key, name, owner, status, fee, entry, feed] of horses)
  await founder.op("horse.save", `horse-${key}`, {
    // أول استحقاق بعد شهر من الدخول (بنفس قاعدة التطبيق للشهر التالي).
    name, ownerId: owners[owner], status, boardingFee: fee, entryDate: day(entry), dueDate: nextMonth(day(entry)),
    feeding: feed, notes: "بيانات تجريبية",
  });
console.log("✓ الخيل:", horses.length);

// المصاريف الشهرية، وسداد راتب الشهر الماضي.
for (const [key, name, cost, category] of [
  ["salary", "راتب العامل", 2000, "salary"],
  ["power", "الكهرباء والماء", 650, "other"],
] as const)
  await founder.op("expense.save", `expense-${key}`, { name, cost, frequency: "monthly", startMonth: day(-120).slice(0, 7), expenseCategory: category });
await founder.op("expense.pay", "pay-salary", { amount: 2000, expectedRemaining: 2000, paidAt: day(-5), period: lastMonth() }, "seed-expense-salary");
console.log("✓ المصاريف");

// خدمات بالمرة على الخيل، وخدمة حجز للزوار والملاك.
for (const [key, name, price] of [
  ["walker", "التمشية الآلية", 50],
  ["pool", "المسبح", 80],
  ["shoe", "الحذوة", 150],
] as const)
  await founder.op("service.save", `svc-${key}`, { kind: "horse", name, billing: "per_use", unit: "session", price });
await founder.op("service.record", "use-walker", { serviceId: "seed-svc-walker", horseId: "seed-horse-rayah", date: day(-3), quantity: 1, expectedUnitPrice: 50 });
await founder.op("service.record", "use-shoe", { serviceId: "seed-svc-shoe", horseId: "seed-horse-fares", date: day(-10), quantity: 1, expectedUnitPrice: 150 });
await founder.op("service.save", "svc-riding", {
  kind: "booking", name: "ركوب الخيل", description: "جلسة ركوب مع مدرب للمبتدئين",
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "21:00",
  capacity: 3, visitorPrice: 150, ownerFree: false, ownerPrice: 100,
  policy: { freeHours: 12, noShow: "percent", percent: 50 },
});
console.log("✓ الخدمات: تمشية، مسبح، حذوة، ركوب خيل بالحجز");

// طلب إيواء جديد من المالك، بانتظار مراجعة المدير.
await ownerUser.call("ensureProfile", {});
await ownerUser.op("request.create", "request-1", {
  horseName: "مهرة الريان", age: "4 سنوات", requestType: "boarding", notes: "تحتاج مسبح مرتين بالأسبوع",
});
console.log("✓ طلب إيواء من المالك بانتظار المراجعة");

// آخر خطوة: بيانات الإسطبل (إيصالها علامة اكتمال التجهيز).
await founder.op("settings.save", "settings", { stableName: STABLE_NAME, phone: "0550000000", address: "الرياض، طريق الثمامة", city: "الرياض", district: "الثمامة", whatsapp: "0550000000" });
// إسطبلي (المرحلة ٣): صفحة الإسطبل العامة، وإسطبلان آخران (منشور وبانتظار المراجعة)، ومشرف المنصة وبلاغ في وارده.
await seedLayers(founder);
console.log(`\n✓ بيانات العرض جاهزة (${STABLE_NAME}). ادخل من نافذة الدخول بأحد الحسابات التجريبية.`);
process.exit(0);
