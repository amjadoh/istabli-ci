// فحص محلي للتطبيق بعرض هاتف. يتصل بخادم عينات Vite وحده.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {launchBrowser,startVite,textZoom,amountFaults,restoreAmounts}=require("./ui-harness.cjs");
const output=path.resolve(process.env.QA_OUTPUT||"qa-results");fs.mkdirSync(output,{recursive:true});
const base=process.env.QA_BASE_URL||"http://127.0.0.1:24497";
// إسطبلي: أسماء الأقسام في الشريط مطابقة للقاموس.
// إسطبلي (الجولة ٣٣، D-11): زر الضيف الأول في الشريط «الرئيسية» (كان «الترحيب»).
const roles={admin:["الرئيسية","الخيل","المخزون","الخدمات والحجوزات","المالية"],employee:["الرئيسية","الخيل","المخزون","الخدمات والحجوزات","المالية"],owner:["الرئيسية","خيلي","دليل الإسطبلات","الخدمات والحجوزات","حسابي"],visitor:["الخدمات والحجوزات","حجوزاتي","دليل الإسطبلات","حسابي"],guest:["الرئيسية","دليل الإسطبلات","تسجيل الدخول"]};
// إسطبلي (الجولة ٢٥): زر الضيف في شريط التنقل «تسجيل الدخول» (كان «الدخول»)، بالاسم نفسه في الرأس (dl/glossary.md).
const STATUS_BAR=27, WIDTHS=[320,360,412], ZOOMS=[1,1.3,2], AMOUNTS=["1,234,567.89","-1,234,567.89"];
/** إسطبلي (الجولة السابعة): أعطال الشكل بعرض 320 و360 و412 وخط 1.0 و1.3 و2.0، ومعها شريط حالة الجوال. تُجمع كلها ثم تُعرض. */
async function phoneLayout(browser){
  const faults=[], expect=(ok,text)=>{if(!ok)faults.push(text);};
  for(const width of WIDTHS){
    const page=await browser.newPage({locale:"ar-SA",viewport:{width,height:844},isMobile:true,hasTouch:true});
    page.on("pageerror",e=>faults.push("خطأ صفحة: "+e.message));
    await page.route("**/*",r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
    await page.clock.install({time:new Date("2026-11-20T09:00:00Z")});
    await page.addInitScript(v=>{localStorage.setItem("stables.release.read."+v,"yes");if(self===top)addEventListener("DOMContentLoaded",()=>document.documentElement.style.setProperty("--safe-area-inset-top","27px"));},require("../package.json").version);
    const nav=page.getByRole("navigation",{name:"التنقل الرئيسي"});
    const open=async(role,extra="")=>{await page.goto(base+"/tests/ui/app.html?scenario=services&serviceDay=1&ownerLedger=1&audit=1&headerLogo=1&round7=1&role="+role+extra);await nav.waitFor();};
    const shot=name=>page.screenshot({path:path.join(output,`round7-${name}-${width}.png`)});
    // 80: كل مبلغ كامل في سطر واحد داخل مربعه.
    const amounts=async name=>{
      for(const zoom of ZOOMS)for(const amount of AMOUNTS){
        await textZoom(page,zoom);
        const {seen,faults:found}=await amountFaults(page,amount);
        expect(seen>0,`${name}: لا مبلغ`);
        for(const x of new Set(found))faults.push(`80 · ${name} · عرض ${width} · خط ${zoom} · ${amount} · ${x}`);
        await page.evaluate(()=>{const top=[...document.querySelectorAll("dialog[open]")].at(-1)||document;top.querySelector(".hf-tiles,.hc-tiles,.finance-mini-grid,.account-balance,.chart")?.scrollIntoView({block:"center"});});
        if(zoom===1.3 || width===412)await shot(`amounts-${name}-${zoom}${amount[0]==="-"?"-negative":""}`);
        await restoreAmounts(page);
      }
      await textZoom(page,1);
    };
    for(const role of ["admin","employee","owner"]){
      await open(role);
      if(role==="owner")await page.locator(".owner-due summary").click();
      await amounts(role+"-home");
      // 72: شعار الإسطبل واسمه واسم العضو تحت شريط حالة الجوال وداخل الرأس.
      for(const zoom of ZOOMS){
        await textZoom(page,zoom);
        const head=await page.evaluate(()=>{const box=q=>document.querySelector(q).getBoundingClientRect();return{avatar:Math.min(box(".app > header .stable-avatar").top,box(".app > header .stable-id").top),name:Math.max(box(".app > header .stable-avatar").bottom,box(".app > header .stable-id").bottom),header:box(".app > header").bottom};});
        expect(head.avatar>=STATUS_BAR+3 && head.name<=head.header,`72 · عرض ${width} · خط ${zoom}: ${JSON.stringify(head)}`);
        if(role==="admin")await shot("header-"+zoom);
      }
      await textZoom(page,1);
      await nav.getByRole("button",{name:role==="owner"?"خيلي":"الخيل",exact:true}).click();
      if(role==="admin"){
        await page.locator(".search input").focus();
        expect(await page.locator(".search").evaluate(el=>getComputedStyle(el).outlineStyle==="solid" && parseFloat(getComputedStyle(el).outlineWidth)>=2),"إطار تركيز خانة البحث");
        await shot("search-focus");
      }
      await amounts(role+"-horses");
      await page.locator(".horse-card").filter({hasText:"نجمة"}).click();
      const card=page.locator("dialog[open]");await card.waitFor();
      await amounts(role+"-horse-card");
      if(role==="admin"){
        // 88: «رجوع» سطر واحد مع اسم خيل طويل.
        for(const zoom of ZOOMS){
          await textZoom(page,zoom);
          const lines=await card.evaluate(d=>{d.querySelector(".modal-heading h2").textContent="الشقراء بنت الريح العاصفة من مربط الخالدية";const b=d.querySelector(".modal-heading button"),r=document.createRange();r.selectNodeContents([...b.childNodes].find(n=>n.nodeType===3&&n.textContent.trim()));/* إسطبلي (T-155): أسطر الكلمة، لا أيقونة السهم بجانبها */return new Set([...r.getClientRects()].map(x=>Math.round(x.top))).size;});
          expect(lines===1,`88 · عرض ${width} · خط ${zoom}: «رجوع» في ${lines} أسطر`);await shot("back-"+zoom);
        }
        await textZoom(page,1);
      }
      await card.getByRole("button",{name:"كشف الحساب والدفعات",exact:true}).click();
      await page.getByRole("dialog",{name:"كشف الحساب والدفعات",exact:true}).waitFor();
      await amounts(role+"-statement");
    }
    // 74 و92: شريط المواعيد الملغاة وطلب عليه شارتان عند مالك الخيل.
    await nav.waitFor();await open("owner");
    await nav.getByRole("button",{name:"خيلي",exact:true}).click();await page.getByRole("button",{name:"طلباتي"}).click();
    for(const zoom of ZOOMS){
      await textZoom(page,zoom);
      const lines=await page.evaluate(()=>{const count=el=>{const r=document.createRange();r.selectNodeContents(el);return new Set([...r.getClientRects()].map(x=>Math.round(x.top/6))).size;};
        const when=[...document.querySelectorAll('section[role="status"] li bdi')].find(x=>/17:00/.test(x.textContent));
        const name=[...document.querySelectorAll("section.card h2 bdi")].find(x=>x.textContent==="ياقوت");
        return{when:when?.textContent.replace(/[\u2066-\u2069]/g,""),whenLines:when&&count(when),nameLines:name&&count(name),fits:document.documentElement.scrollWidth<=innerWidth+1};});
      expect(lines.when==="22/11/2026 · 17:00" && lines.whenLines===1,`74 · عرض ${width} · خط ${zoom}: ${JSON.stringify(lines)}`);
      expect(lines.nameLines===1 && lines.fits,`92 · عرض ${width} · خط ${zoom}: ${JSON.stringify(lines)}`);
      await page.locator("h2",{hasText:"ياقوت"}).scrollIntoViewIfNeeded();await shot("requests-"+zoom);
    }
    // 78: خيارا نقل الملكية كل واحد بسطره، والضغط على نصه يختاره هو.
    await open("admin");await nav.getByRole("button",{name:"الخيل",exact:true}).click();
    await page.locator(".horse-card").filter({hasText:"نجمة"}).click();
    await page.locator("dialog[open]").getByRole("button",{name:"تعديل",exact:true}).click();
    await page.locator('dialog[open] select:has(option[value="qa_next"])').selectOption("qa_next");
    const transfer=page.locator(".owner-transfer");await transfer.waitFor();
    for(const zoom of ZOOMS){
      await textZoom(page,zoom);
      const rows=await transfer.locator("label").evaluateAll(all=>all.map(x=>{const r=x.getBoundingClientRect(),i=x.querySelector("input").getBoundingClientRect();return{top:r.top,bottom:r.bottom,left:r.left,right:r.right,input:i.width};}));
      expect(rows.length===2 && rows[1].top>=rows[0].bottom-1 && rows.every(r=>r.bottom-r.top>=43 && r.input>=18 && r.left>=0 && r.right<=width),`78 · عرض ${width} · خط ${zoom}: ${JSON.stringify(rows)}`);
      await transfer.scrollIntoViewIfNeeded();
      for(const [at,value] of [[1,"keep"],[0,"move"]]){
        const box=await transfer.locator("label").nth(at).boundingBox();
        await page.mouse.click(box.x+box.width/3,box.y+box.height/2);
        expect(await transfer.locator("input:checked").evaluate(x=>x.value).catch(()=>"")===value,`78 · عرض ${width} · خط ${zoom}: الضغط على ${value}`);
      }
      await shot("transfer-"+zoom);
    }
    // 89: أزرار المستلمين داخل البطاقة.
    await page.goto(base+"/tests/ui/app.html?scenario=primary-notifications&primary=1");await nav.waitFor();
    await page.locator(".app > header .icon-button").click();
    const groups=page.locator(".management-message-composer .tabs");await groups.waitFor();
    for(const zoom of ZOOMS){
      await textZoom(page,zoom);
      const out=await groups.evaluate(el=>{const card=el.getBoundingClientRect();return[...el.querySelectorAll("button")].filter(b=>{const r=document.createRange();r.selectNodeContents(b);return[...r.getClientRects(),b.getBoundingClientRect()].some(x=>x.left<card.left-1||x.right>card.right+1);}).map(b=>b.textContent);});
      expect(!out.length,`89 · عرض ${width} · خط ${zoom}: ${out.join("، ")}`);await groups.scrollIntoViewIfNeeded();await shot("recipients-"+zoom);
    }
    await page.close();
  }
  assert.deepEqual(faults,[],faults.length+" من أعطال الشكل:\n"+faults.join("\n"));
  console.log("المبالغ والرأس والنماذج سليمة بعرض "+WIDTHS.join(" و")+" وخط "+ZOOMS.join(" و"));
}
async function main(){
  const server=await startVite(base,"/tests/ui/app.html");
  let browser;
  try{
    browser=await launchBrowser();
    const page=await browser.newPage({locale:"ar-SA", viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/*",r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
    await page.clock.install({time:new Date("2026-11-20T09:00:00Z")});
    await page.addInitScript(v=>localStorage.setItem("stables.release.read."+v,"yes"),require("../package.json").version);
    for(const [role,names] of Object.entries(roles)){
      await page.goto(base+"/tests/ui/app.html?scenario="+(role==="guest"?"tour-guest":"services")+"&serviceDay=1&role="+role);
      const nav=page.getByRole("navigation",{name:"التنقل الرئيسي"});await nav.waitFor();
      assert.deepEqual(await nav.locator("button").allTextContents(),names);
      if(role==="admin"||role==="employee"){
        assert.equal(await page.getByRole("heading",{name:/الحركة المالية لشهر/}).count(),Number(role==="admin"));
        // إسطبلي (الجولة ٢٥): قرار أمجد د٤: العداد «خدمات تنتظر التأكيد».
        await page.getByRole("button",{name:/خدمات تنتظر التأكيد/}).click();
        const row=page.locator("section.card").filter({has:page.getByRole("heading",{name:/التمشية الآلية/})});
        // إسطبلي (C-18): التأكيد ضغطة واحدة، بلا «حفظ التنفيذ».
        await row.getByRole("button",{name:"تأكيد التنفيذ"}).click();
        await page.waitForFunction(()=>window.__stablesQA().horses.find(h=>h.id==="qa_horse").serviceCharges.some(c=>c.source==="scheduled" && !c.pending && c.amount===250));
        await nav.getByRole("button",{name:"المالية"}).click();
        assert.equal(await page.locator(".page-back").count(),0);
        assert.equal(await page.getByRole("button",{name:"المصروفات",exact:true}).getAttribute("aria-pressed"),"true");
        if(role==="admin"){await page.getByRole("button",{name:"التقارير",exact:true}).click();await page.getByRole("heading",{name:"صافي كل خيل"}).waitFor();const summary=page.getByRole("region",{name:"الحركة المالية"});await summary.getByRole("heading",{name:/تقرير.*حتى تاريخ/}).waitFor();assert.equal(await summary.locator("progress").count(),0);}
        await nav.getByRole("button",{name:"المخزون"}).click();await page.getByRole("heading",{name:/المستلزمات/}).waitFor();
      }
      if(role==="visitor"){
        await page.getByRole("button",{name:"احجز موعدًا",exact:true}).first().click();
        assert.ok(await page.locator(".svc-slots button:enabled").count() > 0);
        await nav.getByRole("button",{name:"حسابي"}).click();
        assert.equal(await page.locator("main").getByText("زائر",{exact:true}).count(),1);
      }
      if(role==="owner"){
        await nav.getByRole("button",{name:"الخدمات والحجوزات"}).click();await page.getByRole("button",{name:"طلب إضافة خدمة"}).click();
        // D-142: خدمة بسعر للمرة لا يُرسل طلبها قبل اختيار عدد المرات.
        const times=page.getByLabel(/كم مرة في الشهر/);if(await times.count())await times.selectOption("1");
        await page.getByRole("button",{name:"إرسال الطلب",exact:true}).click();
        await page.waitForFunction(()=>window.__stablesQA().registrationRequests.some(r=>r.requestType==="service_add" && r.status==="pending"));
        await nav.getByRole("button",{name:"خيلي"}).click();await page.getByRole("button",{name:"طلباتي"}).click();
        await page.getByRole("heading",{name:/إضافة خدمة/}).waitFor();
        await nav.getByRole("button",{name:"دليل الإسطبلات"}).click();await page.getByRole("heading",{name:"دليل الإسطبلات"}).waitFor();
        await page.getByRole("link",{name:"الموقع على الخريطة"}).first().waitFor();
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      console.log("اجتاز المستخدم",names.join(" / "));
    }
    await page.goto(base+"/tests/ui/account.html");await page.getByRole("button",{name:"تسجيل دفعة"}).click();
    // إسطبلي (الجولة ٣٣، ورقة العين ٣٢ وم١-05): «المبلغ المستلم (ر.س)» وزر النموذج «حفظ» (كانا «(ريال)» و«تأكيد استلام المبلغ»).
    await page.getByRole("button",{name:"سداد جزئي",exact:true}).click();await page.getByLabel("المبلغ المستلم (ر.س)").fill("١٢٥٫٥٠");
    await page.locator("form").getByRole("button",{name:"حفظ",exact:true}).click();await page.waitForFunction(()=>window.__accountQA().income.some(r=>r.amount===125.5));
    assert.deepEqual(errors,[]);console.log("حُفظت ١٢٥٫٥٠ ر.س بالهللة");
    await phoneLayout(browser);
  }finally{await browser?.close();server?.kill();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
