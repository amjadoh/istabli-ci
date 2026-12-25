// إسطبلي (الجولة ٢٦، D27): حقلا «سبب التصحيح» و«سبب الإلغاء» يُعلَّمان «(إلزامي)» في اسميهما.
// Actual React screens; isolated fixtures. (إسطبلي: نصف تصحيح الدفعات من فحص receipt-feedback-check.cjs؛ نصف البلاغات في feedback-check.cjs.) No GitHub, mail, production data or invites.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {launchBrowser,startVite}=require('./ui-harness.cjs');
const output=path.resolve(process.env.QA_OUTPUT||'qa-results'),base=process.env.QA_BASE_URL||'http://127.0.0.1:5397';
let browser,server;const report={checks:[],errors:[]};fs.mkdirSync(output,{recursive:true});
async function check(name,fn){await fn();report.checks.push(name);console.log('PASS',name);}
const clean=value=>String(value).replace(/[\u2066-\u2069]/g,'');
async function pageFor(width,url){
 const page=await browser.newPage({locale:"ar-SA", viewport:{width,height:844},isMobile:true,hasTouch:true});
 page.on('pageerror',e=>report.errors.push(e.message));
 await page.route('**/*',route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
 await page.clock.install({time:new Date('2026-10-20T12:00:00Z')});
 await page.addInitScript(version=>localStorage.setItem('stables.release.read.'+version,'yes'),require('../package.json').version);
 await page.goto(base+url);return page;
}
(async()=>{
 try{
  server=await startVite(base,'/tests/ui/app.html',{attempts:100,error:'QA server unavailable'});
  browser=await launchBrowser();
  for(const width of [320,390,430]){
   const account=await pageFor(width,'/tests/ui/account.html?correction=1');
   await check('Receipt correction, required reason, void and balances fit RTL '+width,async()=>{
    // إسطبلي: سطر السند يبيّن المبلغ والتاريخ والحالة، والمرجع والتوزيع تحته.
    const summary = account.locator('.account-receipt summary');
    assert.match(clean(await summary.innerText()),/ر.س.*مسجلة/);
    assert.doesNotMatch(await summary.innerText(),/سند تحصيل|سبب التغيير/);
    assert.equal(await account.locator('.account-receipt p').first().isVisible(),false);
    await summary.click();await account.getByRole('button',{name:'تصحيح الدفعة',exact:true}).click();
    const save=account.getByRole('button',{name:'حفظ تصحيح الدفعة',exact:true});assert.equal(await save.isDisabled(),true);
    // إسطبلي (الجولة ٣٣، ورقة العين ٣٢): «المبلغ المستلم (ر.س)» (كان «(ريال)»).
    await account.getByLabel('المبلغ المستلم (ر.س)',{exact:true}).fill('800');await account.getByLabel('سبب التصحيح (إلزامي)',{exact:true}).fill('المبلغ الصحيح 800');await save.click();
    const original=await account.evaluate(()=>window.__accountQA());assert.equal(original.income.length,2);assert.equal(original.income[0].status,'replaced');assert.equal(original.income[1].amount,800);
    // إسطبلي (الجولة ٢٧، ح-13): «المتبقي على هذا الخيل» في الكشف حتى اليوم (المتأخر + المستحق اليوم)؛ القادم 700 تحته ولا يدخل فيه. كان 2,700 حتى نهاية الشهر. (D-125: ويظهر تحته سطر مستقل «المتبقي حتى نهاية الشهر» 2,700 = 2,000 + 700.)
    // إسطبلي (الجولة ٣٣): مسافة غير منكسرة (\u00a0) بين مبلغ «القادم» و«ر.س» (كانت مسافة عادية).
    assert.match(clean(await account.locator('.account-balance').textContent()),/^المتبقي على هذا الخيل2,000\.00 ر\.س.*القادم700\.00\u00a0ر\.س في 31\/10\/2026المتبقي حتى نهاية أكتوبر 20262,700\.00\u00a0?\s?ر\.سحتى 20\/10\/2026$/);
    await account.locator('.account-receipt').last().locator('summary').click();await account.getByRole('button',{name:'إلغاء الدفعة',exact:true}).click();
    await account.getByLabel('سبب الإلغاء (إلزامي)',{exact:true}).fill('تسجيل بالخطأ');await account.getByRole('button',{name:'تأكيد إلغاء الدفعة',exact:true}).click();
    // إسطبلي (الجولة ٢٧، ح-13): بعد الإلغاء حتى اليوم 2,800 (كان 3,500 حتى نهاية الشهر = 2,800 + القادم 700).
    // إسطبلي (الجولة ٣٣): مسافة غير منكسرة (\u00a0) بين مبلغ «القادم» و«ر.س» (كانت مسافة عادية).
    assert.match(clean(await account.locator('.account-balance').textContent()),/^المتبقي على هذا الخيل2,800\.00 ر\.س.*القادم700\.00\u00a0ر\.س/);
    const canceled=await account.evaluate(()=>window.__accountQA());assert.equal(canceled.income[1].status,'void');
    const fits=await account.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);assert.ok(fits);
    await account.screenshot({path:path.join(output,'receipt-correction-'+width+'.png')});
   });
   await account.close();
  }
  const employee=await pageFor(390,'/tests/ui/account.html?correction=1&role=employee');await employee.locator('.account-receipt summary').click();
  await check('Employee may record payments but cannot correct or void',async()=>{assert.equal(await employee.getByRole('button',{name:'تصحيح الدفعة',exact:true}).count(),0);assert.equal(await employee.getByRole('button',{name:'إلغاء الدفعة',exact:true}).count(),0);});
  assert.deepEqual(report.errors,[]);report.passed=true;
 }finally{fs.writeFileSync(path.join(output,'receipt-report.json'),JSON.stringify(report,null,2));if(browser)await browser.close();if(server)server.kill();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
