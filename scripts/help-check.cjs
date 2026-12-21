const assert = require("node:assert/strict");
const { launchBrowser, startVite } = require("./ui-harness.cjs");
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5398";
(async () => {
  const server = await startVite(base, "/tests/ui/app.html", { attempts: 80 });
  let browser;
  try {
    browser = await launchBrowser();
    for (const width of [320, 390, 430]) {
      const page = await browser.newPage({locale:"ar-SA",  viewport: { width, height: 844 } });
      await page.route("**/*", (r) =>
        new URL(r.request().url()).origin === base
          ? r.continue()
          : r.abort(),
      );
      await page.addInitScript(
        (v) => localStorage.setItem("stables.release.read." + v, "yes"),
        require("../package.json").version,
      );
      await page.goto(
        base + "/tests/ui/app.html?scenario=feedback",
      );
      await page.getByRole("button", { name: /حساب .*افتح المزيد/ }).click();
      await page
        .getByRole("button", { name: "التعليمات", exact: true })
        .click();
      const modal = page.getByRole("dialog", {
        name: "التعليمات",
        exact: true,
      });
      await modal
        .getByRole("navigation", { name: "أقسام التعليمات" })
        .waitFor();
      await page.screenshot({ path: `qa-results/help-sections-${width}.png` });
      await modal.getByRole("button", { name: /الخيل الإضافة/ }).click();
      await modal
        .getByText("البيانات التي تحتاج تعبئتها", { exact: true })
        .waitFor();
      assert.ok(await modal.getByText("اسم الخيل", { exact: true }).count());
      await page.screenshot({ path: `qa-results/help-horses-${width}.png` });
      await modal.getByRole("button", { name: "جميع التعليمات" }).click();
      await modal.getByRole("button", { name: /المخزون الشراء/ }).click();
      await modal
        // إسطبلي: «علف» ممنوعة في القاموس، فصار السؤال «اشتريت صنف تغذية؛ أين أكتب كم دفعت؟».
        .getByText("اشتريت صنف تغذية؛ أين أكتب كم دفعت؟", { exact: true })
        .click();
      assert.ok(await modal.getByText(/لا تسجل هذا الشراء مرة ثانية/).count());
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      await page.close();
      // إسطبلي: نتحقق من مسار تعليمات كل حساب وصورته عند عرضها على مقاسات الجوال الثلاثة.
      const lessons = require("../src/help-lessons.json");
      const captures = require("../src/help-captures.json");
      // إسطبلي: نفحص نص كل درس وصورته في لغة الحساب وعلى كل عرض.
      for (const language of ["ar","en"]) for (const role of new Set(lessons.flatMap(row=>row.roles))) {
        const member = await browser.newPage({locale:language==="ar"?"ar-SA":"en-US", viewport:{width,height:844}});
        await member.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
        await member.addInitScript(v=>localStorage.setItem("stables.release.read."+v,"yes"),require("../package.json").version);
        await member.goto(base+"/tests/ui/app.html?scenario=services&role="+role);
        await member.locator(".account-menu-toggle").click();
        await member.getByRole("button",{name:language==="ar"?"التعليمات":"Help",exact:true}).click();
        const guide=member.getByRole("region",{name:language==="ar"?"تعليمات حسابك المصورة":"Illustrated help for your account"});
        const list=lessons.filter(l=>l.roles.includes(role)).map(l=>language==="ar"?l:{...l,...l.en});
        assert.deepEqual(await guide.locator("summary").allTextContents(),list.map(l=>l.title));
        for(const lesson of list){
          await guide.getByText(lesson.title,{exact:true}).click();
          await guide.getByText(lesson.body,{exact:true}).waitFor();
          const imageKey=language+"/"+role+"-"+lesson.id;
          if (!captures.pending) assert.ok(captures.points[imageKey],imageKey);
          if(captures.points[imageKey] || language==="ar" && captures.points[role+"-"+lesson.id]){
            const img=guide.getByRole("img",{name:lesson.alt,exact:true});
            if (captures.points[imageKey]) assert.equal(await img.getAttribute("src"),"/help/"+imageKey+".webp");
            await img.evaluate(el=>el.decode());
            assert.deepEqual(await img.evaluate(el=>[el.naturalWidth,el.naturalHeight]),[390,844]);
            assert.equal(await guide.locator("figure svg circle").count(),2);
          }
          assert.ok(await guide.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.closest("dialog").scrollWidth<=el.closest("dialog").clientWidth+1));
        }
        await member.close();
      }
      console.log(
        "PASS guide navigation, fields, inventory and width " + width,
      );
    }
  } finally {
    if (browser) await browser.close();
    server?.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
