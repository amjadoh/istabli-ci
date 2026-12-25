// إسطبلي: عنوان التوقع المالي المعتمد.
// إسطبلي (الجولة ٩): نوافذ التطبيق تُغلق بزر «→ رجوع» بدل «إغلاق» (قرار النموذج المعتمد)، والنوافذ الأخرى ما زالت بـ«إغلاق»؛ الفحص يقبل الاسمين ويضغط الزر نفسه.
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
  await check("ملاحظات الحسابات تفتح سجلها للمدير والموظف وتختفي عند اكتمال البيانات",async()=>{
    const page=await browser.newPage({locale:"ar-SA", viewport:{width:390,height:844}});
    await page.route("**/*", r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
    await page.clock.install({time:new Date("2026-10-21T12:00:00Z")});
    await page.addInitScript(v=>localStorage.setItem("stables.release.read."+v,"yes"),require("../package.json").version);
    const home=page.getByRole("region",{name:"يحتاج إجراء اليوم",exact:true});
    const review=home.getByRole("region",{name:"مراجعة بيانات الحسابات",exact:true});
    for(const role of ["admin","employee"]){
      const url=base+"/tests/ui/app.html?scenario=follow-up&role="+role;
      await page.goto(url+"&review=1&incomplete=1");
      await review.locator("summary").click();
      const observations=review.getByRole("button");
      assert.equal(clean(await review.locator("summary h2").innerText()),"بيانات تحتاج مراجعة ("+await observations.count()+")");
      const before=await snapshot(page);
      for(const [name,title] of [["خيل ملك الإسطبل بلا تغذية","تعديل بيانات الخيل"],["صنف بلا سعر","تعديل صنف"]]){
        await observations.filter({hasText:name}).first().click();
        const form=page.getByRole("dialog",{name:title,exact:true});
        assert.equal(await form.getByRole("textbox",{name:title==="تعديل صنف"?/^اسم الصنف/:/^اسم الخيل/}).inputValue(),name);
        await form.getByRole("button",{name:"رجوع",exact:true}).click();
      }
      await observations.filter({hasText:"فترات"}).first().click();
      const history=page.getByRole("dialog");await history.waitFor();
      assert.match(await history.textContent(),/أكمل حساباتها المحفوظة/);
      assert.match(await history.textContent(),/راجع سجلات الفترات السابقة/);
      await history.getByRole("button",{name:"رجوع",exact:true}).click();
      await observations.filter({hasText:"مصروف للمراجعة"}).first().click();
      await page.waitForFunction(()=>document.activeElement?.id==="expense-review-expense");
      assert.deepEqual(await snapshot(page),before);
      await page.goto(url+"&clean=1");
      await home.waitFor();
      assert.equal(await review.count(),0);
    }
    await page.close();
  });
  for(const width of [320,390,430]){
    const context=await browser.newContext({locale:"ar-SA", viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
    await context.route("**/*",route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
    const page=await context.newPage();page.on("pageerror",e=>report.errors.push(e.message));
    await page.clock.install({time:new Date("2026-10-21T12:00:00Z")});
    const version=require("../package.json").version;
    await page.addInitScript(version=>localStorage.setItem("stables.release.read."+version,"yes"),version);
    await page.goto(base+"/tests/ui/app.html?scenario=follow-up");
    // إسطبلي: تعرض الرئيسية عدد الملاك، والتفصيل لكل خيل في الاستحقاقات، والتوقع في التقارير.
    const nav=page.getByRole("navigation",{name:"التنقل الرئيسي"});
    const today=page.getByRole("region",{name:"يحتاج إجراء اليوم",exact:true});
    const collection=page.getByRole("region",{name:/* إسطبلي: اسم اللوحة بقرار أمجد ٢٩ نوفمبر */"مستحقات ملاك الخيل",exact:true});
    const review=today.getByRole("region",{name:"مراجعة بيانات الحسابات",exact:true});
    const forecast=page.getByRole("region",{name:"توقع النقد",exact:true});
    const reports=async()=>{
      await nav.getByRole("button",{name:"المالية",exact:true}).click();
      await page.getByRole("group",{name:"أقسام المالية"}).getByRole("button",{name:"التقارير",exact:true}).click();
    };
    await today.waitFor();
    const baseline=await snapshot(page);
    await check(`عرض بطاقات اليوم واتجاهها عند ${width} بكسل`,async()=>{
      for(const panel of [today,review,collection])await fits(page,panel,width);
      assert.equal(await review.locator("details[open]").count(),0);
      assert.match(clean(await collection.innerText()),/21\/10\/2026/);
      assert.equal(clean(await today.getByRole("button",{name:/مخزون عاجل/}).locator("b").innerText()),"0");
      await today.screenshot({path:path.join(output,`follow-up-${width}.png`)});
    });
    await check(`تصنيف المستحقات لكل خيل عند ${width} بكسل`,async()=>{
      await today.getByText("تفاصيل مهام اليوم",{exact:true}).click();
      const tasks=today.getByRole("region",{name:"مهام اليوم",exact:true});
      assert.match(clean(await tasks.locator(".task-banner").innerText()),/المتبقي على الملاك\s+1,550\.00\s+ر.س/);
      assert.equal(await tasks.locator('button[data-kind="stock"],button[data-kind="today"]').count(),0);
      assert.equal(await tasks.locator('button[data-kind="overdue"]').count(),2);
      for (const [horse,amount] of [["خيل دفعة جزئية","750.00"],["خيل استحقاق اليوم","800.00"]]){
        const task=tasks.getByRole("button",{name:new RegExp(horse)});
        assert.equal(await task.count(),1);
        assert.equal(clean(await task.locator("strong").innerText()),amount);
      }
      assert.equal(await tasks.getByRole("button",{name:/خيل دفع مقدم|خيل ملك الإسطبل/}).count(),0);
      await tasks.getByRole("button",{name:/خيل دفعة جزئية/}).click();
      // إسطبلي (الجولة ٣٢، A-08، الصف 157): نافذة الكشف وأزرارها باسم واحد «كشف الحساب والدفعات» (كانت النافذة «كشف حساب الخيل» والزر «كشف الحساب»).
      const taskAccount=page.getByRole("dialog",{name:"كشف الحساب والدفعات",exact:true});
      assert.match(await taskAccount.innerText(),/خيل دفعة جزئية/);
      await taskAccount.getByRole("button",{name:"رجوع",exact:true}).click();
      const late=today.getByRole("button",{name:/مستحقات الملاك المتأخرة/});
      assert.equal(clean(await late.locator("b").innerText()),"1");
      assert.equal(clean(await collection.locator(".hf-tiles > div").nth(0).locator("b").innerText()),"1,550.00");
      assert.equal(clean(await collection.locator(".hf-tiles > div").nth(1).locator("b").innerText()),"0.00");
      await late.click();
      const cards=page.locator('[data-tour="collect-card"]');
      const overdue=cards.filter({has:page.locator(".owner-dates .value-negative")});
      assert.equal(await overdue.count(),2);
      assert.equal(await cards.locator(".owner-dates").getByText(/مستحق اليوم/).count(),0);
      for(const [name,amount] of [["خيل دفعة جزئية","750.00"],["خيل استحقاق اليوم","800.00"]]){
        const card=overdue.filter({has:page.getByRole("heading",{name,exact:true})});
        assert.equal(await card.count(),1);
        // إسطبلي (الجولة ٣٢، V-05): بين المبلغ و«ر.س» مسافة غير منكسرة (sar2) فلا ينفصلان عند الالتفاف؛ كانت مسافة عادية.
        assert.equal(clean(await card.locator(".value-negative").innerText()),"متأخر "+amount+"\u00a0ر.س");
      }
      assert.equal(await overdue.filter({hasText:/خيل دفع مقدم|خيل ملك الإسطبل/}).count(),0);
      await overdue.filter({hasText:"خيل دفعة جزئية"}).getByRole("button",{name:"كشف الحساب والدفعات",exact:true}).click();
      const account=page.getByRole("dialog",{name:"كشف الحساب والدفعات",exact:true});await account.waitFor();
      assert.match(clean(await account.textContent()),/خيل دفعة جزئية/);
      await account.getByRole("button",{name:"رجوع",exact:true}).click();
    });
    await check(`مطابقة توقع النقد للشهر المختار عند ${width} بكسل`,async()=>{
      await reports();
      assert.equal(await forecast.locator("details[open]").count(),0);
      assert.match(clean(await forecast.locator("summary").first().innerText()),/790\.00/);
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
      await page.getByLabel("شهر التقرير",{exact:true}).getByRole("button",{name:"الشهر السابق"}).click();
      // إسطبلي: توقع النقد للشهر الجاري وحده، ويعود بقيمته عند الرجوع إليه.
      assert.equal(await forecast.count(),0);
      await page.getByLabel("شهر التقرير",{exact:true}).getByRole("button",{name:"الشهر التالي"}).click();
      assert.match(clean(await forecast.locator("summary").first().innerText()),/790\.00/);
      await nav.getByRole("button",{name:"الرئيسية",exact:true}).click();
      assert.match(clean(await collection.innerText()),/21\/10\/2026/);
    });
    await check(`Review actions open existing forms without changing accounts at ${width}px`,async()=>{
      await review.locator("summary").click();
      const observation=review.getByRole("button",{name:/خيل ملك الإسطبل بلا تغذية/});await observation.waitFor();
      await observation.click();
      const form=page.getByRole("dialog");await form.waitFor();
      await form.getByRole("button",{name:/^(إغلاق|رجوع)$/}).click();
      assert.deepEqual(await snapshot(page),baseline,"Viewing daily follow-up or review changed saved accounts");
    });
    await check(`Inventory explains the exact providing date and preserves stock/financial records at ${width}px`,async()=>{
      await page.getByRole("navigation",{name:"التنقل الرئيسي"}).getByRole("button",{name:"المخزون",exact:true}).click();
      const needs=page.getByRole("region",{name:"ملخص احتياج المخزون",exact:true});
      // إسطبلي: الاحتياج صار حتى نهاية الشهر (كان حتى يوم 27): 21–31 أكتوبر لخيلين (4.4 ربطة) وخيل يدخل برنامجه آخر الشهر (0.8) = 5.2 ربطة × 30.
      assert.match(clean(await needs.textContent()),/156\.00/);
      await page.getByRole("button",{name:"الرودس",exact:true}).click();
      const runway=page.getByRole("region",{name:"مدة توفر الصنف",exact:true});await runway.waitFor();
      // D-061: «يكفي يومين (حتى 22 أكتوبر)» بدل التاريخ الرقمي.
      assert.match(clean(await runway.textContent()),/يكفي يومين \(حتى 22 أكتوبر\)/);
      assert.doesNotMatch(clean(await runway.textContent()),/مدة التوريد|اشترِ قبل/);
      await fits(page,runway,width);
      await runway.screenshot({path:path.join(output,`inventory-providing-${width}.png`)});
      assert.deepEqual(await snapshot(page),baseline);
    });
    await context.close();
  }
  await check("Incomplete historical commitments are disclosed before expanding the forecast",async()=>{
    const context=await browser.newContext({locale:"ar-SA", viewport:{width:320,height:844},isMobile:true,hasTouch:true});
    await context.route("**/*",route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
    const page=await context.newPage();page.on("pageerror",e=>report.errors.push(e.message));
    await page.clock.install({time:new Date("2026-10-21T12:00:00Z")});
    await page.addInitScript(version=>localStorage.setItem("stables.release.read."+version,"yes"),require("../package.json").version);
    await page.goto(base+"/tests/ui/app.html?scenario=follow-up&incomplete=1");
    await page.getByRole("navigation",{name:"التنقل الرئيسي"}).getByRole("button",{name:"المالية",exact:true}).click();
    await page.getByRole("group",{name:"أقسام المالية"}).getByRole("button",{name:"التقارير",exact:true}).click();
    const panel=page.getByRole("region",{name:"توقع النقد",exact:true});await panel.waitFor();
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
