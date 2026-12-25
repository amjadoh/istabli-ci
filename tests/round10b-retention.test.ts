import test from "node:test";
import assert from "node:assert/strict";
import {redactNames} from "../functions/src/account-deletion";
import {parseRoute} from "../src/layer-links";
test("يبقى الاسم ثلاث سنوات ويُحجب بعد انقضاء المدة دون تغيير المبلغ أو مالك آخر",()=>{
  const source=[{id:"h",ownerName:"مالك",amount:120},{id:"h",ownerName:"آخر",amount:125}];
  const transform=(value:unknown,retain:boolean)=>redactNames(value,"user",new Set(["o"]),new Set(["h"]),new Set(["مالك"]),retain);
  const retained=transform(source,true);
  assert.equal(retained[0].ownerName,"مالك (حساب محذوف)");
  assert.deepEqual(transform(retained,true),retained);
  assert.deepEqual(transform(retained,false),[{...source[0],ownerName:"حساب محذوف"},source[1]]);
  assert.deepEqual(parseRoute("/privacy"),{name:"privacy"});
});
