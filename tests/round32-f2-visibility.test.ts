// إسطبلي (الجولة ٣٢، B-12، الصف 161): «لا يُعرض زر أو أيقونة لا يستطيع العضو استعمالها (تُخفى، لا تُرفض)».
// شرطا إخفاء «حذف» الصنف و«إزالة العضو» في functions/src/visibility-guards.ts يطابقان رفض الخادم نفسه لكل حالة:
// الصنف بـapplyCommand الحقيقي (meal.delete)، والعضو بشرط manageMember في functions/src/index.ts منفّذًا على الحالة نفسها.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { canDeleteMealType, canRemoveMember } from "../functions/src/visibility-guards";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const app = readFileSync("src/App.tsx", "utf8");
const server = readFileSync("functions/src/index.ts", "utf8");

function stable(stock: number, fed: boolean): State {
  const s = emptyState();
  s.mealTypes = [{ id: "m1", name: "برسيم", unit: "kg", currentStock: stock, minThreshold: 0, pricePerUnit: 1 }];
  s.horses = [{ id: "h1", name: "نجمة", ownerId: "o1", ownerName: "فهد", status: "boarding",
    feeding: fed ? [{ mealTypeId: "m1", quantity: 2, from: "2026-01-01" }] : [] }];
  return s;
}
const serverAccepts = (s: State) => {
  try { applyCommand(s, admin, { action: "meal.delete", id: "m1", requestId: "delete_m1" }); return true; } catch { return false; }
};

test("B-12: «حذف» الصنف يظهر في الحالات التي يقبلها الخادم وحدها (المتوفر صفر ولا تغذية خيل)", () => {
  const cases: [number, boolean][] = [[0, false], [5, false], [0, true], [5, true], [-2, false], [0.5, false]];
  for (const [stock, fed] of cases) {
    const s = stable(stock, fed);
    assert.equal(canDeleteMealType(s, "m1"), serverAccepts(s), `المتوفر ${stock}، تغذية ${fed}`);
  }
  assert.equal(canDeleteMealType(stable(0, false), "m1"), true);
  assert.equal(canDeleteMealType(stable(0, true), "m1"), false);
  assert.equal(canDeleteMealType(stable(3, false), "m1"), false);
  assert.equal(canDeleteMealType(stable(0, false), "missing"), false);
});

/** شرط الخادم في manageMember (delete) منفّذًا كما هو: الاستعلام بـownerId ثم شرط ensure، على خيل الحالة. */
function serverAllowsRemoval(state: State, member: Row, id: string): boolean {
  const removal = server.slice(server.indexOf('if (action === "delete") {'));
  const key = removal.match(/\.where\("ownerId", "==", ([^)]+)\)/)![1];
  const condition = removal.match(/ensure\(\s*(member\.role === "viewer" \|\| !horses\.docs\.some\([^;]+?\)),\s*"لا يمكن إزالة عضو مرتبط بخيل نشط"/)![1];
  const ownerId = new Function("member", "id", `return ${key};`)(member, id);
  const horses = { docs: state.horses.filter((h) => h.ownerId === ownerId).map((h) => ({ data: () => h })) };
  return new Function("member", "horses", `return ${condition};`)(member, horses) as boolean;
}

test("B-12: «إزالة العضو» يُخفى لعضو له خيل نشطة (عدا وكيل المالك)، مطابقًا لشرط الخادم", () => {
  const s = emptyState();
  s.horses = [
    { id: "h1", ownerId: "o1", status: "boarding" },
    { id: "h2", ownerId: "o2", status: "archived" },
    { id: "h3", ownerId: "u3", status: "private" },
  ];
  const members: Row[] = [
    { id: "u1", role: "owner", ownerRecordId: "o1" },
    { id: "u2", role: "owner", ownerRecordId: "o2" },
    { id: "u3", role: "owner" },
    { id: "u4", role: "viewer", ownerRecordId: "o1" },
    { id: "u5", role: "employee" },
    { id: "u6", role: "visitor" },
  ];
  for (const member of members)
    assert.equal(canRemoveMember(s, member), serverAllowsRemoval(s, member, member.id), member.id);
  assert.deepEqual(members.map((m) => canRemoveMember(s, m)), [false, true, false, true, true, true]);
});

test("B-12: App.tsx يخفي الزرين بالشرطين المشتركين", () => {
  assert.match(app, /import \{ canDeleteMealType, canRemoveMember, [^}]*\} from "\.\.\/functions\/src\/visibility-guards";/);
  assert.match(app, /\{canDeleteMealType\(s, m\.id\) && <button\s+className="danger-text"/);
  assert.match(app, /\{canRemoveMember\(s, u\) && <button\s+className="danger-text"/);
});
