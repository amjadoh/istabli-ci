import { readFileSync } from "node:fs";
import { join } from "node:path";
import { applyCommand, collections, type State, type Actor } from "./domain";
import { businessDay } from "./dates";
import { accountRevision, horseAccount } from "./accounts";
import { bookingPolicy, addDays, weekday } from "./services";
import { consumeScheduledFeeding } from "./feeding-stock";

const groups = [
  [["خالد الشمري","فهد العتيبي","سارة القحطاني","فارس","غيث","نجمة الصحراء","ريح الشمال","وضحى","مزنة"],
   ["Khalid Al-Shammari","Fahad Al-Otaibi","Sara Al-Qahtani","Faris","Ghaith","Desert Star","North Wind","Wadha","Muzna"]],
  [["نواف السهلي","زياد المري","هند السلمي","سحاب","وسام","لؤلؤة","نسيم","ديمة","غيمة"],
   ["Nawaf Al-Sahli","Ziyad Al-Marri","Hind Al-Sulami","Sahab","Wisam","Lulua","Naseem","Deema","Ghaima"]],
  [["مازن الحازمي","مشعل الزهراني","ريم الحربي","صهيل","شهاب","نجود","برق","مها","رغد"],
   ["Mazen Al-Hazmi","Mishal Al-Zahrani","Reem Al-Harbi","Saheel","Shihab","Nujood","Barq","Maha","Raghad"]]
];
const keys = ["fares","ghaith","najmah","rayah","wadha","muzna"];
const week = [0,1,2,3,4,6];
const workingDay = (date:string) => weekday(date)===5 ? addDays(date,1) : date;

