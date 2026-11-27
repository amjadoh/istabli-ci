// Real app UI with command-generated, isolated accounting fixtures only.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {launchBrowser,startVite}=require("./ui-harness.cjs");
const base=process.env.QA_BASE_URL||`http://127.0.0.1:${process.env.QA_FOLLOWUP_PORT||5394}`;
const output=path.resolve(process.env.QA_OUTPUT||"qa-results");
const report={scope:"Isolated command-generated accounts; no production writes",checks:[],errors:[]};
const clean=s=>String(s).replace(/[\u2066-\u2069]/g,"");
let browser,server;
fs.mkdirSync(output,{recursive:true});
async function check(name,fn){await fn();report.checks.push(name);console.log("PASS",name);}
async function snapshot(page){return page.evaluate(()=>window.__stablesQA());}
async function fits(page,locator,width){
  const boxes=await locator.evaluate(e=>({direction:getComputedStyle(e).direction,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right,sw:e.scrollWidth,cw:e.clientWidth,documentWidth:document.documentElement.scrollWidth,viewport:innerWidth}));
  assert.equal(boxes.direction,"rtl");assert.ok(boxes.left>=0&&boxes.right<=width+1&&boxes.sw<=boxes.cw+1&&boxes.documentWidth<=boxes.viewport+1,JSON.stringify(boxes));
}
(async()=>{
  server=await startVite(base,"/tests/ui/app.html",{error:"Follow-up fixture server did not start"});
  browser=await launchBrowser();
  for(const width of [320,390,430]){
    const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
    await context.route("**/*",route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
    const page=await context.newPage();page.on("pageerror",e=>report.errors.push(e.message));
    await page.clock.install({time:new Date("2026-10-21T12:00:00Z")});
    const version=require("../package.json").version;
    await page.addInitScript(version=>localStorage.setItem("stables.release.read."+version,"yes"),version);
    await page.goto(base+"/tests/ui/app.html?scenario=follow-up");
    const today=page.getByRole("region",{name:"مهام اليوم",exact:true});
    const review=page.getByRole("region",{name:"مراجعة بيانات الحسابات",exact:true});
    const forecast=page.getByRole("region",{name:"توقع التحصيل والمدفوعات",exact:true});
    await page.locator(".daily-follow-up>summary").click();await today.waitFor();
    const baseline=await snapshot(page);
    await check(`Today's follow-up is compact and fits ${width}px RTL`,async()=>{
      for(const panel of [today,review,forecast])await fits(page,panel,width);
      assert.equal(await review.locator("details[open]").count(),0);
      assert.equal(await forecast.locator("details[open]").count(),0);
      assert.match(clean(await today.textContent()),/21\/10\/2026/);
      assert.equal(await today.locator('button[data-kind="stock"]').count(),0,"Future stockout must not become an instruction to buy today");
      assert.match(clean(await forecast.locator(".follow-up-collapse>summary").textContent()),/790\.00/);
      await page.locator(".daily-follow-up").screenshot({path:path.join(output,`follow-up-${width}.png`)});
    });
    await check(`Partial, prepaid and private horses are classified correctly at ${width}px`,async()=>{
      const due=today.locator('button[data-kind="today"]');
      const overdue=today.locator('button[data-kind="overdue"]');
      // Both start-of-period boardings were due on the 1st; the vet bill is due with the next cycle, not today.
      // إسطبلي: العدد والسداد على سطرين مستقلين مع وحدة المبلغ.
      assert.match(await today.locator(".task-banner > span").nth(1).innerText(),/تحصيل اليوم.*ر.س/);
      assert.match(clean(await today.locator(".task-total").textContent()),/1,550\.00/);
      assert.equal(await due.count(),0);
      assert.equal(await overdue.count(),2);
      assert.match(clean(await overdue.filter({hasText:"خيل دفعة جزئية"}).textContent()),/750\.00/);
      assert.match(clean(await overdue.filter({hasText:"خيل استحقاق اليوم"}).textContent()),/800\.00/);
      assert.equal(await today.getByRole("button",{name:/خيل استحقاق اليوم/}).count(),1);
      assert.equal(await today.getByRole("button",{name:/خيل دفعة جزئية/}).count(),1,"The vet bill is not a task before its cycle is due");
      assert.equal(await today.getByRole("button",{name:/خيل دفع مقدم|خيل ملك خاص/}).count(),0);
      await overdue.filter({hasText:"خيل دفعة جزئية"}).click();
      const account=page.getByRole("dialog",{name:"كشف حساب الخيل",exact:true});await account.waitFor();
      assert.match(clean(await account.textContent()),/خيل دفعة جزئية/);
      await account.getByRole("button",{name:"إغلاق",exact:true}).click();
      await page.getByRole("navigation",{name:"التنقل الرئيسي"}).getByRole("button",{name:"الرئيسية",exact:true}).click();
    });
    await check(`Forecast reconciles real payments once and stays independent from report month at ${width}px`,async()=>{
      if(!await page.locator(".daily-follow-up").getAttribute("open"))await page.locator(".daily-follow-up>summary").click();
      await forecast.locator(".follow-up-collapse>summary").click();
      const text=clean(await forecast.textContent());
      for(const number of ["790.00","340.00","1,850.00","1,400.00"])assert.ok(text.includes(number),number);
      await forecast.locator(".follow-up-details>summary").click();
      const detail=clean(await forecast.textContent());
      for(const number of ["1,250.00","910.00","1,200.00","200.00"])assert.ok(detail.includes(number),number);
      assert.ok(!clean(await forecast.locator(".follow-up-payables").textContent()).includes("شراء الرودس"),"Paid inventory was counted a second time as unpaid");
      assert.match(detail,/لا يشمل مشتريات جديدة/);assert.match(detail,/لا يمثل رصيد البنك/);
      await fits(page,forecast,width);
      await forecast.evaluate(e=>{const main=document.querySelector(".app>main");main.scrollTop+=e.getBoundingClientRect().top-main.getBoundingClientRect().top-12;});
      await page.screenshot({path:path.join(output,`cash-forecast-${width}.png`)});
      await forecast.evaluate(e=>{const main=document.querySelector(".app>main");main.scrollTop+=Math.max(0,e.getBoundingClientRect().bottom-main.getBoundingClientRect().bottom)+12;});
      await page.screenshot({path:path.join(output,`cash-forecast-${width}-bottom.png`)});
      // إسطبلي: منتقي الشهر ذو خيارات عربية وقيم شهرية ثابتة.
      await page.getByLabel("شهر التقرير",{exact:true}).selectOption("2026-09");
      assert.match(clean(await forecast.locator(".follow-up-collapse>summary").textContent()),/790\.00/);
      assert.match(clean(await today.textContent()),/21\/10\/2026/);
    });
    await check(`Review actions open existing forms without changing accounts at ${width}px`,async()=>{
      await review.locator("summary").click();
      const observation=review.getByRole("button",{name:/خيل ملك خاص بلا تغذية/});await observation.waitFor();
      await observation.click();
      const form=page.getByRole("dialog");await form.waitFor();
      await form.getByRole("button",{name:"إغلاق",exact:true}).click();
      assert.deepEqual(await snapshot(page),baseline,"Viewing daily follow-up or review changed saved accounts");
    });
    await check(`Inventory explains the exact providing date and preserves stock/financial records at ${width}px`,async()=>{
      await page.getByRole("navigation",{name:"التنقل الرئيسي"}).getByRole("button",{name:"المخزون",exact:true}).click();
      const needs=page.getByRole("region",{name:"ملخص احتياج المخزون",exact:true});
      const runway=page.getByRole("region",{name:"مدة توفر الصنف",exact:true});await runway.waitFor();
      // إسطبلي: الاحتياج صار حتى نهاية الشهر (كان حتى يوم 27): 21–31 أكتوبر لخيلين (4.4 ربطة) وخيل يدخل برنامجه آخر الشهر (0.8) = 5.2 ربطة × 30.
      assert.match(clean(await needs.textContent()),/156\.00/);
      assert.match(clean(await runway.textContent()),/22\/10\/2026/);
      assert.doesNotMatch(clean(await runway.textContent()),/مدة التوريد|اشترِ قبل/);
      await fits(page,runway,width);
      await runway.screenshot({path:path.join(output,`inventory-providing-${width}.png`)});
      assert.deepEqual(await snapshot(page),baseline);
    });
    await context.close();
  }
  await check("Incomplete historical commitments are disclosed before expanding the forecast",async()=>{
    const context=await browser.newContext({viewport:{width:320,height:844},isMobile:true,hasTouch:true});
    await context.route("**/*",route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
    const page=await context.newPage();page.on("pageerror",e=>report.errors.push(e.message));
    await page.clock.install({time:new Date("2026-10-21T12:00:00Z")});
    await page.addInitScript(version=>localStorage.setItem("stables.release.read."+version,"yes"),require("../package.json").version);
    await page.goto(base+"/tests/ui/app.html?scenario=follow-up&incomplete=1");
    await page.locator(".daily-follow-up>summary").click();const panel=page.getByRole("region",{name:"توقع التحصيل والمدفوعات",exact:true});await panel.waitFor();
    assert.equal(await panel.locator("details[open]").count(),0);
    assert.match(clean(await panel.locator(".follow-up-collapse>summary").textContent()),/تقدير غير مكتمل/);
    await fits(page,panel,320);
    await panel.screenshot({path:path.join(output,"cash-forecast-incomplete-320.png")});
    await context.close();
  });
  assert.deepEqual(report.errors,[]);
})().catch(e=>{report.errors.push(e.message);console.error(e.stack);process.exitCode=1;}).finally(async()=>{
  await browser?.close();server?.kill();fs.writeFileSync(path.join(output,"follow-up-ui.json"),JSON.stringify(report,null,2));
});
