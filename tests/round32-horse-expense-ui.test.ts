// إسطبلي (الجولة ٣٢، A-18، الصف 108): «مصروف على الخيل» يسأل «على من؟» ثم «من دفع قيمة الفاتورة للطبيب أو الجهة؟»
// (الإسطبل دفعها / لم تُدفع بعد / المالك دفعها مباشرة)، مع «تاريخ المصروف». و«المالك دفعها مباشرة» بلا مبلغ (تكلفة 0) وسطر «للمعلومية».
// وV-61: سؤال بخيار واحد لا يُعرض. وB-05 (الصف 64): «مصروفات على المالك» تضبط chargedTo فتختفي خيل «ملك الإسطبل».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Row } from "../functions/src/domain";
import { horseExpenseFields, horseExpenseValues, horseExpensePayload, singleChoice, expenseKindPatch, ownerPaidDirect } from "../src/app-rules";

const app = readFileSync("src/App.tsx", "utf8");
const ownerHorse = { id: "h1", name: "نجمة", status: "boarding", ownerId: "o1" };
const stableHorse = { id: "h2", name: "برق", status: "private" };
const field = (horse: Row, name: string) => horseExpenseFields(horse).find((f) => f.name === name)!;
const shown = (horse: Row, v: Record<string, unknown>) =>
  horseExpenseFields(horse).filter((f) => !f.hidden?.(v) && !singleChoice(f)).map((f) => f.name);

test("A-18: الحقول بالترتيب ونصوصها المعتمدة، والتاريخ افتراضيه اليوم", () => {
  // إسطبلي (G-10): «على أي مالك؟» قبل المبلغ، ويظهر فقط لمصروف بتاريخ قبل نقل الملكية (مخفي هنا).
  assert.deepEqual(horseExpenseFields(ownerHorse).map((f) => f.name), ["name", "incurredAt", "chargedTo", "paidBy", "billedOwner", "cost"]);
  assert.equal(field(ownerHorse, "incurredAt").label, "تاريخ المصروف");
  assert.equal(field(ownerHorse, "incurredAt").type, "date");
  assert.equal(horseExpenseValues("2026-12-04").incurredAt, "2026-12-04");
  assert.equal(field(ownerHorse, "chargedTo").label, "على من؟");
  assert.deepEqual(field(ownerHorse, "chargedTo").options, [["stable", "الإسطبل"], ["owner", "مصروفات على المالك"]]);
  assert.equal(field(ownerHorse, "paidBy").label, "من دفع قيمة الفاتورة للطبيب أو الجهة؟");
  assert.deepEqual(field(ownerHorse, "paidBy").options, [["stable", "الإسطبل دفعها"], ["unpaid", "لم تُدفع بعد"], ["owner_direct", "المالك دفعها مباشرة"]]);
  assert.doesNotMatch(JSON.stringify(horseExpenseFields(ownerHorse).map((f) => f.label)), /من يتحمله/);
});

test("A-18: تحت «على من؟» السطر المعتمد لكل خيار، وتحت «المالك دفعها مباشرة» سطر «للمعلومية» ويختفي المبلغ", () => {
  const chargedTo = field(ownerHorse, "chargedTo"), paidBy = field(ownerHorse, "paidBy");
  assert.equal(chargedTo.hintFor!({ chargedTo: "owner", paidBy: "unpaid" }), "يدفعها المالك للإسطبل مع حسابه");
  assert.equal(chargedTo.hintFor!({ chargedTo: "stable", paidBy: "stable" }), "يتحملها الإسطبل ولا تظهر للمالك");
  assert.equal(paidBy.hintFor!({ paidBy: "owner_direct" }), "للمعلومية في سجل الخيل، بلا مبلغ على أحد");
  assert.equal(paidBy.hintFor!({ paidBy: "stable" }), "");
  assert.deepEqual(shown(ownerHorse, { paidBy: "unpaid" }), ["name", "incurredAt", "chargedTo", "paidBy", "cost"]);
  assert.deepEqual(shown(ownerHorse, { paidBy: "owner_direct" }), ["name", "incurredAt", "chargedTo", "paidBy"]);
  // مع «المالك دفعها مباشرة» لا سطر «يدفعها المالك…» يناقض «بلا مبلغ على أحد».
  assert.equal(chargedTo.hintFor!({ chargedTo: "owner", paidBy: "owner_direct" }), "");
});

