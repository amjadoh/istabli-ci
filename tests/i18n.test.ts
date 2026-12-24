import test from "node:test";
import assert from "node:assert/strict";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { countForm, selectLanguage, translate } from "../src/i18n";
import { FINANCE, FINANCE_EN } from "../functions/src/finance-terms";
import { serverMessages } from "../functions/src/server-messages";
import lessons from "../src/help-lessons.json";

test("the English interface, finance, help and server use the approved vocabulary",()=>{
  assert.deepEqual(Object.keys(FINANCE_EN).sort(),Object.keys(FINANCE).sort());
  const copy=[
    ...Object.values(en),...Object.values(FINANCE_EN),
    ...Object.values(serverMessages).map(row=>row.en),
    ...lessons.flatMap(row=>[row.en.title,row.en.body,row.en.alt]),
  ];
  for(const text of copy) {
    assert.doesNotMatch(text,/\b(?:roles?|permissions?|coming soon|managers?|admins?|employees?|workers?|customers?|clients?|guests?|viewers?|profits?|loss(?:es)?|credits?)\b/i);
  }
  assert.equal(FINANCE_EN.due,"Due date"); // D-062
  assert.equal(FINANCE_EN.remaining,"Outstanding");
  assert.equal(FINANCE_EN.credit,"Advance payment");
  assert.equal(FINANCE_EN.statement,"Account statement");
});
test("language choice takes precedence over the device language", () => {
  for (const tag of ["ar","ar-SA","AR-eg"]) assert.equal(selectLanguage(null,tag),"ar");
  assert.equal(selectLanguage(null,"fr"),"en");
  assert.equal(selectLanguage("en","ar"),"en");
  assert.equal(selectLanguage("ar","en"),"ar");
});
test("translation keys and parameters match", () => {
  assert.deepEqual(Object.keys(ar).sort(),Object.keys(en).sort());
  for (const key of Object.keys(ar) as (keyof typeof ar)[]) {
    assert.ok(ar[key].trim() && en[key].trim(),key);
    assert.doesNotMatch(en[key], /[\p{Script=Arabic}]|\b(role|permission|coming soon|assistant manager|employee|worker|customer|client|guest|viewer|profit|loss)\b/iu);
    const params = (s:string) => [...s.matchAll(/\{\w+\}/g)].map(m=>m[0]).sort();
    assert.deepEqual(params(en[key]),params(ar[key]),key);
  }
  // إسطبلي (الجولة ٣٣، V-05): المبلغ ملتصق بعملته بمسافة غير منكسرة (كـsar2).
  assert.equal(translate("en","upcomingSingle",{amount:"1.25",date:"29/11/2026"}),"1.25 SAR on 29/11/2026");
});

test("assembled English separates amounts, dates and review actions", () => {
  for (const key of ["partialPayment", "reconciledQuantitySaved", "previousRecordWithOriginalDate",
    "firstToLastDayOfTheMonth", "unavailableNoPurchaseYet", "previousPeriod", "paid5",
    "requestedByOwner", "partialValue", "forVisitors"] as const) {
    assert.match("12" + en[key], /^12 · \S/, key);
  }
  assert.equal("Dec 3" + en.atLeast, "Dec 3 (at least)");
  assert.equal("50 SAR" + en.fromPreviousVisits, "50 SAR from previous visits");
  assert.equal(en.requestsWaiting2 + " " + en.yourReview, "2 requests waiting for your review");
  assert.equal(en.noFeeOption, "No fee");
  assert.equal(ar.noFeeOption, "بدون رسوم");
  assert.equal(translate("ar", "freeCancellationHours", {hours:24}), "إلغاء مجاني قبل 24 ساعة");
  assert.equal(translate("ar", "aboutPageLink", {brand:"س"}), "افتح صفحة «عن س»");
  assert.equal(translate("ar", "canceledAppointment", {appointment:"س"}), " نعتذر عن إلغاء حجزك لخدمة س.");
  assert.equal(translate("ar", "reportPhotoName", {extension:"jpg"}), "صورة البلاغ.jpg");
  assert.equal(ar.sampleClearedToast, "مُسحت البيانات التجريبية.");
  for (const value of [...Object.values(en), ...Object.values(serverMessages).map(row=>row.en)]) {
    assert.doesNotMatch(value, /\b(?:cancelled|cancelling|grey)\b/i);
  }
});

test("English count forms handle zero, singular, dual and larger counts", () => {
  for (const n of [0,1,2,5]) {
    assert.equal(translate("en","servicesuiText13",{value1:n}), n + (n === 1 ? " minute" : " minutes"));
    // إسطبلي (D-127): النص العربي بصيغة المعدود الصحيحة (كان «÷ 2 خيل»). وإسطبلي (D-134، البند 13): بحسب أيام الوجود كما يُحسب (D-115)، لا قسمة على العدد.
    assert.equal(translate("ar","AppText9",{value1:n}), "على " + ["0 خيل","خيل واحد","خيلين","","","5 خيول"][n] + " بحسب أيام الوجود");
    assert.equal(translate("en","freeCancellationHours",{hours:n}), "Free cancellation until " + n + (n === 1 ? " hour before" : " hours before"));
  }
  assert.equal(translate("en","stableadminuiText2",{value1:1}), " 1 record was retained because you edited it or other records depend on it.");
});

test("singular English templates preserve their interpolation parameters", () => {
  const params = (v:string) => [...v.matchAll(/\{\w+\}/g)].map(m => m[0]).sort();
  for (const key of Object.keys(en) as (keyof typeof en)[]) {
    assert.deepEqual(params(countForm(key,1,"en")), params(en[key]), key);
  }
});
