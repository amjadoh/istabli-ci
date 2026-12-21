import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { root, PROJECT } from "./env.mjs";
import { checkLoginBuild } from "./check-login-build.mjs";
import { startProxy } from "./serve.mjs";

const out = join(root,"store-assets");
const url = "http://127.0.0.1:24710";
export const captions = {
  ar:["نظرة شاملة على إسطبلك اليوم","كشف حساب كل مالك بوضوح","مخزون التغذية والمستلزمات","حجز الزائر لزيارة أو خدمة","تعليمات مصوّرة بالعربية والإنجليزية"],
  en:["Your stable at a glance","Clear owner account statements","Feed and supplies inventory","Visitor bookings made simple","Illustrated help, Arabic and English"]
};
export const screen = {viewport:{width:400,height:800},deviceScaleFactor:2.7,colorScheme:"dark",reducedMotion:"reduce"};
// إسطبلي: صور المتجر بلا شريط «بيانات تجريبية» وبلا زر الملاحظات العائم. يُحقن وقت الالتقاط وحده ولا يغيّر التطبيق.
// إسطبلي (٣٠ نوفمبر ٢٠٢٦): مسار الزر يُزال كله (display:none) لا يُخفى فقط، وإلا بقي مكانه شريطًا فارغًا فوق شريط التنقل في الصورة.
export const captureStyle = ".sample-banner{display:none!important}.feedback-launcher-lane{display:none!important}";
export function assertLocal(env, config) {
  assert.equal(PROJECT,"demo-stables");
  assert.equal(env.EMULATOR_CONFIG,"../firebase.ui.json");
  for(const key of ["GCLOUD_PROJECT","GOOGLE_CLOUD_PROJECT"]) if(env[key]) assert.equal(env[key],PROJECT);
  for(const [name,key] of [["firestore","FIRESTORE_EMULATOR_HOST"],["auth","FIREBASE_AUTH_EMULATOR_HOST"]]) {
    const {host,port}=config.emulators[name];
    assert.equal(host,"127.0.0.1");
    assert.equal(env[key],host+":"+port);
  }
  assert.equal(config.emulators.functions.host,"127.0.0.1");
}
export function pngSize(buffer,width,height) {
  assert.equal(buffer.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
  assert.equal(buffer.toString("ascii",12,16),"IHDR");
  assert.equal(buffer.readUInt32BE(16),width);
  assert.equal(buffer.readUInt32BE(20),height);
}
async function prepare(lang) {
  const {signIn}=await import("./emulator-client.ts");
  const {DEMO_ACCOUNTS}=await import("../src/demo-accounts.ts");
  const login=sub=>signIn(DEMO_ACCOUNTS.find(a=>a.sub===sub));
  const manager=await login("demo-founder"), visitor=await login("demo-visitor"), platform=await login("demo-platform");
  const name=lang==="ar"?"إسطبل الريان":"Al Rayyan Stable";
  const description=lang==="ar"?"إسطبل عائلي شمال الرياض، يستقبل الخيل العربية للإيواء وركوب الخيل. حظائر مظللة ومكيفة، وميدان رملي مضاء للتمرين المسائي، وطبيب بيطري يزور أسبوعيًا. نقدم دروس ركوب للمبتدئين والأطفال بإشراف مدرب معتمد.":"A family stable in northern Riyadh offering boarding and riding for Arabian horses. Shaded, air-conditioned stalls, a floodlit sand arena for evening exercise, and weekly veterinary visits. A certified instructor teaches beginners and children.";
  const {stableId}=await manager.call("createStable",{requestId:"store-shots-"+lang,name,city:lang==="ar"?"الرياض":"Riyadh"});
  manager.use(stableId);
  await manager.call("ensureProfile",{language:lang});
  const sample=action=>manager.call("sampleData",{stableId,action,language:lang});
  if(!(await sample("status")).active) await sample("fill");
  const {getDoc,doc}=await import("firebase/firestore");
  const {businessDay}=await import("../functions/src/dates.ts");
  const period=businessDay(new Date().toISOString()).slice(0,7);
  assert.ok((await getDoc(doc(manager.db,manager.path("financialPeriods/"+period)))).exists(),"شغّل الالتقاط على محاكي اختبار جديد لهذا الشهر");
  const {getDocs,collection}=await import("firebase/firestore");
  const horse=(await getDocs(collection(manager.db,manager.path("horses")))).docs.find(d=>d.id.endsWith("-horse-najmah"));
  assert.ok(horse,"لم يُعثر على خيل السداد الجزئي");
  const info=await manager.call("stablePage",{action:"get"});
  if(!info.page.live) {
    if(info.page.request?.status!=="pending") {
      await manager.call("stablePage",{action:"save",description,reception:"open",publishWhatsapp:false});
      await manager.call("stablePage",{action:"submit"});
    }
    const {page}=await manager.call("stablePage",{action:"get"});
    await platform.call("platformAdmin",{action:"decide",stableId,version:page.request.version,approve:true});
  }
  await visitor.call("joinAsVisitor",{stableId});
  const {deleteApp}=await import("firebase/app");
  await Promise.all([manager,visitor,platform].map(client=>deleteApp(client.db.app)));
  return {name,horse:horse.data().name};
}
async function capture(browser,lang,stable,visitor) {
  const en=lang==="en", tr=(ar,latin)=>en?latin:ar;
  const ctx=await browser.newContext({...screen,locale:en?"en-US":"ar-SA",timezoneId:"Asia/Riyadh",serviceWorkers:"block"});
  try {
    await ctx.route(/^https?:/,r=>new URL(r.request().url()).origin===url?r.continue():r.abort());
    await ctx.addInitScript(({lang,version})=>{
      localStorage.setItem("stables.language",lang);localStorage.setItem("stables.theme",sessionStorage.getItem("store.theme")||"dark");
      localStorage.setItem("stables.release.read."+version,"yes");
      localStorage.setItem("stables.tour.qa","9999");
    },{lang,version:JSON.parse(await readFile(join(root,"package.json"),"utf8")).version});
    const p=await ctx.newPage();
    p.setDefaultTimeout(60000);
    const btn=(name)=>p.getByRole("button",{name,exact:true});
    await p.goto(url);
    // إسطبلي (الجولة ٢٥): توحيد المسميات: زر الرأس «تسجيل الدخول» (كان «دخول الأعضاء»)، وشريط التنقل للزائر فيه زر بالاسم نفسه، فيُحدَّد زر الرأس بصنفه.
    const enter=p.locator(".header-login");
    // First-run overlays may be displayed again after switching membership.
    await p.addLocatorHandler(p.locator(".tour-skip"),async button=>button.click());
    await enter.click();
    const label=visitor?tr("زائر","Visitor"):tr("مالك الإسطبل","Stable owner");
    await p.locator(".demo-logins").getByRole("button",{name:new RegExp("^"+label+" ·")}).click();
    const picker=p.getByRole("main").getByRole("button",{name:new RegExp("^"+stable.name)});

    await picker.or(p.locator("header .brand b").filter({hasText:stable.name})).first().waitFor();
    if(await picker.isVisible()) await picker.click();
    await p.locator("header .brand b").filter({hasText:stable.name}).waitFor();
    const tab=id=>p.locator('[data-tour-tab="'+id+'"]').click();
    let theme="dark";
    async function shot(i,target) {
      await target.first().waitFor();
      await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(im=>im.getBoundingClientRect().top<innerHeight && im.getBoundingClientRect().bottom>0).map(im=>im.decode().catch(()=>{})));});
      assert.equal(await p.locator("html").getAttribute("lang"),lang);
      assert.equal(await p.locator("html").getAttribute("data-theme"),theme);
      const bytes=await p.screenshot({animations:"disabled",style:captureStyle});
      pngSize(bytes,1080,2160);
      await writeFile(join(out,lang,(i+1)+"-"+captions[lang][i]+".png"),bytes);
    }
    if(visitor) {
      await tab("services");
      await p.locator("section.card").filter({hasText:tr("ركوب الخيل للمبتدئين","Beginner riding")}).getByRole("button",{name:tr("احجز موعدًا","Book a visit")}).click();
      // إسطبلي (٣٠ نوفمبر): نموذج الحجز يحل محل قائمة الخدمات وتبقى الصفحة عند موضع زر «احجز موعدًا»، فكانت اللقطة تبدأ من منتصف البطاقة.
      // نرجع إلى أعلى الصفحة فتظهر بطاقة الحجز كاملة من عنوانها.
      await p.locator(".svc-slots button").first().waitFor();
      // إسطبلي (الجولة ٢٥): المحتوى يتمرر تحت رأس ثابت، فكان أعلى البطاقة مختبئًا خلفه مع أن موضعها داخل الشاشة.
      // نمرر بحيث يبدأ عنوان البطاقة تحت الرأس مباشرة، ونقيس من أسفل الرأس لا من أعلى الشاشة.
      await p.locator(".svc-days").evaluate(el=>{
        const card=el.closest("section"),head=document.querySelector(".app>header");
        const delta=()=>card.getBoundingClientRect().top-(head?head.getBoundingClientRect().bottom:0)-12;
        for(const s of [document.querySelector(".app>main"),document.scrollingElement]) if(s&&Math.abs(delta())>1) s.scrollBy({top:delta(),behavior:"instant"});
      });
      await p.waitForTimeout(200);
      const placed=await p.locator(".svc-days").evaluate(el=>{const r=el.closest("section").getBoundingClientRect(),h=document.querySelector(".app>header")?.getBoundingClientRect().bottom||0;return {top:Math.round(r.top-h),title:r.top>=h};});
      assert.ok(placed.title&&placed.top<40,"بطاقة الحجز لا تبدأ تحت الرأس مباشرة: "+JSON.stringify(placed));
      await shot(3,p.locator(".svc-slots button"));
      return;
    }
    await tab("dashboard");
    await p.locator(".sample-banner").waitFor();
    await shot(0,p.getByRole("button",{name:new RegExp(tr("مخزون عاجل","Urgent inventory alerts"))}));
    await tab("expenses");
    await btn(tr("الدفعات المستلمة","Payments received")).click();
    await btn(tr("الاستحقاقات","Dues")).click();
    await p.locator('[data-tour="collect-card"]').filter({has:p.getByRole("heading",{name:stable.horse,exact:true})}).getByRole("button",{name:tr("كشف الحساب والدفعات","Account statement and payments") /* إسطبلي (الجولة ٣٢، A-02، الصف 154): الزر «كشف الحساب والدفعات»، كان «كشف الحساب» */}).click();
    const dialog=p.getByRole("dialog",{name:tr("كشف الحساب والدفعات","Account statement and payments") /* إسطبلي (الجولة ٣٢، A-08، الصف 157): عنوان نافذة الكشف، كان «كشف حساب الخيل» */});
    await shot(1,dialog);
    await dialog.getByRole("button",{name:/^(رجوع|Back|إغلاق|Close)$/}).first().click();
    await tab("inventory");
    await shot(2,p.getByText(tr("برسيم","Alfalfa"),{exact:true}));
    // إسطبلي (٣٠ نوفمبر): صور التعليمات مأخوذة بالمظهر الفاتح (scripts/help-shots.cjs)، فكانت لقطة المتجر تخلط صورة فاتحة داخل مظهر داكن.
    // لقطة التعليمات وحدها بالمظهر الفاتح كاملًا: صورة واحدة بمظهر واحد.
    await p.evaluate(()=>sessionStorage.setItem("store.theme","light"));
    await p.emulateMedia({colorScheme:"light"});
    await p.reload();
    await picker.or(p.locator("header .brand b").filter({hasText:stable.name})).first().waitFor();
    if(await picker.isVisible()) await picker.click();
    await p.locator("header .brand b").filter({hasText:stable.name}).waitFor();
    theme="light";
    await p.locator(".account-menu-toggle").click();
    await btn(tr("التعليمات","Help")).click();
    await p.locator(".illustrated-help summary").first().click();
    const illustration=p.locator(".help-shot img");
    await illustration.evaluate(im=>im.decode());
    await shot(4,illustration);
  } finally { await ctx.close(); }
}
async function feature(browser,lang) {
  const brand=JSON.parse(await readFile(join(root,"brand.json"),"utf8"));
  // إسطبلي (الجولة ٢٨): صورة المتجر بالشعار الداكن (الحصان في الحذوة) على لون القهوة.
  const logo=(await readFile(join(root,"public/brand/logo-dark.webp"))).toString("base64");
  const font=(await readFile(join(root,"node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff2"))).toString("base64");
  const p=await browser.newPage({viewport:{width:1024,height:500},deviceScaleFactor:1});
  try {
    const colors=brand.colors.dark,ar=lang==="ar";
    await p.setContent(`<html lang="${lang}" dir="${ar?"rtl":"ltr"}"><style>@font-face{font-family:Brand;src:url(data:font/woff2;base64,${font})}*{box-sizing:border-box}body{margin:0;background:${colors.paper};color:${colors.ink};height:100vh;display:flex;align-items:center;justify-content:center;gap:42px;font:700 32px Brand,Arial,sans-serif}img{width:310px}h1{font-size:76px;margin:0}p{color:${colors.accent};margin:0}</style><img src="data:image/webp;base64,${logo}"><section><h1></h1><p></p></section></html>`);
    await p.evaluate(async ({name,tagline})=>{document.querySelector("h1").textContent=name;document.querySelector("p").textContent=tagline;await document.fonts.ready;await document.images[0].decode();},{name:ar?brand.name:brand.latinName,tagline:ar?brand.tagline:brand.latinTagline});
    const bytes=await p.screenshot();pngSize(bytes,1024,500);
    await writeFile(join(out,"feature-"+lang+".png"),bytes);
  } finally {await p.close();}
}
async function main() {
  assertLocal(process.env,JSON.parse(await readFile(join(root,"firebase.ui.json"),"utf8")));
  checkLoginBuild(join(root,".test-dist"),true);
  const proxy=await startProxy({port:24710,config:"firebase.ui.json",app:".test-dist"});
  try {
    const browser=await createRequire(import.meta.url)("./ui-harness.cjs").launchBrowser();
    try {
      for(const lang of ["ar","en"]) {
        const stable=await prepare(lang);
        await mkdir(join(out,lang),{recursive:true});
        await capture(browser,lang,stable,false);
        await capture(browser,lang,stable,true);
        await feature(browser,lang);
      }
    } finally {await browser.close();}
  } finally {proxy.close();}
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))
  await main();

