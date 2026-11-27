import {test} from "node:test";
import assert from "node:assert/strict";
import {emptyState, type Row} from "../functions/src/domain";
import {horseAccount, type AccountItem} from "../functions/src/accounts";
import {collectionStatements, ownerTotals, splitStatement} from "../src/owner-statement";

test("يفصل أمس واليوم وغدًا بعد تسوية السندات", () => {
  const items: AccountItem[] = [100,200,300].map((remaining,i) => ({id:String(i), dueDate:"2026-11-" + (10+i),
    name:"بيطري",kind:"expense", amount:remaining+50, paid:50, remaining}));
  const r = splitStatement(items, {id:"h"}, "2026-11-11");
  assert.deepEqual([r.due,r.late,r.dueToday,r.later],[300,100,200,300]);
  assert.equal(r.components[0].amount,300);
});
test("تفسر المكونات والخيل المستحق بالهللة وتشمل الخارجة والحجز المقيد فقط", () => {
  const state=emptyState(), day="2026-11-27";
  const h: Row={id:"h1",status:"boarding",entryDate:"2026-11-01",dueDate:"2026-11-01",paymentTiming:"start",boardingFee:100.55,
    serviceCharges:[1,2,3].map(i=>({id:"booking_session_"+i,serviceId:"pool",name:"مسبح",date:"2026-11-01",quantity:1,amount:33.33})),
    services:[{serviceId:"training",name:"تدريب",billing:"monthly",history:[{month:"2026-11",price:12.34}]}]};
  h.serviceCharges.push({id:"حسب_الاستخدام",serviceId:"walk",name:"تمشية",amount:4.48,quantity:2,unit:"day",date:"2026-11-01"});
  h.serviceCharges.push({id:"booking_no_show_b",serviceId:"pool",name:"رسوم عدم حضور: مسبح",amount:16.67,date:"2026-11-01"});
  state.horses=[h,{...h,id:"h2",services:[],serviceCharges:[],boardingFee:200},
    {...h,id:"left",status:"archived",previousStatus:"boarding",exitDate:"2026-11-12",services:[],serviceCharges:[],boardingFee:10},
    {...h,id:"p",status:"private"}];
  state.income=[{id:"r",horseId:"h1",status:"collected",accountVersion:1,collectedAt:day,amount:20.22,allocations:[]}];
  state.expenses=[{id:"vet",name:"بيطري",frequency:"once",incurredAt:"2026-11-01",allocations:{h1:14.51}}];
  const rows=collectionStatements(state,day), summary=ownerTotals(rows);
  assert.deepEqual(rows.map(r=>r.horse.id),["h1","h2","left"]);
  assert.deepEqual(rows[0].components.find(x=>x.name==="مسبح"),{name:"مسبح",count:3,unit:"مرات",amount:99.99});
  assert.deepEqual(rows[0].components.find(x=>x.name==="تمشية"),{name:"تمشية",count:2,unit:"أيام",amount:4.48});
  assert.equal(rows[0].components.find(x=>x.name.includes("عدم حضور"))?.count,0);
  assert.equal(rows[0].components.find(x=>x.name==="تدريب")?.amount,12.34);
  for(const row of rows){
    assert.equal(row.components.reduce((n,c)=>n+Math.round(c.amount*100),0),Math.round(row.due*100));
    assert.equal(row.due,horseAccount(state,row.horse,day).outstanding);
  }
  assert.equal(summary.due,438.32);
  assert.deepEqual(summary.next,{date:"2026-12-01",amount:312.89});
  state.income[0].amount=500;
  const prepaid=collectionStatements(state,day);
  assert.equal(prepaid[0].due,0);
  assert.equal(ownerTotals(prepaid).due,210);
  assert.ok(prepaid[0].next!.date>"2026-12-01");
});
