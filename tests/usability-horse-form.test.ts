// إسطبلي (سهولة الاستخدام، الخيل): A-11 وD-139 «مالك مسجّل» أو «تسجيل مالك جديد» من نموذج الخيل نفسه (P-002 وP-012)، وA-13 خطأ برنامج التغذية عند الحفظ.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, type Actor, type Command, type Row, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { OWNER_TRANSFER_REQUIRED } from "../functions/src/owner-transfer";

// ملفات العرض بلا CSS، و`import.meta.env` (من Vite) فارغ، كما في round6-screens.
registerHooks({ load: (url, context, next) => {
  if (url.endsWith(".css")) return { format: "module", source: "", shortCircuit: true };
  const out = next(url, context);
  return /\/src\/[\w-]+\.tsx?$/.test(url.split("?")[0]) && !url.includes("/functions/") && out.source ? { ...out, source: "import.meta.env ??= {};\n" + String(out.source) } : out;
} });
const DAY = "2026-12-24", NOW = DAY + "T09:00:00Z";
mock.timers.enable({ apis: ["Date"], now: new Date(NOW) });
const { FormView } = await import("../src/App");
const { newOwnerAsk, newOwnerData, newOwnerFields, withNewOwner } = await import("../src/new-owner");
const { horseFormCheck, horseFormPayload, horseOwnerOptions, ownerChangeWarning, ownerTransferInfo } = await import("../src/billing-start");
const { revealFeedingError } = await import("../src/feeding-editor");
const { ar } = await import("../src/i18n/ar");

const app = readFileSync("src/App.tsx", "utf8"), horseForm = app.slice(app.indexOf("const horseForm ="), app.indexOf("const mealForm ="));
const plain = (text: string) => text.replace(/[\u2066-\u2069]/g, "").replace(/\u00a0/g, " ");
const NEW = "5b0c2a52-1c7e-4f7e-9a53-0c1f7f0f0a11";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "سالم" };
const VALUES = { name: "نجمة", ownerId: NEW, newOwnerName: " فهد العتيبي ", newOwnerPhone: "0551234567", newOwnerEmail: " fahd@example.com ", status: "boarding", boardingFee: "1500", billingPolicy: "full_month",
  paymentTiming: "end", entryDate: DAY, dueDate: DAY, billingMonth: "2026-12", openingAmount: "", feeding: [] };

/** الخادم والحالة الحية: كل أمر يمر بقواعده. `fail`: تعذّر واحد قبل التنفيذ («horse») أو بعده («lost»، ضاع الرد). إعادة الطلب نفسه بمعرّفه، والمعدّل بمعرّف جديد (كـpendingCommands). */
function stable(state: State, actor = admin) {
  const at = { state, live: state, sent: [] as Command[], fail: "" as "" | "horse" | "lost" };
  const pending = new Map<string, string>();
  const send = async (c: Omit<Command, "requestId">) => {
    const key = JSON.stringify(c), command = { ...c, requestId: pending.get(key) || "request_" + (at.sent.length + 1) };
    pending.set(key, command.requestId); at.sent.push(command);
    if (at.fail === "horse") { at.fail = ""; throw new Error("تعذر الحفظ"); }
    at.state = applyCommand(at.state, actor, command, NOW);
    at.state.activities.push({ id: command.requestId, performedBy: actor.uid } as any);
    if (at.fail === "lost") { at.fail = ""; throw new Error("انقطع الاتصال"); }
    pending.delete(key); at.live = at.state;
  };
  /** زر «حفظ» في النموذج (كما في App.tsx، والنص يُفحص أدناه). */
  const save = (v: Record<string, any> = VALUES, id?: string) =>
    send({ action: "horse.save", id, data: { ...horseFormPayload(withNewOwner(at.live, NEW, v), id ? at.live.horses.find((h) => h.id === id) : undefined, v, DAY, actor.role), ...newOwnerData(NEW, v), ...(id ? {} : { formId: NEW }) } });
  return Object.assign(at, { save, actions: () => at.sent.map((c) => c.action) });
}
const people = (s: State) => s.owners.map((o) => [o.id, o.displayName, o.phoneNumber, o.email]);

