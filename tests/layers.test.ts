// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
// إسطبلي (المرحلة ٣): المنطق الخالص لطبقات ما قبل الدخول — النصوص والصور ورموز الدعوة والبحث والنسخة العامة،
// وطلب الإيواء من الزائر وترقيته لمالك عند قبول طلبه. بلا قاعدة بيانات ولا شبكة.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LAYER_LIMITS, InputError, cleanText, optionalText, cleanWhatsapp, cleanHttpsUrl, cleanRequestId, decodeImage, sniffImage,
  inviteState, searchKey, searchKeywords, searchToken, matchesSearch, publicServices, publicDocument, PUBLIC_STABLE_KEYS, emptyPage, readPage,
  pageSummary, platformAdmins, isPlatformAdmin, dayKey, reportPath, DEFAULT_TRANSPARENCY, INVITE_ROLES, safeName, safePhone, inviteExpiry,
} from "../functions/src/layer-text";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { memberCreateAllowed } from "../functions/src/stables";
import { bookingPolicy } from "../functions/src/services";
import { derivedId, newInviteToken, isInviteToken, inviteTokenHash, trackingCode } from "../functions/src/layer-rules";
import { parseRoute, inviteLink, publicPageLink, tokenFromInviteText, inviteMessage, sharePageMessage, whatsappShareUrl, whatsappChatUrl,
  safeHttps, isInAppBrowser, monogram, dataUrlBytes, fitWithin } from "../src/layer-links";
import { applyCommand, assertActionAllowed, horsePhoto, emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { needs } from "../functions/src/operate-needs";
import { permissionServer, SID } from "./permission-server";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const WEBP = Buffer.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 1]);
const url = (type: string, bytes: Buffer) => `data:${type};base64,${bytes.toString("base64")}`;

test("text cleaning strips control and hidden direction characters and enforces lengths", () => {
  assert.equal(cleanText("  إسطبل\n\tالريان ‮ ", "الاسم", 2, 40), "إسطبل الريان");
  assert.throws(() => cleanText("", "المدينة", 2, 40), /اكتب المدينة/);
  assert.throws(() => cleanText(42, "المدينة", 2, 40), InputError);
  assert.throws(() => cleanText("x".repeat(41), "المدينة", 2, 40), /المدينة طويل/);
  assert.equal(optionalText(undefined, "الحي", 40), "");
  assert.equal(optionalText("  العليا ", "الحي", 40), "العليا");
  assert.throws(() => optionalText("x".repeat(41), "الحي", 40), /طويل/);
  assert.equal(cleanRequestId("req_123-abc"), "req_123-abc");
  for (const bad of ["", "short", "has space", "a/b/c/d/e/f", 123456, undefined]) assert.throws(() => cleanRequestId(bad), /معرف الطلب/);
});

test("a WhatsApp number becomes international digits; Saudi mobile and Arabic digits are accepted", () => {
  assert.equal(cleanWhatsapp("0551234567"), "966551234567");
  assert.equal(cleanWhatsapp("+966 55 123-4567"), "966551234567");
  assert.equal(cleanWhatsapp("00966551234567"), "966551234567");
  assert.equal(cleanWhatsapp("٠٥٥١٢٣٤٥٦٧"), "966551234567");
  assert.equal(cleanWhatsapp(""), ""); assert.equal(cleanWhatsapp(undefined), ""); assert.equal(cleanWhatsapp("  "), "");
  for (const bad of ["abc", "12345", "1".repeat(16), 5])
    assert.throws(() => cleanWhatsapp(bad), /واتساب/);
  // إسطبلي: صيغ الجوال السعودي الأخرى، والرقم المنسوخ برموز اتجاه مخفية أو بأرقام فارسية.
  assert.equal(cleanWhatsapp("512345678"), "966512345678");
  assert.equal(cleanWhatsapp("+9660512345678"), "966512345678");
  assert.equal(cleanWhatsapp("\u200e+966 51 234 5678\u202c"), "966512345678");
  assert.equal(cleanWhatsapp("\u202a۰۵۱۲۳۴۵۶۷۸\u202c"), "966512345678");
  // أرقام لا تصلح رابط واتساب تُرفض بدل أن تُنشر روابط ميتة.
  for (const bad of ["05123456789", "051234567", "0123456789", "96605", "9665123"])
    assert.throws(() => cleanWhatsapp(bad), /واتساب/, bad);
});

test("only complete https links without credentials are accepted", () => {
  assert.equal(cleanHttpsUrl(" https://example.org/stable ", "رابط الموقع"), "https://example.org/stable");
  assert.equal(cleanHttpsUrl("", "رابط الموقع"), "");
  for (const bad of ["http://example.org", "javascript:alert(1)", "example.org", "https://user:pass@example.org", "https://localhost", "https://" + "a".repeat(300) + ".org", 7])
    assert.throws(() => cleanHttpsUrl(bad, "رابط الموقع"), /رابط الموقع/);
});

