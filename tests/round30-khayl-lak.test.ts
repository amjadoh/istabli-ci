// إسطبلي (الجولة ٣٠، قرار أمجد ٣ ديسمبر): «خيلك ما تنكتب كذا، تنكتب خيل لك»، و«شوف اي مكان ثاني مكتوبه فيه خيلك كمان عدلها».
// الشعار تحت الاسم «إسطبلك وخيل لك أقرب إليك»، ولا يبقى لفظ «خيلك» (ولا «لخيلك» و«وخيلك») في أي نص عربي في التطبيق والموقع ورسائل الخادم.
// إسطبلي (تصحيح أمجد ٣ ديسمبر): «خيل لك» للشعار وحده: «طلب ايواء كافي ... الخيل المسجلة كافيه ... انت مو كلمة خيل تروح تحط جنبها لك».
// فلا تُضاف «لك» بعد «خيل» أو «الخيل المسجلة» في أي نص آخر، والزر «اطلب إيواء».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ar } from "../src/i18n/ar";
import { serverMessages } from "../functions/src/server-messages";

const brand = JSON.parse(readFileSync("brand.json", "utf8")) as { tagline: string; latinTagline: string };
const KHAYLAK = /خيلك/u;
// «خيل لك» أو «الخيل المسجلة لك» (لا «لكل»).
const ADDED_LAK = /خيل لك(?!ل)|المسجّ?لة لك(?!ل)/u;

test("الشعار تحت الاسم «إسطبلك وخيل لك أقرب إليك»، والإنجليزي كما هو", () => {
  assert.equal(brand.tagline, "إسطبلك وخيل لك أقرب إليك");
  assert.equal(brand.latinTagline, "Your stable and horses, closer to you");
});

test("لا «خيلك» ولا «لك» مضافة بعد الخيل في نصوص ar.ts ورسائل الخادم العربية", () => {
  const bad = (value: string) => KHAYLAK.test(value) || ADDED_LAK.test(value);
  const found = [
    ...Object.entries(ar).filter(([, value]) => bad(value)).map(([key, value]) => "ar." + key + ": " + value),
    ...Object.entries(serverMessages).filter(([, row]) => bad(row.ar)).map(([key, row]) => "server." + key + ": " + row.ar),
  ];
  assert.deepEqual(found, []);
});

test("لا «خيلك» ولا «لك» مضافة بعد الخيل في ملفات الواجهة ووظائف الخادم والموقع (عدا الشعار في ملف الهوية)", () => {
  const files = ["index.html", "public/manifest.webmanifest", "public/manifest.en.webmanifest"];
  for (const dir of ["src", "functions/src"])
    for (const name of readdirSync(dir, { recursive: true }) as string[])
      if (/\.(ts|tsx|css|html|json)$/.test(name)) files.push(join(dir, name));
  assert.ok(files.some(file => file.endsWith("ar.ts")), "قائمة الملفات تشمل ar.ts");
  const found = files.filter(file => { const text = readFileSync(file, "utf8"); return KHAYLAK.test(text) || ADDED_LAK.test(text); });
  assert.deepEqual(found, []);
  const brandText = readFileSync("brand.json", "utf8");
  assert.ok(!KHAYLAK.test(brandText), "لا «خيلك» في ملف الهوية");
  // «خيل لك» مرة واحدة في ملف الهوية كله: في الشعار وحده.
  assert.equal(brandText.match(/خيل لك(?!ل)/gu)?.length, 1, "«خيل لك» في الشعار وحده");
  assert.ok(brand.tagline.includes("خيل لك"));
});

test("زر «اطلب إيواء» بنص واحد في كل مكان يظهر فيه", () => {
  const label = "اطلب إيواء";
  assert.equal(ar.requestBoarding2, label);
  assert.equal(ar.registerYourHorses, label);
  assert.ok(ar.forBoardingChooseRequestBoardingTheStable.includes("«" + label + "»"));
});

test("نصوص المالك التي عُدّلت تقرأ بالصيغة المعتمدة", () => {
  assert.equal(ar.signInToSeeYourHorses, "ادخل لمتابعة الخيل");
  assert.equal(ar.yourHorsesAtTheStable, "الخيل المسجلة في إسطبلك");
  assert.equal(ar.yourHorses, "الخيل المسجلة وأحوالها");
  assert.equal(ar.yourHorsesAtAGlance, "خيلي في لمحة");
  assert.equal(ar.AppText16, "الخيل المسجلة {value1} · طلباتك {value2}");
  assert.equal(ar.horseProfile, "ملف الخيل");
  assert.equal(ar.bookAnAppointmentForYouAndYour, "احجز موعدًا لك وللخيل");
  assert.equal(serverMessages.askTheStableOwnerToCheckYourHorsesOut.ar, "اطلب من مالك الإسطبل إخراج الخيل المسجلة أولًا.");
  assert.equal(serverMessages.thisHorseIsOutsideYourHorseList.ar, "الخيل غير موجود ضمن الخيل المسجلة");
});
