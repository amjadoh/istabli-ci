import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyState,visibleState,applyCommand } from "../functions/src/domain";
import { accountRevision, horseAccount } from "../functions/src/accounts";
import { horseFinance } from "../functions/src/finance";
import { HorseFinancialPanel } from "../src/finance-ui";

test("إسطبلي: ما على المالك في تفاصيل الخيل يشمل حصته في شهر المصروف ولو حلّ الدفع في الشهر التالي",()=>{
  let s=emptyState();
  s.horses.push({id:"horse",ownerId:"owner",status:"boarding",paymentTiming:"start",dueDate:"2025-01-01",entryDate:"2025-01-01",boardingFee:100});
  s=applyCommand(s,{uid:"a",role:"admin",displayName:"مدير"},{action:"expense.save",requestId:"vetbill",data:{
    frequency:"once",chargedTo:"owner",horseIds:["horse"],name:"فحص",cost:33.33}},"2025-01-08T12:00:00Z");
  const view=visibleState(s,{uid:"owner",role:"owner",displayName:"مالك"});
  // إسطبلي: حصة المالك مستقلة عن الإيرادات، وتبقى كاملة في الكشف.
  assert.equal(horseFinance(view,view.horses[0],"2025-01").recoveredExpected,33.33);
  assert.equal(horseFinance(view,view.horses[0],"2025-01").revenue,100);
  assert.equal(horseFinance(view,view.horses[0],"2025-02").revenue,100);
  s=applyCommand(s,{uid:"a",role:"admin",displayName:"مدير"},{action:"income.pay",id:"horse",requestId:"after-vet",
    data:{amount:10,paidAt:"2025-01-09",method:"cash",paymentType:"partial",expectedRevision:accountRevision(s,s.horses[0])}},"2025-01-09T12:00:00Z");
  const after=visibleState(s,{uid:"owner",role:"owner",displayName:"مالك"});
  assert.equal(horseAccount(after,after.horses[0],"2025-01-09").outstanding,123.33);

});

test("إسطبلي: متأخر بطاقة شهر سابق لا يجمع ديون الشهور اللاحقة",()=>{
  const s=emptyState(),horse={id:"h",name:"خيل",ownerId:"owner",status:"boarding",paymentTiming:"start",entryDate:"2024-01-01",dueDate:"2024-01-01",boardingFee:100};
  s.horses=[horse];
  const html=renderToStaticMarkup(createElement(HorseFinancialPanel,{state:s,horse,month:"2024-01",staff:false}));
  // إسطبلي: اسم الموعد واحد وتظل القيمة محسوبة في الشهر المختار.
  assert.match(html.replace(/[\u2066-\u2069]/g,""),/متأخر 100\.00 ر.س/);
});
