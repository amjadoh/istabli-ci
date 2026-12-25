// الخروج قبل بدء تجربة الشاشات: يوصل التطبيق للصفحة الرئيسية (بلا حساب) من أي حالة تركه فيها تشغيل سابق أو إنسان.
// السبب: كان screens.cjs يفترض أن كل شاشة عنوانها فيه «إسطبل» فيها زر الحساب، فيضغطه. لكن شاشة «اختيار الإسطبل»
// وشاشة الفتح «فتح إسطبلي» ليس فيهما زر الحساب، فيتوقف الضغط 30 ثانية ثم ينهار السكربت (locator.click: Timeout) قبل أول بند.
// الحل: نقرأ حالة الشاشة كل مرة، ونختار الفعل المناسب لها (pickAction، دالة صافية مختبرة)، بمهلات قصيرة ومهلة كلية.

/** يقرأ حالة الشاشة الحالية (يُنفَّذ داخل الصفحة). */
function readState() {
  const visible = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const dialogs = [...document.querySelectorAll("dialog[open]")];
  const popover = document.querySelector("nav.account-popover");
  const logout = [...document.querySelectorAll("button")].some((b) =>
    b.textContent.trim() === "تسجيل الخروج" && visible(b) && !b.closest("nav.account-popover") && !b.closest("dialog"));
  const busyLoading = !!document.querySelector(".startup-screen") || !!document.querySelector(".session-restoring");
  const phase = document.querySelector(".account-menu-toggle") ? "app"
    : document.querySelector(".stable-gate") ? "gate"
    : busyLoading ? "loading"
    : document.querySelector(".landing") ? "landing"
    : "unknown";
  return {
    phase,
    path: location.pathname,
    popover: visible(popover),
    dialog: dialogs.length ? dialogs[dialogs.length - 1].getAttribute("aria-label") || "نافذة" : null,
    tour: visible(document.querySelector(".tour-skip")),
    logout,
  };
}

/**
 * الفعل التالي لحالة الشاشة:
 * done: الصفحة الرئيسية بلا نوافذ. dismiss: نافذة أو جولة تغطي الشاشة. menu-logout: قائمة الحساب مفتوحة.
 * open-menu: داخل التطبيق والقائمة مغلقة. button-logout: زر «تسجيل الخروج» ظاهر (البوابة، تأكيد البريد، تعذر الفتح).
 * home: صفحة غير الرئيسية (مثل /platform أو /stables). wait: التطبيق ما زال يفتح.
 */
function pickAction(s) {
  if (s.dialog || s.tour) return "dismiss";
  if (s.popover) return "menu-logout";
  if (s.phase === "landing") return "done";
  if (s.phase === "app") return "open-menu";
  if (s.logout) return "button-logout";
  if (s.phase === "loading" || s.phase === "gate") return "wait";
  return s.path === "/" ? "wait" : "home";
}

const describe = (s) => `${s.phase} ${s.path}${s.dialog ? ` نافذة «${s.dialog}»` : ""}${s.popover ? " قائمة الحساب مفتوحة" : ""}${s.tour ? " جولة" : ""}${s.logout ? " زر خروج ظاهر" : ""}`;

/** يغلق النوافذ والجولة: زر «إغلاق» في النافذة، وإلا Escape. */
async function dismiss(p) {
  const skip = p.locator(".tour-skip");
  if (await skip.count()) { await skip.first().click({ timeout: 3000 }).catch(() => {}); return; }
  const d = p.locator("dialog[open]").last();
  const closed = await d.locator('.modal-heading button[aria-label="إغلاق"], button[aria-label="إغلاق"]').first().click({ timeout: 3000 }).then(() => true, () => false);
  if (!closed) await p.keyboard.press("Escape").catch(() => {});
}

/**
 * يوصل التطبيق للصفحة الرئيسية بلا حساب. يرجع سجل الأفعال، ويرمي خطأ واضحًا فيه آخر حالة إن لم يصل خلال المهلة.
 * opts: home (عنوان الصفحة الرئيسية)، timeout (المهلة الكلية بالملّي ثانية)، log (طباعة كل فعل).
 */