test("images are recognised by their real bytes; HTML, SVG, oversize and mismatched types are refused", () => {
  assert.equal(sniffImage(JPEG), "image/jpeg"); assert.equal(sniffImage(PNG), "image/png"); assert.equal(sniffImage(WEBP), "image/webp");
  assert.equal(sniffImage(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")), null);
  assert.equal(sniffImage(Buffer.from("<!doctype html><script>alert(1)</script>")), null);
  assert.equal(sniffImage(Buffer.from("GIF89a....")), null);
  assert.deepEqual(decodeImage(url("image/png", PNG)).contentType, "image/png");
  assert.deepEqual([...decodeImage(url("image/jpeg", JPEG)).bytes], [...JPEG]);
  assert.equal(decodeImage(WEBP.toString("base64")).contentType, "image/webp", "base64 خام مقبول");
  // النوع المعلن يجب أن يطابق المحتوى الفعلي.
  assert.throws(() => decodeImage(url("image/png", JPEG)), /ليس صورة/);
  assert.throws(() => decodeImage(url("image/svg+xml", Buffer.from("<svg/>"))), /تعذر قراءة الصورة/);
  assert.throws(() => decodeImage(url("text/html", Buffer.from("<html>"))), /تعذر قراءة الصورة/);
  assert.throws(() => decodeImage(url("image/png", Buffer.from("<html><body>not an image</body></html>"))), /ليس صورة/);
  assert.throws(() => decodeImage(null), /تعذر قراءة الصورة/);
  assert.throws(() => decodeImage("data:image/png;base64,"), /تعذر قراءة الصورة/);
  const big = Buffer.concat([PNG, Buffer.alloc(LAYER_LIMITS.imageBytes)]);
  assert.throws(() => decodeImage(url("image/png", big)), /الصورة كبيرة/);
  const edge = Buffer.concat([PNG, Buffer.alloc(LAYER_LIMITS.imageBytes - PNG.length)]);
  assert.equal(decodeImage(url("image/png", edge)).bytes.length, LAYER_LIMITS.imageBytes, "الحد نفسه مقبول");
  assert.equal(LAYER_LIMITS.imageBytes, 200 * 1024);
});

test("invite tokens are 256 random bits, stored only as a hash, and expire", () => {
  const tokens = new Set(Array.from({ length: 200 }, newInviteToken));
  assert.equal(tokens.size, 200);
  for (const token of tokens) { assert.ok(isInviteToken(token)); assert.equal(Buffer.from(token, "base64url").length, 32); }
  const token = [...tokens][0], hash = inviteTokenHash(token);
  assert.match(hash, /^[a-f0-9]{64}$/); assert.ok(!hash.includes(token)); assert.equal(inviteTokenHash(token), hash);
  for (const bad of ["", "short", token + "x", token.slice(1), token.replace(/.$/, "!"), 5, null]) assert.equal(isInviteToken(bad), false);
  const now = 1_000_000;
  assert.equal(inviteState(undefined, now), "missing");
  assert.equal(inviteState({ status: "open", expiresAtMs: now + 1 }, now), "open");
  assert.equal(inviteState({ status: "open", expiresAtMs: now }, now), "expired");
  assert.equal(inviteState({ status: "open" }, now), "expired");
  assert.equal(inviteState({ status: "used", expiresAtMs: now + 1 }, now), "used");
  assert.equal(inviteState({ status: "revoked", expiresAtMs: now + 1 }, now), "revoked");
  assert.equal(inviteState({ status: "anything", expiresAtMs: now + 1 }, now), "missing");
  // إسطبلي: مالك الإسطبل يدعو نائباً، والزائر ينضم من الصفحة العامة.
  assert.deepEqual([...INVITE_ROLES], ["admin", "owner", "employee", "viewer"]);
  assert.equal(LAYER_LIMITS.inviteDays, 7);
  assert.equal(derivedId("a", "b"), derivedId("a", "b")); assert.notEqual(derivedId("a", "b"), derivedId("ab")); assert.match(derivedId("x"), /^[a-f0-9]{24}$/);
});

test("directory search normalises hamza, taa marbuta, alef maqsura, diacritics and «ال», by word prefix", () => {
  assert.equal(searchKey("  إسطَبْل  الأمِيرة — مُنى "), "اسطبل الاميره مني");
  const words = searchKeywords("إسطبل الواحة", "الرياض", "الثمامة");
  for (const prefix of ["اس", "اسطبل", "وا", "واحه", "الواحه", "ري", "رياض", "الرياض", "ثمامه"]) assert.ok(words.includes(prefix), prefix);
  assert.ok(!words.includes("ا") && !words.includes("حه"), "بداية الكلمة فقط، وحرفان على الأقل");
  // ما يكتبه الباحث يتحول لنفس الصيغة: «الواحة» و«واحه» و«الوَاحة» كلها تجد الإسطبل.
  for (const typed of ["الواحة", "واحه", "الوَاحة", "  الواحه  ", "في الواحة"]) assert.ok(words.includes(searchToken(typed)), typed);
  assert.ok(words.includes(searchToken("إسطبل")) && words.includes(searchToken("أسطبل")) && words.includes(searchToken("اسطبل")));
  assert.ok(!words.includes(searchToken("جدة")));
  assert.equal(searchToken("ا"), ""); assert.equal(searchToken(" ! "), ""); assert.equal(searchToken("x".repeat(30)).length, 12);
  assert.ok(searchKeywords("ا".repeat(5000)).length <= 150);
});

test("the public copy carries only allow-listed fields and exactly the reviewed version", () => {
  const content = { name: "إسطبل الواحة", city: "الرياض", district: "الثمامة", description: "إيواء", whatsapp: "966500000001", website: "https://example.org/", logo: true, cover: false };
  const services = publicServices([
    { id: "ride", kind: "booking", name: "ركوب الخيل", duration: 60, visitorPrice: 150, ownerPrice: 100, capacity: 3, policy: { freeHours: 12 }, days: [1], from: "16:00" },
    { id: "walk", kind: "horse", name: "تمشية", price: 50 },
    { id: "old", kind: "booking", name: "خدمة موقوفة", duration: 30, visitorPrice: 10, active: false },
    { id: "visit", kind: "booking", name: "زيارة", duration: 30, visitorPrice: 0 },
  ]);
  assert.deepEqual(services, [{ name: "ركوب الخيل", duration: 60, visitorPrice: 150 }, { name: "زيارة", duration: 30, visitorPrice: 0 }]);
  const doc = publicDocument(content, 3, ["شريك التجربة"], services, "now");
  assert.deepEqual(Object.keys(doc).sort(), [...PUBLIC_STABLE_KEYS].sort());
  assert.deepEqual([doc.version, doc.logo, doc.cover, doc.cityKey, doc.nameKey, doc.whatsapp], [3, 3, 0, "الرياض", "اسطبل الواحه", "966500000001"]);
  assert.ok(doc.keywords.includes("واحه") && doc.keywords.includes("ثمامه"));
  // لا حقل داخلي يتسرب مهما أُضيف لمحتوى النسخة.
  const leaked = publicDocument({ ...content, ownerEmail: "x", horses: 5, createdBy: "uid" } as any, 1, [], [], "now");
  assert.deepEqual(Object.keys(leaked).sort(), [...PUBLIC_STABLE_KEYS].sort());
  for (const key of ["createdBy", "phone", "address", "status", "suspension", "page", "horses", "members", "email", "ownerPrice"])
    assert.ok(!(PUBLIC_STABLE_KEYS as readonly string[]).includes(key), key);
});

test("page state defaults and summary: draft, pending, published, hidden", () => {
  assert.deepEqual(readPage(undefined), emptyPage());
  assert.deepEqual(readPage({ options: { description: "x" }, lastVersion: 2 }).options, { description: "x", publishWhatsapp: false, website: "", cover: 0 });
  assert.deepEqual(pageSummary(emptyPage()), { state: "draft", pending: false });
  assert.deepEqual(pageSummary({ ...emptyPage(), request: { version: 1, status: "pending" } }), { state: "pending", pending: true });
  assert.deepEqual(pageSummary({ ...emptyPage(), live: { version: 1 }, request: { version: 2, status: "pending" } }), { state: "published", pending: true });
  assert.deepEqual(pageSummary({ ...emptyPage(), hidden: { by: "platform", reason: "x" } }), { state: "hidden", pending: false });
  assert.deepEqual(pageSummary({ ...emptyPage(), request: { version: 1, status: "rejected", reason: "x" } }), { state: "draft", pending: false });
});

test("the platform admin is named only by the server setting and needs a verified email", () => {
  const setting = " Boss@Example.TEST , second@example.test ,not-an-email,, ";
  assert.deepEqual(platformAdmins(setting), ["boss@example.test", "second@example.test"]);
  assert.deepEqual(platformAdmins(undefined), []); assert.deepEqual(platformAdmins(""), []);
  assert.equal(isPlatformAdmin(setting, "BOSS@example.test", true), true);
  assert.equal(isPlatformAdmin(setting, "boss@example.test", false), false, "بريد غير موثّق");
  assert.equal(isPlatformAdmin(setting, "other@example.test", true), false);
  assert.equal(isPlatformAdmin(setting, undefined, true), false);
  assert.equal(isPlatformAdmin("", "boss@example.test", true), false, "بلا إعداد لا مشرف");
  assert.equal(isPlatformAdmin(undefined, "", true), false);
  assert.match(trackingCode("abc"), /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
  assert.equal(trackingCode("abc"), trackingCode("abc")); assert.notEqual(trackingCode("abc"), trackingCode("abd"));
  // إسطبلي: مفتاح الحد اليومي بيوم الرياض (كان بيوم UTC فيتجدد الحد 03:00 بالرياض رغم رسالة «حاول غدًا»).
  assert.equal(dayKey(Date.parse("2026-11-18T20:59:59Z")), "2026-11-18");
  assert.equal(dayKey(Date.parse("2026-11-18T21:00:00Z")), "2026-11-19", "منتصف ليل الرياض");
  assert.equal(dayKey(Date.parse("2026-11-18T22:00:00Z")), "2026-11-19", "01:00 بالرياض يوم جديد");
  assert.equal(reportPath("/i/" + "t".repeat(43)), "/i/…"); assert.equal(reportPath("/s/st1234567890/x"), "/s/…/x"); assert.equal(reportPath(5), "");
  assert.ok(DEFAULT_TRANSPARENCY.includes("لا يرى بياناته الداخلية"));
});

test("routes, links and WhatsApp texts: the app prepares the text and opens the user's own WhatsApp", () => {
  const token = "A".repeat(43);
  assert.deepEqual(parseRoute("/"), { name: "home" });
  assert.deepEqual(parseRoute("/stables"), { name: "stables" });
  assert.deepEqual(parseRoute("/s/st0123456789abcdef"), { name: "stable", id: "st0123456789abcdef" });
  assert.deepEqual(parseRoute("/i/" + token), { name: "invite", token });
  assert.deepEqual(parseRoute("/platform"), { name: "platform" });
  assert.deepEqual(parseRoute("/about/"), { name: "about" });
  for (const other of ["/s/x", "/s/bad id!", "/stables/extra", "/platform/x", "/tests/ui/app.html", "/istabli.apk", "/i"]) assert.deepEqual(parseRoute(other), { name: "home" }, other);
  assert.equal(inviteLink("https://app.example", token), `https://app.example/i/${token}`);
  assert.equal(publicPageLink("https://app.example", "st123456"), "https://app.example/s/st123456");
  assert.equal(tokenFromInviteText(`  https://app.example/i/${token}  `), token);
  assert.equal(tokenFromInviteText(`https://app.example/i/${token}?utm=1`), token);
  assert.equal(tokenFromInviteText(token), token);
  for (const bad of ["", "https://app.example/i/short", "https://app.example/s/" + token, "كلام"]) assert.equal(tokenFromInviteText(bad), "");
  // إسطبلي: نص بعد الرابط (نقطة، سطر، رمز اتجاه مخفي) لا يمنع قراءته؛ ورمز أطول ليس رمزاً.
  for (const pasted of [`https://app.example/i/${token}.`, `افتح: https://app.example/i/${token}\nشكراً`, `https://app.example/i/${token}\u200f`, `\u200e${token}\u200f`])
    assert.equal(tokenFromInviteText(pasted), token, JSON.stringify(pasted));
  assert.equal(tokenFromInviteText(`https://app.example/i/${token}X`), "");
  // إسطبلي: أسماء تبدأ بنوعها لا تُسبق بـ«إسطبل».
  for (const name of ["الإسطبل الملكي", "إصطبل النخبة", "أكاديمية الفرسان", "مدرسة الخيالة", "منتجع الخيل"])
    assert.match(inviteMessage(name, "owner", "L", Date.parse("2026-11-25T10:00:00Z")), new RegExp(`^السلام عليكم\\. يدعوك ${name} للانضمام بصفة مالك خيل`), name);
  // إسطبلي: التاريخ الرقمي ويوم الأسبوع بتوقيت الرياض: نهاية الدعوة 23:59 بالرياض تبقى في يومها.
  assert.match(inviteMessage("الريان", "owner", "L", Date.parse("2026-11-25T20:59:59Z")), /الأربعاء 25\/11\/2026/);
  const until = Date.parse("2026-11-25T10:00:00Z");
  const owner = inviteMessage("الريان", "owner", "LINK", until);
  // إسطبلي: تبدأ الدعوة بالتحية وتذكر الصفة. رسالة الدعوة تقول «سجّل الدخول» فقط (كانت «بحساب Google») بعد إضافة الدخول بالبريد وكلمة المرور.
  assert.match(owner, /^السلام عليكم\. يدعوك إسطبل الريان للانضمام بصفة مالك خيل عبر إسطبلي\. افتح الرابط وسجّل الدخول\. الرابط خاص بك وصالح حتى الأربعاء 25\/11\/2026\.\nLINK$/);
  // إسطبلي (الجولة ٢٥): توحيد المسميات: نوع العضوية «موظف» (كان «موظف التشغيل»).
  assert.match(inviteMessage("مربط الفهد", "employee", "L", until), /^السلام عليكم\. يدعوك مربط الفهد للانضمام بصفة موظف/);
  // إسطبلي: قرار أمجد ٢٠٢٦-١١-٢٨: «وكيل المالك» بدل «مشاهد».
  assert.match(inviteMessage("إسطبل الريان", "viewer", "L", until), /^السلام عليكم\. يدعوك إسطبل الريان للانضمام بصفة وكيل المالك/);
  assert.equal(sharePageMessage("الريان", "L"), "إسطبل الريان على إسطبلي:\nL");
  assert.equal(whatsappShareUrl("نص & رابط"), "https://wa.me/?text=" + encodeURIComponent("نص & رابط"));
  assert.equal(whatsappChatUrl("+966 50-000"), "https://wa.me/96650000");
  assert.equal(safeHttps("https://example.org"), "https://example.org");
  for (const bad of ["http://example.org", "javascript:alert(1)", "https://x y", ""]) assert.equal(safeHttps(bad), "");
  assert.ok(isInAppBrowser("Mozilla/5.0 (iPhone) WhatsApp/2.23")); assert.ok(isInAppBrowser("Mozilla/5.0 (Linux; Android 13; wv) Chrome/120"));
  assert.ok(!isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Version/17.0 Mobile Safari/604.1"));
  assert.equal(monogram("إسطبل الريان"), "ر"); assert.equal(monogram("مربط الصافنات"), "ص"); assert.equal(monogram("الواحة"), "و"); assert.equal(monogram("إسطبل"), "إ"); assert.equal(monogram("  "), "");
  // قرار أمجد 24 ديس: أغلبهم يكتب «إسطبل كذا»، فالحرف من الكلمة الثانية مهما كانت طريقة كتابة الأولى
  for (const word of ["إسطبل", "اسطبل", "أسطبل", "إصطبل", "اصطبل", "استبل", "الإسطبل", "إسطبلات", "اصطبلات", "إسطــبل", "إِسْطَبْل", "Stable"])
    for (const [rest, letter] of [["حسن", "ح"], ["الأثيل", "أ"], ["الواحة", "و"]]) for (const gap of [" ", "  ", "-", "_", ": "])
      assert.equal(monogram(word + gap + rest), letter, word + gap + rest);
  assert.equal(monogram("«إسطبل (حسن)»"), "ح"); assert.equal(monogram("إسطبل 7"), "7"); assert.equal(monogram("hassan"), "H"); assert.equal(monogram("🐎"), "");
  assert.equal(dataUrlBytes(url("image/png", PNG)), PNG.length); assert.equal(dataUrlBytes(url("image/jpeg", JPEG)), JPEG.length);
  assert.deepEqual(fitWithin(1400, 900, 512), { width: 512, height: 329 }); assert.deepEqual(fitWithin(300, 200, 512), { width: 300, height: 200 });
  assert.deepEqual(fitWithin(10, 4000, 512), { width: 1, height: 512 });
});

// ---------- طلب الإيواء من الزائر وترقيته ----------
const NOW = "2026-10-16T12:00:00Z", ANSWER = { expectedOffer: 1, expectedDay: "2026-10-16" };
const admin: Actor = { uid: "boss", role: "admin", displayName: "المدير" };
const visitor: Actor = { uid: "guest", role: "visitor", displayName: "سارة الزائرة" };
const other: Actor = { uid: "guest2", role: "visitor", displayName: "زائر آخر" };
const member = (a: Actor) => ({ id: a.uid, uid: a.uid, displayName: a.displayName, role: a.role, disabled: false, membershipApproved: true });
function stable(): State {
  const s = emptyState();
  s.users = [member(admin), member(visitor), member(other)];
  s.settings = [{ id: "main", stableName: "إسطبل الفحص" }];
  return s;
}
let n = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string) =>
  applyCommand(s, a, { action, id, data, requestId: `layers_test_${++n}` }, NOW);
const request = (name: string) => ({ horseName: name, age: "4", requestType: "boarding", notes: "" });

test("a visitor asks to board a horse, sees only their own request, and is limited to three open requests", () => {
  let s = stable();
  s = run(s, visitor, "request.create", request("مهرة ١"));
  const mine = s.registrationRequests[0];
  assert.deepEqual([mine.ownerId, mine.ownerName, mine.status], ["guest", "سارة الزائرة", "pending"]);
  s = run(s, other, "request.create", request("خيل الآخر"));
  assert.deepEqual(visibleState(s, visitor).registrationRequests.map((r) => r.horseName), ["مهرة ١"]);
  assert.deepEqual(visibleState(s, other).registrationRequests.map((r) => r.horseName), ["خيل الآخر"]);
  assert.equal(visibleState(s, visitor).horses.length, 0);
  s = run(s, visitor, "request.create", request("مهرة ٢"));
  s = run(s, visitor, "request.create", request("مهرة ٣"));
  assert.throws(() => run(s, visitor, "request.create", request("مهرة ٤")), /ثلاثة طلبات مفتوحة/);
  // طلبات غيره لا تُحسب عليه، ورفض أحد طلباته يفتح له مكاناً.
  s = run(s, other, "request.create", request("خيل الآخر ٢"));
  s = run(s, admin, "request.review", { status: "rejected", boardingFee: 0 }, mine.id);
  s = run(s, visitor, "request.create", request("مهرة ٤"));
  assert.equal(s.registrationRequests.filter((r) => r.ownerId === "guest").length, 4);
  assert.equal(LAYER_LIMITS.openRequestsPerVisitor, 3);
  // ما عدا طلب الإيواء والحجز وبيانات حسابه، الزائر لا ينفذ شيئاً.
  for (const [action, data] of [["owner.save", { displayName: "x", phoneNumber: "1" }], ["settings.save", { stableName: "x" }], ["request.review", { status: "rejected" }]] as const)
    assert.throws(() => run(s, visitor, action, data, mine.id), /للإدارة/);
  assert.ok(needs["request.create"].includes("registrationRequests"), "حد الطلبات يُحسب من طلبات الإسطبل في نفس المعاملة");
});

test("accepting the manager's offer registers the horse and promotes that visitor only to owner", () => {
  let s = stable();
  s = run(s, visitor, "request.create", request("مهرة الزائرة"));
  const id = s.registrationRequests[0].id;
  assert.throws(() => run(s, visitor, "request.accept", ANSWER, id), /ليس بانتظار موافقتك/);
  s = run(s, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: 1400 }, id);
  assert.throws(() => run(s, other, "request.accept", {}, id), /طلبك فقط/);
  assert.equal(s.users.find((u) => u.id === "guest")!.role, "visitor", "لا ترقية قبل الموافقة");
  s = run(s, visitor, "request.accept", ANSWER, id);
  assert.deepEqual(s.users.map((u) => [u.id, u.role]), [["boss", "admin"], ["guest", "owner"], ["guest2", "visitor"]]);
  const horse = s.horses[0];
  assert.deepEqual([horse.name, horse.ownerId, horse.boardingFee, horse.status], ["مهرة الزائرة", "guest", 1400, "boarding"]);
  assert.equal(s.registrationRequests[0].status, "approved");
  // بصفته الجديدة يرى خيله وطلبه، وهويته كمالك هي حسابه.
  // إسطبلي: صار له سجل مالك باسم حسابه مربوط به (كان بلا سجل فلا يظهر في «سجل الملاك» بخيله وتحصيله).
  const owner: Actor = { ...visitor, role: "owner", ownerRecordId: "guest" };
  assert.deepEqual(visibleState(s, owner).horses.map((h) => h.name), ["مهرة الزائرة"]);
  assert.deepEqual(s.owners.map((o) => [o.id, o.displayName, o.linkedUserId]), [["guest", "سارة الزائرة", "guest"]]);
  assert.equal(s.users.find((u) => u.id === "guest")!.ownerRecordId, "guest");
  assert.ok(needs["request.accept"].includes("owners"), "سجلات الملاك تُقرأ في نفس المعاملة");
  // قبول المالك العادي لا يغيّر صفة أحد.
  const plain: Actor = { uid: "own", role: "owner", displayName: "مالك" };
  let t = stable(); t.users.push(member(plain));
  t = run(t, plain, "request.create", request("خيل المالك"));
  t = run(t, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: 1000 }, t.registrationRequests[0].id);
  const before = JSON.stringify(t.users);
  t = run(t, plain, "request.accept", ANSWER, t.registrationRequests[0].id);
  assert.equal(JSON.stringify(t.users), before);
  // المالك العادي ليس عليه حد الثلاثة (كما كان).
  for (let i = 0; i < 5; i++) t = run(t, plain, "request.create", request("خيل " + i));
  // إسطبلي: لكن له حد عشرة طلبات مفتوحة (كانت بلا حد فيستطيع إغراق الإسطبل بالطلبات).
  for (let i = 5; i < LAYER_LIMITS.openRequestsPerOwner; i++) t = run(t, plain, "request.create", request("خيل " + i));
  assert.throws(() => run(t, plain, "request.create", request("خيل زائد")), /عشرة طلبات مفتوحة/);
});

test("إسطبلي: accept needs a server review stamp, a boarding type and a valid fee; the review needs a written fee", () => {
  let s = stable();
  s = run(s, visitor, "request.create", request("مهرة"));
  const id = s.registrationRequests[0].id;
  // المراجعة: الحقل الفارغ لا يصير عرضاً بصفر؛ الرفض وحده بلا رسوم.
  for (const boardingFee of ["", null, undefined])
    assert.throws(() => run(s, admin, "request.review", { status: "awaiting_owner_approval", boardingFee }, id), /اكتب رسوم الإيواء/);
  assert.throws(() => run(s, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: -5 }, id), /رسوم الإيواء/);
  const rejected = run(s, admin, "request.review", { status: "rejected", boardingFee: "" }, id);
  assert.deepEqual([rejected.registrationRequests[0].status, rejected.registrationRequests[0].boardingFee], ["rejected", 0]);
  // طلب بحالة العرض لكن بلا ختم مراجعة الخادم، أو بنوع غير الإيواء، أو برسوم غير صحيحة: لا يُقبل ولا يرقّي.
  const forged = (extra: Record<string, unknown>) => {
    const t = structuredClone(s);
    Object.assign(t.registrationRequests[0], { status: "awaiting_owner_approval", boardingFee: 100, reviewedBy: "boss", reviewedAt: NOW, ...extra });
    return t;
  };
  assert.throws(() => run(forged({ reviewedBy: undefined }), visitor, "request.accept", ANSWER, id), /لم تراجعه/);
  assert.throws(() => run(forged({ reviewedAt: undefined }), visitor, "request.accept", ANSWER, id), /لم تراجعه/);
  assert.throws(() => run(forged({ requestType: "private" }), visitor, "request.accept", ANSWER, id), /نوع الطلب/);
  for (const boardingFee of [-99999, 10.555, "100", Infinity, NaN, 2e9])
    assert.throws(() => run(forged({ boardingFee }), visitor, "request.accept", ANSWER, id), /رسوم الطلب/, String(boardingFee));
  const ok = run(forged({}), visitor, "request.accept", ANSWER, id);
  assert.equal(ok.users.find((u) => u.id === "guest")!.role, "owner");
  // والمراجعة الحقيقية تختم الطلب.
  const reviewed = run(s, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: 1400 }, id).registrationRequests[0];
  assert.deepEqual([reviewed.reviewedBy, reviewed.reviewedAt], ["boss", NOW]);
});

