// بيانات العرض المصطنعة لإسطبلي: تُنشأ عبر وظائف الخادم نفسها (createStable و operate و manageMember) بحسابات
// Google مصطنعة، كما يفعل مستخدم حقيقي. كل الأسماء والأرقام هنا مختلَقة.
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
async function member(u: { email: string; name: string }, role: string, phone: string, ownerRecordId?: string) {
  try {
    await founder.call("manageMember", { action: "create", data: { email: u.email, displayName: u.name, phoneNumber: phone, role, ...(ownerRecordId ? { ownerRecordId } : {}) } });
  } catch (e) {
    if (!/مسجل بالفعل/.test((e as Error).message)) throw e; // من تشغيل سابق لم يكتمل
  }
}
/** إسطبلي (الجولة ٣٣): وكيل المالك «ريم الوكيلة» مربوط بسجل مالك «فهد العتيبي» نفسه (معرّف سجله = حسابه، كإضافة المالك بالبريد)، كما تربط
 *  الدعوة الوكيل بسجل مالك له حساب مرتبط (inviteAccept: الوكيل لا يغيّر linkedUserId)؛ و«خالد النائب» نائب لمالك الإسطبل. آمن للتكرار،
 *  ويُكمَّل في بيانات عرض جُهزت قبل الجولة ٣٣. */
async function seedProxies(stableId: string) {
  const owner = await signIn("demo-owner");
  const agent = (await signIn("demo-agent")).use(stableId);
  const deputy = (await signIn("demo-deputy")).use(stableId);
  await member(agent, "viewer", "0554444444", owner.uid);
  await member(deputy, "admin", "0555555555");
  await agent.call("ensureProfile", {});
  await deputy.call("ensureProfile", {});
  console.log("✓ اكتملت عضويتا وكيل المالك ونائب مالك الإسطبل");
}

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
  await seedProxies(stableId);
  // إسطبلي (المرحلة ٣): طبقات ما قبل الدخول تُكمَّل إن نقصت (كل خطوة فيها تفحص حالتها أولاً).
  await seedLayers(founder);
  process.exit(0);
}

// الأعضاء: يدخلون بحساب Google المصطنع أولاً، ثم يضيفهم المدير بصلاحياتهم.
const staff = (await signIn("demo-staff")).use(stableId);
const ownerUser = (await signIn("demo-owner")).use(stableId);
const visitor = (await signIn("demo-visitor")).use(stableId);
await member(staff, "employee", "0551111111");
await member(ownerUser, "owner", "0552222222");
await member(visitor, "visitor", "0553333333");
console.log("✓ اكتملت عضويات مالك الإسطبل والموظف ومالك الخيل والزائر");
await seedProxies(stableId);

// إسطبلي: يتحقق الطلب من عمل وظائف الحساب قبل إدخال ثلاثة أشهر من الحركة.
// طلب إيواء جديد من المالك، بانتظار مراجعة المدير.
await ownerUser.call("ensureProfile", {});
await ownerUser.op("request.create", "request-1", {
  horseName: "مهرة الريان", age: "4 سنوات", requestType: "boarding", notes: "تحتاج مسبح مرتين بالأسبوع",
});
console.log("✓ طلب إيواء من المالك بانتظار المراجعة");

// إسطبلي: الشهر الجاري حتى اليوم والشهران السابقان، بسجل مطابق للدفتر المستقل.
await replay(shiftMonth(today.slice(0,7),-2),today,71,founder,ownerUser,true,3,staff,undefined,true);
console.log("✓ جُهزت خدمات الخيل والحجز وسجل الحركة لثلاثة أشهر");

// آخر خطوة: بيانات الإسطبل (إيصالها علامة اكتمال التجهيز).
await founder.op("settings.save", "settings", { stableName: STABLE_NAME, phone: "0550000000", address: "الرياض، طريق الثمامة", city: "الرياض", district: "الثمامة", whatsapp: "0550000000" });
// إسطبلي (المرحلة ٣): صفحة الإسطبل العامة، وإسطبلان آخران (منشور وبانتظار المراجعة)، ومشرف المنصة وبلاغ في وارده.
await seedLayers(founder);
console.log(`\n✓ بيانات العرض جاهزة (${STABLE_NAME}). ادخل من نافذة الدخول بأحد الحسابات التجريبية.`);
process.exit(0);
