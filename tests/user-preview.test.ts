// مؤقت: تبديل المستخدم — يُحذف مع src/user-preview.tsx
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Actor } from "../functions/src/domain";
import { canPreview, previewState, previewOwners } from "../src/user-preview";

const admin: Actor = { uid: "admin", role: "admin", displayName: "المدير", dataReady: true };
function fixture() {
  const s = emptyState();
  s.users = [{ id: "admin", email: "a@example.test", role: "admin" }];
  s.owners = [{ id: "o1", displayName: "كايد" }, { id: "o2", displayName: "محمد" }];
  s.horses = [
    { id: "h1", name: "غيمة", ownerId: "o1", status: "boarding" },
    { id: "h2", name: "نجمة", ownerId: "o2", status: "boarding" },
  ];
  s.income = [{ id: "i1", horseId: "h1", ownerId: "o1", amount: 100 }, { id: "i2", horseId: "h2", ownerId: "o2", amount: 50 }];
  s.expenses = [{ id: "e1", name: "راتب" }];
  s.visitorAccounts = [{ id: "v1", visitorId: "v1", displayName: "سارة", charges: [], payments: [] }, { id: "v2", visitorId: "v2", displayName: "خالد" }];
  s.bookings = [{ id: "b1", who: "visitor", visitorId: "v1" }, { id: "b2", who: "visitor", visitorId: "v2" }, { id: "b3", who: "owner", ownerId: "o1", horseId: "h1" }];
  // إسطبلي (الجولة ٣٢، N-09): حجز الخيل يُعرض لمالك الخيل الحالي، فيحمل معرّف خيله (h1 لمالكه o1). كان بلا horseId.
  return s;
}

test("الحسابات الحقيقية تستخدم صفتها داخل الإسطبل", () => {
  // إسطبلي: مشرف المنصة يدخل بحسابه الحقيقي حتى إن كان مالك إسطبل.
  // إسطبلي (أمر أمجد ٥ ديسمبر: «تبديل المستخدم المؤقت يبقا فقط للقراءة ... لما ادخل انا كمدير منصة»): التبديل مُفعَّل لمشرف المنصة
  // وهو مدير في الإسطبل المفتوح (كان مطفأً منذ ٢٨ نوفمبر). يدخل بحسابه الحقيقي، والتبديل عرض فقط يختاره بنفسه.
  assert.equal(canPreview(admin, true), true);
  assert.equal(canPreview(admin), false, "إسطبلي: مدير إسطبل عادي (ليس مشرف المنصة) لا يرى التبديل");
  assert.equal(canPreview({ ...admin, role: "employee" }, true), false);
  assert.equal(canPreview({ ...admin, role: "owner" }, true), false);
  assert.equal(canPreview({ ...admin, disabled: true }, true), false);
});

test("owner view carries only that owner's data and owner permissions", () => {
  const { actor, state } = previewState(fixture(), admin, { kind: "owner", ownerId: "o1", name: "كايد" });
  assert.equal(actor.role, "owner");
  assert.notEqual(actor.uid, admin.uid);
  assert.deepEqual(state.horses.map((h) => h.id), ["h1"]);
  assert.deepEqual(state.income.map((i) => i.id), ["i1"]);
  assert.deepEqual(state.bookings.map((b) => b.id), ["b3"]);
  assert.equal(state.expenses.length, 0);
  assert.equal(state.owners.length, 0);
  assert.equal(state.visitorAccounts.length, 0);
  assert.equal(state.users.length, 0);
});

test("visitor view carries only that visitor's bookings and account", () => {
  const { actor, state } = previewState(fixture(), admin, { kind: "visitor", visitorId: "v1", name: "سارة" });
  assert.equal(actor.role, "visitor");
  assert.deepEqual(state.bookings.map((b) => b.id), ["b1"]);
  assert.deepEqual(state.visitorAccounts.map((v) => v.id), ["v1"]);
  assert.equal(state.horses.length, 0);
  assert.equal(state.income.length, 0);
});

test("owner list counts active horses", () => {
  assert.deepEqual(previewOwners(fixture()).map((o) => [o.name, o.horses]), [["كايد", 1], ["محمد", 1]]);
});