test("إسطبلي: names copied into other people's records are always clean text", () => {
  let s = stable();
  // اسم مخزّن بغير نص (خريطة) أو طويل أو برموز اتجاه: يُنسخ نصاً نظيفاً، فلا تتعطل شاشات الإدارة.
  const weird: Actor = { ...visitor, displayName: { boom: 1 } as unknown as string };
  s = run(s, weird, "request.create", request("مهرة"));
  assert.equal(s.registrationRequests[0].ownerName, "عضو");
  assert.equal(s.activities.at(-1)!.performedByName, "عضو");
  const long: Actor = { ...visitor, displayName: "\u202eمدير\u200f الإسطبل" + "ا".repeat(500) };
  s = run(s, long, "request.create", request("مهرة ٢"));
  const name = s.registrationRequests[1].ownerName;
  assert.ok(typeof name === "string" && name.length <= LAYER_LIMITS.personNameMax && !/[\u202e\u200f]/.test(name), name);
  // حفظ الملف الشخصي ينظف الاسم والجوال. وجوال أطول من 15 رقمًا يُرفض (D-132)، وكان يُقص فيُحفظ رقم غير صحيح.
  assert.throws(() => run(s, visitor, "profile.save", { displayName: "سارة", phoneNumber: "05".repeat(40) }), /رقم الجوال غير صحيح/);
  s = run(s, visitor, "profile.save", { displayName: "  سارة\n\u202eالزائرة  ", phoneNumber: "\u200e0551234567" });
  const me = s.users.find((u) => u.id === "guest")!;
  assert.deepEqual([me.displayName, me.phoneNumber], ["سارة الزائرة", "0551234567"]);
  assert.throws(() => run(s, visitor, "profile.save", { displayName: { a: 1 } }), /أكمل الاسم/);
  assert.equal(safeName(["x"]), ""); assert.equal(safeName(5, "بديل"), "بديل"); assert.equal(safePhone("\u200e0551234567"), "0551234567");
  assert.deepEqual(needs["profile.save"], [], "حفظ الملف لا يقرأ عضويات الإسطبل كله");
});