test("A-11: إسطبل بلا أي مالك: يُكتب المالك في نموذج الخيل ويُحفظ معه في أمر واحد، لمالك الإسطبل ونائبه والموظف", async () => {
  for (const actor of [admin, staff]) {
    const at = stable(emptyState(), actor);
    await at.save();
    assert.deepEqual(at.actions(), ["horse.save"], actor.role);
    assert.deepEqual(people(at.state), [[NEW, "فهد العتيبي", "0551234567", "fahd@example.com"]]);
    assert.deepEqual([at.state.horses.length, at.state.horses[0].ownerId, at.state.horses[0].ownerName], [1, NEW, "فهد العتيبي"]);
    assert.deepEqual(Object.keys(at.sent[0].data!).filter((k) => /^newOwner/.test(k)), ["newOwner"], "اسم المالك وجواله لا يُرسلان مع الخيل");
  }
  // P-002 وP-012 لنفس الفئات: من لا يضيف خيلًا لا يضيف مالكًا، والرفض من الخادم.
  for (const role of ["owner", "viewer", "visitor"] as const) {
    const at = stable(emptyState(), { uid: "u", role, displayName: "عضو" } as Actor);
    await assert.rejects(at.save(), /للإدارة/, role);
    assert.deepEqual([at.state.owners, at.state.horses], [[], []]);
  }
});

test("A-11: رُفض الخيل: لا يبقى مالك بلا خيل، وإعادة الحفظ بعد التصحيح تضيف واحدًا من كل منهما", async () => {
  const at = stable(emptyState());
  await assert.rejects(at.save({ ...VALUES, name: "   " }), /اسم الخيل/);
  assert.deepEqual([at.state.owners.length, at.state.horses.length], [0, 0]);
  await assert.rejects(at.save({ ...VALUES, newOwnerEmail: "غير صحيح" }), /البريد غير صحيح/);
  at.fail = "horse"; await assert.rejects(at.save(), /تعذر الحفظ/);
  await at.save({ ...VALUES, newOwnerName: "فهد المطيري" });
  assert.deepEqual([people(at.state).map((x) => x[1]), at.state.horses.length, at.state.horses[0].ownerName], [["فهد المطيري"], 1, "فهد المطيري"]);
});
test("A-11: حُفظا وضاع الرد: الإعادة نفسها لا تكرر، والإعادة بعد تعديل تُرفض بسببها ولا تضيف خيلًا ثانيًا", async () => {
  const at = stable(emptyState());
  at.fail = "lost"; await assert.rejects(at.save(), /انقطع الاتصال/);
  at.state.owners.push({ id: "badr", displayName: "بدر" }); at.live = { ...at.live, owners: [{ id: "badr", displayName: "بدر" }] } as State;
  for (const change of [{ newOwnerName: "بدر" }, { boardingFee: "1600" }, { ownerId: "badr" }, { status: "private" }]) await assert.rejects(at.save({ ...VALUES, ...change }), /حُفظ هذا الخيل في محاولة سابقة/, JSON.stringify(change));
  await at.save();
  assert.deepEqual([at.state.owners.length, at.state.horses.length, at.state.horses[0].ownerName], [2, 1, "فهد العتيبي"]);
});
test("A-11: الخادم لا يقبل مالكًا جديدًا بمعرّف غير مالك الخيل، ولا بمعرّف عضو قائم", () => {
  const send = (state: State, newOwner: object) => applyCommand(state, admin, { action: "horse.save", requestId: "request_x1", data: { ...VALUES, newOwner } }, NOW);
  assert.throws(() => send(emptyState(), { id: "other_owner", displayName: "سعد" }), /بيانات المالك الجديد/);
  assert.throws(() => send({ ...emptyState(), users: [{ id: NEW, role: "owner", displayName: "سعد" }] } as State, { id: NEW, displayName: "سعد" }), /محاولة سابقة/);
});

test("A-11: خيل «ملك الإسطبل» لا يضيف مالكًا، ومالك مختار من القائمة كما كان", async () => {
  const own = stable(emptyState());
  await own.save({ ...VALUES, status: "private" });
  assert.deepEqual([own.actions(), own.state.owners, own.state.horses[0].ownerId], [["horse.save"], [], ""]);
  const listed = stable({ ...emptyState(), owners: [{ id: "saad", displayName: "سعد" }] } as State);
  await listed.save({ ...VALUES, ownerId: "saad" });
  assert.deepEqual([listed.actions(), listed.state.owners.length, listed.state.horses[0].ownerName], [["horse.save"], 1, "سعد"]);
});

