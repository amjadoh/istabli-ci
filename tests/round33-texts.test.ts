// إسطبلي (الجولة ٣٣، الدفعة ١): النصوص المحسومة في dl/r33-wording.md (أ: تعديل نصوص قائمة، ب: مفاتيح جديدة)،
// وخريطتها في dl/r33-keys.md. النص هنا حرفيًا حتى لا يتغير لفظ من غير قصد.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

type Key = keyof typeof ar;
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

// ب: المفاتيح الجديدة (الدفعة ١) ومفاتيح مسارات الواجهة التي أضافتها الدفعة نفسها.
const added: [Key, string, string][] = [
  ["confirmTheBooking", "تأكيد الحجز", "Confirm booking"],
  ["noHorsesYet", "لا خيل بعد", "No horses yet"],
  ["startByAddingFirstHorse", "ابدأ بإضافة أول خيل إلى إسطبلك", "Start by adding the first horse to your stable"],
  // إسطبلي (الجولة ٣٣ الإصلاح، B-06): حفظ التقرير لا يقفل الشهر (finance.snapshot يكتب financialReports وحده)، فحُذف «ويصير الشهر مقفلًا».
  ["reportSavedOnce", "يُحفظ تقرير الشهر مرة واحدة ولا يُستبدل.", "The month report is saved once and can't be replaced."],
  ["noMatchesShownYet", "لا نتائج فيما عُرض حتى الآن. اضغط «{more}» لعرض بقية الإسطبلات.", "No matches in what's shown so far. Tap “{more}” to see more stables."],
  ["createAccountThenStable", "أنشئ حسابك أولًا، ثم أنشئ إسطبلك.", "Create your account first, then create your stable."],
  ["monthReceiptsTab", "سندات الشهر", "Month receipts"],
  ["locationOnMap", "الموقع على الخريطة", "Location on map"],
  ["stableWebsite", "الموقع الإلكتروني", "Website"],
  ["release054Title", "إصلاحات من التجارب الفعلية", "Fixes from real-world trials"],
];

// أ: النصوص القائمة بعد التعديل (صف لكل بند).
const changed: [Key, string, string][] = [
  ["selectConfirmAmountReceivedOnceYouHave", "اضغط «حفظ» بعد التأكد أنك استلمت المبلغ فعلًا.", "Select Save once you have actually received the payment."],
  ["amountReceivedSar", "المبلغ المستلم (ر.س)", "Amount received (SAR)"],
  ["correctTotalSar", "إجمالي المبلغ الصحيح (ر.س)", "Correct total (SAR)"],
  ["totalPaidSar", "إجمالي المبلغ المدفوع (ر.س)", "Total paid (SAR)"],
  ["AppText20", "مصروف على الخيل · {value1}", "Horse expense · {value1}"],
  ["bookingsForOwnersAndVisitors", "حجوزات ومواعيد", "Bookings and appointments"],
  ["ownerAndVisitorBookings", "حجوزات ومواعيد", "Bookings and appointments"],
  ["chooseHorseServiceForChargesBilledTo", "اختر «خدمة للخيل» إذا كانت تُضاف إلى حساب الخيل، و«حجوزات ومواعيد» إذا كانت بمواعيد محددة.", "Choose Horse service for charges billed to a horse, or Bookings and appointments for appointments."],
  ["ownersAndVisitorsBookFromTheSchedule", "يحجز الزوار موعدًا من جدول المواعيد الذي تحدده، وينسّق مالك الخيل مواعيده معك عبر واتساب.", "Visitors book from the schedule you set; horse owners arrange their appointments with you on WhatsApp."],
  ["stableSuspendedItsPageInvitationsAndVisitor", "أُوقف الإسطبل مؤقتًا: توقفت صفحته ودعواته وانضمام الزوار", "Stable paused: its page, invitations and visitor joining are stopped"],
  ["welcome", "الرئيسية", "Home"],
  ["seeDuesLowStockNewBookingsAnd", "هنا يصلك كل جديد: مستحقات ملاك الخيل، ونقص المخزون، وتحديثات التطبيق.", "See horse owner dues, low stock and app updates here."],
  ["bookingRequestSentTheStableWillConfirm", "تم إرسال طلب الحجز. تابع حالته في «حجوزاتي».", "Booking request sent. Track its status in My bookings."],
  ["stableMapLocation", "الموقع على الخريطة", "Location on map"],
  ["stableLocationLinkOptional", "رابط الموقع الإلكتروني (اختياري)", "Website link (optional)"],
];

test("الجولة ٣٣: المفاتيح الجديدة بنصها في الملفين، والمعاملات بالأسماء نفسها", () => {
  for (const [key, arabic, english] of added) {
    assert.equal(ar[key], arabic, key);
    assert.equal((en as Record<string, string>)[key], english, key);
    assert.deepEqual(placeholders(ar[key]), placeholders(en[key as keyof typeof en]), key);
  }
});

test("الجولة ٣٣: النصوص القائمة بعد التعديل (القسم أ)", () => {
  for (const [key, arabic, english] of changed) {
    assert.equal(ar[key], arabic, key);
    assert.equal((en as Record<string, string>)[key], english, key);
    assert.deepEqual(placeholders(ar[key]), placeholders(en[key as keyof typeof en]), key);
  }
  // لا يبقى في العربية «(ريال)» في تسمية حقل مبلغ، ولا «حجز للملاك والزوار»، ولا «مصروف خاص»، ولا «عُلّق الإسطبل».
  for (const value of Object.values(ar) as string[]) {
    assert.doesNotMatch(value, /\(ريال\)|حجز للملاك والزوار|^مصروف خاص|عُلّق الإسطبل|تأكيد استلام المبلغ»/);
  }
  // «تأكيد استلام المبلغ» يبقى قيمة مفتاحه حتى يحوّل مسار الواجهة الزر إلى «حفظ» (dl/r33-keys.md).
  assert.equal(ar.save, "حفظ"); assert.equal(en.save, "Save");
});

test("الجولة ٣٣: لا «دور» ولا «صلاحية» ولا «قريبًا» في نصوص الجولة، ولا نقطة آخر العنوان", () => {
  for (const [key] of [...added, ...changed]) {
    assert.doesNotMatch(ar[key], /(?<![\p{L}])(?:دور|صلاحية|قريبا|قريبًا|قريباً)(?![\p{L}])/u, key);
  }
  for (const key of ["release054Title", "confirmTheBooking", "noHorsesYet", "monthReceiptsTab", "locationOnMap", "stableWebsite"] as const) {
    assert.doesNotMatch(ar[key], /[.。]$/, key); assert.doesNotMatch(en[key], /[.。]$/, key);
  }
});

test("الجولة ٣٣: «ما الجديد» يبدأ بقسم 0.5.4 (13)", async () => {
  const notes = await import("../src/release-notes");
  assert.equal(notes.RELEASE_VERSION, "0.5.4");
  assert.equal(notes.RELEASE_VERSION_CODE, 13);
  assert.equal(notes.RELEASE_NOTES[0].title, ar.release054Title);
  assert.equal(notes.RELEASE_NOTES[1].title, ar.release053Title);
  const { readFileSync } = await import("node:fs");
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.version, "0.5.4"); assert.equal(pkg.nativeVersionCode, 13);
});
