// إسطبلي (الجولة ٣٢، الدفعة ١): مفاتيح جدول النصوص (dl/r32-wording-table.md) التي يستعملها مسارا الواجهة والخدمات بعد هذه الدفعة،
// وخريطتها في dl/r32-keys.md. النص هنا حرفيًا كما اعتمده أمجد أو اقترحه الجدول، حتى لا يتغير لفظ من غير قصد.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { translate } from "../src/i18n";

test("مفاتيح الجدول الجديدة بنصها العربي والإنجليزي", () => {
  const rows: [keyof typeof ar, string, string][] = [
    ["noShowConfirmTitle", "تسجيل عدم الحضور", "Mark as no-show"],
    ["noShowConfirmVisitor", "سيُسجَّل «لم يحضر» على {name}، وتُضاف عليه رسوم عدم حضور {amount} ر.س، ولا يستطيع الحجز حتى يدفعها في الإسطبل.", "{name} will be marked No-show and charged a no-show fee of {amount} SAR. They can't book until it's paid at the stable."],
    ["noShowConfirmFree", "سيُسجَّل «لم يحضر» على {name}، بلا رسوم.", "{name} will be marked No-show with no fee."],
    ["attendedConfirmOwner", "سيُسجَّل «حضر» على {name}، ويُضاف سعر الجلسة {amount} ر.س إلى كشف حساب «{horse}».", "{name} will be marked Attended, and the session price of {amount} SAR is added to the account statement of “{horse}”."],
    ["waiveFeeTitle", "إلغاء رسوم عدم الحضور", "Waive no-show fee"],
    ["waiveFeeLine", "أُلغيت رسوم عدم الحضور: {reason}", "No-show fee waived: {reason}"],
    ["bookingCanceledHorseLeft", "ألغى الإسطبل هذا الموعد لخروج «{horse}» من الإسطبل. الإلغاء دون رسوم.", "The stable canceled this appointment because “{horse}” left the stable. No fees apply."],
    ["pendingConfirmationScheduled", "تنتظر التأكيد", "Pending confirmation"],
    ["servicesOnDate", "خدمات {date}", "Services on {date}"],
    ["amountPerSession", "{amount} ر.س لكل جلسة", "{amount} SAR per session"],
    ["amountPerUse", "{amount} ر.س لكل مرة", "{amount} SAR per use"],
    ["amountMonthly", "{amount} ر.س شهريًا", "{amount} SAR monthly"],
    ["noRequestsRightNow", "لا توجد طلبات حاليًا", "No requests right now"],
    ["paidInFullExpense", "دُفع بالكامل", "Paid in full"],
    ["discardChangesQuestion", "تجاهل ما كتبته؟", "Discard what you entered?"],
    ["keepEditing", "متابعة الكتابة", "Keep editing"],
    ["selectAllMonths", "تحديد كل الأشهر", "Select all months"],
    ["doneBookingCanceled", "أُلغي الحجز", "Booking canceled"],
    ["chargedToQuestion", "على من؟", "Charged to?"],
    ["whoPaidInvoice", "من دفع قيمة الفاتورة للطبيب أو الجهة؟", "Who paid the vet or provider's invoice?"],
    ["infoOnlyNoCharge", "للمعلومية في سجل الخيل، بلا مبلغ على أحد", "Kept in the horse's record for information, with no amount charged"],
    ["descriptionCounter", "{n}/300", "{n}/300"],
    ["receptionSince", "· منذ {date}", "· since {date}"],
    ["ownerBookingViaWhatsapp", "ينسّق مالك الخيل مواعيده مع الإسطبل عبر واتساب، وحجوزاته السابقة تبقى في «حجوزاتي».", "Horse owners arrange appointments with the stable on WhatsApp. Earlier bookings stay in My bookings."],
    ["fromEarlierDays", "{n} من أيام سابقة", "{n} from earlier days"],
    ["horseOwnerPayments", "دفعات ملاك الخيل", "Horse owner payments"],
    ["agentForOwner", "وكيل عن {name}", "Owner's agent for {name}"],
    ["reasonForDecliningOptional", "سبب الرفض (اختياري)", "Reason for declining (optional)"],
  ];
  for (const [key, arabic, english] of rows) {
    assert.equal(ar[key], arabic, key);
    assert.equal(en[key], english, key);
  }
  // «حجوزاتي» في سطر C-39 هو اسم الصفحة نفسه.
  assert.ok(ar.ownerBookingViaWhatsapp.includes("«" + ar.myBookings + "»"));
  assert.ok(en.ownerBookingViaWhatsapp.includes(en.myBookings));
  // B-15: النص يقول «شهر»، والمسار F يمرر displayMonth(period).
  assert.equal(translate("ar", "AppText21", { value1: "نوفمبر 2026", value2: "10.00" }), "سداد يخص شهر نوفمبر 2026. غير مسدد 10.00 ر.س. يظهر في الحركة النقدية حسب تاريخ سداد المصروف.");
  // لا عناوين تنتهي بنقطة، ولا «دور/صلاحية/قريبًا»، والإنجليزية الأمريكية.
  for (const key of ["noShowConfirmTitle", "attendedConfirmTitle", "waiveFeeTitle", "discardChangesQuestion", "chargedToQuestion"] as const) assert.doesNotMatch(ar[key], /\.$/, key);
  for (const [, arabic, english] of rows) {
    assert.doesNotMatch(arabic, /(?<![\p{L}])(?:دور|صلاحية|قريبًا|قريباً)(?![\p{L}])/u);
    assert.doesNotMatch(english, /cancelled|\brole\b|permission/i);
  }
});