test("A-11 وD-139: النموذج: «مالك مسجّل» من القائمة أو «تسجيل مالك جديد» ببياناته، من المكان نفسه", () => {
  const show = (values: Record<string, unknown>, owners: [string, string][] = [["saad", "سعد"]], lock?: () => string) => plain(renderToStaticMarkup(createElement(FormView, { state: emptyState(), busy: false, onSubmit: () => {},
    form: { title: "", submit: async () => {}, newOwnerId: NEW, fields: [{ name: "ownerId", label: "المالك", required: true, newOption: NEW, lock, options: [["", ar.chooseOwner], ...owners, [NEW, ar.registerNewOwner]] }, ...newOwnerFields(NEW)],
      values } } as Parameters<typeof FormView>[0])));
  const labels = (html: string) => [...html.matchAll(/<label class="field"><span>([^<]+)/g)].map((m) => m[1]);
  const radios = (html: string) => [...html.matchAll(/<input type="radio" name="owner-choice"([^>]*)\/> ([^<]+)<\/label>/g)].map((m) => [m[2], /checked/.test(m[1])]);
  const select = (html: string) => [...(html.match(/<select required="" aria-label="المالك">.*?<\/select>/s)?.[0] || "").matchAll(/<option[^>]*>([^<]*)</g)].map((m) => m[1]);

  const listed = show({ ownerId: "" });
  assert.deepEqual([radios(listed), select(listed), labels(listed)], [[["مالك مسجّل", true], ["تسجيل مالك جديد", false]], ["اختر المالك", "سعد"], []], "القائمة للمسجّلين وحدهم");
  const fresh = show({ ownerId: NEW });
  assert.deepEqual([radios(fresh), select(fresh), labels(fresh)], [[["مالك مسجّل", false], ["تسجيل مالك جديد", true]], [], ["اسم المالك", "الجوال", "البريد (اختياري)"]], "حقول نموذج المالك نفسها");
  assert.match(fresh, /<span>اسم المالك<b> \*<\/b><\/span><input type="text" required=""/);
  assert.match(fresh, /<span>الجوال<\/span><input type="tel"/);
  assert.match(fresh, /<span>البريد \(اختياري\)<\/span><input type="email"/);
  // إسطبل بلا أي مالك: بيانات المالك الجديد مباشرة بلا سؤال. وخيل كان «ملك الإسطبل» وصار إيواء فيه: السؤال ظاهر، فلا يبقى النموذج بلا طريق.
  assert.deepEqual([radios(show({ ownerId: NEW }, [])), labels(show({ ownerId: NEW }, []))], [[], ["اسم المالك", "الجوال", "البريد (اختياري)"]]);
  assert.deepEqual(radios(show({ ownerId: "" }, [])), [["مالك مسجّل", true], ["تسجيل مالك جديد", false]]);
  assert.deepEqual(labels(show({ ownerId: NEW, status: "private" }, [])), [], "«ملك الإسطبل» بلا مالك جديد");
  // خيل لا يغيّر الموظف مالكه (P-007): الاسم للقراءة بلا اختيار.
  const locked = show({ ownerId: "saad" }, undefined, () => "مقفل");
  assert.deepEqual([radios(locked), /field-readonly">سعد</.test(locked)], [[], true]);
  // نموذج الخيل: المالك يُحفظ قبل الخيل، وإسطبل بلا مالك يُفتح على بيانات المالك الجديد.
  assert.match(horseForm, /\[newOwnerId, message\("registerNewOwner"\)\],\s*\],\s*newOption: newOwnerId,\s*\},\s*\.\.\.newOwnerFields\(newOwnerId\),/);
  assert.match(horseForm, /const newOwnerId = crypto\.randomUUID\(\);/);
  assert.match(horseForm, /ownerId: horseOwnerOptions\(s, String\)\.length \? "" : newOwnerId,/);
  assert.deepEqual([horseOwnerOptions(emptyState(), String).length, horseOwnerOptions({ ...emptyState(), owners: [{ id: "a", displayName: "سعد" }] } as State, String).length], [0, 1]);
  assert.match(horseForm, /submit: \(d, \{ requestId \}\) => execute\(\{ action: "horse\.save", id: h\?\.id, requestId, data: \{ \.\.\.horseFormPayload\(withNewOwner\(liveState\.current, newOwnerId, d\), h, d, today\(\), horseRole\), \.\.\.newOwnerData\(newOwnerId, d\), \.\.\.\(h \? \{\} : \{ formId: newOwnerId \}\) \} \}\),/);
});

