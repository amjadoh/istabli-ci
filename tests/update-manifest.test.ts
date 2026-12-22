// تحديث تطبيق أندرويد من داخله: فحص وصف الإصدار ومقارنة الإصدارات (منطق خالص، بلا شبكة ولا جهاز).
import test from "node:test";
import assert from "node:assert/strict";
import { APP_PACKAGE_ID, MAX_APK_BYTES, checkUpdateManifest, checkUpdateManifestText, compareVersions } from "../src/update-manifest";

const URL_ = "https://updates.example.test/app/latest.json";
const good = {
  packageId: APP_PACKAGE_ID, versionName: "0.3.0", versionCode: 3,
  url: "https://updates.example.test/app/istabli-0.3.0.apk", size: 6_000_000, sha256: "a".repeat(64), notes: "تحسينات",
};
const problem = (change: Record<string, unknown>, installed = 2, source = URL_) => {
  const result = checkUpdateManifest({ ...good, ...change }, installed, source);
  return result.ok ? "ok" : result.problem;
};

test("وصف صحيح لإصدار أحدث يُقبل ويعيد حقوله فقط", () => {
  const result = checkUpdateManifest({ ...good, extra: "x" }, 2, URL_);
  assert.ok(result.ok);
  assert.deepEqual(result.release, good);
});

test("الإصدار المساوي للمثبت أو الأقدم منه ليس تحديثاً", () => {
  assert.equal(problem({}, 3), "not-newer");
  assert.equal(problem({}, 4), "not-newer");
  assert.equal(problem({}, 2), "ok");
  assert.equal(problem({}, Number.NaN), "not-newer");
});

test("اسم الحزمة يجب أن يكون تطبيقنا", () => {
  assert.equal(problem({ packageId: "com.other.app" }), "package");
  assert.equal(problem({ packageId: undefined }), "package");
});

test("رقم الإصدار عدد صحيح موجب واسمه بصيغة 1.2.3", () => {
  for (const versionCode of ["3", 3.5, 0, -1, null, Number.MAX_SAFE_INTEGER + 2]) assert.equal(problem({ versionCode }), "version-code");
  for (const versionName of ["0.3", "v0.3.0", "0.3.0-beta", "", 3]) assert.equal(problem({ versionName }), "version-name");
});

test("ملف التطبيق https وعلى موقع الوصف نفسه", () => {
  assert.equal(problem({ url: "http://updates.example.test/app/istabli-0.3.0.apk" }), "url");
  assert.equal(problem({ url: "https://evil.example.test/app/istabli-0.3.0.apk" }), "url");
  assert.equal(problem({ url: "https://updates.example.test.evil.test/app/istabli-0.3.0.apk" }), "url");
  assert.equal(problem({ url: "https://user:pass@updates.example.test/app/istabli-0.3.0.apk" }), "url");
  assert.equal(problem({ url: "https://updates.example.test:8443/app/istabli-0.3.0.apk" }), "url");
  assert.equal(problem({ url: "https://updates.example.test/app/istabli-0.3.0.zip" }), "url");
  assert.equal(problem({ url: "/app/istabli-0.3.0.apk" }), "url");
  assert.equal(problem({ url: 5 }), "url");
  assert.equal(problem({}, 2, "http://updates.example.test/app/latest.json"), "manifest-url");
  assert.equal(problem({}, 2, "ليس عنواناً"), "manifest-url");
});

test("البصمة 64 خانة ست عشرية صغيرة", () => {
  for (const sha256 of ["a".repeat(63), "a".repeat(65), "A".repeat(64), "g".repeat(64), "", null]) assert.equal(problem({ sha256 }), "sha256");
});

test("الحجم عدد صحيح معقول", () => {
  for (const size of [0, 10, -5, 1.5, "6000000", MAX_APK_BYTES + 1]) assert.equal(problem({ size }), "size");
  assert.equal(problem({ size: MAX_APK_BYTES }), "ok");
});

test("شكل غير صالح ونص غير صالح يُرفضان", () => {
  for (const value of [null, undefined, "x", 5, [], [good]]) {
    const result = checkUpdateManifest(value, 1, URL_);
    assert.deepEqual(result, { ok: false, problem: "shape" });
  }
  assert.deepEqual(checkUpdateManifestText("<html>", 1, URL_), { ok: false, problem: "shape" });
  assert.ok(checkUpdateManifestText(JSON.stringify(good), 1, URL_).ok);
});