test("تعليقا المسارين في ar.ts وen.ts: بعد المدخل الخامس والخامس عشر، وبينهما تسعة مداخل على الأقل", () => {
  for (const file of ["src/i18n/ar.ts", "src/i18n/en.ts"]) {
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    const f = lines.indexOf("  // r32-F: مفاتيح إضافية لمسار الواجهة");
    const s = lines.indexOf("  // r32-S: مفاتيح إضافية لمسار الخدمات والخادم");
    assert.ok(f > 0 && s > f, file);
    const entries = (from: number, to: number) => lines.slice(from, to).filter((l) => /^  "/.test(l)).length;
    assert.equal(entries(0, f), 5, file);
    // إسطبلي (الجولة ٣٢، المسار F1): مسار الواجهة يضيف مفاتيحه تحت تعليقه كما نصّت r32-keys.md، فالعدد بين التعليقين يزيد بها؛
    // المداخل العشرة الأصلية تبقى كما هي من أول مدخل بعد مفاتيح المسار إلى تعليق r32-S.
    const original = lines.findIndex((l, i) => i > f && /^  "release|^  "appTerms|^  "storePending|^  "privacyCopy/.test(l));
    assert.equal(entries(original, s), 10, file);
    assert.ok(entries(f, s) >= 9, file);
  }
});

test("N-01 وV-03: صفحة الإسطبل ودليله يسمّيان التاريخ، وصفحة الدعوة تذكر إنشاء الحساب", () => {
  const layers = readFileSync("src/layers-ui.tsx", "utf8");
  assert.equal((layers.match(/t\("receptionSince", \{date: displayDate\(stable\.receptionDate\)\}\)/g) || []).length, 2);
  assert.doesNotMatch(layers, /\{stable\.receptionDate && displayDate\(stable\.receptionDate\)\}/);
  assert.equal(translate("ar", "boardingSpacesAvailable") + " " + translate("ar", "receptionSince", { date: "04/12/2026" }), "توجد أماكن للإيواء · منذ 04/12/2026");
  assert.equal(translate("en", "boardingSpacesAvailable") + " " + translate("en", "receptionSince", { date: "04/12/2026" }), "Boarding spaces available · since 04/12/2026");
  assert.match(layers, /<p className="muted">\{t\("signInThenConfirmThatYouWant"\)\}<\/p>[\s\S]{0,200}<p className="muted">\{t\("inviteNoAccountYet"\)\}<\/p>/);
  assert.equal(ar.inviteNoAccountYet, "ليس لديك حساب؟ تنشئه من شاشة تسجيل الدخول نفسها.");
});
