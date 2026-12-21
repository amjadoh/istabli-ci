// إسطبلي (الجولة ٢٥): ملف Excel يكتب حالة الخيل وحالة الدفعة وتكرار المصروف بكلمات الشاشة، لا بالقيمة المخزنة.
// يُشغَّل مرتين: بلا متغير (عربي) وبـ STORE_TEST_LANGUAGE=en. بيانات مصطنعة من sample-journal فقط.
import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import {fillState} from "../functions/src/sample-journal";
import {emptyState,type Actor} from "../functions/src/domain";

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
    const tr=(key:Parameters<typeof translate>[1])=>translate(lang,key);
    const actor:Actor={uid:"manager",role:"admin",displayName:"Manager"};
    const s=fillState(emptyState(),actor,1,"2026-11-30T09:00:00Z","stable-a",lang);
    const month=s.financialPeriods[0]?.id || "2026-11";
    // كل قيمة مخزنة مرة واحدة على الأقل.
    s.horses=s.horses.map((h,i)=>({...h,status:["boarding","boarding_breeding","private","archived"][i%4]}));
    s.income=s.income.map((r,i)=>({...r,status:["collected","void","replaced"][i%3]}));
    s.expenses=s.expenses.map((e,i)=>({...e,frequency:["once","daily","weekly","monthly"][i%4]}));
    assert.ok(s.horses.length>=4 && s.income.length>=3 && s.expenses.length>=4,"بيانات التجربة تغطي كل القيم");
    await exportExcel(s,month,false);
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
    const receipts=column(tr("paymentsReceived"),tr("status"));
    assert.deepEqual([...new Set(receipts)].sort(),[tr("recorded"),tr("cancelled"),tr("corrected")].sort());
    const frequency=column(tr("expenses"),tr("frequency"));
    assert.deepEqual([...new Set(frequency)].sort(),[tr("once"),tr("daily2"),tr("weekly2"),tr("monthly2")].sort());
    for(const cell of [...horses,...receipts,...frequency]) assert.doesNotMatch(cell,raw);
  } finally {
    URL.createObjectURL=makeUrl;
    for(const [key,prop] of previous){if(prop)Object.defineProperty(globalThis,key,prop);else Reflect.deleteProperty(globalThis,key);}
  }
});