test("الملاحظات اختيارية ونصية ومحدودة الطول", () => {
  const none = checkUpdateManifest({ ...good, notes: 7 }, 1, URL_), long = checkUpdateManifest({ ...good, notes: "س".repeat(5000) }, 1, URL_);
  assert.ok(none.ok && none.release.notes === "");
  assert.ok(long.ok && long.release.notes.length === 2000);
});

test("العنوان الافتراضي لوصف التحديث يقبل ملفاً على موقعه", () => {
  const result = checkUpdateManifest({ ...good, url: "https://istabli.web.app/app/istabli-0.3.0.apk" }, 1);
  assert.ok(result.ok);
});

test("مقارنة الإصدارات رقمية لا نصية", () => {
  assert.equal(compareVersions("0.2.0", "0.1.0"), 1);
  assert.equal(compareVersions("0.10.0", "0.9.9"), 1);
  assert.equal(compareVersions("1.0.0", "0.99.99"), 1);
  assert.equal(compareVersions("0.2.0", "0.2.0"), 0);
  assert.equal(compareVersions("0.2", "0.2.0"), 0);
  assert.equal(compareVersions("0.1.9", "0.2.0"), -1);
  assert.equal(compareVersions("web", "0.0.1"), -1);
});

test("رقم الإصدار واحد في package.json وملاحظات الإصدار", async () => {
  const { readFileSync } = await import("node:fs");
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const notes = await import("../src/release-notes");
  assert.equal(notes.RELEASE_VERSION, pkg.version);
  assert.equal(notes.RELEASE_VERSION_CODE, pkg.nativeVersionCode);
  assert.ok(Number.isSafeInteger(pkg.nativeVersionCode) && pkg.nativeVersionCode >= 1);
  assert.ok(notes.RELEASE_NOTES[0].items.length > 0);
});

test("الوصف الذي يكتبه سكربت التجهيز يقبله فحص التطبيق", async () => {
  // @ts-expect-error ملف سكربت بلا تعريف أنواع
  const { updateManifest, latestNotes, UPDATE_SITE, PACKAGE_ID } = await import("../scripts/app-update-manifest.mjs");
  const { readFileSync } = await import("node:fs");
  const bytes = Buffer.alloc(200_000, 7);
  const manifest = updateManifest(bytes, "0.3.0", 3, " ملاحظات ");
  assert.equal(PACKAGE_ID, APP_PACKAGE_ID);
  assert.deepEqual([manifest.url, manifest.size, manifest.notes], [`${UPDATE_SITE}/istabli-0.3.0.apk`, 200_000, "ملاحظات"]);
  const result = checkUpdateManifest(JSON.parse(JSON.stringify(manifest)), 2);
  assert.ok(result.ok && result.release.sha256 === manifest.sha256);
  assert.throws(() => updateManifest(bytes, "0.3", 3), /الإصدار/);
  assert.throws(() => updateManifest(bytes, "0.3.0", 0), /nativeVersionCode/);
  assert.throws(() => updateManifest(Buffer.alloc(0), "0.3.0", 3), /حجم/);
  assert.throws(() => updateManifest(bytes, "0.3.0", 3, "", "http://example.test/app"), /موقع/);
  // ملاحظات آخر إصدار تُقرأ من أول قسم في ملف ملاحظات الإصدار الحقيقي.
  const notes = await import("../src/release-notes");
  const text = latestNotes(readFileSync(new URL("../src/release-notes.ts", import.meta.url), "utf8"));
  assert.equal(text, [notes.RELEASE_NOTES[0].title, ...notes.RELEASE_NOTES[0].items.map((item) => `- ${item}`)].join("\n"));
  assert.equal(latestNotes("export const X = 1;"), "");
});

