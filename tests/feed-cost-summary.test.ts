import {test} from "node:test";
import assert from "node:assert/strict";
import {feedCostSummary} from "../src/feed-cost-summary";
test("التقرير يفصل الاستهلاك والخطة والتسوية والمبلغ القديم مجهول المصدر",()=>{
  const feed=feedCostSummary([{food:90.13,foodItems:[
    {id:"a",frequency:"recorded",amount:70.12,batchPortions:[{lastPrice:true}],uncostedQuantity:1},
    {id:"b",frequency:"daily",amount:22.01},{id:"c",frequency:"recorded",unit:"تسوية",amount:-2}]},{food:5}]);
  // إسطبلي: مسميات تكلفة البرنامج والصرف والتفصيل المحفوظ.
  assert.deepEqual(feed,{rows:[{name:"صرف تغذية مسجل",amount:70.12},{name:"تكلفة برنامج التغذية",amount:22.01},
    {name:"تسوية تكلفة سابقة",amount:-2},{name:"التفصيل غير محفوظ",amount:5}],lastPrice:true,unpriced:true});
});