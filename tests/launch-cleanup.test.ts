// إسطبلي (تنظيف ما قبل الإطلاق، dl/pre-launch-cleanup.md القسم أ): ما حُذف لا يعود، وما بقي محروس.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync("src/App.tsx", "utf8");

test("البند ٤: تصدير Excel لمالك الإسطبل وحده، بلا مسار ملف ناقص", () => {
  const calls = [...app.matchAll(/exportExcel\(/g)].map((m) => m.index!);
  assert.equal(calls.length, 1, "موضع واحد يستدعي التصدير");
  const block = app.lastIndexOf('{isAdmin && tab==="reports" && <>', calls[0]);
  assert.ok(block > 0 && !app.slice(block, calls[0]).includes("</>}"), "زر Excel داخل «التقارير» للمدير وحده");
  assert.match(app, /exportExcel\(s, month\)/);
  for (const file of ["src/export.ts", "src/export-horses.ts"])
    assert.doesNotMatch(readFileSync(file, "utf8"), /includeFinancials/, file);
});

// البند ٢ (أمر أمجد ٥ ديسمبر): «تبديل المستخدم (مؤقت)» يبقى لمشرف المنصة وحده، للقراءة فقط، بين المستخدمين الموجودين.
test("البند ٢: تبديل المستخدم لمشرف المنصة وحده، وكل كتابة مرفوضة أثناءه", async () => {
  const { canPreview, previewOwners, previewVisitors } = await import("../src/user-preview");
  const admin = { uid: "a", role: "admin", displayName: "م", dataReady: true } as const;
  assert.equal(canPreview(admin, false), false, "مدير إسطبل ليس مشرف المنصة");
  for (const role of ["employee", "owner", "viewer", "visitor"] as const) assert.equal(canPreview({ ...admin, role }, true), false, role);
  const preview = readFileSync("src/user-preview.tsx", "utf8");
  assert.match(preview, /USER_PREVIEW_ENABLED && platformAdmin && !!a && a\.role === "admin" && !a\.disabled/);
  assert.doesNotMatch(preview, /from "\.\/(service|layer-service)"|httpsCallable|firebase\//, "لا اتصال بالخادم من التبديل");
  // الأمران الوحيدان للكتابة في بيانات الإسطبل (operate و manageMember) يُستبدلان برفض محلي أثناء العرض.
  assert.match(app, /const execute: typeof realExecute = previewing \? async \(\) => \{ throw new Error\(PREVIEW_BLOCKED\); \} : async \(command\) => \{\s*try \{ const result = await sent\(\(\) => realExecute\(command\)\);/);
  assert.match(app, /const member: typeof realMember = previewing \? async \(\) => \{ throw new Error\(PREVIEW_BLOCKED\); \} : \(\.\.\.args\) => sent\(\(\) => realMember\(\.\.\.args\)\);/);
  // العطل 30: الحفظ ينتظر اكتمال البيانات قبل الإرسال.
  assert.match(app, /const sent = async <T,>\(send: \(\) => Promise<T>\) => \{\s*try \{\s*await settled\(\);\s*const result = await send\(\);/);
  // والكتابات خارجهما مخفية أو موقوفة أثناء العرض.
  assert.match(app, /if \(!previewing\) void saveTourVersion\(/);
  assert.match(app, /\{!previewing && a\.dataReady && !isPrimaryAdmin && \(\s*<MenuLink icon=\{<LogOut \/>\}/);
  assert.match(app, /\{!previewing && !isStaff && <button className="button" onClick=\{\(\)=>setReportOpen\(true\)\}/);
  assert.match(app, /canCompose=\{can\("messages"\) && !previewing\}/);
  // يبدّل بين الموجودين فقط: القوائم من سجل الملاك وحسابات الزوار في الحالة نفسها، بلا إنشاء.
  const s = { owners: [{ id: "o1", displayName: "كايد" }], horses: [], visitorAccounts: [{ id: "v1", visitorId: "v1", displayName: "سارة" }] } as never;
  assert.deepEqual(previewOwners(s).map((o) => o.ownerId), ["o1"]);
  assert.deepEqual(previewVisitors(s).map((v) => v.visitorId), ["v1"]);
});

// إسطبلي (أمر أمجد ٥ ديسمبر): التبديل مُفعَّل لمشرف المنصة وحده، ولا يظهر ولا يعمل لغيره، ولا زر إشعارات الجهاز أثناء العرض.
test("تبديل المستخدم مُفعَّل لمشرف المنصة وحده، ومغلق على غيره", async () => {
  const { canPreview, USER_PREVIEW_ENABLED } = await import("../src/user-preview");
  assert.equal(USER_PREVIEW_ENABLED, true);
  const admin = { uid: "a", role: "admin", displayName: "م", dataReady: true } as const;
  assert.equal(canPreview(admin, true), true, "مشرف المنصة وهو مدير الإسطبل المفتوح");
  assert.equal(canPreview(admin, false), false, "مدير إسطبل ليس مشرف المنصة");
  assert.equal(canPreview(admin), false);
  assert.equal(canPreview(null, true), false);
  assert.equal(canPreview({ ...admin, disabled: true }, true), false);
  for (const role of ["employee", "owner", "viewer", "visitor"] as const) assert.equal(canPreview({ ...admin, role }, true), false, role);
  // يظهر (زرّا القائمة والرئيسية) ويعمل (حالة العرض) بالشرط نفسه فقط.
  const shown = [...app.matchAll(/PreviewSwitcher state=\{rawState\}/g)].length;
  assert.equal(shown, 2);
  assert.equal([...app.matchAll(/canPreview\(rawActor, isPlatformAdmin\)/g)].length, 4, "القائمة والرئيسية والجولة وحالة العرض");
  assert.match(app, /const previewing = preview && rawActor && canPreview\(rawActor, isPlatformAdmin\) \? previewState/);
  // شريط واضح أثناء العرض، وزره يعيد إلى حساب المشرف.
  assert.match(app, /\{previewing && preview && <PreviewBanner target=\{preview\} onBack=\{\(\) => switchUser\(null\)\} \/>\}/);
  // زر إشعارات الجهاز (يكتب تسجيل الجهاز في الخادم) لا يُعرض أثناء العرض.
  assert.match(app, /readOnly=\{!!previewing\}/);
  assert.match(readFileSync("src/notifications.tsx", "utf8"), /\{androidPush && !readOnly && \(/);
});
