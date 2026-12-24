// إسطبلي (الجولة ٣٣، الإصلاح): من مراجعتي الجولة (dl/r33-review.md وdl/r33-codex-review.md):
// ١ D-02: نية «إسطبل» تُنسى عند إغلاق نافذة الدخول في الرئيسية، و«تسجيل الدخول» يفتح وضع الدخول، والملاحظة تتبع الوضع الظاهر.
// ٢ B-06: «يُحفظ تقرير الشهر مرة واحدة ولا يُستبدل.» وسطر «الشهر الجاري مفتوح…» بشرط زر الحفظ نفسه.
// ٣ ملاحظة 0.5.4: الإخراج يلغي المؤكدة والمعلّقة.
// ٤ ربط سجل المالك: «بلا ربط» الصريح يفك الربط في الخادم، والنموذج يمسح قيمة لم تعد في الخيارات.
// ٥ B-07: زر «شراء» في نافذة الصنف لما «نفد» أيضًا.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { assertOwnerLink, memberOwnerLink } from "../functions/src/owners";
import { EXIT_CANCELS_BOOKING } from "../functions/src/services";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

// ملفات الواجهة تستورد CSS؛ في الاختبار يُستبدل بوحدة فارغة كي تُعرض المكوّنات نفسها (كما في round33-f2-screens).
registerHooks({ load: (url, context, next) => url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context) });
const { dropStaleOptions, ownerLinkOptions, stockItemToBuy } = await import("../src/stable-fields");
const { monthReportOpen } = await import("../src/finance-ui");

const read = (file: string) => readFileSync(file, "utf8");
const app = read("src/App.tsx");

test("١ D-02: إغلاق نافذة الدخول في الرئيسية بلا دخول (زر الإغلاق، الرجوع في المتصفح، زر أندرويد، «الرئيسية») ينسى نية «إسطبل»", () => {
  assert.match(app, /const closeLogin = \(\) => \{ startIntent\.set\(""\); setLoginOpen\(false\); \};/);
  assert.match(app, /<Modal guard=\{false\} title=\{message\("AppText1", \{value1: BRAND\.name\}\)\} close=\{\(\) => \{ if \(signInBusy\) return false; closeLogin\(\); \}\}>/);
  // إسطبلي (العطل 60، D-131): الرجوع في المتصفح وزر أندرويد يغلقان النافذة العليا بدالة إغلاقها نفسها (open-windows).
  assert.equal(app.split("closeTopWindow()").length - 1, 2);
  assert.ok(app.includes(`if (page === "welcome") { closeLogin(); return; }`));
  // الإغلاق بعد الدخول (البوابة) وحده يبقى setLoginOpen(false) مباشرة: النية تُستعمل في البوابة.
  for (const line of app.split("\n").filter((l) => l.includes("setLoginOpen(false)") && !l.includes("const closeLogin")))
    assert.match(line, /phase === "choosing" \|\| phase === "unverified"|^\s*setLoginOpen\(false\);\s*$/, line.trim());
  // «تسجيل الدخول» في رأس الموقع وفي الشريط يفتح وضع الدخول وينسى النية.
  assert.ok(app.includes(`if (page === "login") { startIntent.set(""); setLoginRegister(false); setLoginOpen(true); return; }`));
  assert.ok(app.includes(`onLogin={() => { startIntent.set(""); setLoginRegister(false); setLoginOpen(true); }}`));
  // الدليل: «تسجيل الدخول» يفتح وضع الدخول دائمًا (لا يُستنتج الوضع من النية المحفوظة).
  const layers = read("src/layers-ui.tsx");
  assert.doesNotMatch(layers, /startIntent\.get\(\) === "stable"/);
  assert.match(layers, /<LoginDialog key=\{loginRegister \? "register" : "signin"\} reason=\{loginReason \|\| undefined\} register=\{loginRegister\} close=\{close\} \/>/);
  assert.match(layers, /setLoginReason\(null\); setLoginRegister\(false\);/);
});