test("V-61: خيل «ملك الإسطبل»: «على من؟» بخيار واحد لا يُعرض، و«من دفع؟» بلا «المالك دفعها مباشرة»", () => {
  assert.equal(singleChoice(field(stableHorse, "chargedTo")), true);
  assert.deepEqual(shown(stableHorse, { paidBy: "unpaid" }), ["name", "incurredAt", "paidBy", "cost"]);
  assert.deepEqual(field(stableHorse, "paidBy").options!.map(([id]) => id), ["stable", "unpaid"]);
  // الخيار الفارغ («اختر…») ليس جوابًا: الحقل يبقى ظاهرًا ليُطلب.
  assert.equal(singleChoice({ options: [["", "اختر الصنف"]] }), false);
  assert.equal(singleChoice({ options: [["a", "أ"], ["b", "ب"]] }), false);
  assert.equal(singleChoice({ options: [["a", "أ"]], readOnly: true }), false);
});

test("A-18: الطلب بعقد الخادم للخيارات الثلاثة، و«المالك دفعها مباشرة» تكلفته 0", () => {
  const base = { name: "زيارة بيطرية", incurredAt: "2026-12-03", cost: "250" };
  const common = { name: "زيارة بيطرية", frequency: "once", allocationScope: "selected", horseIds: ["h1"], expenseKind: "operating", incurredAt: "2026-12-03" };
  assert.deepEqual(horseExpensePayload("h1", { ...base, chargedTo: "owner", paidBy: "stable" }), { ...common, cost: 250, chargedTo: "owner", paidBy: "stable" });
  assert.deepEqual(horseExpensePayload("h1", { ...base, chargedTo: "stable", paidBy: "unpaid" }), { ...common, cost: 250, chargedTo: "stable", paidBy: "unpaid" });
  assert.deepEqual(horseExpensePayload("h1", { ...base, chargedTo: "owner", paidBy: "owner_direct" }), { ...common, cost: 0, chargedTo: "stable", paidBy: "owner_direct" });
  assert.equal(horseExpensePayload("h1", { ...base, paidBy: "x" }).paidBy, "unpaid");
});

test("A-18: App.tsx يبني النموذج من الحقول المشتركة ويرسل الطلب نفسه، ويعرض «المالك دفعها مباشرة» بدل «0.00 ر.س»", () => {
  // إسطبلي (الجولة ٣٣): «من دفع قيمة الفاتورة…؟» أزرار اختيار (choice) بالحقول المشتركة نفسها.
  assert.match(app, /fields: horseExpenseFields\(h, previousOwnerOf\(h\), \(\) => String\(liveHorse\(h\)\.ownerName \|\| ""\)\)\.map\(\(f\) => f\.name === "paidBy" \? \{ \.\.\.f, choice: true \} : f\),\s*values: horseExpenseValues\(today\(\)\),/);
  assert.match(app, /execute\(\{ action: "expense\.save", data: \{ \.\.\.horseExpensePayload\(h\.id, d, previousOwnerOf\(h\)\), ownership: owner\.of\(\[h\.id\]\) \} \}\)/);
  assert.match(app, /&& !f\.hidden\?\.\(v\) && !\(singleChoice\(f\) && !locks\[f\.name\]\)\)/);
  assert.match(app, /\{direct \? <b className="expense-month-cost">\{message\("ownerPaidDirectly"\)\}<\/b>/);
  assert.match(app, /ownerPaidDirect\(e\) \? businessDay\(e\.incurredAt \|\| e\.createdAt\)\.slice\(0,7\) === month/);
  assert.equal(ownerPaidDirect({ id: "e1", paidBy: "owner_direct" }), true);
  assert.equal(ownerPaidDirect({ id: "e2", paidBy: "stable" }), false);
  assert.doesNotMatch(app, /message\("whoPays"\)/);
});

test("B-05: اختيار «مصروفات على المالك» يضبط chargedTo ويُسقط خيل «ملك الإسطبل»، وغيره على الإسطبل", () => {
  const horses = [{ id: "a", status: "boarding" }, { id: "b", status: "private" }, { id: "c", status: "archived", previousStatus: "private" }];
  assert.deepEqual(expenseKindPatch("owner_charge", ["a", "b", "c"], horses as Row[]), { chargedTo: "owner", frequency: "once", allocationScope: "selected", horseIds: ["a"] });
  assert.deepEqual(expenseKindPatch("operating", ["a", "b"], horses), { chargedTo: "stable" });
  assert.deepEqual(expenseKindPatch("salary", undefined, horses), { chargedTo: "stable" });
  // قائمة الخيل في النموذج تخفي «ملك الإسطبل» ما دام chargedTo على المالك، وupdate يضبطه مع النوع.
  assert.match(app, /\.\.\.\(name === "expenseKind" \? expenseKindPatch\(String\(value\), p\.horseIds, state\.horses, p\) : \{\}\),/);
  assert.match(app, /\(v\.chargedTo !== "owner" \|\| h\.status !== "private"\)/);
});
