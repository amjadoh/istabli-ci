import test from "node:test";
import assert from "node:assert/strict";
import {applyCommand,emptyState,visibleState} from "../functions/src/domain";
import {horseAccount} from "../functions/src/accounts";
test("إسطبلي: المالك يرى حصته من المصروف عند الحفظ والتعديل والحذف قبل أول سند",()=>{
  let s=emptyState();
  s.horses.push({id:"horse",ownerId:"owner",name:"خيل",status:"boarding",dueDate:"2026-02-01",entryDate:"2026-02-01",boardingFee:100});
  const data={name:"فحص",chargedTo:"owner",frequency:"once",horseIds:["horse"],cost:33.33};
  for(const [action,id,cost,want] of [["expense.save","",33.33,133.33],["expense.save","expense1",20,120],["expense.delete","expense1",0,100]] as const){
    s=applyCommand(s,{uid:"manager",displayName:"مدير",role:"admin"},{action,id,requestId:id?"change"+cost:"expense1",data:{...data,cost}},"2026-02-08T12:00:00Z");
    const owner=visibleState(s,{uid:"owner",displayName:"مالك",role:"owner"});
    assert.equal(owner.expenses.length,0);
    assert.equal(horseAccount(owner,owner.horses[0],"2026-02-08").outstanding,want);
  }
});