test("إسطبلي: role is checked before any collection read; requestId is a required string", async (t) => {
  for (const action of Object.keys(needs)) {
    const memberAction = ["request.create", "request.accept", "request.withdraw", "profile.save", "booking.create", "booking.cancel", "booking.move"].includes(action);
    // إسطبلي: طلب إضافة الخدمة والرد على عرضها للمالك وحده، ومراجعتها للمدير قبل قراءة أي مجموعة.
    // إسطبلي (الجولة ٢٩، ق-4): و«طلب تغيير موعد الدفع» وإلغاؤه كذلك لمالك الخيل، ومراجعته لمالك الإسطبل.
    const ownerOnly = ["horse.photo","service.add.request","service.add.respond","timing.change.request","timing.change.cancel"].includes(action);
    for (const role of ["visitor", "owner", "viewer"] as const) {
      if (action === "service.add.review" || action === "timing.change.review") assert.throws(() => assertActionAllowed({role},action), /للإدارة والموظف فقط/); // D-128: والموظف كذلك (P-017 وP-020)
      // إسطبلي (الجولة ٣٢، C-01): «إلغاء رسوم عدم الحضور» لإدارة الإسطبل والموظف (D-128، P-031)، يُرفض لغيرهم قبل أي قراءة.
      else if (action === "booking.fee.waive") assert.throws(() => assertActionAllowed({ role }, action), /لإدارة الإسطبل والموظف فقط/);
      // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل ووكيله لا ينشئان حجزًا، ويُرفض قبل أي قراءة (الزائر كما هو).
      else if (action === "booking.create" && role !== "visitor") assert.throws(() => assertActionAllowed({ role }, action), /ينسّق مالك الخيل مواعيده/);
      else if (memberAction || (ownerOnly && role !== "visitor")) assert.doesNotThrow(() => assertActionAllowed({ role }, action), `${role} ${action}`);
      else assert.throws(() => assertActionAllowed({ role }, action), /للإدارة|غير متاحة|لمالك الخيل/, `${role} ${action}`);
    }
    // إسطبلي: تُرفض أوامر التقارير والرواتب قبل تحميل المجموعات.
    if (ownerOnly) assert.throws(() => assertActionAllowed({role:"employee"},action), /لمالك الخيل/);
    // D-147: سحب الطلب لصاحبه (مالك الخيل أو وكيله أو الزائر)، لا لفريق الإسطبل.
    else if (action === "request.withdraw") assert.throws(() => assertActionAllowed({role:"employee"},action), /سحب الطلب لصاحبه/);
    // إسطبلي (الجولة ٢٧): «جهّز إسطبلك» (stable.setup) لمالك الإسطبل وحده كتهيئة الحسابات.
    // إسطبلي (D-011): فتح الشهر المقفل للتعديل وإقفاله لمالك الإسطبل أو نائبه.
    else if (["finance.snapshot","finance.reopen","finance.reclose","finance.setup","expense.salary.settle-history","stable.setup"].includes(action))
      assert.throws(() => assertActionAllowed({ role: "employee" }, action), /لمالك الإسطبل/);
    // D-128: مراجعة طلب الخدمة وموعد الدفع (P-017 وP-020) وإلغاء رسوم عدم الحضور (P-031) صارت للموظف كذلك؛ كانت تُرفض هنا.
    else assert.doesNotThrow(() => assertActionAllowed({ role: "employee" }, action));
  }
  // الخادم يستدعي الفحص قبل حلقة القراءة.
  const server = await permissionServer(t as any), allowed = (role: "visitor" | "owner" | "viewer", action: string) => { try { assertActionAllowed({ role }, action); return true; } catch { return false; } };
  server.load(emptyState());
  for (const action of Object.keys(needs)) for (const who of ["visitor", "owner", "viewer"] as const) {
    if (allowed(who, action)) continue;
    server.reads.length = 0;
    await assert.rejects(server.operate(who, action, {}, "horse_main", undefined, "read_req_1"));
    assert.deepEqual([...server.reads].sort(), ["platformPublic/switches", `stables/${SID}/activities/read_req_1`, `stables/${SID}/switches/main`, `stables/${SID}/users/${who}`].sort(), `${who} ${action}`);
  }
  for (const requestId of [undefined, null, 12345678, ["abcdefgh"]])
    assert.throws(() => applyCommand(stable(), admin, { action: "profile.save", requestId: requestId as any, data: { displayName: "x" } }, NOW), /معرف العملية/);
});

