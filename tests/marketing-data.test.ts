import test from "node:test";
import assert from "node:assert/strict";
import { marketingJournal } from "../scripts/marketing-journal";
import { localTrial } from "./sim/finance-reconcile";

test("إسطبلي: تطابق ثلاثة أشهر من بيانات العرض مع دفتر مستقل لكل مبلغ ولكل صنف علف", () => {
  const first="2026-09", owner="audit-owner";
  const entries=marketingJournal(first,owner,true);
  const {s,audit}=localTrial(first,entries,"2026-11-30","الريان",owner);
  assert.deepEqual([...audit.failures.values()].slice(0,12),[]);
  assert.deepEqual(s.financialReports.map(x=>x.month),["2026-09","2026-10","2026-11"]);
  // إسطبلي: إجمالي إيراد الإيواء والزيارة البيطرية وخدمات الخيل ٨٦٥٠ كل شهر، وتختلف عنه المشتريات.
  assert.deepEqual(s.financialReports.map(r=>r.summary.fundingBalance),[170,2865,2865]);
  assert.deepEqual(s.financialReports.map(r=>r.summary.services),[900,900,900]);
  for (const [id,price] of [["alfalfa",25],["barley",60],["pellets",95]] as const) {
    const feed=s.mealTypes.find(f=>f.id==="seed-feed-"+id)!;
    assert.equal(feed.pricePerUnit,price);
    assert.ok(feed.autoFeedingFrom);
    assert.ok(s.horses.every(h=>h.feeding.some((f:{mealTypeId:string})=>f.mealTypeId===feed.id)));
  }
  assert.deepEqual([9,10,11].map(m=>s.bookings.filter(b=>Number(b.date.slice(5,7))===m).length),[6,8,10]);
  assert.equal(s.bookings.filter(b=>b.status==="cancelled").length,1);
  assert.equal(s.bookings.filter(b=>b.status==="no_show").length,1);
  // إسطبلي: لكل خيل صورة مضمّنة، دون طلب صورة من موقع خارجي.
  assert.ok(s.horses.every(h=>h.photoURL.startsWith("data:image/jpeg;base64,")));
  // إسطبلي: نجمة مسجلة بخدمة الإيواء والتشبيه، وتُحفظ صفتها عند الاستعادة.
  assert.equal(s.horses.find(h=>h.id==="seed-horse-najmah")?.status,"boarding_breeding");
  assert.equal(s.horses.filter(h=>h.status==="private").length,1);
});

test("إسطبلي (الجولة ٣٢، ق-68): لا «تدريب» في بيانات العرض التسويقية، وخدمة الميدان «ركوب الخيل في الميدان»", () => {
  // الصف 68 (27 نوفمبر): «تدريب» تُحذف من الأمثلة في كل مكان؛ الأمثلة: تمشية آلية، مسبح، بيطار، ركوب الخيل.
  const entries = marketingJournal("2026-09", "audit-owner", true);
  const text = JSON.stringify(entries);
  assert.doesNotMatch(text, /تدريب|\bTraining\b|Ground training/u);
  assert.match(text, /ركوب الخيل في الميدان/);
  // أسماء الخدمات كما تُحفظ (أوامر service.save في الدفتر)، دون إعادة تشغيل الأشهر الثلاثة (يغطيها الاختبار الأول).
  const names: string[] = JSON.stringify(entries).match(/"name":"[^"]*"/g) || [];
  assert.ok(names.includes('"name":"ركوب الخيل في الميدان"'), names.join("، "));
});
