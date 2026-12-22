const assert = require("node:assert/strict");
const {startVite,launchBrowser}=require("./ui-harness.cjs");
const base=process.env.QA_BASE_URL || "http://127.0.0.1:24176";
(async()=>{
  const server=await startVite(base,"/tests/ui/app.html");
  let browser;
  try {
    browser=await launchBrowser();
    const page=await browser.newPage({locale:"en-US",viewport:{width:390,height:844}});
    await page.addInitScript(version=>{
      localStorage.setItem("stables.release.read."+version,"yes");
      for(const id of ["guest","qa"]) localStorage.setItem("stables.tour."+id,"9999");
    },require("../package.json").version);
    await page.goto(base+"/tests/ui/app.html?scenario=tour-guest");
    await page.getByRole("button",{name:"العربية",exact:true}).click();
    await page.getByRole("button",{name:"English",exact:true}).waitFor();
    await page.reload();
    assert.equal(await page.locator("html").getAttribute("dir"),"rtl");
    await page.getByRole("button",{name:"English",exact:true}).click();
    await page.getByRole("button",{name:"العربية",exact:true}).waitFor();
    await page.goto(base+"/tests/ui/app.html?scenario=services&role=owner&audit=1");
    await page.locator('[data-tour-tab="more"]').click();
    // إسطبلي: إعداد اللغة بعد بطاقة الملف ويعرض الخيار الحالي في اللغتين.
    const row = page.locator("section.card").filter({has:page.locator("h2").filter({hasText:/^(Language|اللغة)$/})});
    assert.equal(await row.getByRole("button",{name:"English",exact:true}).getAttribute("aria-pressed"),"true");
    assert.equal(await row.evaluate(el => Boolean(document.querySelector(".account-card").compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)),true);
    await row.getByRole("button",{name:"العربية",exact:true}).click();
    await page.waitForFunction(()=>document.documentElement.lang==="ar");
    await page.reload();
    await page.locator('[data-tour-tab="more"]').click();
    await page.getByRole("button",{name:"English",exact:true}).waitFor();
    assert.equal(await page.locator("html").getAttribute("dir"),"rtl");
    assert.equal(await row.getByRole("button",{name:"العربية",exact:true}).getAttribute("aria-pressed"),"true");
    assert.equal(await row.getByRole("button",{name:"English",exact:true}).getAttribute("aria-pressed"),"false");
    await page.close();
  } finally { await browser?.close();server?.kill(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