test("إسطبلي: a visitor cannot hold every slot or flood a stable with bookings", () => {
  let s = stable();
  s.services = [{ id: "ride", kind: "booking", name: "ركوب", active: true, duration: 30, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "20:00",
    capacity: 50, visitorPrice: 0, ownerFree: true, ownerPrice: 0, policy: { freeHours: 0, noShow: "none", percent: 0 } }];
  const book = (t: State, date: string, time: string, who: Actor = visitor) =>
    run(t, who, "booking.create", { serviceId: "ride", date, time, acceptPolicy: true, expectedPrice: 0, expectedPolicy: bookingPolicy(t.services[0], 0, "visitor").text });
  const day = (n: number) => new Date(Date.parse(NOW) + n * 86400000).toISOString().slice(0, 10);
  // حجزان قائمان في اليوم الواحد على الأكثر.
  s = book(s, day(2), "09:00"); s = book(s, day(2), "10:00");
  assert.throws(() => book(s, day(2), "11:00"), /حجزان قائمان في هذا اليوم/);
  // خمسة قائمة على الأكثر في الإسطبل.
  s = book(s, day(3), "09:00"); s = book(s, day(3), "10:00"); s = book(s, day(4), "09:00");
  assert.throws(() => book(s, day(5), "09:00"), /5 حجوزات قائمة/);
  // زائر آخر لا يتأثر بحدوده.
  s = book(s, day(5), "09:00", other);
  // الإلغاء يفتح مكاناً، لكن الإنشاء والإلغاء المتكرر يقف عند حد اليوم (يحسب الملغاة).
  const cancel = (t: State, id: string) => run(t, visitor, "booking.cancel", { expectedFee: 0 }, id);
  let made = s.bookings.filter((b) => b.visitorId === "guest").length;
  while (made < LAYER_LIMITS.bookingsPerVisitorPerDay) {
    s = cancel(s, s.bookings.find((b) => b.visitorId === "guest" && b.status === "pending")!.id);
    s = book(s, day(6 + made), "09:00");
    made++;
  }
  s = cancel(s, s.bookings.find((b) => b.visitorId === "guest" && b.status === "pending")!.id);
  assert.throws(() => book(s, day(20), "09:00"), /حد الحجوزات اليومي/);
});

