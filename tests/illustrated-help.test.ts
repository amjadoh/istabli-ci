import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {createRequire} from "node:module";
import lessons from "../src/help-lessons.json";
import captures from "../src/help-captures.json";
import {isMainTab} from "../src/role-navigation";
import {landingImage} from "../src/landing-image";

test("welcome previews use the original Arabic images and English captures when available",()=>{
  const names=[...readFileSync("src/landing.tsx","utf8").matchAll(/image: "([a-z-]+)"/g)].map(m=>m[1]);
  assert.ok(names.length>=10);
  const targets=new Set(lessons.flatMap(row=>row.roles.map(role=>"/help/en/"+role+"-"+row.id+".webp")));
  for(const name of names){
    assert.ok(existsSync("public"+landingImage(name,"ar")));
    assert.equal(landingImage(name,"en",true),"/brand/mare.jpg");
    const target=landingImage(name,"en",false);
    assert.ok(targets.has(target) || ["/tour/en/stable-home.jpg","/tour/en/owner-home.jpg","/tour/en/visitor-directory.jpg","/tour/en/visitor-stable.jpg"].includes(target));
    if (!captures.pending) assert.ok(existsSync("public"+target),target);
  }
});

const {tapPoint,limit} = createRequire(import.meta.url)("../scripts/help-shots.cjs");
const points: Record<string,{x:number;y:number}> = captures.points;

// إسطبلي: يراجع الفحص كل مسار وصورة وإحداثياتها في اللغتين.
for(const language of ["ar","en"]) for(const role of ["admin","employee","owner","viewer","visitor"]) {
  test("مسار وصورة كل تعليمة لحساب "+role+" "+language,()=>{
    const list=lessons.filter(l=>l.roles.includes(role));
    assert.ok(list.length>=6 && list.length<=12);
    assert.equal(new Set(list.map(l=>l.id)).size,list.length);
    for(const l of list){
      assert.ok(isMainTab(role,l.tab),role+" "+l.tab);
      assert.ok(l.title && l.body && l.alt && l.target);
      const copy=language==="en"?l.en:l;
      assert.ok(copy.title && copy.body && copy.alt && copy.target);
      const target=language+"/"+role+"-"+l.id;
      // إسطبلي (الجولة ٢٨): حُذفت الصور العربية القديمة في public/help (الهوية الفضية)، فكل درس يُطلب من مجلد لغته دائمًا.
      const key=target;
      const path="public/help/"+key+".webp";
      if(!points[key] && !existsSync(path)){
        assert.ok(captures.pending && process.env.REQUIRE_HELP_SHOTS!=="1" && language==="en","تنتظر الالتقاط: "+key);
        continue;
      }
      const {x,y}=points[key];
      assert.ok(x>=0 && x<=100 && y>=0 && y<=100,key);
      const image=readFileSync(path);
      assert.equal(image.toString("ascii",0,4),"RIFF");
      assert.equal(image.toString("ascii",8,12),"WEBP");
      assert.ok(image.length<=limit && image.length>12);
    }
  });
}
test("تحسب العلامة من نقطة الضغط الحقيقية وترفض موضعًا خارج الصورة",()=>{
  assert.deepEqual(tapPoint({x:175,y:412,width:40,height:20}),{x:50,y:50});
  assert.throws(()=>tapPoint({x:-50,y:50,width:12,height:30}));
  assert.throws(()=>tapPoint({x:50,y:20,width:0,height:30}));
});

// إسطبلي (الجولة ٣٢، A-02 وA-08، الصفان 154 و157): أزرار الكشف ونافذته كلها «كشف الحساب والدفعات»؛ خطوة درس «تسجيل دفعة» كانت تضغط
// «كشف الحساب» الذي لم يعد موجودًا فيتعطل التقاط صورته. وC-39 (الصف 177): مالك الخيل ووكيله لا يحجزان، فلا درس لهما يشير إلى «احجز موعدًا».
test("خطوات الدروس وأهدافها بأسماء أزرار الجولة ٣٢", async () => {
  const {FINANCE, FINANCE_EN} = await import("../functions/src/finance-terms");
  for (const row of lessons) {
    for (const label of [...row.steps, row.target]) assert.notEqual(label, FINANCE.statement, row.id);
    for (const label of [...row.en.steps, row.en.target]) assert.notEqual(label, FINANCE_EN.statement, row.id);
  }
  const payment = lessons.find(row => row.id === "payment")!;
  assert.equal(payment.steps.at(-1), FINANCE.ownerStatement);
  assert.equal(payment.en.steps.at(-1), FINANCE_EN.ownerStatement);
  for (const row of lessons.filter(row => row.roles.some(role => role === "owner" || role === "viewer"))) {
    assert.notEqual(row.target, "احجز موعدًا", row.id);
    assert.notEqual(row.en.target, "Book a visit", row.id);
    assert.ok(!row.steps.includes("احجز موعدًا"), row.id);
  }
  const appointments = lessons.find(row => row.id === "appointments")!;
  assert.deepEqual(appointments.roles, ["owner", "viewer"]);
  assert.equal(appointments.target, "css:.svc-owner-whatsapp");
  assert.match(readFileSync("src/services-ui.tsx", "utf8"), /<p className="svc-tip svc-owner-whatsapp">\{message\("ownerBookingViaWhatsapp"\)\}<\/p>/);
});
