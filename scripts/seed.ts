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
import { shiftMonth } from "../tests/sim/finance-events";
import { replay } from "./trial/finance-replay";
import { seedLayers } from "./seed-layers";

const STABLE_NAME = "إسطبل الريان";
const signIn = (key: string) => signInAccount(DEMO_ACCOUNTS.find((a) => a.sub === key)!);

// تواريخ نسبية لليوم بتوقيت السعودية، فتبقى البيانات منطقية متى شُغّل العرض.
const today = businessDay(new Date().toISOString());
const founder = await signIn("demo-founder");
// إسطبل العرض: ينشئه حساب المدير التجريبي عبر الخادم. معرّف الطلب ثابت، فإعادة التشغيل تعيد الإسطبل نفسه.
const { stableId } = await founder.call("createStable", { requestId: "seed-stable", name: STABLE_NAME, city: "الرياض", district: "الثمامة" });
founder.use(stableId);
await founder.call("ensureProfile", {});
const marker = await getDoc(doc(founder.db, founder.path("activities/seed-settings")));
if (marker.exists()) { // إيصال آخر خطوة (حفظ الإعدادات)؛ اسم الإسطبل قد يغيّره أمجد أثناء التجربة
  if (!(await getDoc(doc(founder.db,founder.path("activities/audit-snapshot-0")))).exists())
    console.log("نسخة الريان الحالية أقدم من السجل المالي الثلاثي. جهّز عرضاً جديداً على محاكي فارغ لحفظ تعديلات هذه النسخة.");
  else console.log("بيانات عرض الريان موجودة من قبل.");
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

// ثلاثة أشهر مكتملة ثم حركات الشهر الجاري إلى اليوم، بسجل مطابق للدفتر المستقل.
await replay(shiftMonth(today.slice(0,7),-3),today,71,founder,ownerUser,true,4,staff);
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