async function signOutToLanding(p, { home, timeout = 90000, log = () => {} } = {}) {
  const until = Date.now() + timeout, trail = [];
  let s = null, homeVisits = 0;
  if (home) await p.goto(home).catch(() => {});
  while (Date.now() < until) {
    s = await p.evaluate(readState).catch(() => null);
    if (!s) { await p.waitForTimeout(500); continue; } // الصفحة تتنقّل
    const action = pickAction(s);
    if (action !== "wait" && trail[trail.length - 1] !== `${action}: ${describe(s)}`) { trail.push(`${action}: ${describe(s)}`); log(action, describe(s)); }
    if (action === "done") {
      // نتأكد أن الرئيسية ثابتة (نافذة البصمة أو ملاحظات الإصدار قد تظهر بعد لحظة).
      await p.waitForTimeout(1200);
      const again = await p.evaluate(readState).catch(() => null);
      if (again && pickAction(again) === "done") return trail;
      continue;
    }
    if (action === "dismiss") await dismiss(p);
    else if (action === "menu-logout") await p.locator("nav.account-popover").getByRole("button", { name: "تسجيل الخروج", exact: true }).click({ timeout: 5000 }).catch(() => {});
    else if (action === "open-menu") await p.locator(".account-menu-toggle").first().click({ timeout: 5000 }).catch(() => {});
    else if (action === "button-logout") await p.getByRole("button", { name: "تسجيل الخروج", exact: true }).last().click({ timeout: 5000 }).catch(() => {});
    else if (action === "home") { if (home && homeVisits++ < 3) await p.goto(home).catch(() => {}); else trail.push("لا يمكن الرجوع للرئيسية"); }
    await p.waitForTimeout(action === "wait" ? 1000 : 800);
  }
  throw new Error(`تعذر الوصول للصفحة الرئيسية بلا حساب خلال ${Math.round(timeout / 1000)} ث. آخر حالة: ${s ? describe(s) : "؟"} · الأفعال: ${trail.join(" ← ") || "لا شيء"}`);
}

/** يفتح قائمة الحساب (أو يرجعها إن كانت مفتوحة) بعد إغلاق ما يغطيها، بمهلة قصيرة ورسالة واضحة. */
async function openAccountMenu(p) {
  const m = p.getByRole("navigation", { name: "المزيد وخيارات الحساب" });
  for (let i = 0; i < 4; i++) {
    if (await m.count()) return m;
    const s = await p.evaluate(readState).catch(() => null);
    if (s && (s.dialog || s.tour)) { await dismiss(p); continue; }
    if (s && s.phase !== "app") throw new Error(`قائمة الحساب غير موجودة في هذه الشاشة (${describe(s)})`);
    await p.locator(".account-menu-toggle").first().click({ timeout: 5000 }).catch(() => {});
    await m.waitFor({ timeout: 3000 }).catch(() => {});
  }
  if (await m.count()) return m;
  throw new Error("تعذر فتح قائمة الحساب");
}

// ───── الدخول وفتح الإسطبل (مشترك بين كل سكربتات الجوال) ─────
// قبل 0.3.2 كانت كل السكربتات تنتظر بعد الدخول `main.stable-gate` ثم تضغط `.stable-gate-item` بلا مهلة.
// في 0.3.2 صار نفس الكلاس لشاشة «تأكيد البريد الإلكتروني» ولشاشة «أنشئ إسطبلك» (حساب بلا إسطبل)، وما فيهما عناصر إسطبلات،
// فيتوقف الضغط 30 ثانية ثم ينهار السكربت بـ locator.click: Timeout. هنا نقرأ وين وصلنا بالضبط ونرمي رسالة واضحة.

/** وين وصل التطبيق بعد الدخول (يُنفَّذ داخل الصفحة). where: app | pick | unverified | no-stable | platform | null (ما زال يفتح). */
function landedState() {
  const text = (el) => (el && el.textContent || "").replace(/\s+/g, " ").trim();
  const loginAlert = text(document.querySelector('dialog[open] form[aria-label="تسجيل الدخول بالبريد وكلمة المرور"] [role=alert]'));
  // إسطبلي: للضيف شريط تنقل أيضًا؛ لا يثبت دخول الإسطبل إلا بظهور زر الحساب معه.
  if (document.querySelector('nav[aria-label="التنقل الرئيسي"]') && document.querySelector(".account-menu-toggle")) {
    return { where: "app", stable: text(document.querySelector("header .stable-name")), loginAlert };
  }
  const gate = document.querySelector("main.stable-gate");
  if (gate) {
    const label = gate.getAttribute("aria-label") || "";
    const where = label === "اختيار الإسطبل" ? "pick" : label === "تأكيد البريد الإلكتروني" ? "unverified" : "no-stable";
    return {
      where, label, loginAlert,
      stables: [...gate.querySelectorAll(".stable-gate-item")].map((b) => text(b.querySelector("bdi")) || text(b)),
      platform: [...gate.querySelectorAll("button")].some((b) => text(b) === "إدارة المنصة"),
      alert: text(gate.querySelector("[role=alert]")),
    };
  }
  if ([...document.querySelectorAll("main h1")].some((h) => text(h).includes("إدارة المنصة"))) return { where: "platform", loginAlert };
  return { where: null, loginAlert };
}

