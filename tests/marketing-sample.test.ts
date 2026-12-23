import test from "node:test";
import assert from "node:assert/strict";
import { applyCommand,collections,emptyState,type Actor,type State } from "../functions/src/domain";
import { fillState,sampleNameGroup } from "../functions/src/sample-journal";
import { financialSummary,monthMovement,monthEnd } from "../functions/src/finance";
import { incomeStatement,ownerReceivablesToDate } from "../functions/src/home-summary";
import { inventoryNeeds } from "../functions/src/inventory-needs";
import { monthlyOverview } from "../functions/src/monthly-overview";
import { inventoryRunway } from "../functions/src/inventory-runway";
import { operationalFollowUp } from "../functions/src/follow-up";
import { horseAccount } from "../functions/src/accounts";
import { reportData } from "../src/report-data";
import { horseCost } from "../functions/src/estimates";
const now="2026-11-30T09:00:00Z", day=now.slice(0,10);
const admin:Actor={uid:"boss",role:"admin",displayName:"Boss"};
const cents=(value:number)=>Math.round(value*100);

function verify(s:State,lang:"ar"|"en") {
  const periods=s.financialPeriods.map(p=>p.id);
  assert.deepEqual(periods,["2026-09","2026-10","2026-11"]);
  // إسطبلي: النشارة مستلزم، واكتمل قيد التغذية حتى أمس في الشهر الجاري وحتى نهاية الشهرين السابقين.
  assert.deepEqual(operationalFollowUp(s,day).observations, []);
  for(const month of periods) {
    const asOf = month === periods[2] ? day : monthEnd(month);
    assert.deepEqual(operationalFollowUp(s,asOf).observations.filter(o=>o.code==="horse_cost_incomplete"), []);
    for(const h of s.horses) assert.deepEqual(horseCost(s,h,month,asOf).missingFeed, []);
  }
  assert.ok(s.bookings.every(b=>new Date(b.date+"T12:00Z").getUTCDay()!==5));
  assert.ok(s.services.filter(svc=>svc.kind==="booking").every(svc=>JSON.stringify(svc.days)===JSON.stringify([0,1,2,3,4,6])));
  const inventory=inventoryNeeds(s,day);
  const movements=s.inventoryTransactions.filter(t=>t.movementKind==="feeding");
  assert.equal(movements.length,90*3);
  for(const meal of s.mealTypes.filter(m=>m.itemKind==="feed")){
    const recorded=movements.filter(t=>t.mealTypeId===meal.id);
    assert.equal(meal.autoFeedingFrom,"2026-09-01");
    assert.equal(new Set(recorded.map(r=>r.feedingDate)).size,90);
    assert.ok(recorded.every(r=>r.breakdown.length===6));
  }
  assert.equal(inventory.incomplete,false);assert.equal(inventory.missingPrices,false);
  assert.ok(s.mealTypes.every(m=>m.pricePerUnit>0));
  const runway=inventoryRunway(s,day);
  assert.deepEqual(s.mealTypes.filter(item=>item.currentStock<=item.minThreshold || runway.items.some(r=>r.id===item.id && r.needsProvidingDate && r.needsProvidingDate<=day)).map(x=>x.id),["sample-1-feed-bedding"]);
  assert.deepEqual(periods.map(m=>s.bookings.filter(b=>b.date.startsWith(m)).length),[6,8,10]);
  for(const status of ["cancelled","no_show"]) assert.equal(s.bookings.filter(b=>b.status===status).length,1);
  assert.equal(s.bookings.filter(b=>b.date>day && b.status==="confirmed").length,3);
  assert.ok(s.bookings.every(b=>b.who==="visitor"));
  const scheduled=s.horses.flatMap(h=>h.serviceCharges||[]).filter(c=>c.source==="scheduled");
  assert.equal(scheduled.filter(c=>c.pending).length,1);assert.ok(scheduled.some(c=>!c.pending));
  const home=ownerReceivablesToDate(s,day);
  assert.deepEqual([home.priorArrears,home.outstanding,home.credit],[3300,4500,200]);
  assert.deepEqual(s.horses.filter(h=>h.status!=="private").map(h=>horseAccount(s,h,day).credit),[0,0,0,0,200]);
  assert.deepEqual(s.horses.filter(h=>h.status!=="private").map(h=>horseAccount(s,h,day).outstanding),[1500,1800,1200,0,0]);
  const nets=[];
  for(const m of periods){
    const f=financialSummary(s,m), movement=monthMovement(s,m);
    // إسطبلي: اكتملت بيانات تكلفة الخيل الستة في كل شهر.
    assert.equal(f.incompleteCount,0);assert.equal(f.consumption.incomplete,false);
    const report=reportData(s,m,undefined,lang);
    const saved=applyCommand(s,admin,{action:"finance.snapshot",requestId:"snapshot-"+m,data:{month:m}},now).financialReports.find(r=>r.id===m)!;
    assert.deepEqual(reportData(s,m,saved,lang).lines,report.lines);
    const statement=incomeStatement(s,m,m);
    assert.equal(cents(statement.net),cents(movement.net!));
    assert.equal(cents(monthMovement(s,m,monthlyOverview(s,m,day)).net!),cents(statement.net));
    assert.equal(cents(Object.fromEntries(report.lines)[lang==="ar"?"صافي الشهر":"Monthly net"]!),cents(statement.net));
    const end=monthEnd(m);
    // Use the closing ledger for that month, so later payments cannot settle an earlier statement retrospectively.
    const period=s.financialPeriods.find(p=>p.id===m)!;
    const ledger=period.closed?{...s,...period.basis}:s;
    for(const h of ledger.horses.filter((r:{status:string})=>r.status!=="private")){
      assert.equal(cents(horseAccount(ledger,h,end).outstanding),cents(f.horses.find(row=>row.id===h.id)!.outstanding));
    }
    nets.push(cents(statement.net));
  }
  // إسطبلي (D-110، 21 ديسمبر): إيراد الزوار بشهر الموعد، والزوار في العينة ما سجّلوا دفعات (فالنقد القديم كان صفر).
  // الفرق عن الأرقام القبلية (285100، -39530، 292930) = جلسات ركوب 150 حضرت: سبتمبر 6 × 150 = 900، أكتوبر 8 × 150 = 1,200،
  // ونوفمبر 8 حضرت × 150 + رسوم عدم حضور 50% = 75 (وواحد انلغى مجاناً) = 1,275.
  assert.deepEqual(nets,[285100+90000,-39530+120000,292930+127500]);
  return nets;
}
test("marketing names vary deterministically and the three monthly ledgers agree to the halala in both languages",t=>{
  t.mock.timers.enable({apis:["Date"],now:new Date(now)});
  const groups=new Set<string>();
  for(const [group,name] of ["إسطبل الريان","مربط الصافنات","إسطبل النخبة"].entries()){
    assert.equal(sampleNameGroup("stable-a",name),group);
    assert.equal(sampleNameGroup("stable-a","اسم جديد",group),group);
  }
  for(const sid of ["stable-a","stable-b","stable-c"]) {
    for(const lang of ["ar","en"] as const){
      const s=fillState(emptyState(),admin,1,now,sid,lang);

      const labels=[...s.owners.map(o=>o.displayName),...s.horses.map(h=>h.name),...s.services.map(v=>v.name),...s.expenses.map(e=>e.name),...s.mealTypes.flatMap(m=>[m.name,m.unit,m.feedingUnit])];
      for(const label of labels) assert.doesNotMatch(label,lang==="en"?/\p{Script=Arabic}/u:/علف|عامل|يُسترد|تجريبي/);
      assert.ok(s.horses.every(h=>h.photoURL.startsWith("data:image/jpeg;base64,")));
      if(lang==="en") {
        assert.deepEqual(s.mealTypes.map(m=>m.unit),["bale","bag","bag","bag"]);
        JSON.stringify(s,(key,value)=>{
          if(/(?:name|unit)$/i.test(key) && typeof value==="string") assert.doesNotMatch(value,/\p{Script=Arabic}/u,key);
          return value;
        });
      }
      if(lang==="ar") groups.add(s.horses.map(h=>h.name).join("/"));
      verify(s,lang);
    }
  }
  assert.equal(groups.size,3);
});
test("Riyadh year boundary and longest quarter have three periods and genuine recording gaps remain visible",t=>{
  for(const date of ["2026-01-01T00:00:00Z","2026-08-31T12:00:00Z","2026-05-01T00:00:00Z"]){
    const s=fillState(emptyState(),admin,1,date);

    assert.equal(s.financialPeriods.length,3);
    assert.ok(s.activities.every(r=>new Date(r.createdAt).getTime()<=Date.parse(date)));
  }
  t.mock.timers.enable({apis:["Date"],now:new Date(now)});
  const s=fillState(emptyState(),admin,1,now);
  s.mealTypes[0].autoFeedingThrough="2026-11-27";
  assert.ok(horseCost(s,s.horses[0],"2026-11").missingFeed.some(note=>note.includes("لا تغطي")));
});

