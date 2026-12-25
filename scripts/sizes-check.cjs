// فحص محلي (T-039، D-075): كل قسم بعد الدخول بأربع مقاسات وخطين ومظهرين. يتصل بخادم عينات Vite وحده. تُجمع الأعطال كلها ثم تُعرض.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {launchBrowser,startVite,textZoom}=require("./ui-harness.cjs");
const output=path.resolve(process.env.QA_OUTPUT||"qa-results");fs.mkdirSync(output,{recursive:true});
const base=process.env.QA_BASE_URL||"http://127.0.0.1:24497";
/** QA_SIZES=320,768 لإعادة مقاس بعد إصلاحه؛ والفحص الكامل بلا تحديد. */
const SIZES=[[320,700],[360,780],[390,844],[768,1024]].filter(([w])=>!process.env.QA_SIZES||process.env.QA_SIZES.split(",").includes(String(w))),ZOOMS=[1,1.3],THEMES=["light","dark"],ROLES=["admin","employee","owner","visitor"];
/** أصغر ارتفاع زر مقصود اليوم 34 (svc-small). ما تحته عطل؛ والأكبر يقرره التصميم الجديد. */
const MIN_TOUCH=32;
/** داخل الصفحة: تمرير أفقي، وعنصر يخرج عن الشاشة، ونص مقصوص داخل زر، وزر أصغر من الحد. */
const faultsIn=(minTouch)=>{
  const root=[...document.querySelectorAll("dialog[open]")].at(-1)||document.body,out=[];
  // الصفحة نفسها تُمرَّر عموديًا داخل main، فيصير تمريرها الأفقي ممكنًا بلا قصد: ليست شريطًا يُسحب.
  const page=document.querySelector("main"),stop=el=>!el||el===root||el===page;
  if(page&&page.scrollWidth>page.clientWidth+1)out.push("تمرير أفقي داخل الصفحة "+page.scrollWidth);
  if(document.documentElement.scrollWidth>innerWidth+1)out.push("تمرير أفقي "+document.documentElement.scrollWidth);
  const label=el=>(el.textContent||el.getAttribute("aria-label")||el.tagName).trim().slice(0,30);
  for(const el of root.querySelectorAll("button,a,input,select,textarea,h1,h2,h3,b,small,p")){
    const r=el.getBoundingClientRect(),style=getComputedStyle(el);
    // عرض بكسل واحد = نص لقارئ الشاشة وحده.
    if(r.width<2||r.height<2||style.visibility==="hidden")continue;
    // شريط يُسحب أفقيًا عن قصد (overflow-x) يخرج ما فيه عن الشاشة.
    let scroller=el.parentElement;while(!stop(scroller)&&!/auto|scroll/.test(getComputedStyle(scroller).overflowX))scroller=scroller.parentElement;
    if(stop(scroller)&&(r.left<-1||r.right>innerWidth+1))out.push("خرج عن الشاشة: "+label(el));
    if(el.tagName==="BUTTON"){
      if(el.scrollWidth>el.clientWidth+1)out.push((style.overflow==="visible"?"نص أعرض من زره: ":"نص مقصوص: ")+label(el));
      if(r.height<minTouch-.5)out.push("زر ارتفاعه "+Math.round(r.height)+": "+label(el));
    }
  }
  return [...new Set(out)];
};
async function main(){
  const server=await startVite(base,"/tests/ui/app.html"),faults=[];let browser;
  try{
    browser=await launchBrowser();
    for(const [width,height] of SIZES)for(const theme of THEMES){
      const page=await browser.newPage({locale:"ar-SA",viewport:{width,height},isMobile:true,hasTouch:true});
      page.on("pageerror",e=>faults.push(`خطأ صفحة ${width} ${theme}: ${e.message}`));
      await page.route("**/*",r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
      await page.clock.install({time:new Date("2026-11-20T09:00:00Z")});
      await page.addInitScript(({v,theme})=>{localStorage.setItem("stables.release.read."+v,"yes");localStorage.setItem("stables.theme",theme);},{v:require("../package.json").version,theme});
      for(const role of ROLES){
        await page.goto(base+"/tests/ui/app.html?scenario=services&serviceDay=1&ownerLedger=1&role="+role);
        const nav=page.getByRole("navigation",{name:"التنقل الرئيسي"});await nav.waitFor();
        // المظهر المطلوب مرسوم فعلًا (App.tsx يكتبه على html من المحفوظ)، وإلا مرّ الفحص على الفاتح مرتين وقال «بالمظهرين».
        await page.waitForFunction(want=>document.documentElement.dataset.theme===want,theme);
        if(role===ROLES[0]){
          // الفحص نفسه يُفحص: زر مزروع خارج الشاشة وأقصر من الحد ونصه مقصوص يجب أن يظهر بأعطاله، وإلا فقائمة فارغة لا تعني شيئًا.
          await page.evaluate(()=>{const b=document.createElement("button");b.id="qa-planted";b.textContent="مزروع مزروع مزروع";b.style.cssText="position:absolute;top:0;left:-20px;width:40px;height:12px!important;min-height:0!important;padding:0;overflow:hidden;white-space:nowrap";document.querySelector("main").append(b);});
          const planted=await page.evaluate(faultsIn,MIN_TOUCH);
          for(const kind of ["تمرير أفقي داخل الصفحة","خرج عن الشاشة: مزروع","نص مقصوص: مزروع","زر ارتفاعه 12: مزروع"])assert.ok(planted.some(x=>x.startsWith(kind)),`الفحص لا يرى العطل «${kind}»: ${planted.join("، ")}`);
          await page.evaluate(()=>document.querySelector("#qa-planted").remove());
        }
        // بالترتيب لا بالاسم: لو أُضيفت شارة عدد على زر لا ينتظر الفحص اسمًا غير موجود فيتوقف قبل كتابة القائمة.
        const buttons=nav.locator("button"),count=await buttons.count();
        for(let i=0;i<count;i++){
          const name=((await buttons.nth(i).textContent())||"").trim();
          await buttons.nth(i).click();
          const scan=async where=>{
            for(const zoom of ZOOMS){
              await textZoom(page,zoom);
              const found=await page.evaluate(faultsIn,MIN_TOUCH);
              for(const fault of found)faults.push(`${role} · ${where} · ${width} · خط ${zoom} · ${theme} · ${fault}`);
              if(found.length||(zoom===1.3&&(width===320||width===768)))await page.screenshot({path:path.join(output,`sizes-${role}-${i}${where===name?"":"-card"}-${width}-${zoom}-${theme}.png`)});
            }
            await textZoom(page,1);
          };
          await scan(name);
          if(/^(الخيل|خيلي)/.test(name)){
            const first=page.locator(".horse-card").first();
            // بيانات العينات فيها خيل لكل دور يدخل هنا؛ القائمة الفاضية عطل يُكتب، لا انتظار ثلاثين ثانية ثم سقوط الفحص كله.
            if(!await first.count()){faults.push(`${role} · ${name} · ${width} · ${theme} · ولا بطاقة خيل`);continue;}
            await first.click();
            const card=page.locator("dialog[open]");await card.waitFor();await scan(name+" ← بطاقة خيل");
            await page.keyboard.press("Escape");await card.waitFor({state:"hidden"});
          }
        }
      }
      await page.close();
    }
    assert.deepEqual(faults,[],faults.length+" من أعطال المقاسات:\n"+faults.slice(0,80).join("\n"));
    console.log("كل الأقسام سليمة بعرض "+SIZES.map(x=>x[0]).join(" و")+" وخط "+ZOOMS.join(" و")+" بالمظهرين");
  }finally{
    // تُكتب دائمًا: لو وقف الفحص في النص يبقى ما جمعه.
    fs.writeFileSync(path.join(output,"sizes-faults.txt"),faults.join("\n"));
    await browser?.close();server?.kill();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
