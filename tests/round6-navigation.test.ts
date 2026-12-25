// إسطبلي (الجولة السادسة، الدفعة ب، D-131): النوافذ وزر الرجوع والروابط والانقطاع والأخطاء ودرج الإشعارات (30، 36، 40، 58، 60، 61، 62، 63، 64).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterWindows, closeTopWindow, countsAsTyped, keepWindow, openWindowCount, registerWindow, typedGuard, windowsSaved } from "../src/open-windows";
import { backStep } from "../src/back-step";
import { appLinkPath, openInvite } from "../src/app-link";
import { holdsScreen } from "../src/session-hold";
import { commandFailure, errorText, OFFLINE_TEXT } from "../src/error-text";
import { errorOrigin, leftOrigin, originGone } from "../src/error-origin";
import { topicTag } from "../functions/src/push-topics";
const { assetLinks, RELEASE_CERT_SHA256 } = await import(new URL("../scripts/app-env.mjs", import.meta.url).href);
const read = (path: string) => readFileSync(path, "utf8");
const app = read("src/App.tsx");
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

/** نافذة كما يسجّلها useGuardedWindow: مكتوب فيها = تسأل. */
function windowOf(state: { typed?: boolean; busy?: boolean } = {}) {
  const log: string[] = [];
  let leave = () => {};
  const shut = () => { log.push("closed"); leave(); };
  leave = registerWindow({ close: () => { if (state.busy) return false; if (state.typed) { log.push("asked"); return false; } shut(); return true; }, saved: () => { state.typed = false; } });
  return { log, state, shut };
}
test("60: زر الرجوع يغلق النافذة العليا وحدها، والأولى بعدها، ونافذة تحفظ أو تسأل تبقى", () => {
  const first = windowOf(), second = windowOf({ typed: true });
  assert.equal(closeTopWindow(), "kept");
  assert.deepEqual([first.log, second.log], [[], ["asked"]]);
  second.shut();
  assert.equal(closeTopWindow(), "closed");
  assert.equal(closeTopWindow(), "none");
  const saving = windowOf({ busy: true });
  assert.equal(closeTopWindow(), "kept");
  saving.shut();
  assert.equal(openWindowCount(), 0);
});
test("58: ضغط الإشعار يغلق كل نافذة ثم يفتح صفحته", () => {
  const report = windowOf(), card = windowOf(), opened: string[] = [];
  assert.equal(afterWindows(() => opened.push("page")), true);
  assert.deepEqual([report.log, card.log, opened], [["closed"], ["closed"], ["page"]]);
});
test("58: نافذة فيها كتابة تسأل، و«تجاهل» يكمل فتح الإشعار، و«متابعة الكتابة» تلغيه", async () => {
  const under = windowOf(), typed = windowOf({ typed: true }), opened: string[] = [];
  assert.equal(afterWindows(() => opened.push("page"), () => opened.push("kept")), false);
  assert.deepEqual([typed.log, under.log, opened], [["asked"], [], []]);
  typed.shut(); await tick();
  assert.deepEqual([under.log, opened], [["closed"], ["page"]]);
  const again = windowOf({ typed: true });
  afterWindows(() => opened.push("second"), () => opened.push("kept"));
  keepWindow();
  again.shut(); await tick();
  assert.deepEqual(opened, ["page", "kept"], "لا يقفز لصفحة الإشعار بعد ما اختار البقاء");
});
test("58 و61: حفظ نجح والنافذة مفتوحة: لا سؤال بعده", () => {
  const typed = windowOf({ typed: true });
  windowsSaved();
  assert.equal(closeTopWindow(), "closed");
  assert.deepEqual(typed.log, ["closed"]);
});
test("61: «مكتوب» = حقل ظاهر تغيّر عن أول قيمته: نص، واختيار، وصورة. والرجوع للقيمة الأولى أو إخفاء الحقل أو حفظه لا يسأل", () => {
  const guard = typedGuard(), name = { type: "text", value: "", isConnected: true };
  guard.touched(name); assert.equal(guard.dirty(), false, "لمس بلا كتابة");
  name.value = "برق"; guard.changed(name); assert.equal(guard.dirty(), true);
  name.value = ""; assert.equal(guard.dirty(), false);
  name.value = "برق"; guard.saved(); assert.equal(guard.dirty(), false);
  name.value = ""; assert.equal(guard.dirty(), false, "أُفرغ النموذج بعد إرساله");
  name.value = "ريح"; guard.changed(name); assert.equal(guard.dirty(), true, "تعديل بعد الحفظ");
  name.isConnected = false; assert.equal(guard.dirty(), false);
  const radio = { type: "radio", checked: true, isConnected: true };
  guard.changed(radio); assert.equal(guard.dirty(), true, "اختيار بلا لمس قبله");
  const file = { type: "file", files: { length: 1 }, isConnected: true }, other = typedGuard();
  other.changed(file); file.files.length = 0; assert.equal(other.dirty(), true, "الصورة المختارة تبقى بعد تفريغ خانتها");
  const field = (selector: string, type = "text", filter = false) => ({ type, matches: (s: string) => s.includes(selector), closest: () => (filter ? {} : null) });
  assert.equal(countsAsTyped(field("input")), true);
  assert.equal(countsAsTyped(field("input", "search")), false);
  assert.equal(countsAsTyped(field("select", "select-one", true)), false, "تصفية");
  assert.equal(countsAsTyped(field("button")), false);
});
test("61: كل النوافذ تمر بالحارس: نافذة App ونافذة ما قبل الدخول، ولا إغلاق يتجاوزه", () => {
  const dialog = read("src/report-dialog.tsx"), layers = read("src/layers-ui.tsx");
  assert.match(dialog, /onCancel=\{\(e\) => \{\s*e\.preventDefault\(\);\s*request\(\);/);
  assert.match(dialog, /onClick=\{request\} aria-label=\{closeLabel \|\| t\("back2"\)\}/);
  assert.match(layers, /const \{ ask, request \} = useGuardedWindow\(ref, close, guard\);/);
  assert.match(app, /detail\.boardingRequest\s*\? <RegistrationRequestForm/, "نموذج الإيواء داخل نافذة التفاصيل المحروسة");
  assert.match(app, /<Modal title=\{detailHorse\?\.name \|\| detail\.title\}/);
  assert.equal([...app.matchAll(/<Modal guard=\{false\}|guard=\{false\}\s*close=/g)].length, 3, "النموذج والكشف (يسألان بأنفسهما) والدخول وحدها");
});

const at = { route: "home" as const, depth: 0, platformHome: false, innerPage: false, fromStable: false };
test("58: إشعار ينتظر الدخول أو لحساب آخر لا يغلق نافذة", () => {
  const follow = app.slice(app.indexOf("followPush.current = (cleared) => {"), app.indexOf("const clearForPush"));
  const order = ['if (destination.action === "wait") return;', 'if (destination.action === "discard")', "if (!cleared) { clearForPush.current(target); return; }", 'if (destination.action === "switch")', "consumePush();\n    switchingForPush"].map((x) => follow.indexOf(x));
  assert.ok(order.every((at, i) => at > 0 && (!i || at > order[i - 1])), order.join());
});
test("60: خطوة الرجوع: الدليل وصفحة الإسطبل ترجعان، ولا خروج إلا من الشاشة الأولى", () => {
  assert.deepEqual(backStep({ ...at, route: "stable", depth: 2 }), { to: "history" });
  assert.deepEqual(backStep({ ...at, route: "stables", depth: 1 }), { to: "history" });
  // فُتحت من رابط: صفحة الإسطبل ← الدليل ← الأولى.
  assert.deepEqual(backStep({ ...at, route: "stable" }), { to: "path", path: "/stables" });
  assert.deepEqual(backStep({ ...at, route: "stables" }), { to: "path", path: "/" });
  for (const route of ["invite", "about", "privacy", "terms", "knowledge", "delete-account", "platform"] as const) assert.deepEqual(backStep({ ...at, route }), { to: "path", path: "/" }, route);
  assert.deepEqual(backStep({ ...at, route: "platform", platformHome: true }), { to: "exit" }, "أول شاشة لمشرف المنصة");
  assert.deepEqual(backStep({ ...at, innerPage: true }), { to: "page" });
  assert.deepEqual(backStep({ ...at, fromStable: true }), { to: "stable" });
  assert.deepEqual(backStep(at), { to: "exit" });
});
test("60: نافذة نوع العضوية والمعاينة وبوابة الإسطبل مسجّلة لزر الرجوع", () => {
  assert.match(read("src/landing.tsx"), /useGuardedWindow\(ref, onClose, false\);/);
  assert.match(read("src/notifications.tsx"), /previewOpen \? registerWindow\(/);
  assert.match(read("src/stable-gate.tsx"), /inner \? registerWindow\(/);
});

const token = "a".repeat(43), site = "https://istabli-qa.web.app";
test("64: التطبيق يقبل رابط الدعوة وصفحة الإسطبل من موقع بيئته وحده", () => {
  assert.equal(appLinkPath(`${site}/i/${token}`, site), "/i/" + token);
  assert.equal(appLinkPath(`${site}/i/${token}?utm=x#y`, site), "/i/" + token);
  assert.equal(appLinkPath(`${site}/s/st46b55c46dcf`, site), "/s/st46b55c46dcf");
  for (const bad of [`https://istabli.web.app/i/${token}`, `http://istabli-qa.web.app/i/${token}`, `${site}/i/short`, `${site}/platform`, `${site}/`, `javascript:alert(1)`, "", undefined, `https://istabli-qa.web.app.evil.test/i/${token}`])
    assert.equal(appLinkPath(bad, site), "", String(bad));
});
test("64: دعوة فُتحت بلا دخول تبقى يومًا على الجهاز ثم تُنسى، وصفحة الإسطبل لا تُحفظ", () => {
  const saved = new Map<string, string>(), store = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) };
  openInvite.keep("/s/st46b55c46dcf", 1000, store); assert.equal(saved.size, 0);
  openInvite.keep("/i/" + token, 1000, store);
  assert.equal(openInvite.read(2000, store), "/i/" + token);
  assert.equal(openInvite.read(1000 + 86400000, store), "");
  openInvite.clear(store); assert.equal(openInvite.read(2000, store), "");
  store.setItem("stables.invite.open", "{bad"); assert.equal(openInvite.read(2000, store), "");
  assert.match(app, /if \(routeBefore\.current === "invite" && route\.name !== "invite"\) openInvite\.clear\(\);/);
  for (const file of ["src/App.tsx", "src/app-link.ts", "src/router.ts"]) for (const line of read(file).split("\n").filter((l) => /console\./.test(l))) assert.doesNotMatch(line, /url|path|token|location/i);
});
test("64: أندرويد يستقبل المسارين من موقع البيئة، وملف الربط ببصمة الشهادة لكل بيئة", () => {
  const manifest = read("android-native/app/src/main/AndroidManifest.xml"), gradle = read("android-native/app/build.gradle");
  const filter = manifest.split('<intent-filter android:autoVerify="true">')[1].split("</intent-filter>")[0];
  for (const part of ["android.intent.action.VIEW", "category.DEFAULT", "category.BROWSABLE", 'android:scheme="https"', 'android:host="${linkHost}"', 'android:pathPrefix="/i/"', 'android:pathPrefix="/s/"']) assert.ok(filter.includes(part), part);
  assert.equal([...filter.matchAll(/pathPrefix/g)].length, 2);
  assert.match(gradle, /manifestPlaceholders = \[linkHost: appEnv == 'qa' \? 'istabli-qa\.web\.app' : 'istabli\.web\.app'\]/);
  for (const [name, id] of [["live", "com.stablesplatform.app"], ["qa", "com.stablesplatform.app.qa"]]) {
    const [link] = assetLinks(name);
    assert.deepEqual([link.target.package_name, link.target.sha256_cert_fingerprints, link.relation], [id, [RELEASE_CERT_SHA256], ["delegate_permission/common.handle_all_urls"]]);
  }
  const play = "AB:".repeat(31) + "CD";
  assert.deepEqual(assetLinks("live", `${RELEASE_CERT_SHA256}, ${play.toLowerCase()}`)[0].target.sha256_cert_fingerprints, [RELEASE_CERT_SHA256, play]);
  assert.throws(() => assetLinks("live", "F7:71"), /بصمة/);
  assert.match(read("scripts/deploy-env.mjs"), /JSON\.stringify\(assetLinks\(name, env\.ANDROID_SHA256\), null, 2\)/);
});

test("30: انقطاع قصير يبقي الشاشة ونماذجها للحساب والإسطبل ونوع العضوية نفسها، وغيره يمسحها", () => {
  const actor = { role: "admin", ownerRecordId: undefined, dataReady: true }, shown = { who: "u|s1", actor };
  const updating = { ...actor, dataReady: false };
  assert.equal(holdsScreen(shown, { who: "u|s1", actor: updating }), true, "نسخة محفوظة على الجهاز بعد قطع النت");
  assert.equal(holdsScreen(shown, { who: "u|s1", actor }), false, "اكتملت: تُعرض الجديدة");
  assert.equal(holdsScreen(shown, { who: null, actor: null, recovering: "u|s1" }), true, "الخدمة تعيد التحقق وحدها");
  assert.equal(holdsScreen(shown, { who: null, actor: null }), false, "خروج أو سحب عضوية");
  assert.equal(holdsScreen(shown, { who: null, actor: null, recovering: "u|s2" }), false);
  assert.equal(holdsScreen(shown, { who: "u|s2", actor: updating }), false, "تبديل الإسطبل");
  assert.equal(holdsScreen(shown, { who: "v|s1", actor: updating }), false, "تبديل الحساب");
  assert.equal(holdsScreen(shown, { who: "u|s1", actor: { ...updating, role: "employee" } }), false, "تغيّر نوع العضوية");
  assert.equal(holdsScreen(shown, { who: "u|s1", actor: { ...updating, ownerRecordId: "o2" } }), false);
  assert.equal(holdsScreen(null, { who: "u|s1", actor: updating }), false, "أول فتح: شاشة الفتح كما هي");
  assert.match(app, /if \(!navigator\.onLine\) throw new Error\(OFFLINE_TEXT\);/, "بلا اتصال لا يُرسل الحفظ، فلا يتكرر");
  // إسطبلي (س-44، D-133): الرسالة تقول إن الإرسال لم يتأكد، ولا تجزم بأنه لم يصل. ورفض الخادم يبقى بنصه.
  for (const lost of [new Error(OFFLINE_TEXT), Object.assign(new Error("internal"), { code: "functions/internal" }), Object.assign(new Error("x"), { code: "functions/deadline-exceeded" })])
    assert.equal(errorText(commandFailure(lost)), "الاتصال مقطوع أو ضعيف، ولم يتأكد إرسال العملية. تحقق من الإنترنت ثم أعد المحاولة.");
  const refused = Object.assign(new Error("المبلغ أكبر من المتبقي"), { code: "functions/failed-precondition" });
  assert.equal(commandFailure(refused), refused);
  assert.match(app, /try \{\s*await settled\(\);\s*const result = await send\(\);[\s\S]{0,160}return result;\s*\} catch \(e\) \{ throw commandFailure\(e\); \}/);
});

test("40: الخطأ يزول مع نموذجه، أو حين يبدأ العمل في نموذج آخر، ويبقى أثناء تصحيحه", () => {
  const node = (parent: any = null): any => { const n: any = { isConnected: true, parent, closest: () => n, contains: (x: any) => { for (let y = x; y; y = y.parent) if (y === n) return true; return false; } }; return n; };
  const page = node(), reject = node(page), service = node(page), inner = node(reject);
  assert.equal(errorOrigin(reject), reject); assert.equal(errorOrigin(null), null);
  assert.equal(leftOrigin(reject, service, false), true, "فتح نموذج الخدمة بعد رفض حجز فشل");
  assert.equal(leftOrigin(reject, reject, false), false); assert.equal(leftOrigin(reject, inner, false), false);
  assert.equal(leftOrigin(reject, page, false), false); assert.equal(leftOrigin(reject, service, true), false, "إغلاق الرسالة نفسها");
  assert.equal(leftOrigin(reject, { closest: () => null }, false), false);
  assert.equal(originGone(reject), false); reject.isConnected = false; assert.equal(originGone(reject), true); assert.equal(originGone(null), false);
});

test("62: الخروج يمسح الدرج قبل الفصل وبعده، وبلا اتصال يكتمل الفصل حين يعود ولا يفصل حسابًا جديدًا", async () => {
  const { detachPush, finishDetach } = await import("../src/native-push");
  const saved = new Map<string, string>(), log: string[] = [];
  const store = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) };
  const tray = { getDeliveredNotifications: async () => ({ notifications: [] }), removeDeliveredNotifications: async () => {}, removeAllDeliveredNotifications: async () => void log.push("clear"), unregister: async () => void log.push("unregister") };
  saved.set("stables.push.account", "u1");
  await detachPush("u1", async () => void log.push("server"), tray, store);
  assert.deepEqual(log, ["clear", "unregister", "server", "clear"]); assert.deepEqual([...saved.keys()], ["stables.push.keep.u1"], "يبقى أنها كانت مفعّلة لـu1 وحده (D-133)");
  assert.equal(await finishDetach(tray, store), false);
  log.length = 0; saved.set("stables.push.account", "u1");
  await detachPush("u1", async () => { throw new Error("offline"); }, tray, store);
  assert.equal(saved.has("stables.push.account"), false); assert.equal(saved.has("stables.push.detach"), true, "فصل لم يكتمل");
  log.length = 0; assert.equal(await finishDetach(tray, store), true);
  assert.deepEqual(log, ["unregister", "clear"]); assert.equal(saved.has("stables.push.detach"), false);
  saved.set("stables.push.detach", "1"); saved.set("stables.push.account", "u2"); log.length = 0;
  await finishDetach(tray, store); assert.deepEqual(log, [], "حساب جديد فعّل إشعاراته على الجهاز");
  log.length = 0; await detachPush("", async () => void (log as string[]).push("server"), tray, new Map() as any);
  assert.deepEqual(log, ["clear"], "إشعاراته متوقفة: الدرج يُمسح كذلك");
  assert.match(read("src/service.ts"), /if \(!retainPush && androidPush && auth\?\.currentUser\)\s*await detachPush\(/);
});
test("D-133: إشعارات الجهاز تعود بعد الدخول لصاحبها وحده، وإذن الجوال باقٍ، ومن أوقفها بيده تبقى موقفة", async () => {
  const { detachPush, finishDetach, registerPush, rememberPush } = await import("../src/native-push");
  const saved = new Map<string, string>(), log: string[] = [];
  const store = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) };
  let receive = "granted";
  const device = { checkPermissions: async () => ({ receive }), register: async () => void log.push("register"), unregister: async () => void log.push("unregister"),
    getDeliveredNotifications: async () => ({ notifications: [] }), removeDeliveredNotifications: async () => {}, removeAllDeliveredNotifications: async () => {} };
  const signIn = async (uid: string) => { log.length = 0; await registerPush(uid, () => true, device, store); return [...log]; };
  const on = () => saved.get("stables.push.account");
  rememberPush("a", true, store);
  assert.deepEqual(await signIn("a"), ["register"]);
  await detachPush("a", async () => {}, device, store);
  assert.equal(on(), undefined, "بعد الخروج لا يصل شيء للحساب القديم");
  assert.deepEqual(await signIn("b"), [], "حساب ثانٍ على الجوال نفسه لا يأخذها"); assert.equal(on(), undefined);
  receive = "denied"; assert.deepEqual(await signIn("a"), [], "سُحب إذن الجوال"); assert.equal(on(), undefined);
  receive = "granted"; assert.deepEqual(await signIn("a"), ["register"]); assert.equal(on(), "a");
  // أوقفها بيده، ثم خرج ودخل: تبقى موقفة.
  rememberPush("a", false, store); await detachPush("", async () => {}, device, store);
  assert.deepEqual(await signIn("a"), []); assert.equal(on(), undefined);
  // أوقفها بيده وعلامة قديمة باقية (كان إذن الجوال مسحوبًا حين دخل).
  rememberPush("a", true, store); await detachPush("a", async () => {}, device, store); rememberPush("a", false, store);
  assert.deepEqual(await signIn("a"), [], "اختياره الأخير يغلب");
  // حساب آخر فعّلها بعده: لكلٍ إشعاراته حين يدخل، وتبديل الحساب بلا خروج يفصل الأول.
  rememberPush("a", true, store); assert.deepEqual(await signIn("b"), ["unregister"]); assert.equal(on(), undefined);
  assert.deepEqual(await signIn("a"), ["register"]);
  // خرج بلا اتصال ثم دخل الحساب نفسه: إلغاء الرمز المتأخر لا يأتي بعد التسجيل الجديد.
  await detachPush("a", async () => { throw new Error("offline"); }, device, store); log.length = 0;
  await Promise.all([finishDetach(device, store), registerPush("a", () => true, device, store)]);
  assert.deepEqual(log, ["unregister", "register"]);
  await detachPush("a", async () => { throw new Error("offline"); }, device, store); log.length = 0;
  await Promise.all([registerPush("a", () => true, device, store), finishDetach(device, store)]);
  assert.deepEqual(log, ["register"]); assert.equal(on(), "a");
  assert.match(read("src/notifications.tsx"), /registerPush\(uid, \(\) => alive\)/);
});
test("D-133: بلا اتصال لا يُحذف رمز الجهاز، فتبقى علامة الفصل حتى يُحذف فعلًا، ولا يتعطل دخول حساب آخر", async () => {
  const { detachPush, finishDetach, registerPush, rememberPush } = await import("../src/native-push");
  const saved = new Map<string, string>(), log: string[] = [];
  const store = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) };
  let online = false;
  const device = { checkPermissions: async () => ({ receive: "granted" }), register: async () => void log.push("register"),
    unregister: async () => { if (!online) throw new Error("offline"); log.push("deleted"); },
    getDeliveredNotifications: async () => ({ notifications: [] }), removeDeliveredNotifications: async () => {}, removeAllDeliveredNotifications: async () => {} };
  const pending = () => saved.has("stables.push.detach");
  rememberPush("a", true, store);
  await detachPush("a", async () => { throw new Error("offline"); }, device, store);
  await assert.rejects(finishDetach(device, store)); assert.equal(pending(), true, "الخروج نفسه يعيد المحاولة والنت مقطوع");
  await registerPush("b", () => true, device, store); assert.equal(pending(), true);
  online = true; await finishDetach(device, store);
  assert.deepEqual(log, ["deleted"], "رمز الحساب القديم حُذف بعد دخول الثاني"); assert.equal(pending(), false);
  // تبديل الحساب بلا خروج والنت مقطوع: دخول الثاني يمضي، والفصل يُكمل لاحقًا.
  rememberPush("a", true, store); online = false; log.length = 0;
  await registerPush("b", () => true, device, store);
  assert.equal(saved.has("stables.push.account"), false); assert.equal(pending(), true);
  online = true; await finishDetach(device, store); assert.deepEqual(log, ["deleted"]);
  assert.match(read("android-native/app/src/main/java/com/stablesplatform/app/PushDetachPlugin.java"), /deleteToken\(\)\.addOnCompleteListener/);
  assert.match(read("src/native-push.ts"), /key === "unregister" \? unregister/);
});
test("63: فتح الصفحة يشيل إشعاراتها من الدرج، ويبقى غيرها وإسطبل آخر", async () => {
  const { clearTray, trayTopics } = await import("../src/native-push");
  const card = (tag: string | undefined, id = 0) => ({ id, tag });
  let shown = [card(topicTag("schedule", "s1", "b1")), card(topicTag("requests", "s1", "r1")), card(topicTag("schedule", "s2", "b1")), card(undefined, 7), card("f".repeat(64))];
  const tray = { getDeliveredNotifications: async () => ({ notifications: shown }), removeDeliveredNotifications: async (x: any) => { shown = shown.filter((y) => !x.notifications.includes(y)); }, removeAllDeliveredNotifications: async () => {}, unregister: async () => {} };
  assert.equal(await clearTray(trayTopics("services", true), "s1", false, tray), 1);
  assert.equal(shown.length, 4);
  assert.equal(await clearTray(trayTopics("notifications", true), "s1", true, tray), 2, "صفحة الإشعارات: المحفوظ كله ووسوم النسخ السابقة");
  assert.deepEqual(shown.map((x) => x.tag), [topicTag("schedule", "s2", "b1"), undefined]);
  assert.deepEqual(trayTopics("dashboard", true), []);
  for (const page of ["notifications"]) for (const reminder of ["appointment", "arrears"]) assert.ok(!trayTopics(page, false).includes(reminder as any), "التذكير غير محفوظ في الصفحة");
});