test("١ المراجع ٤: الانتقال من «إنشاء حساب جديد» إلى الدخول يعرض ملاحظة الدخول لا «أنشئ حسابك أولًا…»", () => {
  // sign-in-ui يستورد service (إعداد Firebase) فلا يُعرض هنا؛ يُفحص كل وضع في كتلته.
  const signIn = read("src/sign-in-ui.tsx");
  const block = (start: string, end: string) => signIn.slice(signIn.indexOf(start), signIn.indexOf(end, signIn.indexOf(start)));
  const register = block('{mode === "register" && (', '{mode === "reset" && ('), signin = block("{biometric}", "</>");
  assert.match(register, /\{registerNote && <p className="muted small sign-in-note">\{registerNote\}<\/p>\}/);
  assert.doesNotMatch(register, /\{note\}/);
  assert.match(signin, /\{note && <p className="muted small">\{note\}<\/p>\}/);
  assert.doesNotMatch(signin, /registerNote/);
  // نافذة الرئيسية: ملاحظة الدخول ثابتة، وملاحظة التسجيل لـ«سجّل إسطبلك».
  assert.match(app, /note=\{message\("alreadyAMemberSignInWithThe"\)\} registerNote=\{loginRegister \? message\("createAccountThenStable"\) : undefined\}/);
});

test("٢ B-06: نص التأكيد لا يدّعي إقفال الشهر، وسطر «الشهر الجاري مفتوح…» بشرط زر الحفظ نفسه", () => {
  assert.equal(ar.reportSavedOnce, "يُحفظ تقرير الشهر مرة واحدة ولا يُستبدل.");
  assert.equal(en.reportSavedOnce, "The month report is saved once and can't be replaced.");
  for (const text of [ar.reportSavedOnce, en.reportSavedOnce]) assert.doesNotMatch(text, /مقفل|locked/);
  const empty = { financialReports: [] as { id: string }[], financialPeriods: [] as { id: string; closed?: boolean }[] };
  assert.equal(monthReportOpen(empty, "2026-12"), true);
  assert.equal(monthReportOpen({ ...empty, financialReports: [{ id: "2026-12" }] }, "2026-12"), false, "حُفظ تقريره");
  assert.equal(monthReportOpen({ ...empty, financialPeriods: [{ id: "2026-12", closed: true }] }, "2026-12"), false, "أُقفل");
  assert.equal(monthReportOpen({ financialReports: [{ id: "2026-11" }], financialPeriods: [{ id: "2026-11", closed: true }, { id: "2026-12" }] }, "2026-12"), true);
  const reports = app.slice(app.indexOf('{isAdmin && tab==="reports" && <>'), app.indexOf("<MonthResult state={s} month={month} report/>"));
  assert.match(reports, /monthReportOpen\(s, month\) && <p className="small muted report-auto-lock">/);
  assert.match(reports, /\{monthReportOpen\(s, month\) &&\s*<Button kind="outline" onClick=\{saveMonthReport\}>/);
  assert.match(read("src/finance-ui.tsx"), /: monthReportOpen\(state, month\) \? t\("theCurrentMonthIsOpenItWill"\) : null\}/);
});

test("٣ ملاحظة 0.5.4: الإخراج يلغي حجوزاته المؤكدة والمعلّقة (كما EXIT_CANCELS_BOOKING)", () => {
  assert.deepEqual([...EXIT_CANCELS_BOOKING].sort(), ["confirmed", "pending"]);
  assert.equal(ar.release054Checkout, "عند إخراج الخيل تُلغى بلا رسوم حجوزاته المؤكدة والمعلّقة من يوم الخروج فصاعدًا.");
  assert.equal(en.release054Checkout, "When a horse checks out, its confirmed and pending bookings from the checkout day onward are canceled with no fee.");
});