test("إسطبلي: a horse photo is an uploaded image only; an old outside link stays until changed", () => {
  assert.equal(horsePhoto(""), "");
  assert.ok(horsePhoto("data:image/png;base64,AAAA").startsWith("data:"));
  assert.throws(() => horsePhoto("https://tracker.example/x.png"), /صورة الخيل/);
  assert.equal(horsePhoto("https://old.example/x.png", "https://old.example/x.png"), "https://old.example/x.png");
  assert.throws(() => horsePhoto("https://new.example/x.png", "https://old.example/x.png"), /صورة الخيل/);
});

test("إسطبلي: invites end at the end of the Riyadh day shown as «valid until»", () => {
  // أُنشئت 10:00 بالرياض يوم 18 نوفمبر: تبقى صالحة حتى 23:59:59 بالرياض يوم 25 نوفمبر.
  const created = Date.parse("2026-11-18T10:00:00+03:00"), end = inviteExpiry(created);
  assert.equal(new Date(end).toISOString(), "2026-11-25T20:59:59.999Z");
  assert.equal(inviteState({ status: "open", expiresAtMs: end }, Date.parse("2026-11-25T20:00:00+03:00")), "open");
  assert.equal(inviteState({ status: "open", expiresAtMs: end }, Date.parse("2026-11-26T00:00:01+03:00")), "expired");
  // أُنشئت 01:00 بالرياض (ما زال اليوم السابق بتوقيت UTC): اليوم السابع يُحسب بالرياض.
  assert.equal(new Date(inviteExpiry(Date.parse("2026-11-19T01:00:00+03:00"))).toISOString(), "2026-11-26T20:59:59.999Z");
  assert.equal(memberCreateAllowed("demo-stables"), true);
  for (const project of ["istabli", "", undefined, "my-demo-stables"]) assert.equal(memberCreateAllowed(project), false, String(project));
});

