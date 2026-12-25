import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ExcelJS from "exceljs";
import {fillState} from "../functions/src/sample-journal";
import {applyCommand,emptyState,type Actor} from "../functions/src/domain";

// Set the app's normal locale before loading UI/export modules. Run a second time with STORE_TEST_LANGUAGE=en.
const lang=process.env.STORE_TEST_LANGUAGE==="en"?"en":"ar";
test("exported workbook cells and PDF drawing calls match all live and saved report lines in "+lang,async()=>{
  const fake=(key:string,value:unknown)=>Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
  const jpeg="data:image/jpeg;base64,"+readFileSync("functions/sample-horse.jpg").toString("base64");
  const drawing:string[]=[];
  const previous=new Map(["window","localStorage","document"].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const makeUrl=URL.createObjectURL;
  let blob:Blob|undefined;
  // Import jsPDF before installing the minimal drawing surface; keep its normal Node environment.
  await import("jspdf");
  try {
    fake("window",{});
    fake("localStorage",{getItem:(key:string)=>key==="stables.language"?lang:null});
    fake("document",{documentElement:{},fonts:{ready:Promise.resolve()},createElement:(tag:string)=>tag==="canvas"?
      {getContext:()=>({fillRect(){},measureText:(s:string)=>({width:s.length*8}),fillText:(s:string)=>drawing.push(s)}),toDataURL:()=>jpeg}:{click(){}}});
    URL.createObjectURL=(b:Blob)=>{blob=b;return "blob:sample";};
    const {exportExcel,exportSavedExcel,exportPdf}=await import("../src/export");
    const {reportData}=await import("../src/report-data");
    const {displayAmount}=await import("../src/format");
    const {t}=await import("../src/i18n");
    const now="2026-11-30T09:00:00Z", actor:Actor={uid:"manager",role:"admin",displayName:"Manager"};
    const s=fillState(emptyState(),actor,1,now,"stable-a",lang);
    for(const {id:month} of s.financialPeriods){
      const saved=applyCommand(s,actor,{action:"finance.snapshot",requestId:"export-"+month,data:{month}},now).financialReports[0];
      for(const record of [undefined,saved]){
        const report=reportData(s,month,record,lang);
        if(record) await exportSavedExcel(s,month,record);else await exportExcel(s,month);
        const book=new ExcelJS.Workbook();
        await book.xlsx.load(await blob!.arrayBuffer());
        const sheet=book.worksheets[0];
        assert.deepEqual(sheet.getRow(1).values,[,report.title,t("sar3")]);
        // إسطبلي (العطل 29، D-131): اسم الإسطبل أول سطر تحت العنوان.
        assert.deepEqual([sheet.getRow(2).getCell(1).value,String(sheet.getRow(2).getCell(2).value ?? "")],[t("stable"),String(s.settings[0]?.stableName || "")]);
        for(const [i,[label,amount]] of report.lines.entries())
          assert.deepEqual(sheet.getRow(i+3).values,[,label,amount??t("breakdownUnavailable")]);
        drawing.length=0;
        await exportPdf(s,month,record);
        assert.equal(Buffer.from(await blob!.arrayBuffer()).subarray(0,4).toString(),"%PDF");
        // إسطبلي (العطل 90، D-132): النص نفسه بلا رموز عزل الاتجاه التي لا تُرسم؛ والعزل نفسه في round7-data.
        const words=(line:string)=>line.replace(/[\u2066-\u2069]/g,"");
        const expected=report.lines.flatMap(([label,amount])=>[words(label),words(amount==null?t("breakdownUnavailable"):displayAmount(amount)+t("sar2"))]);
        assert.deepEqual(drawing.map(words).filter(line=>expected.includes(line)),expected);
      }
    }
  } finally {
    URL.createObjectURL=makeUrl;
    for(const [key,prop] of previous){if(prop)Object.defineProperty(globalThis,key,prop);else Reflect.deleteProperty(globalThis,key);}
  }
});

