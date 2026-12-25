// إسطبلي (الجولة ٢٥): ملف Excel يكتب حالة الخيل وحالة الدفعة وتكرار المصروف بكلمات الشاشة، لا بالقيمة المخزنة.
// يُشغَّل مرتين: بلا متغير (عربي) وبـ STORE_TEST_LANGUAGE=en. بيانات مصطنعة من sample-journal فقط.
import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import {fillState} from "../functions/src/sample-journal";
import {emptyState,type Actor} from "../functions/src/domain";
import {businessDay} from "../functions/src/dates";
import {readFileSync,readdirSync} from "node:fs";

const lang=process.env.STORE_TEST_LANGUAGE==="en"?"en":"ar";
test("Excel: horse status, receipt status and expense frequency are translated cells in "+lang,async()=>{
  const fake=(key:string,value:unknown)=>Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
  const previous=new Map(["window","localStorage","document"].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const makeUrl=URL.createObjectURL;
  let blob:Blob|undefined;
  try {
    fake("window",{});
    fake("localStorage",{getItem:(key:string)=>key==="stables.language"?lang:null});
    fake("document",{documentElement:{},createElement:()=>({click(){}})});
    URL.createObjectURL=(b:Blob)=>{blob=b;return "blob:sample";};
    const {exportExcel}=await import("../src/export");
    const {translate}=await import("../src/i18n");
    const {TERMS}=await import("../src/terms");
    const tr=(key:Parameters<typeof translate>[1])=>translate(lang,key);
    const actor:Actor={uid:"manager",role:"admin",displayName:"Manager"};
    const s=fillState(emptyState(),actor,1,"2026-11-30T09:00:00Z","stable-a",lang);
    const month=s.financialPeriods[0]?.id || "2026-11";
    // كل قيمة مخزنة مرة واحدة على الأقل.
    s.horses=s.horses.map((h,i)=>({...h,status:["boarding","boarding_breeding","private","archived"][i%4]}));
    s.income=s.income.map((r,i)=>({...r,status:["collected","void","replaced"][i%3]}));
    s.expenses=s.expenses.map((e,i)=>({...e,frequency:["once","daily","weekly","monthly"][i%4]}));
    assert.ok(s.horses.length>=4 && s.income.length>=3 && s.expenses.length>=4,"بيانات التجربة تغطي كل القيم");
    // إسطبلي (تنظيف ما قبل الإطلاق، البند ٤): التصدير الكامل يقرأ الشهر المقفل من لقطته (basis) لا من الحالة الحية،
    // فتُرفع اللقطة هنا كي تصل القيم المخزنة المعدّلة أعلاه إلى الملف (الاختبار يفحص الترجمة لا الإقفال).
    s.financialPeriods=s.financialPeriods.map(p=>p.id===month?{...p,basis:undefined}:p);
    // إسطبلي (تنظيف ما قبل الإطلاق، البند ٤): التصدير كامل دائمًا (لمالك الإسطبل وحده)، فلا معامل للمسار المحذوف بلا الأرقام المالية.
    await exportExcel(s,month);
    const book=new ExcelJS.Workbook();
    await book.xlsx.load(await blob!.arrayBuffer());
    const column=(sheetName:string,header:string)=>{
      const sheet=book.getWorksheet(sheetName)!;
      assert.ok(sheet,sheetName);
      const at=(sheet.getRow(1).values as unknown[]).indexOf(header);
      assert.ok(at>0,sheetName+" · "+header);
      const out:string[]=[];
      sheet.eachRow((row,n)=>{if(n>1)out.push(String(row.getCell(at).value));});
      return out;
    };
    const raw=/^(boarding|boarding_breeding|private|archived|collected|void|replaced|once|daily|weekly|monthly)$/;
    const horses=column(tr("horses"),tr("status"));
    assert.deepEqual([...new Set(horses)].sort(),[tr("boarding3"),tr("boardingAndBreeding"),tr("stableOwned"),tr("archived2")].sort());
    // إسطبلي (الجولة ٣٢، B-02): ورقة الدفعات في ملف الشهر فيها دفعات ذلك الشهر وحده (بيوم العمل).
    // إسطبلي (العطل 56، D-131، الجولة السادسة): والملغاة تظهر بحالتها كالمصححة (كانت تُسقط وحدها)، ومبلغهما خارج عمود «المبلغ».
    const inMonth=s.income.filter(r=>businessDay(r.collectedAt).slice(0,7)===month);
    assert.ok(inMonth.length>=2 && s.income.some(r=>r.status==="void"),"بيانات التجربة فيها دفعات للشهر وملغاة");
    const receipts=column(tr("paymentsReceived"),tr("status"));
    assert.equal(receipts.length,inMonth.length);
    assert.deepEqual([...new Set(receipts)].sort(),[...new Set(inMonth.map(r=>r.status==="void"?tr("cancelled"):r.status==="replaced"?tr("corrected"):tr("recorded")))].sort());
    assert.ok(receipts.includes(tr("cancelled")));
    assert.equal(column(tr("paymentsReceived"),tr("amount2")).reduce((n,x)=>n+Math.round(Number(x)*100),0),inMonth.filter(r=>r.status==="collected").reduce((n,r)=>n+Math.round(r.amount*100),0));
    const dates=column(tr("paymentsReceived"),TERMS.collectionDate);
    assert.deepEqual(dates.sort(),inMonth.map(r=>businessDay(r.collectedAt)).sort());
    for(const day of dates) assert.match(day,/^\d{4}-\d{2}-\d{2}$/);
    // إسطبلي (الجولة ٣٢، B-33): لونا رأس كل ورقة من brand.json (ورق على حبر الفاتح)، لا الذهبي.
    const brand=JSON.parse(readFileSync("brand.json","utf8"));
    for(const sheet of book.worksheets){
      const head=sheet.getRow(1);
      assert.equal((head.font?.color as {argb?:string})?.argb,"FF"+brand.colors.light.paper.slice(1).toUpperCase(),sheet.name);
      assert.equal(((head.fill as {fgColor?:{argb?:string}})?.fgColor)?.argb,"FF"+brand.colors.light.ink.slice(1).toUpperCase(),sheet.name);
    }
    const frequency=column(tr("expenses"),tr("frequency"));
    assert.deepEqual([...new Set(frequency)].sort(),[tr("once"),tr("daily2"),tr("weekly2"),tr("monthly2")].sort());
    for(const cell of [...horses,...receipts,...frequency]) assert.doesNotMatch(cell,raw);
  } finally {
    URL.createObjectURL=makeUrl;
    for(const [key,prop] of previous){if(prop)Object.defineProperty(globalThis,key,prop);else Reflect.deleteProperty(globalThis,key);}
  }
});

test("إسطبلي (الجولة ٣٢، B-33): لا ذهبي DFC265 في أي ملف تحت src",()=>{
  const files=(readdirSync("src",{recursive:true}) as string[]).filter(f=>/\.(ts|tsx|css|json)$/.test(f));
  assert.ok(files.length>50);
  for(const file of files) assert.doesNotMatch(readFileSync("src/"+file,"utf8"),/DFC265/i,file);
});