test("٤ Codex ٦: وكيل سجلٍ له حساب يصير «مالك خيل» بـ«بلا ربط»: يُقبل بلا ربط (كان يعيد السجل القديم فيُرفض)", () => {
  const agent = { role: "viewer", ownerRecordId: "7", email: "agent@example.test" };
  const record7 = { id: "7", linkedUserId: "owner-account", displayName: "فهد" };
  const link = memberOwnerLink(agent, "owner", "");
  assert.deepEqual(link, { ownerId: "", clear: true });
  // مسار الخادم: لا سجل = لا فحص ربط؛ والسجل القديم كان يُرفض بـ«المالك مرتبط بحساب آخر».
  assert.throws(() => assertOwnerLink(record7, "12", agent.email, agent.ownerRecordId), /المالك مرتبط بحساب آخر/);
  // بقية السلوك كما كان: الغائب يُبقي الربط، والقيمة الجديدة تُطلب، والوكيل الذي يصير موظفًا يُفك ربطه.
  assert.deepEqual(memberOwnerLink(agent, "owner", undefined), { ownerId: "7", clear: false });
  assert.deepEqual(memberOwnerLink(agent, "viewer", "9"), { ownerId: "9", clear: false });
  assert.deepEqual(memberOwnerLink(agent, "employee", undefined), { ownerId: "", clear: true });
  assert.deepEqual(memberOwnerLink({ role: "owner" }, "owner", ""), { ownerId: "", clear: false }, "بلا ربط سابق: لا شيء يُفك");
  assert.deepEqual(memberOwnerLink({ role: "owner", ownerRecordId: "3" }, "owner", ""), { ownerId: "", clear: true });
  const index = read("functions/src/index.ts");
  assert.ok(index.includes("const { ownerId, clear: clearLink } = memberOwnerLink(member, data.role, data.ownerRecordId);"));
  assert.doesNotMatch(index, /data\.ownerRecordId \|\| member\.ownerRecordId/);
  assert.ok(index.includes("...(ownerId ? { ownerRecordId: ownerId } : clearLink ? {ownerRecordId:FieldValue.delete()} : {}),"));
  // السجل السابق المربوط بهذا الحساب يُفك عنه (القراءة قبل أي كتابة في المعاملة).
  const update = index.slice(index.indexOf("memberOwnerLink(member, data.role"), index.indexOf("// إسطبلي: مدير صار غير مدير"));
  assert.ok(update.indexOf("const previous = previousRef ? await tx.get(previousRef) : null;") < update.indexOf("tx.update("));
  assert.match(update, /if \(previousRef && previous\?\.exists && previous\.data\(\)\?\.linkedUserId === id\)\s+tx\.update\(previousRef, \{ linkedUserId: "", updatedAt: Timestamp\.now\(\) \}\);/);
});

test("٤ المراجع ٦: تغيير نوع العضوية إلى غير «وكيل المالك» يمسح سجلًا مربوطًا بحساب آخر من النموذج", () => {
  const owners = [{ id: "7", displayName: "فهد", linkedUserId: "owner-account" }, { id: "8", displayName: "سعد" }];
  const fields = [{ name: "role" }, { name: "ownerRecordId", optionsFor: (v: Record<string, any>) => ownerLinkOptions(owners, v.role, "12") }];
  assert.deepEqual(dropStaleOptions({ role: "owner", ownerRecordId: "7" }, fields), { role: "owner", ownerRecordId: "" });
  assert.deepEqual(dropStaleOptions({ role: "employee", ownerRecordId: "7" }, fields), { role: "employee", ownerRecordId: "" });
  // ما زال في الخيارات يبقى.
  assert.deepEqual(dropStaleOptions({ role: "viewer", ownerRecordId: "7" }, fields), { role: "viewer", ownerRecordId: "7" });
  assert.deepEqual(dropStaleOptions({ role: "owner", ownerRecordId: "8" }, fields), { role: "owner", ownerRecordId: "8" });
  assert.deepEqual(dropStaleOptions({ role: "owner" }, fields), { role: "owner" });
  assert.match(app, /set\(\(p\) => dropStaleOptions\(\{ \.\.\.p, \[name\]: value,[\s\S]*?\}, form\.fields\)\);/);
});

test("٥ B-07 (المراجع ٧): زر «شراء» في نافذة الصنف لما نفد أو بنقص للتحقق أو بلغ حد التنبيه أو ينقص، بشرط «للشراء» نفسه", () => {
  assert.equal(stockItemToBuy({ currentStock: 0, minThreshold: 2 }, { shortage: 3 }), true, "نفد");
  assert.equal(stockItemToBuy({ currentStock: 0, minThreshold: 0 }, { shortage: 0 }), true, "نفد بلا حد تنبيه");
  assert.equal(stockItemToBuy({ currentStock: -1, minThreshold: 0 }, undefined), true, "نقص للتحقق");
  assert.equal(stockItemToBuy({ currentStock: 5, minThreshold: 2 }, { shortage: 2 }), true, "يحتاج شراء");
  assert.equal(stockItemToBuy({ currentStock: 2, minThreshold: 2 }, { shortage: 0 }), true, "بلغ حد التنبيه");
  assert.equal(stockItemToBuy({ currentStock: 5, minThreshold: 2 }, { shortage: 0 }), false);
  assert.match(app, /\{stockItemToBuy\(m, stockNeeds\.items\.find\(i => i\.id === m\.id\)\) && <Button kind="gold" onClick=\{\(\) => purchase\(m\)\}>\{message\("buy"\)\}<\/Button>\}/);
  assert.match(app, /className=\{`pill \$\{stockItemToBuy\(m, stockNeeds\.items\.find\(i => i\.id === m\.id\)\) \? "red" : ""\}`\}/);
  assert.match(read("src/stock-overview.tsx"), /const short=\(m:Row\)=>stockItemToBuy\(m,need\.get\(m\.id\)\);/);
});
