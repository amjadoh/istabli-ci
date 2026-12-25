import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const script = "../scripts/store-shots.mjs";
const {assertLocal,captions,captureStyle,pngSize,screen} = await import(script);

test("store capture requires both loopback emulators, the UI configuration and the demo project",()=>{
  const config=JSON.parse(readFileSync("firebase.ui.json","utf8"));
  const env={GCLOUD_PROJECT:"demo-stables",EMULATOR_CONFIG:"../firebase.ui.json",FIRESTORE_EMULATOR_HOST:"127.0.0.1:24780",FIREBASE_AUTH_EMULATOR_HOST:"127.0.0.1:24799"};
  assert.doesNotThrow(()=>assertLocal(env,config));
  for(const key of Object.keys(env)) assert.throws(()=>assertLocal({...env,[key]:"different"},config));
  assert.throws(()=>assertLocal({...env,GOOGLE_CLOUD_PROJECT:"different"},config));
  assert.throws(()=>assertLocal(env,{emulators:{...config.emulators,functions:{host:"external.invalid"}}}));
});
test("store capture has five distinct captions per language and verifies PNG pixel dimensions",()=>{
  for(const list of Object.values(captions) as string[][]){
    assert.equal(new Set(list).size,5);
    assert.ok(list.every(title=>[...title].length<=40));
  }
  const bytes=Buffer.alloc(24);
  Buffer.from("89504e470d0a1a0a","hex").copy(bytes);
  bytes.write("IHDR",12);
  bytes.writeUInt32BE(screen.viewport.width*screen.deviceScaleFactor,16);
  bytes.writeUInt32BE(screen.viewport.height*screen.deviceScaleFactor,20);
  pngSize(bytes,1080,2160);
  assert.throws(()=>pngSize(bytes,1024,500));
  bytes[0]=0;
  assert.throws(()=>pngSize(bytes,1080,2160));
  // إسطبلي: الالتقاط يخفي شريط «بيانات تجريبية» وزر الملاحظات العائم، والصنفان موجودان في التطبيق بهذين الاسمين.
  assert.match(captureStyle,/\.sample-banner\{display:none!important\}/);
  // إسطبلي: مسار زر الملاحظات يُزال من اللقطة كله حتى لا يبقى شريط فارغ فوق شريط التنقل (كان visibility:hidden).
  assert.match(captureStyle,/\.feedback-launcher-lane\{display:none!important\}/);
  assert.match(readFileSync("src/App.tsx","utf8"),/className="sample-banner"/);
  assert.match(readFileSync("scripts/store-shots.mjs","utf8"),/screenshot\(\{animations:"disabled",style:captureStyle\}\)/);
  const brand=JSON.parse(readFileSync("brand.json","utf8"));
  assert.match(brand.latinTagline,/^[A-Za-z ,]+$/);
  assert.match(brand.tagline,/\p{Script=Arabic}/u);
});

