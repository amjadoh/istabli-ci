// فحص محلي للتطبيق بعرض هاتف. يتصل بخادم عينات Vite وحده.
const assert=require("node:assert/strict");
const {launchBrowser,startVite}=require("./ui-harness.cjs");
const base=process.env.QA_BASE_URL||"http://127.0.0.1:24497";
// إسطبلي: أسماء الأقسام في الشريط مطابقة للقاموس.
// إسطبلي (الجولة ٣٣، D-11): زر الضيف الأول في الشريط «الرئيسية» (كان «الترحيب»).
const roles={admin:["الرئيسية","الخيل","المخزون","الخدمات والحجوزات","المالية"],employee:["الرئيسية","الخيل","المخزون","الخدمات والحجوزات","المالية"],owner:["الرئيسية","خيلي","دليل الإسطبلات","الخدمات والحجوزات","حسابي"],visitor:["الخدمات والحجوزات","حجوزاتي","دليل الإسطبلات","حسابي"],guest:["الرئيسية","دليل الإسطبلات","تسجيل الدخول"]};
// إسطبلي (الجولة ٢٥): زر الضيف في شريط التنقل «تسجيل الدخول» (كان «الدخول»)، بالاسم نفسه في الرأس (dl/glossary.md).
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
        await row.getByRole("button",{name:"تأكيد التنفيذ"}).click();
        await row.getByRole("button",{name:"حفظ التنفيذ"}).click();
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
  }finally{await browser?.close();server?.kill();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