test("A-11: اسم مالك مسجّل يُسأل عنه قبل الحفظ كنموذج المالك (D-132)، ومالك حُفظ من محاولة سابقة لا يُسأل عن نفسه", () => {
  const owners = [{ id: "a", displayName: "فهد  العتيبي", phoneNumber: "0500000009" }] as Row[];
  assert.equal(plain(newOwnerAsk(owners, NEW, VALUES)), "في سجل الملاك مالك باسم «فهد  العتيبي»، جواله +966 50 000 0009. هل هو شخص آخر؟");
  assert.deepEqual([newOwnerAsk(owners, NEW, { ...VALUES, newOwnerName: "سعد" }), newOwnerAsk(owners, NEW, { ...VALUES, ownerId: "a" }), newOwnerAsk(owners, NEW, { ...VALUES, status: "private" }),
    newOwnerAsk([{ id: NEW, displayName: "فهد العتيبي" }], NEW, VALUES)], ["", "", "", ""]);
  assert.match(horseForm, /return \[newOwnerAsk\(liveState\.current\.owners, newOwnerId, d\),/);
});

test("A-11: نقل خيل عليه مبلغ إلى مالك يُكتب في النموذج نفسه: السؤال والأثر باسمه قبل حفظه، والحفظ ينقل", async () => {
  const H = "horse_najma";
  let s = { ...emptyState(), owners: [{ id: "saad", displayName: "سعد" }] } as State;
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data: { ...VALUES, ownerId: "saad", paymentTiming: "start", entryDate: "2026-12-01", dueDate: "2026-12-01" } }, "2026-12-01T06:00:00Z");
  const v = { ...s.horses[0], ownerId: NEW, newOwnerName: "فهد العتيبي", newOwnerPhone: "", ownerTransfer: "move" }, view = withNewOwner(s, NEW, v);
  assert.equal(ownerTransferInfo(view, v, DAY, "admin")!.params.newOwner, "فهد العتيبي");
  assert.match(plain(ownerChangeWarning(view, v, DAY, "admin")), /^ينتقل إلى فهد العتيبي: المتبقي على هذا الخيل 1,500\.00 ر\.س/);
  assert.equal(horseFormCheck(view, v, DAY).problem, "");
  assert.equal(ownerTransferInfo(withNewOwner(s, NEW, { ...v, newOwnerName: "" }), v, DAY, "admin")!.params.newOwner, "…", "قبل كتابة الاسم");
  assert.equal(withNewOwner(s, NEW, { ...v, ownerId: "saad" }), s, "بلا مالك جديد: الحالة نفسها");
  const at = stable(s);
  // بلا جواب «ينتقل أو يبقى»: السبب نفسه الذي يرد به الخادم، قبل أن يُضاف مالك بلا خيل.
  await assert.rejects(at.save({ ...v, ownerTransfer: "" }, H), new RegExp(OWNER_TRANSFER_REQUIRED));
  assert.equal(at.state.owners.length, 1);
  await at.save(v, H);
  const horse = at.state.horses[0];
  assert.deepEqual([horse.ownerId, horse.ownerName, horseAccount(at.state, horse, DAY).outstanding, at.state.owners.length], [NEW, "فهد العتيبي", 1500, 2]);
});

const MEALS = [{ id: "m1", name: "برسيم", unit: "ربطة", itemKind: "feed", pricePerUnit: 20, currentStock: 5 }] as unknown as Row[];
const feedingForm = (feeding: unknown[]) => renderToStaticMarkup(createElement(FormView, { state: { ...emptyState(), mealTypes: MEALS } as State, busy: false, onSubmit: () => {},
  form: { title: "", submit: async () => {}, feeding: true, note: "ملاحظة", fields: [{ name: "name", label: "اسم الخيل", required: true }], values: { name: "نجمة", feeding } } } as Parameters<typeof FormView>[0]));

test("A-13: صنف مكرر في برنامج التغذية: السبب تحت المحررين وفوق زر الحفظ مباشرة (كان أول النموذج)، والحفظ المرفوض يُمرَّر إليه", () => {
  const plan = { mealTypeId: "m1", quantity: 1, frequency: "daily" }, html = feedingForm([plan, plan]);
  const alerts = html.split(ar.thisItemIsRepeatedInTheFeeding).length - 1, at = html.indexOf(ar.thisItemIsRepeatedInTheFeeding);
  assert.equal(alerts, 1);
  assert.ok(at > html.lastIndexOf("</fieldset>"), "بعد محرر التغذية والمستلزمات");
  assert.match(html, new RegExp(`<p class="notice error" role="alert">${ar.thisItemIsRepeatedInTheFeeding}</p><button class="button gold" type="submit">حفظ</button>`));
  assert.doesNotMatch(feedingForm([plan]), /role="alert"/);
  // كل ضغطة «حفظ» مرفوضة تُمرّر إليه، ولو من لوحة المفاتيح في أول النموذج.
  const calls: unknown[] = [];
  revealFeedingError({ scrollIntoView: (options?: unknown) => { calls.push(options); } });
  assert.deepEqual(calls, [{ block: "center" }]);
  assert.doesNotThrow(() => revealFeedingError(null));
  assert.match(app, /if \(form\.feeding && feedingFormError\(v\.feeding \|\| \[\]\)\) \{ setFeedingRefused\(\(n\) => n \+ 1\); return; \}/);
  assert.match(readFileSync("src/feeding-editor.tsx", "utf8"), /useEffect\(\(\) => \{ if \(refused\) revealFeedingError\(box\.current\); \}, \[refused\]\);/);
});