/** ينتظر حالة من landedState تحقق الشرط، أو يرمي برسالة فيها آخر حالة. */
async function waitLanded(p, ok, { timeout, what }) {
  const until = Date.now() + timeout;
  let s = null;
  while (Date.now() < until) {
    s = await p.evaluate(landedState).catch(() => null);
    if (s && ok(s)) return s;
    await p.waitForTimeout(500);
  }
  throw new Error(`${what}: ما وصلنا خلال ${Math.round(timeout / 1000)} ث (آخر حالة: ${s ? s.where || "ما زال يفتح" : "؟"}${s && s.label ? ` «${s.label}»` : ""})`);
}

/** يضغط عنصرًا بمهلة قصيرة، ولو ما انلقى يرمي رسالة فيها اسمه بدل «locator.click: Timeout 30000ms». */
async function press(locator, what, timeout = 10000) {
  try { await locator.click({ timeout }); }
  catch (e) {
    // «موجود لكن مغطّى/معطّل» غير «مو موجود»: نذكر الفرق عشان ما يضيع وقت في محددات سليمة.
    const n = await locator.count().catch(() => 0);
    throw new Error(n ? `${what} موجود لكن ما انضغط خلال ${Math.round(timeout / 1000)} ث (مغطّى أو معطّل؟)` : `ما لقيت ${what} خلال ${Math.round(timeout / 1000)} ث`);
  }
}

/**
 * يدخل بالبريد وكلمة المرور من الصفحة الرئيسية (شاشة الدخول في 0.3.2). يرجع حالة landedState بعد الدخول.
 * يرمي برسالة واضحة لو رفض التطبيق الدخول (كلمة مرور خطأ، شبكة…) أو وقف عند تأكيد البريد.
 */
async function signIn(p, { email, password, timeout = 90000 }) {
  if (!email || !password) throw new Error("الحساب الوهمي أو كلمة المرور ناقصة في trial-accounts.json");
  await press(p.locator("header .header-login"), "زر «دخول الأعضاء» في الصفحة الرئيسية");
  const form = p.locator('dialog[open] form[aria-label="تسجيل الدخول بالبريد وكلمة المرور"]').last();
  await form.waitFor({ timeout: 10000 }).catch(() => { throw new Error("نافذة الدخول بالبريد ما ظهرت"); });
  await form.getByLabel("البريد الإلكتروني").fill(email);
  await form.getByLabel("كلمة المرور", { exact: true }).fill(password);
  const before = (await form.locator("[role=alert]").allInnerTexts().catch(() => [])).join(" ");
  await press(form.getByRole("button", { name: "تسجيل الدخول", exact: true }), "زر «تسجيل الدخول»");
  const s = await waitLanded(p, (x) => x.where || (x.loginAlert && x.loginAlert !== before), { timeout, what: `الدخول بـ ${email}` });
  if (!s.where) throw new Error(`التطبيق رفض الدخول: ${s.loginAlert}`);
  if (s.where === "unverified") throw new Error(`الحساب ${email} واقف عند «تأكيد البريد الإلكتروني» (بريده غير مؤكَّد)`);
  return s;
}

/**
 * يفتح إسطبلًا ويوصل للتنقل الرئيسي. name (اختياري): جزء من اسم الإسطبل؛ بدونه أول إسطبل.
 * لو التطبيق داخل إسطبل ثاني: «تبديل الإسطبل» من قائمة الحساب. لو الحساب بلا إسطبل: رسالة واضحة.
 */
