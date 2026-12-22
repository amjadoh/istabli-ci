import { readFileSync } from "node:fs";
import { lastDay, shiftMonth, type Entry } from "../tests/sim/finance-events";

// إسطبلي: سجل العرض مستقل عن يوميات اختبار التقريب والتصحيحات.
export function marketingJournal(first: string, owner: string, rayyan: boolean): Entry[] {
  const events: Entry[] = [];
  const add = (day:string, action:string, requestId:string, data:Entry["data"], id?:string, time="12:00:00") =>
    events.push({day,at:new Date(day+"T"+time+"+03:00").toISOString(),action,requestId,data,id});
  const day = first+"-01";
  const khalid = "seed-owner-khalid", sara = "seed-owner-sara", stable = "seed-owner-stable";
  for (const [id,name] of [[khalid,"خالد الشمري"],[sara,"سارة القحطاني"],[stable,"خيل الإسطبل"]])
    add(day,"owner.save",id,{displayName:name});
  const feeds = [
    {key:"alfalfa",name:"برسيم",unit:"بالة",amount:80,price:25,ration:.25},
    {key:"barley",name:"شعير",unit:"كيس 40 كجم",amount:20,price:60,ration:2},
    {key:"pellets",name:"مركزات",unit:"كيس 25 كجم",amount:10,price:95,ration:1},
    {key:"bedding",name:"نشارة فرشة",unit:"كيس",amount:40,price:22,ration:0},
  ];
  for (const f of feeds) {
    const id = "seed-feed-"+f.key;
    add(day,"meal.save",id,{name:f.name,unit:f.unit,itemKind:f.ration?"feed":"supply",minThreshold:f.key==="barley"?15:5,currentStock:0});
    add(day,"stock.purchase","purchase-"+f.key,{amount:f.amount,total:f.amount*f.price,method:"bank",paidAt:day},id);
    if (f.ration) add(day,"stock.reconcile","activate-"+f.key,{actualQuantity:f.amount,activate:true,reason:"مطابقة الرصيد الافتتاحي"},id);
  }
  const horseKeys=["rayah","najmah","fares","ghaith","wadha","muzna"];
  const names=rayyan?["ريح الشمال","نجمة الصحراء","فارس","غيث","وضحى","مزنة"]:["سحاب","مزن","جواد","نسيم","برق","وسام"];
  const ownerIds=[owner,owner,khalid,khalid,sara,stable];
  const photo = (file:string) => "data:image/jpeg;base64," + readFileSync(new URL("../public/brand/tiles/"+file+".jpg",import.meta.url)).toString("base64");
  const images = [photo("horse"),photo("rider")];
  const descriptions = ["حصان عربي أدهم، ٩ سنوات","فرس عربية رمادية، ٥ سنوات","حصان عربي رمادي، ٨ سنوات","حصان عربي أشقر، ٦ سنوات","فرس عربية بيضاء، ٧ سنوات","فرس كستنائية، ٤ سنوات"];
  for (const [i,key] of horseKeys.entries())
    add(day,"horse.save","seed-horse-"+key,{name:names[i],notes:descriptions[i],photoURL:images[i%images.length],ownerId:ownerIds[i],status:i===5?"private":key==="najmah"?"boarding_breeding":"boarding",entryDate:day,dueDate:day,
      boardingFee:i===5?0:1500,billingPolicy:"full_month",paymentTiming:"end",feeding:feeds.filter(f=>f.ration).map(f=>({mealTypeId:"seed-feed-"+f.key,quantity:f.ration}))});
  add(day,"service.save","boarding-price",{price:1500},"boarding");
  for (const [key,name,price,billing] of [
    ["walker","التمشية الآلية",50,"per_use"],["pool","المسبح",80,"per_use"],["shoe","الحذوة",150,"per_use"],
    ["training","تشبيه الخيل",400,"monthly"],["exercise","رياضة يومية",300,"monthly"],["grooming","حلاقة وتنظيف",100,"per_use"],
  ] as const) add(day,"service.save","seed-svc-"+key,{kind:"horse",name,billing,unit:"session",price});
  for (const [horse,key,price] of [["ghaith","exercise",300],["najmah","training",400],["wadha","grooming",100]] as const)
    add(day,"horse.services.save","assign-"+horse,{services:[{serviceId:"seed-svc-"+key,price}]},"seed-horse-"+horse);
  add(day,"service.save","seed-svc-riding",{kind:"booking",name:"ركوب الخيل",description:"جلسة ركوب مع مدرب للمبتدئين",
    duration:60,breakMinutes:15,days:[0,1,2,3,4,5,6],from:"16:00",to:"21:00",capacity:3,visitorPrice:150,ownerFree:false,ownerPrice:100,
    policy:{freeHours:12,noShow:"percent",percent:50}});
  for (const [key,name,visitorPrice,ownerPrice,from,to,capacity] of [
    ["training","ركوب الخيل في الميدان",80,50,"14:00","18:00",2],["photo","جلسة تصوير مع الخيل",200,200,"16:00","18:00",1],
  ] as const) add(day,"service.save","seed-book-"+key,{kind:"booking",name,visitorPrice,ownerPrice,ownerFree:false,duration:30,breakMinutes:15,
    from,to,capacity,days:[0,1,2,3,4,5,6],policy:{freeHours:12,noShow:"percent",percent:50}});
  for (const [key,name,cost] of [["salary","راتب العامل",2500],["power","الكهرباء والماء",400]] as const)
    add(day,"expense.save","seed-expense-"+key,{name,cost,frequency:"monthly",startMonth:first,expenseCategory:key==="salary"?"salary":"other"});
  for (let j=0;j<3;j++) {
    const month=shiftMonth(first,j), d=(n:number)=>month+"-"+String(n).padStart(2,"0");
    if(j) add(d(1),"finance.rollover","open-"+j,{},undefined,"00:00:00");
    if (j) for (const f of feeds.filter(f=>f.ration)) {
      const amount = f.key==="alfalfa"?40:f.key==="barley"?8:9;
      add(d(1),"stock.purchase","purchase-"+f.key+"-"+j,{amount,total:amount*f.price,method:"bank",paidAt:d(1)},"seed-feed-"+f.key);
    }
    add(d(2),"expense.save","visit-vet-"+j,{name:"زيارة بيطرية",frequency:"once",chargedTo:"owner",horseIds:["seed-horse-rayah"],cost:250,incurredAt:d(2)});
    add(d(3),"expense.save","maintenance-"+j,{name:"صيانة الحظائر",frequency:"once",chargedTo:"stable",cost:300,incurredAt:d(3)});
    for (const n of [2,4]) add(d(n),"service.record","groom-"+j+"-"+n,{serviceId:"seed-svc-grooming",horseId:"seed-horse-wadha",quantity:1,date:d(n),expectedUnitPrice:100});
    for (const [i,key] of horseKeys.slice(0,5).entries()) {
      if (j===1 && ownerIds[i]===khalid) continue;
      const amount=j===2 && ownerIds[i]===owner ? 700 : 1500+[250,400,0,300,200][i];
      add(d(5),"income.pay","payment-"+key+"-"+j,{paidAt:d(5),method:"bank",amount,paymentType:"partial",periods:[]},"seed-horse-"+key);
    }
    add(d(18),"expense.pay","salary-paid-"+j,{amount:2500,period:month,paidAt:d(18),expectedRemaining:2500},"seed-expense-salary");
    for (let k=0;k<6+2*j;k++) {
      const date=d(k+4), id="visit-"+j+"-"+k;
      add(date,"booking.create",id,{who:"visitor",visitorName:"زائر العرض",visitorPhone:"0500000"+String(j*10+k).padStart(3,"0"),
        serviceId:"seed-book-training",date,time:"16:15",expectedPrice:80,acceptPolicy:true},undefined,"11:00:00");
      if (j===2 && k===0) add(date,"booking.cancel",id+"-cancel",{expectedFee:0},id,"15:00:00");
      else add(date,"booking.attendance",id+"-attend",{attended:!(j===2 && k===1)},id,"16:16:00");
    }
    for (const n of [5,10,15,20,25,28]) add(d(n),"finance.rollover","sync-"+j+"-"+n,{});
    add(lastDay(month),"finance.snapshot","audit-snapshot-"+j,{month},undefined,"23:59:59");
  }
  return events.sort((a,b)=>a.at.localeCompare(b.at));
}