// The three approved display stables reserve different sets. The callable keeps this first
// choice in the generation marker keyed by sid, including after a clear or a rename.
export function sampleNameGroup(sid:string, stableName:string, saved?:unknown):number {
  if(typeof saved==="number" && Number.isInteger(saved) && saved>=0 && saved<groups.length) return saved;
  const displayNames=[["إسطبل الريان","Al Rayyan Stable"],["مربط الصافنات","Al Safinat Stud"],["إسطبل النخبة","Al Nukhba Stable"]];
  const reserved=displayNames.findIndex(names=>names.includes(stableName.trim()));
  if(reserved>=0) return reserved;
  return [...sid].reduce((hash,c)=>(31*hash+c.charCodeAt(0))>>>0,0)%groups.length;
}
export function fillState(input: State, actor: Actor, gen: number, now = new Date().toISOString(), sid = "", language = "ar", savedGroup?:unknown) {
  const en = language === "en", tr = (ar:string, latin:string) => en ? latin : ar;
  const group = sampleNameGroup(sid,String(input.settings.find(r=>r.id==="main")?.stableName || ""),savedGroup);
  const names = groups[group][en ? 1 : 0];
  const today = businessDay(now), [year,month] = today.split("-").map(Number);
  const months = [0,1,2].map(i=>new Date(Date.UTC(year,month-3+i,1)).toISOString().slice(0,7));
  const first = months[0]+"-01", prefix = "sample-"+gen+"-";
  const photo = "data:image/jpeg;base64,"+readFileSync(join(typeof __dirname==="string" ? join(__dirname,"..") : join(process.cwd(),"functions"),"sample-horse.jpg")).toString("base64");
  let s = input, day = first, time = "00:00:00";
  const id = (step:string) => prefix+step;
  function run(action:string, step:string, data:Record<string,any>, target?:string, performer:Actor=actor) {
    const at = new Date(day+"T"+time+"+03:00").toISOString();
    try {
      s = applyCommand(s,performer,{action,requestId:id(step),data,...(target ? {id:id(target)} : {})},at);
    } catch (error) { throw new Error(step+" · "+(error as Error).message); }
  }
  for (const [i,key] of ["khalid","fahad","sara","stable"].entries())
    run("owner.save","owner-"+key,{displayName:i<3 ? names[i] : tr("خيل الإسطبل","Stable horses")});
  const feeds = [
    {key:"alfalfa",name:tr("برسيم","Alfalfa"),unit:tr("بالة","bale"),amount:80,price:25,size:1,ration:0.25},
    {key:"barley",name:tr("شعير","Barley"),unit:tr("كيس 40 كجم","bag"),amount:20,price:60,size:40,ration:2},
    {key:"pellets",name:tr("مركزات","Concentrates"),unit:tr("كيس 25 كجم","bag"),amount:10,price:95,size:25,ration:1},
    {key:"bedding",name:tr("نشارة فرشة","Bedding shavings"),unit:tr("كيس","bag"),amount:40,price:22,size:1,ration:0}
  ];
  function purchase(f: typeof feeds[number], quantity:number) {
    run("stock.purchase","buy-"+f.key+"-"+day,{amount:quantity,total:quantity*f.price,paidAt:day,method:"bank"},"feed-"+f.key);
  }
  const openingDay = addDays(first,-1);
  day = openingDay;
  for (const f of feeds) {
    run("meal.save","feed-"+f.key,{name:f.name,unit:f.unit,itemKind:f.ration?"feed":"supply",minThreshold:f.key==="bedding"?20:2,
      feedingUnit:f.size===1?f.unit:tr("كجم","kg"),feedingUnitsPerPurchaseUnit:f.size});
    if(f.ration) run("stock.reconcile","activate-"+f.key,{activate:true,actualQuantity:0,reason:tr("جرد افتتاحي","Opening count")},"feed-"+f.key);
  }
  // The zero opening count prepares the first feeding day. Keep prior user periods; the setup-only month has no purchases or stays.
  s.financialPeriods = s.financialPeriods.filter(p=>p.id!==openingDay.slice(0,7) || input.financialPeriods.some(old=>old.id===p.id));
  day = first;
  for(const f of feeds) purchase(f,f.amount);
  const owners = ["khalid","khalid","fahad","fahad","sara","stable"];
  const descriptions = [["حصان عربي رمادي، ٨ سنوات","Grey Arabian stallion, 8 years"],["حصان عربي أشقر، ٦ سنوات","Chestnut Arabian stallion, 6 years"],["فرس عربية رمادية، ٥ سنوات","Grey Arabian mare, 5 years"],["حصان عربي أدهم، ٩ سنوات","Black Arabian stallion, 9 years"],["فرس عربية بيضاء، ٧ سنوات","White Arabian mare, 7 years"],["فرس كستنائية، ٤ سنوات","Chestnut mare, 4 years"]];
  for (const [i,key] of keys.entries()) run("horse.save","horse-"+key,{name:names[i+3],notes:descriptions[i][en?1:0],photoURL:photo,ownerId:id("owner-"+owners[i]),status:i===5?"private":"boarding",entryDate:first,dueDate:first,boardingFee:i===5?0:1500,billingPolicy:"full_month",paymentTiming:"start",
    feeding:feeds.filter(f=>f.ration).map(f=>({mealTypeId:id("feed-"+f.key),quantity:f.ration}))});
  const exercise = {days:week,time:"00:00",mode:"auto"}, confirm = {...exercise,mode:"confirm"};
  // إسطبلي (الجولة ٣٢، ق-68 وحكم المدير ٣): لا «تدريب» في أمثلة العرض (الصف 68)، و«تشبيه» بالإنجليزية Breeding كما في en.ts.
  for(const [key,name,price,billing,schedule] of [
    ["training",tr("تشبيه الخيل","Breeding"),400,"monthly",null],
    ["exercise",tr("رياضة يومية","Daily exercise"),300,"monthly",exercise],
    ["groom",tr("حلاقة وتنظيف","Clipping and grooming"),100,"per_use",confirm]
  ] as const) run("service.save","svc-"+key,{kind:"horse",name,price,billing,unit:"session",schedule});
  function assign(key:string,horse:string,price:number) {
    const h=s.horses.find(row=>row.id===id("horse-"+horse))!;
    const svc=s.services.find(row=>row.id===id("svc-"+key))!;
    if(!svc.schedule) {
      run("horse.services.save","assign-"+key,{services:[{serviceId:svc.id,price}]}, "horse-"+horse);
      return;
    }
    const owner=s.owners.find(row=>row.id===h.ownerId)!;
    run("service.add.request","request-"+key,{serviceId:svc.id,expectedPrice:price,expectedSchedule:svc.schedule},"horse-"+horse,
      {uid:owner.id,ownerRecordId:owner.id,role:"owner",displayName:owner.displayName});
    run("service.add.review","assign-"+key,{decision:"approve",price},"request-"+key);
  }
  assign("exercise","ghaith",300);
  assign("training","najmah",400);
  for(const [key,name,desc,price,ownerPrice,duration,from,to,capacity] of [
    ["riding",tr("ركوب الخيل للمبتدئين","Beginner riding"),tr("جلسة مع مدرب، الخيل والخوذة من الإسطبل","Instructor-led session with horse and helmet"),150,100,60,"16:00","21:00",3],
    ["arena",tr("ركوب الخيل في الميدان","Arena riding"),tr("استخدام الميدان مع الخيل","Use the arena with your horse"),80,50,30,"14:00","18:00",2],
    ["photo",tr("جلسة تصوير مع الخيل","Horse photo session"),tr("٣٠ دقيقة تصوير في الميدان","30 minutes of photography in the arena"),200,200,30,"16:00","18:00",1]
  ] as const) run("service.save","svc-"+key,{kind:"booking",name,description:desc,visitorPrice:price,ownerPrice,ownerFree:false,duration,from,to,capacity,breakMinutes:15,days:week,policy:{freeHours:12,noShow:"percent",percent:50}});
  run("expense.save","salary",{name:tr("راتب الموظف","Staff salary"),cost:2500,frequency:"monthly",startMonth:months[0],expenseCategory:"salary"});
  run("expense.save","utilities",{name:tr("الكهرباء والماء","Electricity and water"),cost:400,frequency:"monthly",startMonth:months[0]});
  const groomingDay=weekday(today)===5 ? addDays(today,-1) : today;
  for(const [i,m] of months.entries()) {
    day=m+"-01"; time="00:00:00";
    // Advance the existing daily inventory ledger before any operation closes the previous period.
    s=consumeScheduledFeeding(s,addDays(day,-1),day+"T00:00:00+03:00",31);
    if(i===1) {
      purchase(feeds[0],110);
      purchase(feeds[2],24);
      purchase(feeds[3],120);
      run("stock.move","stall-bedding",{type:"remove",amount:144,reason:tr("تجديد فرشة الحظائر","Stall bedding replacement")},"feed-bedding");
    }
    if(i===2) purchase(feeds[1],20);
    run("expense.save","vet-"+i,{name:tr("زيارة بيطرية","Vet visit"),cost:250,frequency:"once",incurredAt:day,chargedTo:"owner",horseIds:[id("horse-rayah")]});
    run("expense.save","maintenance-"+i,{name:tr("صيانة الحظائر","Stall maintenance"),cost:300,frequency:"once",incurredAt:day});
    run("expense.pay","paid-salary-"+i,{amount:2500,expectedRemaining:2500,period:m,paidAt:day},"salary");
    if(workingDay(day)<=today) day=workingDay(day);
    if(weekday(day)!==5) run("service.record","groom-"+i,{horseId:id("horse-wadha"),serviceId:id("svc-groom"),date:day,quantity:2,expectedUnitPrice:100});
    for(const [k,horse] of keys.slice(0,5).entries()) {
      if(i===1 && k<2) continue;
      const h=s.horses.find(h=>h.id===id("horse-"+horse))!;
      const due=horseAccount(s,h,day).outstanding;
      const amount=i===2 && k<2 ? [1500,1800][k] : i===2 && k===2 ? 700 : due+(i===2 && k===4?200:0);
      run("income.pay","pay-"+horse+"-"+i,{amount,expectedRevision:accountRevision(s,h),paymentType:i===2 && k<2 ? "arrears" : "partial",periods:i===2 && k<2 ? [m] : [],method:"bank",paidAt:day},"horse-"+horse);
    }
    const visitDay=workingDay(day);
    const early = Date.parse(now) < Date.parse(workingDay(months[2]+"-01")+"T23:00:00+03:00");
    const tomorrow = workingDay(addDays(today,1));
    const lastDay = !tomorrow.startsWith(months[2]);
    const current = i === 2;
    const count = 6 + 2*i;
    // On the first morning a missed visit must belong to the preceding month.
    // At month-end all ten current-month visits precede the three upcoming visits.
    const historicalCount = !current || lastDay ? count : early ? 1 : 7;
    const svc = s.services.find(row => row.id === id("svc-riding"))!;
    const slots = ["16:00","17:15","18:30","19:45"];
    function visit(step:string, guest:number, date:string, slot:string) {
      run("booking.create",step,{
        serviceId:svc.id,who:"visitor",visitorName:tr("زائر ","Visitor ")+guest,
        visitorPhone:"0000000"+String(guest).padStart(3,"0"),date,time:slot,
        expectedPrice:150,acceptPolicy:true,expectedPolicy:bookingPolicy(svc,150,"visitor").text
      });
    }
    for(let k=0;k<historicalCount;k++) {
      const guest=early && i===1 && k===1 ? 9 : k%3+1;
      visit("visit-"+i+"-"+k,guest,visitDay,slots[Math.floor(k/3)]);
    }
    if(current) run("booking.cancel","cancel",{expectedFee:0},"visit-2-0");
    day=visitDay; time="23:00:00";
    for(let k=current?1:0;k<historicalCount;k++) {
      const missed=k===1 && i===(early?1:2);
      run("booking.attendance","attend-"+i+"-"+k,{attended:!missed},"visit-"+i+"-"+k);
    }
    if(current) {
      day=today;
      time="00:00:00";
      if(early) {
        for(let k=1;k<count;k++) visit("visit-2-"+k,k%3+1,tomorrow,slots[Math.floor(k/3)]);
      } else {
        // Only visitors without an outstanding no-show fee make new bookings.
        for(let k=0;k<3;k++) visit(lastDay?"next-"+k:"visit-2-"+(7+k),[1,3,4][k],tomorrow,slots[1]);
      }
    }
    if(groomingDay.startsWith(m)) {
      day=groomingDay; time="00:00:00";
      s=consumeScheduledFeeding(s,addDays(day,-1),day+"T00:00:00+03:00",31);
      assign("groom","wadha",100);
    }
  }
  day=today;
  s=consumeScheduledFeeding(s,addDays(day,-1),now,31);
  time="00:00:00"; run("finance.rollover","sync",{});
  if(en) {
    // Command-generated labels are also copied into receipts and closed period bases.
    const localize = (row:Record<string,any>) => {
      for(const [field,value] of Object.entries(row)) {
        if(value && typeof value==="object") localize(value);
        else if(typeof value==="string" && (field==="name" || field==="expenseName"))
          row[field]=value.replace(/^شراء /,"Purchase of ").replace(/^إيواء /,"Boarding ").replace(/\(جلستان\)/,"(2 sessions)").replace(/ (?:جلسات|جلسة)\)/," sessions)").replace(/^رسوم عدم حضور: /,"No-show fee: ");
      }
    };
    for(const collection of collections) {
      const existing=new Set(input[collection].map(row=>row.id));
      for(const row of s[collection]) if(!existing.has(row.id)) localize(row);
    }
  }
  return s;
}