test("stable identity keeps city, district and WhatsApp; the city cannot be emptied once written", () => {
  let s = stable();
  s = run(s, admin, "settings.save", { stableName: "إسطبل الفحص", phone: "0550000000", address: "طريق" });
  assert.deepEqual(Object.keys(s.settings[0]).sort(), ["address", "id", "phone", "stableName", "updatedAt"], "بلا مدينة لا تُضاف حقول");
  s = run(s, admin, "settings.save", { stableName: "إسطبل الفحص", city: "  الرياض ", district: "الثمامة", whatsapp: "0551234567" });
  assert.deepEqual([s.settings[0].city, s.settings[0].district, s.settings[0].whatsapp], ["الرياض", "الثمامة", "966551234567"]);
  assert.throws(() => run(s, admin, "settings.save", { stableName: "إسطبل الفحص", city: "  " }), /المدينة/);
  assert.throws(() => run(s, admin, "settings.save", { stableName: "إسطبل الفحص", whatsapp: "abc" }), /واتساب/);
  // حفظ بلا هذه الحقول (كما في الشاشات القديمة) يبقيها كما هي.
  s = run(s, admin, "settings.save", { stableName: "اسم جديد", phone: "", address: "" });
  assert.deepEqual([s.settings[0].stableName, s.settings[0].city, s.settings[0].whatsapp], ["اسم جديد", "الرياض", "966551234567"]);
  s = run(s, admin, "settings.save", { stableName: "اسم جديد", district: "", whatsapp: "" });
  assert.deepEqual([s.settings[0].district, s.settings[0].whatsapp, s.settings[0].city], ["", "", "الرياض"]);
  assert.throws(() => run(s, visitor, "settings.save", { stableName: "x", city: "جدة" }), /للإدارة/);
});

