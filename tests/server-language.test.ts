import test from "node:test";
import assert from "node:assert/strict";
import { describeServerMessage,renderServerMessage,serverMessages, serverMessage, serverMessageKey } from "../functions/src/server-messages";
test("server message keys preserve Arabic and resolve English",()=>{
  for(const [key, pair] of Object.entries(serverMessages)){
    assert.equal(serverMessageKey(pair.ar),key);
    assert.equal(serverMessage(key,"ar"),pair.ar);
    assert.equal(serverMessage(key,"en"),pair.en);
    assert.ok(pair.en.trim()); assert.doesNotMatch(pair.en,/\p{Script=Arabic}|\b(role|permission|coming soon)\b/iu);
  }
  assert.equal(serverMessage("constructor","en"),undefined);
});

test("localized errors retain names and monetary precision",()=>{
  for (const [arabic,english] of [
    ["وصف المشكلة طويل؛ اختصره إلى 1000 حرفًا","Problem description must be 1000 characters or fewer."],
    ["رابط الموقع يجب أن يبدأ بـ https://","Website link must start with https://"],
    ["شروط وأحكام الإيواء قصيرة جدًا","Boarding terms: add more detail."],
  ]) {
    assert.equal(renderServerMessage(describeServerMessage(arabic),"en"),english);
    assert.equal(renderServerMessage(describeServerMessage(arabic),"ar"),arabic);
  }
  const ar="المبلغ يتجاوز المستحق (125.50 ر.س)";
  assert.equal(renderServerMessage(describeServerMessage(ar),"en"),"Amount exceeds the 125.50 SAR due.");
  assert.equal(renderServerMessage(describeServerMessage(ar),"ar"),ar);
  assert.equal(renderServerMessage(describeServerMessage("الخدمة «اسم يكتبه المستخدم» موقوفة"),"en"),"The service “اسم يكتبه المستخدم” is paused.");
});
