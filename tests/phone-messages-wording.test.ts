// إسطبلي (D-127): الصياغة من تقارير السامسونج الأربعة: لا رمز HTTP، و«ر.س» موحدة، ورسائل الحقول بلغة التطبيق، وصيغ الأعداد، ولوحة المفاتيح.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arabicCount, COUNT_NOUNS, type CountNoun } from "../functions/src/arabic-count";
import { bookingPolicy, policyWording, upcomingVisitorAmount } from "../functions/src/services";
import { serverMessages } from "../functions/src/server-messages";
import { errorText } from "../src/error-text";
import { fieldMessage } from "../src/form-messages";
import { displayPhone } from "../src/format";
import { ar } from "../src/i18n/ar";
import { keyboardOpen } from "../src/keyboard";

const plain = (x: string) => x.replace(/[\u2066-\u2069]/g, "");
const arabic = { ...ar, ...Object.fromEntries(Object.entries(serverMessages).map(([k, v]) => ["server." + k, v.ar])) } as Record<string, string>;
test("رمز الخطأ «[400]» و«[403]» لا يصل المستخدم، والرسالة المعروفة تُترجم رغمه", () => {
  const failure = (message: string) => Object.assign(new Error(message), { code: "functions/failed-precondition" });
  assert.equal(errorText(failure("قيمة السعر غير صحيحة [400]")), "قيمة السعر غير صحيحة");
  assert.equal(errorText(failure("هذه الصفحة لإدارة المنصة فقط [403]")), "هذه الصفحة لإدارة المنصة فقط");
  assert.equal(errorText(failure("internal [500]")), errorText(failure("internal")));
});
test("كل النصوص العربية: لا «ريال» ولا «(Walker)» ولا رمز خطأ", () => {
  for (const [key, text] of Object.entries(arabic)) assert.doesNotMatch(text, /ريال|Walker|\[\d{3}\]/, key);
});
test("كل عدد متغير في النصوص العربية له صيغته من دالة واحدة", () => {
  // نص فيه «{عدد} ساعة/يوم/…» يجب أن يمر على COUNTED في src/i18n/index.ts.
  const words = [...new Set(Object.values(COUNT_NOUNS).flatMap((x) => x.slice(3)))].join("|");
  const source = readFileSync("src/i18n/index.ts", "utf8");
  const counted = source.slice(source.indexOf("const COUNTED:"), source.indexOf("const COUNTED_TEXT"));
  // «موعد {رقمه}» ترتيب لا عدد.
  for (const [key, text] of Object.entries(ar)) if (new RegExp(`\\{\\w+\\} (?:${words})(?![\\p{L}\\p{M}])`, "u").test(text) && !/^feedingeditorText/.test(key)) assert.match(counted, new RegExp(`\\b${key}:`), key + ": " + text);
  for (const file of ["functions/src/services.ts", "functions/src/service-commands.ts"])
    assert.doesNotMatch(readFileSync(file, "utf8"), /\$\{(?:hours|n|p\.freeHours|q)\} (?:ساعة|حجوزات|دقيقة)/, file);
});
test("صيغ العدد: مفرد ومثنى (رفعًا وجرًا) وجمع وتمييز", () => {
  const all = (noun: CountNoun, genitive = false) => [1, 2, 3, 10, 11, 100, 103].map((n) => arabicCount(n, noun, { genitive }));
  assert.deepEqual(all("hour"), ["ساعة واحدة", "ساعتان", "3 ساعات", "10 ساعات", "11 ساعة", "100 ساعة", "103 ساعات"]);
  assert.deepEqual(all("day", true), ["يوم واحد", "يومين", "3 أيام", "10 أيام", "11 يومًا", "100 يوم", "103 أيام"]);
  assert.deepEqual(all("horse"), ["خيل واحد", "خيلان", "3 خيول", "10 خيول", "11 خيلًا", "100 خيل", "103 خيول"]);
});
test("سياسة الحجز: «6 ساعات»، والمحفوظة بالصيغة القديمة تُقرأ صحيحة ولا تُعد سياسة أخرى", () => {
  const policy = bookingPolicy({ id: "s", policy: { freeHours: 6, noShow: "full" } }, 200, "visitor");
  assert.match(policy.text, /قبل الموعد بـ 6 ساعات\. يمكنك تعديل الحجز المؤكد إذا بقي على الموعد 6 ساعات أو أكثر\./);
  // إسطبلي (س-47): «بساعتين» كلمة واحدة، والمحفوظ «بـ ساعتين» يُقرأ بها.
  assert.match(bookingPolicy({ id: "s", policy: { freeHours: 2, noShow: "none" } }, 200, "visitor").text, /قبل الموعد بساعتين\. .*على الموعد ساعتان أو أكثر/);
  assert.equal(policyWording("الإلغاء مجاني قبل الموعد بـ ساعتين."), "الإلغاء مجاني قبل الموعد بساعتين.");
  for (const hours of [1, 2, 6, 12, 103]) {
    const now = bookingPolicy({ id: "s", policy: { freeHours: hours, noShow: "none" } }, 200, "visitor").text;
    const old = now.replace(/ب(?:ـ )?(?=[\dس]).*?\. يمكنك/, `بـ ${hours} ساعة. يمكنك`).replace(/على الموعد .*? أو أكثر/, `على الموعد ${hours} ساعة أو أكثر`);
    assert.equal(policyWording(old), now);
    assert.equal(policyWording(now), now);
  }
});
test("رسائل الحقول بلغة التطبيق لا بلغة المتصفح", () => {
  const none = { valueMissing: false, typeMismatch: false, patternMismatch: false, tooShort: false, tooLong: false, rangeUnderflow: false, rangeOverflow: false, stepMismatch: false, badInput: false };
  assert.equal(fieldMessage({ ...none, valueMissing: true }, { tag: "INPUT", type: "text" }), "هذا الحقل مطلوب");
  assert.equal(fieldMessage({ ...none, valueMissing: true }, { tag: "SELECT", type: "select-one" }), "اختر من القائمة");
  assert.equal(fieldMessage({ ...none, rangeUnderflow: true }, { tag: "INPUT", type: "number", min: "1" }), "أدخل قيمة لا تقل عن 1");
  assert.equal(fieldMessage({ ...none, rangeOverflow: true }, { tag: "INPUT", type: "date", max: "2026-12-22" }), "تحقق من التاريخ");
  assert.match(readFileSync("src/main.tsx", "utf8"), /installFormMessages\(document\);/);
});
test("لوحة المفاتيح المفتوحة تخفي شريط التنقل، وشريط المتصفح وحده لا يخفيه", () => {
  assert.equal(keyboardOpen(true, 480, 800), true);
  assert.equal(keyboardOpen(false, 480, 800), false);
  assert.equal(keyboardOpen(true, 740, 800), false);
  assert.match(readFileSync("src/style.css", "utf8"), /html\.keyboard-open \.app > \.bottom-nav \{ display: none; \}/);
});
test("المستحق 0 قبل الموعد: مبلغ الحجز المؤكد القادم وحده", () => {
  const b = { who: "visitor", visitorId: "v", status: "confirmed", date: "2026-12-23", time: "10:00", price: 200.55 }, now = Date.parse("2026-12-22T09:00:00Z");
  const rows = [b, { ...b, price: 100 }, { ...b, status: "pending" }, { ...b, visitorId: "x" }, { ...b, date: "2026-12-21" }, { ...b, status: "cancelled" }] as any[];
  assert.equal(upcomingVisitorAmount(rows, "v", now), 300.55);
  assert.equal(upcomingVisitorAmount(undefined, "v", now), 0);
});
test("الجوال السعودي بمسافات و«+»، وغيره كما كُتب", () => {
  for (const x of ["966500000009", "0500000009", "٠٥٠٠٠٠٠٠٠٩", "00966500000009"]) assert.equal(plain(displayPhone(x)), "+966 50 000 0009");
  assert.equal(plain(displayPhone("447700900123")), "447700900123");
});