test("the update manifest includes the four 0.5.4 highlights in both languages", async () => {
  const {readFileSync} = await import("node:fs");
  const {latestNotes} = await import(new URL("../scripts/app-update-manifest.mjs",import.meta.url).href);
  const source = readFileSync(new URL("../src/release-notes.ts",import.meta.url),"utf8");
  // إسطبلي (الجولة ٣٣): أول قسم صار 0.5.4 (إصلاحات من التجارب الفعلية)، فوصف تحديث أندرويد منه.
  // كان الفحص على أبرز أربعة في 0.5.3، وهي باقية كما نُشرت في القسم الثاني (تُفحص بعده حرفيًا)، و0.5.2 في الثالث، و0.5.1 في الرابع، و0.5.0 في الخامس، و0.4.0 في السابع.
  for (const [locale, words] of Object.entries({ar:["«حفظ»","من يوم الخروج","«تأكيد الحجز»","العرض والألفاظ"],en:["“Save”","from the checkout day","“Confirm booking”","wording fixes"]})) {
    const lines = latestNotes(source,locale).split("\n");
    assert.equal(lines.length,5);
    words.forEach((word,index) => assert.ok(lines[index+1].includes(word), word));
  }
  const notes = await import("../src/release-notes");
  const {ar} = await import("../src/i18n/ar");
  // ملاحظات 0.5.3 كما نُشرت، بعنوانها ونصوصها الأربعة حرفيًا.
  assert.deepEqual(notes.RELEASE_NOTES[1], {title: ar.release053Title, items: [ar.release053Payment, ar.release053Attendance, ar.release053Bookings, ar.release053Expense]});
  assert.equal(ar.release053Title, "رحلة الدفعة وتأكيد الحضور");
  assert.equal(ar.release053Payment, "زر «تسجيل دفعة» في بطاقة الخيل، ويظهر السند بعد الحفظ، والإغلاق يعيدك إلى البطاقة نفسها.");
  assert.equal(ar.release053Attendance, "تأكيد قبل تسجيل «حضر» أو «لم يحضر»، ويلغي مالك الإسطبل أو نائبه رسوم عدم الحضور غير المدفوعة بسبب مكتوب يصل صاحب الحجز.");
  assert.equal(ar.release053Bookings, "عند إخراج الخيل تُلغى حجوزاته المؤكدة القادمة بلا رسوم ويُبلَّغ أصحابها، والحجز يتبع الخيل إلى مالكه الحالي، ومالك الخيل ينسّق مواعيده مع الإسطبل عبر واتساب.");
  assert.equal(ar.release053Expense, "مصروف الخيل يسأل «على من؟» و«من دفع قيمة الفاتورة للطبيب أو الجهة؟»، والنماذج تسأل قبل تجاهل ما كتبته.");
  // ملاحظات 0.5.2 كما نُشرت، بعنوانها ونصوصها الأربعة حرفيًا.
  assert.deepEqual(notes.RELEASE_NOTES[2], {title: ar.release052Title, items: [ar.release052StaffLimits, ar.release052OwnerNotices, ar.release052OpeningBalance, ar.release052Preview]});
  assert.equal(ar.release052Title, "المبالغ المسجلة في كشف الحساب");
  assert.equal(ar.release052StaffLimits, "بعد التسجيل لا يغيّر الموظف مبلغًا ظاهرًا في كشف الحساب، ولا مالك خيل له بنود في كشف حسابه، ولا خدمة مسجّلة، ولا بند «مصروفات على المالك»، ولا تاريخ خروج سابقًا يغيّر مبلغًا. هذه لمالك الإسطبل أو نائبه، ويرى الموظف السبب في مكانه.");
  assert.equal(ar.release052OwnerNotices, "قبل حفظ تعديل على الخيل يرى مالك الإسطبل ما سيتغير: مبلغ حلّ موعده سيُزال من الكشف، أو ما حلّ موعده سيرتفع.");
  assert.equal(ar.release052OpeningBalance, "لا يُمحى «رصيد سابق» بتغيير بداية الاحتساب؛ يصفّره مالك الإسطبل أو نائبه أولًا بنفسه.");
  assert.equal(ar.release052Preview, "السطر الذي يظهر تحت خيارات رسوم الإيواء قبل الحفظ يطابق ما يُحفظ ويظهر في كشف الحساب.");
  // ملاحظات 0.5.1 كما نُشرت، بعنوانها ونصوصها الخمسة حرفيًا.
  assert.deepEqual(notes.RELEASE_NOTES[3], {title: ar.release051Title, items: [ar.release051TimingRequest, ar.release051HorseCard, ar.release051ServicePause, ar.release051FeeFrom, ar.release051Header]});
  assert.equal(ar.release051Title, "موعد الدفع وإيقاف الخدمات");
  assert.equal(ar.release051TimingRequest, "إذا كان موعد الدفع «يختاره مالك الخيل» في إسطبله، يرسل مالك الخيل «طلب تغيير موعد الدفع» ويراجعه مالك الإسطبل.");
  assert.equal(ar.release051HorseCard, "بطاقة الخيل تعرض «رسوم الإيواء» و«الخدمات» في سطرين، وسطر حالة أوضح مثل «متأخر» أو «لا متبقي».");
  assert.equal(ar.release051ServicePause, "«إيقاف مؤقت» لخدمة شهرية على الخيل، مع اختيار «تبقى الرسوم كاملة» أو «تُخصم أيام الإيقاف».");
  assert.equal(ar.release051FeeFrom, "عند تغيير رسوم الإيواء تحدد «تسري الرسوم الجديدة من شهر».");
  assert.equal(ar.release051Header, "شعار إسطبلي الكامل أول الرأس يعيدك إلى الرئيسية، وبعده اسم الإسطبل وشعاره.");
  // ملاحظات 0.5.0 كما نُشرت، بعناوينها ونصوصها الأربعة حرفيًا.
  assert.deepEqual(notes.RELEASE_NOTES[4], {title: ar.release050Title, items: [ar.newStablyIdentity, ar.releaseStableSetup, ar.releaseOpeningBalance, ar.releaseOutstandingToday]});
  assert.equal(ar.release050Title, "الهوية الجديدة وتجهيز الإسطبل");
  assert.equal(ar.newStablyIdentity, "هوية «إسطبلي» الجديدة بشعار الحصان في الحذوة وألوان كريمية. «المظهر» يتبع جوالك، ويمكنك اختيار «فاتح» أو «داكن».");
  assert.equal(ar.releaseStableSetup, "من «حسابي» ← «جهّز إسطبلك»: حدّد موعد استحقاق رسوم الإيواء، وأساس احتسابها، ومتى تبدأ الحسابات.");
  assert.equal(ar.releaseOpeningBalance, "سجّل مبلغًا قديمًا على الخيل «رصيدًا سابقًا» في سطر واحد.");
  assert.equal(ar.releaseOutstandingToday, "يعرض كشف الحساب «المتبقي على هذا الخيل» حتى اليوم، و«القادم» تحته.");
  const shipped = notes.RELEASE_NOTES[5];
  assert.equal(shipped.items.length, 4);
  for (const word of ["الدفعة المقدّمة","التعليمات المصورة","الإنجليزية","شروط استخدام التطبيق"]) assert.ok(shipped.items.some((item) => item.includes(word)), word);
  // ملاحظات 0.4.0 كما نُشرت: بند «الإطار الفضي» باقٍ في قسمه، فالسجل لا يُعاد كتابته.
  assert.ok(notes.RELEASE_NOTES[6].items.some((item) => item.includes("بإطار فضي")));
});

