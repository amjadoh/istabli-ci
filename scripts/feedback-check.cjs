// إسطبلي (الجولة ٩): نوافذ التطبيق تُغلق بزر «→ رجوع» بدل «إغلاق» (قرار النموذج المعتمد)، والنوافذ الأخرى ما زالت بـ«إغلاق»؛ الفحص يقبل الاسمين ويضغط الزر نفسه.
// Actual React screens; isolated fixtures. No GitHub, mail, production data or invites.
// (إسطبلي: نصف البلاغات من فحص receipt-feedback-check.cjs؛ نصف تصحيح الدفعات في receipt-check.cjs.)
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {launchBrowser,startVite}=require('./ui-harness.cjs');
const output=path.resolve(process.env.QA_OUTPUT||'qa-results'),base=process.env.QA_BASE_URL||'http://127.0.0.1:5397';
let browser,server;const report={checks:[],errors:[]};fs.mkdirSync(output,{recursive:true});
async function check(name,fn){await fn();report.checks.push(name);console.log('PASS',name);}
// البلاغ يبقى داخل التطبيق: لا ذكر لمستودع أو GitHub أو نسخة بريد في الواجهة.
const external=/GitHub|المستودع|البريد/;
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
   const page=await pageFor(width,'/tests/ui/app.html?scenario=feedback');
   // إسطبلي: يفتح زر البلاغات صندوق البلاغات نفسه الذي تفتحه قائمة الحساب.
   const launch=page.locator('.feedback-launcher');await launch.waitFor();
   await check('Dedicated feedback lane never overlaps content or navigation '+width,async()=>{
    const b=await page.evaluate(()=>{const box=s=>{const r=document.querySelector(s).getBoundingClientRect();return{top:r.top,bottom:r.bottom,left:r.left,right:r.right};};return{main:box('.app>main'),lane:box('.feedback-launcher-lane'),button:box('.feedback-launcher'),nav:box('.bottom-nav'),viewport:innerWidth,scroll:document.documentElement.scrollWidth};});
    // إسطبلي (الجولة ٣٣، C-38): زر البلاغات يطفو فوق المحتوى (لا ممر خاص يزيحه)؛ فالشرط أنه لا يغطي الشريط السفلي (كان: ينتهي المحتوى قبل الممر والممر قبل الشريط).
    /* إسطبلي (T-141): من 360 داخل الشريط نفسه، وتحتها فوقه. */ assert.ok(width>=360 ? b.button.top>=b.nav.top-1&&b.button.bottom<=b.nav.bottom+1 : b.button.bottom<=b.nav.top+1);assert.ok(b.button.left>=0&&b.button.right<width/2);assert.ok(b.scroll<=b.viewport+1);
    await page.screenshot({path:path.join(output,'feedback-home-'+width+'.png')});
   });
   await launch.click();const modal=page.getByRole('dialog',{name:'صندوق البلاغات',exact:true});
   await modal.getByRole('button',{name:'فتح بلاغ',exact:true}).click();
   // إسطبلي: نوع البلاغ مطلوب قبل إرساله إلى إدارة المنصة.
   await modal.getByLabel('نوع البلاغ').selectOption('suggestion');
   await check('Attachments preview/remove and ambiguous submit retry are safe '+width,async()=>{
    assert.doesNotMatch(await modal.textContent(),external);
    await modal.getByLabel('تفاصيل البلاغ',{exact:true}).fill('ملاحظة محلية للتحقق من الصور والمرفقات');
    const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH2kAAAAASUVORK5CYII=','base64');
    await modal.getByLabel('اختيار صور البلاغ',{exact:true}).setInputFiles({name:'فحص.png',mimeType:'image/png',buffer:png});
    await modal.getByLabel('اختيار مرفقات البلاغ',{exact:true}).setInputFiles({name:'ملاحظة.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nIsolated fixture\n%%EOF')});
    assert.equal(await modal.locator('.feedback-file').count(),2);assert.equal(await modal.locator('.feedback-thumbnail').count(),1);
    await modal.getByRole('button',{name:'حذف المرفق ملاحظة.pdf',exact:true}).click();assert.equal(await modal.locator('.feedback-file').count(),1);
    await modal.getByLabel('اختيار مرفقات البلاغ',{exact:true}).setInputFiles({name:'ملاحظة.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nIsolated fixture\n%%EOF')});
    await page.screenshot({path:path.join(output,'feedback-files-'+width+'.png')});
    await modal.getByRole('button',{name:'إرسال البلاغ',exact:true}).click();
    await modal.getByRole('alert').filter({hasText:'انقطع تأكيد الشبكة'}).waitFor();
    await modal.getByRole('button',{name:'إرسال البلاغ',exact:true}).click();
    await modal.getByRole('status').filter({hasText:'أُرسل البلاغ إلى إدارة التطبيق'}).waitFor();
    assert.doesNotMatch(await modal.textContent(),external);
    const saved=await page.evaluate(()=>window.__feedbackQA());assert.equal(saved.notes.length,1);assert.equal(saved.notes[0].syncState,'queued');
    assert.equal(saved.calls.filter(c=>c.action==='upload').length,2,'Retry must not reupload submitted files');
    assert.equal(new Set(saved.calls.map(c=>c.id)).size,1,'Ambiguous retry must keep the note id');
   });
   await modal.getByRole('button',{name:/^(إغلاق|رجوع)$/}).click();
   await page.close();
  }
  // إسطبلي: مدخل «بلاغات التطبيق» في قائمة الحساب وقسم التعليمات متاحان لمالك الإسطبل ونائبه.
  const admin=await pageFor(390,'/tests/ui/app.html?scenario=feedback');
  await check('Administrator opens app reports from the account menu and finds their guide',async()=>{
   await admin.getByRole('button',{name:/حساب .*افتح المزيد/}).click();
   await admin.getByRole('button',{name:'صندوق البلاغات',exact:true}).click();
   const modal=admin.getByRole('dialog',{name:'صندوق البلاغات',exact:true});
   await modal.getByRole('button',{name:'فتح بلاغ',exact:true}).waitFor();
   await modal.getByRole('button',{name:/^(إغلاق|رجوع)$/}).click();
   await admin.getByRole('button',{name:/حساب .*افتح المزيد/}).click();
   await admin.getByRole('button',{name:'التعليمات',exact:true}).click();
   const help=admin.getByRole('dialog',{name:'التعليمات',exact:true});
   // إسطبلي (الجولة ٢٥): قسم التعليمات صار «صندوق البلاغات» (كان «بلاغات التطبيق») باسم زر القائمة نفسه.
   await help.getByRole('button',{name:/صندوق البلاغات/}).click();
   await help.getByText(/^كيف أفتح بلاغ/).waitFor();
   assert.doesNotMatch(await help.textContent(),external);
  });
  await admin.close();
  for(const scenario of ['feedback-employee','owner-alerts']){
   const p=await pageFor(390,'/tests/ui/app.html?scenario='+scenario);await p.getByRole('navigation',{name:'التنقل الرئيسي'}).waitFor();
   await check('Non-admin cannot see feedback launcher '+scenario,async()=>assert.equal(await p.locator('.feedback-launcher').count(),0));
   await check('Non-admin has no app reports in the account menu or guide '+scenario,async()=>{
    await p.getByRole('button',{name:/حساب .*افتح المزيد/}).click();
    const menu=p.getByRole('navigation',{name:'المزيد وخيارات الحساب'});
    assert.equal(await menu.getByRole('button',{name:'صندوق البلاغات',exact:true}).count(),0);
    await menu.getByRole('button',{name:'التعليمات',exact:true}).click();
    const help=p.getByRole('dialog',{name:'التعليمات',exact:true});
    await help.getByRole('navigation',{name:'أقسام التعليمات'}).waitFor();
    assert.equal(await help.getByRole('button',{name:/صندوق البلاغات/}).count(),0);
   });
   await p.close();
  }
  assert.deepEqual(report.errors,[]);report.passed=true;
 }finally{fs.writeFileSync(path.join(output,'feedback-report.json'),JSON.stringify(report,null,2));if(browser)await browser.close();if(server)server.kill();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