test("إسطبلي: directory search skips generic words and matches the remaining words", () => {
  // كان «إسطبل الريان» يبحث بكلمة «اسطبل» فيعيد كل «إسطبل …».
  assert.equal(searchToken("إسطبل الريان"), "ريان");
  assert.equal(searchToken("مربط الصافنات"), "صافنات");
  assert.equal(searchToken("إسطبل"), "اسطبل", "كلمة عامة وحدها تبقى صالحة للبحث");
  assert.equal(searchToken("ال"), "", "«ال» وحدها كانت تطابق كل الإسطبلات");
  assert.ok(matchesSearch("إسطبل الريان", "إسطبل الريان", "الرياض", ""));
  assert.ok(!matchesSearch("إسطبل الريان", "إسطبل الفرسان", "الرياض", ""));
  assert.ok(matchesSearch("الفرسان جدة", "إسطبل الفرسان", "جدة", "الروضة"));
  assert.ok(!matchesSearch("الفرسان جدة", "إسطبل الفرسان", "الرياض", ""));
  assert.ok(matchesSearch("", "أي إسطبل", "", ""));
});

test("إسطبلي: the server marks which services a visitor may read (active booking services and registration services)", () => {
  let s = stable();
  const ride = { kind: "booking", name: "ركوب", duration: 30, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "10:00", capacity: 2, visitorPrice: 50, ownerPrice: 20, policy: { freeHours: 0, noShow: "none" } };
  s = run(s, admin, "service.save", ride, "ride");
  s = run(s, admin, "service.save", { ...ride, name: "موقوفة", active: false }, "off");
  s = run(s, admin, "service.save", { kind: "horse", name: "مسبح", billing: "monthly", price: 400, inRegistration: true }, "pool");
  s = run(s, admin, "service.save", { kind: "horse", name: "تدريب خاص", billing: "monthly", price: 900 }, "train");
  assert.deepEqual(s.services.map((x) => [x.id, x.visitorVisible]), [["ride", true], ["off", false], ["pool", true], ["train", false]]);
  // اسم الخدمة يُنسخ للصفحة العامة: بلا رموز مخفية وبطول محدد.
  s = run(s, admin, "service.save", { ...ride, name: "‮ركوب\n الخيل" + "ا".repeat(100) }, "ride");
  const name = s.services.find((x) => x.id === "ride")!.name;
  assert.ok(name.startsWith("ركوب الخيل") && name.length <= LAYER_LIMITS.serviceNameMax, name);
});

test("إسطبلي: تطبيق أندرويد نفسه لا يُعامل كمتصفح داخل تطبيق آخر رغم أن متصفحه WebView", async () => {
  const { isInAppBrowser } = await import("../src/layer-links");
  const webView = "Mozilla/5.0 (Linux; Android 16; SM-S908E Build/BP2A; wv) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36";
  assert.equal(isInAppBrowser(webView), true, "WebView لتطبيق آخر");
  assert.equal(isInAppBrowser(webView, true), false, "تطبيق إسطبلي نفسه");
  assert.equal(isInAppBrowser("Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile Safari/537.36 WhatsApp/2.24"), true);
});

// إسطبلي: طلب الحجز والإيواء عند العودة من الدخول مقيدان بالإسطبل الذي اختاره المستخدم.
test("public booking and boarding intents apply only to the selected stable", async () => {
  const { afterEnter } = await import("../src/router");
  const values = new Map<string,string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", { configurable:true, value:{
    getItem:(key:string) => values.get(key), setItem:(key:string,value:string) => values.set(key,value), removeItem:(key:string) => values.delete(key),
  } });
  try {
    for (const action of ["book", "request"] as const) {
      afterEnter.set(action,"stable-a");
      assert.equal(afterEnter.get("stable-b"),"");
      assert.equal(afterEnter.get("stable-a"),action);
      afterEnter.set("");
      assert.equal(afterEnter.get("stable-a"),"");
    }
  } finally {
    if (previous) Object.defineProperty(globalThis,"sessionStorage",previous);
    else Reflect.deleteProperty(globalThis,"sessionStorage");
  }
});

// إسطبلي (الجولة ٣٢، B-18، الصف 159): «التعريف (300 حرف)» في الخادم كالواجهة. 301 حرف يُرفض برسالة الخادم القائمة، و300 يُقبل.
// تعريف منشور أطول يبقى في النسخة العامة (publicStables لا يعاد فحصها)، ويُطلب قصره عند الحفظ التالي بالرسالة نفسها.
test("B-18: تعريف الإسطبل حده 300 حرف: 301 يُرفض و300 يُقبل", () => {
  assert.equal(LAYER_LIMITS.descriptionMax, 300);
  const ok = "و".repeat(300), long = "و".repeat(301);
  assert.equal(optionalText(ok, "وصف الإسطبل", LAYER_LIMITS.descriptionMax), ok);
  assert.throws(() => optionalText(long, "وصف الإسطبل", LAYER_LIMITS.descriptionMax), (e: Error) =>
    e instanceof InputError && e.message === "وصف الإسطبل طويل؛ اختصره إلى 300 حرفًا");
  // والنسخة العامة المنشورة تُقرأ كما هي (لا فحص طول عند القراءة).
  assert.equal(readPage({ options: { description: long }, lastVersion: 3 }).options.description, long);
});
