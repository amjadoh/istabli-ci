// Isolated simulated startup timings. These are not handset performance claims.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { launchBrowser, startVite } = require("./ui-harness.cjs");
const output = path.resolve(process.env.QA_OUTPUT || "qa-results");
const base = process.env.QA_BASE_URL || `http://127.0.0.1:${process.env.QA_STARTUP_PORT || 5194}`;
const report = {scope:"Isolated simulated app startup; not a measurement on the user's phone",checks:[],measurements:[],errors:[]};
let server, browser;
fs.mkdirSync(output,{recursive:true});
async function check(name, fn) { await fn(); report.checks.push(name); console.log("PASS",name); }
async function open(parameters = {}, width = 390) {
  const context = await browser.newContext({locale:"ar-SA", viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  await context.route("**/*", route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  const page = await context.newPage();
  page.on("pageerror", e=>report.errors.push(e.message));
  await page.goto(base+"/tests/ui/startup.html?"+new URLSearchParams({scenario:"startup",...parameters}),{waitUntil:"domcontentloaded",timeout:90000});
  await page.waitForFunction(()=>!!window.__startupQA);
  return {page,context};
}
async function measurement(page, label) {
  const value = await page.evaluate(()=>window.__startupQA);
  report.measurements.push({label,...value});
  assert.equal(value.timings.googleEntryVisible,undefined,"A saved-session startup flashed the Google sign-in entry");
  return value;
}
async function noActions(page) {
  assert.equal(await page.getByRole("button",{name:"إضافة خيل",exact:true}).count(),0);
  // إسطبلي: زر الترحيب صار «دخول الأعضاء» (كان «دخول الأعضاء باستخدام Google») بعد إضافة الدخول بالبريد وكلمة المرور.
  // إسطبلي (الجولة ٢٥): توحيد المسميات: زر الدخول صار «تسجيل الدخول».
  assert.equal(await page.getByRole("button",{name:"تسجيل الدخول",exact:false}).count(),0);
  assert.equal(await page.locator(".quick-actions:visible, .home-finance:visible").count(),0);
}
(async()=>{
  server=await startVite(base,"/tests/ui/startup.html",{error:"Isolated startup server did not start"});
  browser=await launchBrowser();
  for(const width of [320,390,430]) {
    const {page,context}=await open({authDelay:"900",dataDelay:"1600",readyDelay:"2200",updateDelay:"300"},width);
    await check(`Branded startup fits RTL at ${width}px without a sign-in or financial-data flash`,async()=>{
      const progress=page.getByRole("progressbar",{name:"تقدم فتح إسطبلي"});
      await progress.waitFor();
      await noActions(page);
      const dimensions=await page.locator(".startup-screen").evaluate(e=>({direction:getComputedStyle(e).direction,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right,scroll:document.documentElement.scrollWidth,viewport:innerWidth}));
      assert.equal(dimensions.direction,"rtl");
      assert.ok(dimensions.left>=0&&dimensions.right<=width+1&&dimensions.scroll<=width+1,JSON.stringify(dimensions));
      await page.screenshot({path:path.join(output,`startup-${width}.png`)});
      await page.waitForFunction(()=>!!window.__startupQA.timings.dataArrived);
      await noActions(page);
      await page.locator(".home-finance").waitFor();
      const result=await measurement(page,`normal-${width}`);
      assert.ok(result.timings.dashboardVisible>=result.timings.financialReady);
      assert.ok(result.timings.dashboardVisible-result.timings.financialReady<700,"Ready app waited for an unnecessary animation delay");
      assert.ok(result.timings.logoVisible<result.timings.authReady,"Logo was not shown during session restoration");
    });
    await context.close();
  }
  // إسطبلي (الجولة ٢٥): حالة جديدة لتباين صندوق الخطأ في شاشة الفتح (كان فاتحًا تحت نص فاتح في الداكن).
  await check("صندوق الخطأ في شاشة الفتح مقروء في الداكن والفاتح",async()=>{
    for(const theme of ["dark","light"]){
      const {page,context}=await open({authDelay:"5000",dataDelay:"5000",readyDelay:"5000"});
      await page.locator(".startup-content").waitFor();
      const ratio=await page.evaluate(theme=>{
        window.__startupTheme(theme);
        const box=document.createElement("div");box.className="startup-recovery";
        box.innerHTML='<p class="notice error" role="alert">تعذر فتح التطبيق</p>';
        document.querySelector(".startup-content").append(box);
        const p=box.firstElementChild,cs=getComputedStyle(p);
        const rgb=s=>(s.match(/[0-9.]+/g)||[]).map(Number);
        const lum=c=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4;};return 0.2126*f(c[0])+0.7152*f(c[1])+0.0722*f(c[2]);};
        const a=lum(rgb(cs.color)),b=lum(rgb(cs.backgroundColor));
        return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
      },theme);
      assert.ok(ratio>=4.5,`تباين صندوق الخطأ في ${theme} ${ratio.toFixed(2)}`);
      await context.close();
    }
  });
  await check("Fast startup opens immediately after its actual prerequisites",async()=>{
    const {page,context}=await open({authDelay:"20",dataDelay:"50",readyDelay:"80",updateDelay:"40"});
    await page.locator(".home-finance").waitFor();
    const result=await measurement(page,"fast-ready");
    const last=result.timings.financialReady;
    assert.ok(result.timings.dashboardVisible-last<700,"Animation introduced a minimum startup wait");
    await context.close();
  });
  // إسطبلي: حالة خلو الحساب مكتوبة بالفصحى ولا تظهر قبل اكتمال الحساب.
  // إسطبلي: لا يَظهر صفر على المالك أثناء التحميل، وتظهر حالة الخلو بلا أحمر بعده.
  await check("المالك ينتظر اكتمال الحساب قبل عبارة الخلو",async()=>{
    const {page,context}=await open({emptyOwner:"1",authDelay:"40",dataDelay:"160",readyDelay:"1500"});
    await page.waitForFunction(()=>!!window.__startupQA.timings.dataArrived);
    assert.equal(await page.getByText("لا يوجد مبلغ حتى نهاية الشهر",{exact:true}).count(),0);
    // إسطبلي: بطاقة مالك الخيل «المستحق حتى اليوم» (غير المسدَّد مما حلّ)، لا «استحق» لوحة مالك الإسطبل.
    // إسطبلي (A-23): مالك بلا خيل ولا مبلغ: بطاقة واحدة «لا خيل بعد» بدل بطاقات أصفار، ولا تظهر هي أيضًا قبل اكتمال الحساب.
    const card=page.locator("main");
    await card.getByText("لا خيل بعد",{exact:true}).waitFor();
    assert.equal(await card.locator(".value-negative").count(),0);
    // إسطبلي: سجل دفعات المالك في تبويب خيلي.
    await page.getByRole("navigation",{name:"التنقل الرئيسي"}).getByRole("button",{name:"خيلي",exact:true}).click();
    // إسطبلي: تظهر حالة الدفعات الفارغة بالفصحى.
    // إسطبلي (الجولة ٢٩): بأرقام لاتينية كبقية الواجهة (كان «٦» هنديًا وحده بين أرقام لاتينية).
    await page.getByText("لم تُسجّل دفعات في آخر 6 أشهر",{exact:true}).waitFor();
    assert.equal(await page.locator(".chart i").count(),0);
    await context.close();
  });
  await check("Horse deep links wait for complete financial data and open details stay current", async()=>{
    const {page,context}=await open({horse:"horse",earlyHorse:"1",authDelay:"60",dataDelay:"550",readyDelay:"900",updateDelay:"40"});
    await page.waitForFunction(()=>!!window.__startupQA.timings.earlyHorse);
    await page.waitForTimeout(80);
    assert.equal(new URL(page.url()).searchParams.get("horse"),"horse","Deep link consumed incomplete horse data");
    assert.equal(await page.getByRole("dialog",{name:"خيل تجريبي",exact:true}).count(),0);
    await noActions(page);
    const dialog=page.getByRole("dialog",{name:"خيل تجريبي",exact:true});
    await dialog.waitFor();
    assert.equal(new URL(page.url()).searchParams.get("horse"),null);
    const total=dialog.locator('[data-figure="cost"] b');
    const expected=await page.evaluate(()=>window.__startupExpectedHorseFinance().total);
    const text=()=>total.textContent().then(value=>String(value).replace(/[\u2066-\u2069]/g,""));
    assert.ok((await text()).includes(expected.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})),"Detail retained the partial startup financial snapshot");
    await page.evaluate(()=>window.__startupChangePrice());
    const revised=await page.evaluate(()=>window.__startupExpectedHorseFinance().total);
    assert.ok(revised>expected);
    await page.waitForFunction(expected=>{
      const row=document.querySelector('dialog [data-figure="cost"]');
      return row?.textContent.replace(/[\u2066-\u2069]/g,"").includes(expected);
    },revised.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}));
    await context.close();
  });
  // فحوص تحديث تطبيق أندرويد الإجباري حُذفت: إسطبلي تطبيق ويب يتحدث مع الصفحة، بلا متجر ولا تحميل نسخ.
  for(const state of ["waiting","blocked"]) await check(`Authentication ${state} keeps data hidden and offers recovery without a Google flash`,async()=>{
    const {page,context}=await open({authDelay:"60",authFailure:state,updateDelay:"30"});
    await page.getByRole("button",{name:"إعادة المحاولة",exact:true}).waitFor();
    await noActions(page);
    const result=await measurement(page,`auth-${state}`);
    assert.equal(result.timings.dashboardVisible,undefined);
    await context.close();
  });
  assert.deepEqual(report.errors,[]);
})().catch(e=>{report.errors.push(e.message);console.error(e.stack);process.exitCode=1;}).finally(async()=>{
  await browser?.close();server?.kill();
  fs.writeFileSync(path.join(output,"startup-timing.json"),JSON.stringify(report,null,2));
});
