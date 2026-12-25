import test from "node:test";
import assert from "node:assert/strict";
import {ledgerChanges,ledgerMarker} from "../functions/src/ledger-refresh";
test("employee ledger refresh skips unchanged groups and reloads both on an old marker or sample reset",()=>{
  const a=ledgerMarker(["income/i","expenses/e"],"a")!;
  const b={...a,...ledgerMarker(["income/j"],"b")};
  assert.equal(ledgerChanges(undefined,b),"all");
  assert.equal(ledgerChanges(a,b),"income");
  assert.equal(ledgerChanges(b,b),null);
  const c={...b,...ledgerMarker(["expensePayments/r"],"c")};
  assert.equal(ledgerChanges(b,c),"costs");
  assert.equal(ledgerChanges(a,c),"all");
  assert.equal(ledgerChanges(c,{revision:123}),"all");
  assert.equal(ledgerMarker(["horses/h"],"x"),undefined);
});

test("consecutive income-only changes on an old stable do not reread expenses",()=>{
  const first=ledgerMarker(["income/a"],"first")!;
  const next={...first,...ledgerMarker(["income/b"],"next")};
  assert.equal(ledgerChanges(first,next),"income");
});

test("وثيقة شهر سابق تجدد المصروفات عند الموظف، ووثيقة الشهر الحالي لا (T-132 ب)",()=>{
  assert.equal(ledgerMarker(["financialPeriods/2026-11","activities/x"],"n","2026-12")?.costsRevision,"n");
  assert.equal(ledgerMarker(["financialPeriods/2026-12","activities/x"],"n","2026-12"),undefined);
});
