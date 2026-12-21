// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
import test from "node:test";
import assert from "node:assert/strict";
import { canManageMembership } from "../functions/src/access";
import { applyCommand, emptyState, visibleState, type Actor } from "../functions/src/domain";
import { guidesForRole } from "../src/help-content";
const employee: Actor = { uid:"staff", role:"employee", displayName:"موظف" };
test("only the founder grants or changes a manager membership", () => {
  for (const role of ["owner","viewer","employee"]) assert.ok(canManageMembership({role:"admin"}, undefined, role));
  for (const primary of [true,false]) {
    for (const roles of [["admin","owner"],["employee","admin"],["admin",undefined]]) {
      assert.equal(canManageMembership({role:"admin",primary},roles[0],roles[1]),primary);
    }
  }
});
test("operations view denies payroll including legacy names and keeps collection records", () => {
  const s=emptyState();
  s.expenses=[{id:"legacy",name:"راتب العامل"},{id:"vet",name:"عيادة"}];
  s.expensePayments=[{id:"paid",expenseId:"legacy"},{id:"paid2",expenseId:"vet"}];
  s.income=[{id:"receipt",ownerId:"owner"}];
  s.financialPeriods=s.financialReports=[{id:"month",net:99}];
  const v=visibleState(s,employee);
  assert.deepEqual(v.expenses,[s.expenses[1]]); assert.deepEqual(v.expensePayments,[s.expensePayments[1]]);
  assert.deepEqual(v.income,s.income); assert.deepEqual(v.financialPeriods,[]); assert.deepEqual(v.financialReports,[]);
  assert.doesNotMatch(JSON.stringify(guidesForRole("employee")),/راتب|رواتب/);
  for(const action of ["expense.save","expense.pay","finance.snapshot"]) assert.throws(()=>applyCommand(s,employee,{action,id:"legacy",requestId:"test-private",data:{period:"2026-11"}}),/الرواتب|لمالك الإسطبل/);
});

test("private source leaves only collectible horse shares",()=>{
  const s=emptyState();
  s.expenses=[{id:"fee",name:"راتب",cost:9000,frequency:"once",incurredAt:"2026-11-01",allocations:{h:25}}];
  const projected=visibleState(s,employee).expenses;
  assert.deepEqual(projected,[{id:"fee",name:"مبلغ محمّل على حساب الخيل",accountChargeOnly:true,frequency:"once",incurredAt:"2026-11-01",allocations:{h:25},collectedHorseIds:[]}]);
});