async function enterStable(p, { name = "", timeout = 60000 } = {}) {
  let s = await waitLanded(p, (x) => x.where && x.where !== "platform", { timeout: 20000, what: "شاشة الإسطبل" });
  if (s.where === "app") {
    if (!name || s.stable.includes(name)) return s;
    const m = await openAccountMenu(p);
    await press(m.getByRole("button", { name: "تبديل الإسطبل", exact: true }), "«تبديل الإسطبل» في قائمة الحساب (الحساب في إسطبل واحد؟)");
    s = await waitLanded(p, (x) => x.where === "pick", { timeout: 30000, what: "شاشة اختيار الإسطبل" });
  }
  if (s.where === "unverified") throw new Error("الحساب واقف عند «تأكيد البريد الإلكتروني»");
  if (s.where !== "pick" || !s.stables.length) throw new Error(`الحساب ما له إسطبل (الشاشة: «${s.label || s.where}»)`);
  const items = p.locator(".stable-gate-item");
  const item = name ? items.filter({ hasText: name }).first() : items.first();
  if (name && !(await item.count())) throw new Error(`ما فيه إسطبل اسمه فيه «${name}». الموجود: ${s.stables.join("، ")}`);
  await press(item, `الإسطبل «${name || s.stables[0]}»`);
  return waitLanded(p, (x) => x.where === "app", { timeout, what: "فتح الإسطبل" });
}

/**
 * مسارات flows.cjs اللي تنطبق على كل صفة في 0.3.2 (من التنقل وقائمة الحساب في App.tsx):
 * - طلب تسجيل خيل: زر «طلب تسجيل خيل» في تبويب «طلباتي» للزائر والمالك فقط (الموظف والمدير يراجعون الطلبات ولا يرسلونها).
 * - الحجز: الزائر من تبويب «الخدمات»، المالك من قائمة الحساب «الخدمات والحجز». الموظف والمدير عندهم «الخدمات والحجوزات» لإدارة الحجوزات، بلا «احجز موعدًا».
 * - البلاغ: «بلّغ عن مشكلة» في صفحة «المزيد» لكل الصفات.
 * المسار اللي ما ينطبق يرجع سبب التخطي (SKIP) بدل ما يُحسب فشل.
 */
function flowPlan(role) {
  const member = role === "visitor" || role === "owner";
  const why = "الموظف والمدير ما عندهم هالمسار في التطبيق (يديرونه من الطرف الثاني)";
  return {
    request: member ? { tab: "طلباتي" } : { skip: why },
    booking: role === "visitor" ? { tab: "الخدمات", list: "حجوزاتي" } : role === "owner" ? { menu: "الخدمات والحجز" } : { skip: why },
    report: { menu: "بيانات حسابي والإعدادات" },
  };
}

/**
 * يفتح لوحة «إدارة المنصة». في 0.3.2 الرابط في بوابة الإسطبلات لمن ما فتح إسطبل، وداخل الإسطبل في صفحة «المزيد» فقط
 * (مو في الشاشة الرئيسية كما كان السكربت يفترض). لو الرابط ما ظهر نفتح /platform مباشرة ونذكر ذلك. يرجع: كيف انفتحت.
 */
async function openPlatform(p, { home }) {
  const link = p.getByRole("button", { name: "إدارة المنصة", exact: true });
  if (!(await link.count()) && (await p.locator(".account-menu-toggle").count())) {
    await press((await openAccountMenu(p)).getByRole("button", { name: "بيانات حسابي والإعدادات", exact: true }), "«بيانات حسابي والإعدادات» في قائمة الحساب");
    await link.first().waitFor({ timeout: 5000 }).catch(() => {});
  }
  let via = "من الرابط";
  if (await link.count()) await press(link.first(), "رابط «إدارة المنصة»");
  else { via = "من العنوان /platform (الرابط غير ظاهر!)"; await p.goto(new URL("/platform", home).href); }
  const tabs = p.getByRole("tablist", { name: "أقسام لوحة المشرف" });
  const denied = p.locator(".empty-state", { hasText: "ليس حساب مشرف" });
  await tabs.or(denied).first().waitFor({ timeout: 40000 }).catch(() => {});
  if (await tabs.count()) return via;
  const why = (await denied.innerText().catch(() => "")).replace(/\s+/g, " ").trim();
  throw new Error(`لوحة «إدارة المنصة» ما انفتحت ${via}${why ? `: ${why}` : " خلال 40 ث"}`);
}

module.exports = { readState, pickAction, signOutToLanding, openAccountMenu, dismiss, landedState, waitLanded, press, signIn, enterStable, flowPlan, openPlatform };
