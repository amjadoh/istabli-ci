// إسطبلي: فحص شاشة الدخول الواحدة بمقاس الجوال، ببيانات مصطنعة داخل المتصفح (بلا خادم):
// البريد وكلمة المرور، إنشاء حساب ← شاشة «أكّد بريدك الإلكتروني»، نسيت كلمة المرور، وزر Google ما زال موجوداً،
// في نافذة الدخول الرئيسية وفي نافذة شاشات ما قبل الدخول (المكوّن نفسه).
const assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs");
const { launchBrowser, startVite } = require("./ui-harness.cjs");
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5398";
const output = process.env.QA_OUTPUT || path.join(__dirname, "..", ".qa-results");
fs.mkdirSync(output, { recursive: true });
const plain = (text) => text.replace(/[⁦-⁩‎‏]/g, "");

(async () => {
  const server = await startVite(base, "/tests/ui/app.html", { attempts: 80 });
  let browser;
  const passed = [];
  try {
    browser = await launchBrowser();
    for (const width of [320, 390]) {
      const context = await browser.newContext({locale:"ar-SA",  viewport: { width, height: 740 }, isMobile: true, hasTouch: true });
      await context.route("**/*", (r) => (new URL(r.request().url()).origin === base ? r.continue() : r.abort()));
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript((v) => { localStorage.setItem("stables.release.read." + v, "yes"); for (const who of ["guest", "qa", "qa-password"]) localStorage.setItem("stables.tour." + who, "9999"); }, require("../package.json").version);
      const fits = async (label) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${label}: الصفحة أعرض من الجوال (${width})`);
      const shot = (name) => page.screenshot({ path: path.join(output, `sign-in-${name}-${width}.png`) });
      const log = () => page.evaluate(() => window.__authQA.log());
      const start = async () => {
        await page.goto(`${base}/tests/ui/app.html?scenario=tour-guest`);
        const skip = page.locator(".tour-skip");
        // إسطبلي (الجولة ٢٥): توحيد المسميات: زر الرأس «تسجيل الدخول» (كان «دخول الأعضاء»)، وشريط التنقل للزائر فيه زر بالاسم نفسه، فيُحدَّد زر الرأس بصنفه.
        await page.locator(".header-login").waitFor();
        if (await skip.count()) await skip.click();
        await page.locator(".header-login").click();
        return page.getByRole("dialog");
      };
      const forbidden = async (scope, label) => { for (const word of ["دور", "صلاحية", "قريباً", "قريبًا"]) assert.ok(!new RegExp(`(^|\\s)${word}(\\s|$|[.،])`).test(plain(await scope.innerText())), `${label}: كلمة «${word}» في الواجهة`); };

      // ---- شاشة الدخول: الحقول والترتيب والخصائص ----
      let dialog = await start();
      const email = dialog.getByLabel("البريد الإلكتروني", { exact: true }), password = dialog.getByLabel("كلمة المرور", { exact: true });
      await email.waitFor();
      assert.deepEqual([await email.getAttribute("type"), await email.getAttribute("autocomplete"), await email.getAttribute("inputmode")], ["email", "email", "email"]);
      assert.deepEqual([await password.getAttribute("type"), await password.getAttribute("autocomplete")], ["password", "current-password"]);
      assert.equal(await dialog.locator(".button.gold").count(), 1, "زر رئيسي واحد في شاشة الدخول");
      assert.equal(plain(await dialog.locator(".button.gold").innerText()).trim(), "تسجيل الدخول");
      const order = await dialog.locator("button:visible, .sign-in-divider").evaluateAll((nodes) => nodes.map((n) => n.textContent.trim() || n.getAttribute("aria-label")));
      const at = (text) => { const i = order.indexOf(text); assert.ok(i >= 0, `«${text}» غير موجود في شاشة الدخول: ${order.join(" | ")}`); return i; };
      assert.ok(at("تسجيل الدخول") < at("إنشاء حساب جديد") && at("إنشاء حساب جديد") < at("نسيت كلمة المرور؟") && at("نسيت كلمة المرور؟") < at("أو") && at("أو") < at("تسجيل الدخول باستخدام Google"), "الترتيب: الدخول، إنشاء حساب، نسيت كلمة المرور، أو، Google");
      await fits("شاشة الدخول"); await forbidden(dialog, "شاشة الدخول"); await shot("sign-in");
      // إظهار كلمة المرور وإخفاؤها.
      await password.fill("سر-ظاهر");
      await dialog.getByRole("button", { name: "إظهار كلمة المرور", exact: true }).click();
      assert.equal(await password.getAttribute("type"), "text");
      await dialog.getByRole("button", { name: "إخفاء كلمة المرور", exact: true }).click();
      assert.equal(await password.getAttribute("type"), "password");
      // رسائل التحقق بالعربية قبل أي طلب.
      const submit = dialog.getByRole("button", { name: "تسجيل الدخول", exact: true });
      const alertText = async (scope = dialog) => plain(await scope.getByRole("alert").innerText()).trim();
      await password.fill(""); await submit.click();
      assert.equal(await alertText(), "اكتب بريدك الإلكتروني");
      await email.fill("not-an-email"); await submit.click();
      assert.equal(await alertText(), "اكتب بريدًا إلكترونيًا صحيحًا");
      await email.fill("member@example.test"); await submit.click();
      assert.equal(await alertText(), "اكتب كلمة المرور");
      assert.deepEqual(await log(), [], "لا طلب دخول قبل اكتمال النموذج");
      // أخطاء الدخول بنص عربي واضح، وبريد خطأ وكلمة مرور خطأ برسالة واحدة.
      await password.fill("wrong-password"); await submit.click();
      assert.equal(await alertText(), "البريد الإلكتروني أو كلمة المرور غير صحيحة");
      await email.fill("nobody@example.test"); await submit.click();
      assert.equal(await alertText(), "البريد الإلكتروني أو كلمة المرور غير صحيحة");
      await password.fill("too-many"); await submit.click();
      assert.equal(await alertText(), "محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة");
      await password.fill("offline"); await submit.click();
      assert.match(await alertText(), /^تعذر الاتصال/);
      // دخول صحيح بحساب مؤكَّد: يصل لبوابة الإسطبل، ولا شاشة تأكيد.
      await email.fill("  member@example.test "); await password.fill("correct-horse-1"); await submit.click();
      await page.getByRole("main", { name: "إنشاء إسطبل", exact: true }).waitFor();
      assert.equal(await page.getByRole("dialog").count(), 0, "نافذة الدخول تُغلق بعد الدخول");
      assert.equal(await page.getByRole("main", { name: "تأكيد البريد الإلكتروني" }).count(), 0);

      // ---- حساب قائم لم يؤكَّد بريده: يقف عند شاشة التأكيد ----
      dialog = await start();
      await dialog.getByLabel("البريد الإلكتروني", { exact: true }).fill("pending@example.test");
      await dialog.getByLabel("كلمة المرور", { exact: true }).fill("pending-pass-1");
      await dialog.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
      let verify = page.getByRole("main", { name: "تأكيد البريد الإلكتروني", exact: true });
      await verify.getByRole("heading", { name: "أكّد بريدك الإلكتروني", exact: true }).waitFor();
      assert.match(plain(await verify.innerText()), /pending@example\.test/);
      assert.equal(await page.getByRole("navigation", { name: "التنقل الرئيسي" }).count(), 0, "لا شيء من التطبيق قبل التأكيد");
      assert.equal(await page.getByRole("main", { name: "إنشاء إسطبل" }).count(), 0, "لا بوابة إسطبل قبل التأكيد");
      // وكذلك في مسارات ما قبل الدخول: لا دليل ولا صفحة إسطبل قبل التأكيد.
      await page.evaluate(() => { history.pushState({}, "", "/stables"); dispatchEvent(new PopStateEvent("popstate")); });
      await verify.getByRole("heading", { name: "أكّد بريدك الإلكتروني", exact: true }).waitFor();
      await page.evaluate(() => { history.pushState({}, "", "/"); dispatchEvent(new PopStateEvent("popstate")); });
      await verify.getByRole("button", { name: "تسجيل الخروج", exact: true }).click();
      await page.locator(".header-login").waitFor();

      // ---- إنشاء حساب ← شاشة التأكيد ← «تحققت من بريدي» ----
      dialog = await start();
      await dialog.getByRole("button", { name: "إنشاء حساب جديد", exact: true }).click();
      const form = dialog.getByRole("form", { name: "إنشاء حساب جديد", exact: true });
      const name = form.getByLabel("الاسم", { exact: true }), newEmail = form.getByLabel("البريد الإلكتروني", { exact: true }), newPassword = form.getByLabel("كلمة المرور", { exact: true });
      assert.deepEqual([await name.getAttribute("autocomplete"), await newEmail.getAttribute("autocomplete"), await newPassword.getAttribute("autocomplete")], ["name", "email", "new-password"]);
      assert.equal(await dialog.locator(".button.gold").count(), 1, "زر رئيسي واحد في إنشاء الحساب");
      await dialog.getByRole("button", { name: "تسجيل الدخول باستخدام Google", exact: true }).waitFor();
      const create = form.getByRole("button", { name: "إنشاء الحساب", exact: true });
      await create.click();
      assert.equal(await alertText(), "اكتب اسمك");
      await name.fill("سارة العتيبي"); await newEmail.fill("member@example.test"); await newPassword.fill("short");
      assert.match(plain(await form.locator(".password-hint").innerText()), /قصيرة/);
      await create.click();
      assert.equal(await alertText(), "اكتب كلمة مرور من 8 أحرف على الأقل");
      await newPassword.fill("longenough");
      assert.match(plain(await form.locator(".password-hint").innerText()), /مقبولة/);
      await newPassword.fill("Longer-pass-2026");
      assert.match(plain(await form.locator(".password-hint").innerText()), /قوية/);
      await fits("إنشاء حساب"); await forbidden(dialog, "إنشاء حساب"); await shot("register");
      await create.click();
      assert.match(await alertText(), /^هذا البريد مسجَّل من قبل/);
      await newEmail.fill("sara@example.test"); await create.click();
      verify = page.getByRole("main", { name: "تأكيد البريد الإلكتروني", exact: true });
      await verify.getByRole("heading", { name: "أكّد بريدك الإلكتروني", exact: true }).waitFor();
      assert.equal(await page.getByRole("dialog").count(), 0, "نافذة الدخول تُغلق عند شاشة التأكيد");
      assert.match(plain(await verify.innerText()), /sara@example\.test/);
      assert.equal(await verify.locator(".button.gold").count(), 1, "زر رئيسي واحد في شاشة التأكيد");
      await fits("شاشة التأكيد"); await forbidden(verify, "شاشة التأكيد"); await shot("verify");
      // إعادة الإرسال بمهلة: الزر معطّل بعدّاد بعد الإرسال الأول، ثم يعمل بعد انقضاء المهلة.
      const resendButton = verify.locator("button.outline");
      const waiting = async () => { await verify.locator("button.outline:disabled").waitFor(); assert.match(plain(await resendButton.innerText()).trim(), /^إعادة الإرسال بعد \d+ ثانية$/); };
      await waiting();
      // لم يؤكَّد بعد: رسالة واضحة ويبقى في الشاشة.
      await verify.getByRole("button", { name: "تحققت من بريدي", exact: true }).click();
      assert.match(await alertText(verify), /^لم يتأكد بريدك بعد/);
      assert.equal(await page.getByRole("main", { name: "إنشاء إسطبل" }).count(), 0);
      await page.evaluate(() => window.__authQA.elapse());
      const resend = verify.getByRole("button", { name: "إعادة إرسال رابط التأكيد", exact: true });
      await resend.waitFor({ timeout: 5000 });
      await resend.click();
      await verify.getByRole("status").filter({ hasText: "أرسلنا رابط التأكيد من جديد" }).waitFor();
      await waiting();
      assert.deepEqual((await log()).filter((entry) => entry[0] === "resend"), [["resend", "sara@example.test"]], "إرسال واحد فقط");
      // بعد فتح الرابط: «تحققت من بريدي» يكمل الدخول لبوابة الإسطبل.
      await page.evaluate(() => window.__authQA.verify("sara@example.test"));
      await verify.getByRole("button", { name: "تحققت من بريدي", exact: true }).click();
      await page.getByRole("main", { name: "إنشاء إسطبل", exact: true }).waitFor();
      assert.deepEqual((await log()).filter((entry) => entry[0] === "register").at(-1), ["register", "سارة العتيبي", "sara@example.test"]);

      // ---- نسيت كلمة المرور: رسالة واحدة سواء كان للبريد حساب أم لا ----
      dialog = await start();
      await dialog.getByRole("button", { name: "نسيت كلمة المرور؟", exact: true }).click();
      const reset = dialog.getByRole("form", { name: "إعادة تعيين كلمة المرور", exact: true });
      assert.equal(await dialog.getByRole("button", { name: "تسجيل الدخول باستخدام Google" }).count(), 0);
      await reset.getByRole("button", { name: "إرسال رابط التعيين", exact: true }).click();
      assert.equal(await alertText(), "اكتب بريدك الإلكتروني");
      const messages = [];
      for (const address of ["member@example.test", "nobody@example.test"]) {
        await reset.getByLabel("البريد الإلكتروني", { exact: true }).fill(address);
        await reset.getByRole("button", { name: /^إرسال/ }).click();
        messages.push(plain(await reset.getByRole("status").innerText()).trim());
      }
      assert.equal(messages[0], messages[1], "الرد نفسه لبريد مسجَّل وغير مسجَّل");
      assert.match(messages[0], /^إن كان لهذا البريد حساب/);
      assert.deepEqual((await log()).filter((entry) => entry[0] === "reset"), [["reset", "member@example.test"], ["reset", "nobody@example.test"]]);
      await fits("نسيت كلمة المرور"); await forbidden(dialog, "نسيت كلمة المرور"); await shot("reset");
      await dialog.getByRole("button", { name: "الرجوع إلى تسجيل الدخول", exact: true }).click();
      // ---- Google ما زال موجوداً ويدخل ----
      await dialog.getByRole("button", { name: "تسجيل الدخول باستخدام Google", exact: true }).click();
      await page.getByRole("navigation", { name: "التنقل الرئيسي" }).waitFor();
      assert.deepEqual((await log()).at(-1), ["google"]);

      // ---- نافذة الدخول في شاشات ما قبل الدخول: المكوّن نفسه ----
      await page.goto(`${base}/tests/ui/app.html?scenario=tour-guest`);
      await page.locator(".app").first().waitFor();
      await page.evaluate(() => { history.pushState({}, "", "/s/qa_public_a"); dispatchEvent(new PopStateEvent("popstate")); });
      await page.getByRole("button", { name: "احجز زيارتك", exact: true }).click();
      const sheet = page.getByRole("dialog", { name: "تسجيل الدخول", exact: true });
      for (const label of ["البريد الإلكتروني", "كلمة المرور"]) await sheet.getByLabel(label, { exact: true }).waitFor();
      for (const button of ["تسجيل الدخول", "إنشاء حساب جديد", "نسيت كلمة المرور؟", "تسجيل الدخول باستخدام Google"]) await sheet.getByRole("button", { name: button, exact: true }).waitFor();
      await fits("نافذة الدخول قبل الإسطبل"); await shot("layer-sign-in");
      await sheet.getByLabel("البريد الإلكتروني", { exact: true }).fill("pending@example.test");
      await sheet.getByLabel("كلمة المرور", { exact: true }).fill("pending-pass-1");
      await sheet.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
      await page.getByRole("main", { name: "تأكيد البريد الإلكتروني", exact: true }).getByRole("heading", { name: "أكّد بريدك الإلكتروني", exact: true }).waitFor();
      assert.deepEqual((await page.evaluate(() => window.__layerQA())).filter((c) => c[0] === "join"), [], "حساب غير مؤكَّد لا ينضم لإسطبل");

      // إسطبلي: نختبر شاشة التطبيق الأصلي عند غياب إضافة Google مع بقاء الدخول بالبريد متاحًا.
      dialog=await start();
      await page.evaluate(async () => {
        const {Capacitor}=await import("/src/web/capacitor-core.ts");
        Capacitor.isNativePlatform=()=>true;
      });
      await dialog.getByRole("button",{name:"إنشاء حساب جديد",exact:true}).click();
      const alternative="الدخول بحساب Google غير متاح في هذه النسخة. ادخل بالبريد وكلمة المرور.";
      await dialog.getByText(alternative,{exact:true}).waitFor();
      assert.equal(await dialog.getByRole("button",{name:"تسجيل الدخول باستخدام Google",exact:true}).count(),0);
      await dialog.getByRole("button",{name:"لديّ حساب: تسجيل الدخول",exact:true}).click();
      await dialog.getByText(alternative,{exact:true}).waitFor();
      assert.equal(await dialog.getByRole("button",{name:"تسجيل الدخول باستخدام Google",exact:true}).count(),0);
      assert.equal(await dialog.getByRole("button",{name:"تسجيل الدخول",exact:true}).isEnabled(),true);
      assert.deepEqual(errors, [], "أخطاء في الصفحة");
      await context.close();
      passed.push(width);
    }
    console.log(`PASS sign-in UI at widths ${passed.join(", ")}: email + password, Arabic validation and errors, create account → verify screen → continue, resend cooldown, neutral password reset, Google still offered, same panel before entering a stable`);
  } finally {
    if (browser) await browser.close();
    server?.kill();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
