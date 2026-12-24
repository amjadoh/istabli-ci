// إسطبلي (T-126، D-128، P-067 وP-077 وP-078 وP-080): الصفحة العامة تظهر فور نشرها ومعها إشعار لمدير المنصة؛ وما أخفاه لا يعود إلا بموافقته؛ والشارات مخفية.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyState, type State } from "../functions/src/domain";
import { BADGES_VISIBLE, PUBLIC_STABLE_KEYS, publishedDetailsChange } from "../functions/src/layer-text";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { permissionServer, png, SID, OTHER } from "./permission-server";

const PUB = `publicStables/${SID}`, REVIEW = `platformReviews/${SID}`, PAGE = `stables/${SID}/page/state`;
const seed = () => Object.assign(emptyState(), { settings: [{ id: "main", stableName: "إسطبل ألفا", city: "الرياض", whatsapp: "966500000001" }],
  services: [{ id: "ride", kind: "booking", name: "ركوب", duration: 60, visitorPrice: 150, active: true }] }) as State;
async function server(t: unknown) {
  const s = await permissionServer(t as any);
  s.load(seed());
  const page = (action: string, data = {}, who = "primary") => s.call(who, "stablePage", { action, ...data });
  const save = (description = "إيواء وتدريب", extra = {}) => page("save", { description, publishWhatsapp: true, ...extra });
  const inbox = () => [...s.rows].filter(([p]) => p.startsWith("platformInbox/page_")).map(([p, x]) => [p.split("_").at(-1), x.change || "review", x.published === true, x.read]);
  const chief = (action: string, data = {}) => s.call("chief", "platformAdmin", { action, ...data });
  return { ...s, page, save, inbox, chief };
}
test("P-067: النشر يظهر فورًا بنصه وصوره وخدماته، ومعه إشعار «جديدة» ثم «معدّلة» في وارد مدير المنصة", async (t) => {
  const s = await server(t);
  await s.call("primary", "stableImage", { kind: "logo", image: png(1) });
  await s.call("deputy", "stableImage", { kind: "cover", image: png(2) });
  await s.save();
  assert.equal(s.rows.has(PUB), false, "الحفظ وحده لا ينشر");
  assert.deepEqual(await s.page("submit"), { ok: true, version: 1, published: true });
  const live = s.rows.get(PUB)!;
  assert.deepEqual([live.name, live.description, live.whatsapp, live.logo, live.cover, live.services.length], ["إسطبل ألفا", "إيواء وتدريب", "966500000001", 1, 1, 1]);
  assert.ok(Object.keys(live).every((k) => (PUBLIC_STABLE_KEYS as readonly string[]).includes(k)));
  assert.ok(s.rows.has(PUB + "/images/logo") && s.rows.has(PUB + "/images/cover"));
  assert.deepEqual([s.rows.has(REVIEW), s.rows.get(PAGE)!.live, s.rows.get(PAGE)!.request, s.rows.get(`stables/${SID}`)!.page], [false, { version: 1 }, null, { state: "published", pending: false }]);
  assert.deepEqual(s.inbox(), [["1", "new", true, false]]);
  // نفس النسخة لا تُنشر مرة ثانية ولا تزعج مدير المنصة.
  await assert.rejects(s.page("submit"), /مطابقة لهذه النسخة؛ عدّل شيئًا ثم انشره/);
  assert.equal(s.inbox().length, 1);
  // حذف الغلاف ثم النشر: تزول صورته من المنشور.
  await s.call("primary", "stableImage", { kind: "cover", image: null });
  await s.save("وصف جديد");
  await s.page("submit", {}, "deputy");
  assert.deepEqual([s.rows.get(PUB)!.cover, s.rows.has(PUB + "/images/cover"), s.rows.get(PUB)!.description], [0, false, "وصف جديد"]);
  assert.deepEqual(s.inbox(), [["1", "new", true, false], ["2", "edit", true, false]]);
  const shown = await s.chief("inbox"), counts = await s.chief("overview");
  assert.deepEqual(shown.items.map((x: any) => [x.version, x.published, x.change, x.pending]).sort(), [[1, true, "new", false], [2, true, "edit", false]]);
  assert.deepEqual([counts.published, counts.pages], [2, 0]);
  assert.equal([...s.rows.keys()].some((p) => p.includes(OTHER) && p.startsWith("publicStables")), false);
});
test("P-078: صفحة أخفاها مدير المنصة لا تعود بالنشر ولا بالسحب ثم النشر ولا بتغيير البيانات؛ تعود بموافقته وحدها", async (t) => {
  const s = await server(t);
  await s.save(); await s.page("submit");
  await s.chief("hide", { stableId: SID, reason: "وصف مخالف" });
  assert.deepEqual([s.rows.has(PUB), s.rows.get(PAGE)!.hidden.by], [false, "platform"]);
  await s.save("وصف مصحح");
  assert.equal((await s.page("submit")).published, false);
  assert.deepEqual([s.rows.has(PUB), s.rows.has(REVIEW)], [false, true]);
  await s.page("withdraw");
  assert.equal((await s.page("submit")).published, false);
  await s.operate("employee", "settings.save", { stableName: "اسم آخر", city: "جدة", whatsapp: "966500000002" });
  assert.equal(s.rows.has(PUB), false);
  const version = s.rows.get(REVIEW)!.version;
  await s.chief("decide", { stableId: SID, version, approve: false, reason: "ما زال مخالفًا" });
  assert.equal((await s.page("submit")).published, false, "الرفض لا يفتح النشر المباشر لصفحة مخفية");
  await s.chief("decide", { stableId: SID, version: s.rows.get(REVIEW)!.version, approve: true });
  assert.deepEqual([s.rows.has(PUB), s.rows.get(PAGE)!.hidden], [true, null]);
  await s.save("وصف بعد الموافقة");
  assert.equal((await s.page("submit")).published, true, "بعد الموافقة يعود النشر مباشرًا");
});
test("P-079: الإسطبل الموقوف لا ينشر، وبعد إرجاعه تعود صفحته المنشورة سابقًا بمراجعة", async (t) => {
  const s = await server(t);
  await s.save(); await s.page("submit");
  await s.chief("suspend", { stableId: SID, reason: "مخالفة" });
  const before = s.dump();
  await assert.rejects(s.page("submit"), { message: "الإسطبل موقوف مؤقتًا من إدارة المنصة؛ لا يمكن نشر الصفحة الآن" });
  assert.equal(s.dump(), before);
  await s.chief("restore", { stableId: SID });
  assert.equal(s.rows.has(PUB), false);
  assert.equal((await s.page("submit")).published, false);
});
test("طلب معلّق من قبل القرار: يبقى عند مدير المنصة ويقدر يقرره؛ ولو نشر المالك من جديد ظهرت نسخته وزال الطلب", async (t) => {
  const s = await server(t);
  const legacy = () => {
    s.rows.set(PAGE, { options: { description: "قديم", publishWhatsapp: false, website: "", cover: 0 }, lastVersion: 3, request: { version: 3, status: "pending" }, live: null, hidden: null, badges: [] });
    s.rows.set(REVIEW, { stableId: SID, version: 3, content: { name: "إسطبل ألفا", city: "الرياض", district: "", description: "قديم", whatsapp: "", website: "", logo: false, cover: false }, submittedAt: "2026-12-01" });
    s.rows.set(`platformInbox/page_${SID}_3`, { type: "page", stableId: SID, version: 3, name: "إسطبل ألفا", city: "الرياض", read: false, createdAt: "2026-12-01" });
  };
  legacy();
  assert.deepEqual((await s.chief("reviews")).items.map((x: any) => x.version), [3]);
  await s.chief("decide", { stableId: SID, version: 3, approve: true });
  assert.equal(s.rows.get(PUB)!.description, "قديم");
  s.rows.delete(PUB); legacy();
  assert.equal((await s.page("submit")).published, true);
  assert.deepEqual([s.rows.has(REVIEW), s.rows.get(PUB)!.version, s.inbox().map((x) => x[0])], [false, 4, ["4"]]);
  await assert.rejects(s.chief("decide", { stableId: SID, version: 3, approve: true }), /تغيّر هذا الطلب/);
});
test("P-064: الاسم والمدينة وواتساب من الموظف تنتقل للصفحة المنشورة ومعها إشعار لمدير المنصة؛ ورقم غير منشور لا يُنشر", async (t) => {
  const s = await server(t);
  await s.save(); await s.page("submit");
  await s.operate("employee", "settings.save", { stableName: "إسطبل النخبة", city: "جدة", district: "أبحر", whatsapp: "0500000009" });
  const live = s.rows.get(PUB)!;
  assert.deepEqual([live.name, live.city, live.district, live.whatsapp, live.version], ["إسطبل النخبة", "جدة", "أبحر", "966500000009", 2]);
  assert.ok(live.keywords.includes("نخبه") && live.cityKey === "جده");
  assert.deepEqual(s.inbox(), [["1", "new", true, false], ["2", "edit", true, false]]);
  assert.deepEqual(s.rows.get(PAGE)!.live, { version: 2 });
  // حقل غير معروض (الجوال) لا يعدّل الصفحة ولا يرسل إشعارًا.
  await s.operate("employee", "settings.save", { stableName: "إسطبل النخبة", phone: "0511111111" });
  assert.equal(s.inbox().length, 2);
  // مسح الرقم يسحبه، وإرجاعه لا ينشره حتى ينشر مالك الإسطبل.
  await s.operate("employee", "settings.save", { stableName: "إسطبل النخبة", whatsapp: "" });
  assert.equal(s.rows.get(PUB)!.whatsapp, "");
  await s.operate("employee", "settings.save", { stableName: "إسطبل النخبة", whatsapp: "0500000009" });
  assert.equal(s.rows.get(PUB)!.whatsapp, "");
  assert.equal(publishedDetailsChange({ name: "أ", city: "ب", district: "", whatsapp: "1" }, { name: "أ", city: "ب", district: "", whatsapp: "2" }, false)!.whatsapp, "");
  // شعار الموظف يُحفظ داخل الإسطبل ولا يصل الصفحة المنشورة إلا بنشر مالك الإسطبل.
  await s.call("employee", "stableImage", { kind: "logo", image: png(7) });
  assert.equal(s.rows.has(PUB + "/images/logo"), false);
});
test("P-080: الشارات مخفية في الدليل وصفحة الإسطبل وإدارة المنصة بمفتاح واحد، والبيانات باقية", async (t) => {
  assert.equal(BADGES_VISIBLE, false);
  const layers = readFileSync("src/layers-ui.tsx", "utf8"), platform = readFileSync("src/platform-ui.tsx", "utf8");
  for (const source of [layers, platform]) for (const m of source.matchAll(/\.badges\.length > 0 &&/g)) assert.match(source.slice(m.index - 30, m.index), /BADGES_VISIBLE && (stable|row)$/);
  assert.match(platform, /\{BADGES_VISIBLE && <button[^\n]*setBadgeFor\(row\)/);
  const s = await server(t);
  await s.chief("badges", { stableId: SID, badges: ["شريك"] });
  await s.save(); await s.page("submit");
  assert.deepEqual(s.rows.get(PAGE)!.badges, ["شريك"]);
});
test("النصوص: نشر مباشر بدل «إرسال للمراجعة»، ونص المراجعة لصفحة أخفتها إدارة المنصة وحدها", () => {
  const ui = readFileSync("src/stable-admin-ui.tsx", "utf8");
  assert.match(ui, /reviewed \? t\("submitForReview"\) : page\.live \? t\("publishPageChanges"\) : t\("publishPageNow"\)/);
  assert.deepEqual([ar.publishPageNow, en.publishPageNow], ["نشر الصفحة", "Publish page"]);
  assert.doesNotMatch(ar.chooseSubmitForReviewThePageBecomes + ar.turningOffShowWhatsappNumberOrChanging, /للمراجعة|اعتماد/);
});