test("36: الرأس يزيد بقدر شريط الحالة، والشريط الأول فوقه وحده يأخذ الهامش، والكشف بملء الشاشة عنوانه تحته، والمتصفح كما كان", () => {
  const css = read("src/style.css");
  assert.match(css, /--inset-top: var\(--safe-area-inset-top, env\(safe-area-inset-top, 0px\)\);/);
  const header = css.slice(css.indexOf(".app > header {"), css.indexOf("}", css.indexOf(".app > header {")));
  const height = (inset: number) => { const [, base, least] = /height: calc\((\d+)px \+ max\((\d+)px, var\(--inset-top\)\)\);/.exec(header)!; return Number(base) + Math.max(Number(least), inset); };
  assert.equal(height(0), 83, "المتصفح");
  assert.equal(height(27) - 27 - 10, 63, "السامسونج: مساحة الشعار ودائرة الحساب كاملة تحت الساعة (كانت 46)");
  assert.match(css, /\.app > :is\(\.construction-banner, \.offline, \.sample-banner\) ~ header \{ --inset-top: 0px; \}/);
  assert.match(read("src/horse-card.css"), /dialog:has\(\.horse-account\) \.modal-heading \{ padding-top: calc\(13px \+ var\(--inset-top\)\); \}/);
  for (const file of ["style.css", "landing.css", "layers.css", "stable-gate.css", "qa-banner.css"])
    for (const line of read("src/" + file).split("\n").filter((l) => l.includes("env(safe-area"))) assert.match(line, /^  --inset-/, file + ": " + line);
});