// إسطبلي (الجولة ٣٣): الإصدار صار 0.5.4 (13)؛ قسم 0.5.3 صار الثاني ويُفحص حرفيًا في الاختبار السابق، فيُفحص هنا قسم 0.5.4.
test("ملاحظات 0.5.4: عنوان بلا نقطة، ولا «دور» ولا «صلاحية» ولا «قريباً»، والرقم 0.5.4 (13)", async () => {
  const notes = await import("../src/release-notes");
  const {ar} = await import("../src/i18n/ar");
  const {en} = await import("../src/i18n/en");
  assert.equal(notes.RELEASE_VERSION, "0.5.4");
  assert.equal(notes.RELEASE_VERSION_CODE, 13);
  const keys = ["release054PaymentSave","release054Checkout","release054Bookings","release054Display"] as const;
  assert.deepEqual(notes.RELEASE_NOTES[0], {title: ar.release054Title, items: keys.map((key) => ar[key])});
  for (const catalog of [ar, en]) {
    assert.doesNotMatch(catalog.release054Title, /[.。]$/);
    for (const key of ["release054Title", ...keys] as const) assert.doesNotMatch(catalog[key], /(?<![\p{L}])(دور|صلاحية|قريبا|قريباً)(?![\p{L}])|خيلك/u, key);
  }
  // مصطلحات القاموس: «حجوزات ومواعيد» و«تأكيد الحجز»، وBookings and appointments وConfirm booking.
  assert.match(ar.release054Bookings, /«حجوزات ومواعيد»/); assert.match(ar.release054Bookings, /«تأكيد الحجز»/);
  assert.match(en.release054Bookings, /Bookings and appointments/); assert.match(en.release054Bookings, /Confirm booking/);
  // إسطبلي (الجولة ٣٣ الإصلاح، المراجع ٣): الإخراج يلغي المؤكدة والمعلّقة (EXIT_CANCELS_BOOKING)، فالملاحظة تذكرهما معًا.
  assert.equal(ar.release054Checkout, "عند إخراج الخيل تُلغى بلا رسوم حجوزاته المؤكدة والمعلّقة من يوم الخروج فصاعدًا.");
  assert.equal(en.release054Checkout, "When a horse checks out, its confirmed and pending bookings from the checkout day onward are canceled with no fee.");
});
