// إسطبلي (T-157): تسلسلات عشوائية على طبقة الإرسال كاملة (send-harness.ts): تسجيل خدمة ومصروف ودفعة، ورد يضيع، وطلب يضيع، وسعر يتغيّر، وبيع وبيعان ورجوع، وتعديل، وتأكيد، وإغلاق وفتح، وبيانات تصل قبل الرد.
// SEND_SEEDS عدد التسلسلات، وSEND_FROM بدايتها. الثوابت في `check`، ويطيح بها 281e582.
import "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { world, H, R, OWNERS } from "./send-harness";
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-10T09:30:00Z") });
const seeds = Number(process.env.SEND_SEEDS || 60), from = Number(process.env.SEND_FROM || 1);
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const SAVE = /^(حفظ|تسجيل|احفظ على .+|نعم، احفظ|تسجيل مرة أخرى)$/, CONFIRM = /^تأكيد التسجيل على /, NOTICE = /بعد فتح (هذا النموذج|هذه الشاشة)/;
const reached: Record<string, number> = {}, hit = (k: string) => { reached[k] = (reached[k] || 0) + 1; };
async function play(t: any, seed: number) {
  const r = rng(seed), pick = <T,>(x: readonly T[]) => x[Math.floor(r() * x.length)], w = await world(t), log: string[] = [];
  const fail = (why: string): never => { throw new Error(`بذرة ${seed}: ${why}\n  ${log.slice(-16).join("\n  ")}`); };
  const version = (id: string, s = w.state()) => Number(s.horses.find((h) => h.id === id)?.ownershipVersion || 0);
  const books = () => { const s = w.server.read(), charges = s.horses.flatMap((h) => (h.serviceCharges || []).map((c: any) => ({ id: c.id, amount: c.amount }))); return [...charges, ...s.expenses.map((e) => ({ id: e.id, amount: e.cost })), ...s.income.map((x) => ({ id: x.id, amount: x.amount }))].filter((x) => !String(x.id).startsWith("other_")); };
  await w.other("expense.save", { name: "إيواء سابق", cost: 5000, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: "2026-12-02" }); await w.arrive();
  type Form = { kind: "service" | "expense" | "payment"; view: any; amount: number; day: string; opened: number; allowed: Set<number>; written: number; unit: number };
  let form: Form | null = null, price = 85.75;
  const closed = () => !form || (form.kind === "expense" ? !form.view.open() : form.kind === "payment" ? !/data-view="pay"/.test(form.view.html()) : !form.view.buttons().some((b: string) => SAVE.test(b)));
  const open = async () => {
    const kind = pick(["service", "expense", "payment"] as const); await w.arrive();
    const view = kind === "service" ? w.services() : kind === "expense" ? w.expense() : w.account();
    form = { kind, view, amount: 0, day: "2026-12-10", opened: version(H), allowed: new Set([version(H)]), written: 0, unit: price };
    if (kind === "service") { await view.press(/تسجيل خدمة/); form.amount = 1; } else if (kind === "expense") { await view.fill(/^اسم المصروف/, "علاج"); await view.fill(/^على من/, "owner"); }
    log.push("فتح " + kind); await edit();
  };
  const edit = async () => {
    const f = form!;
    if (f.kind === "service") { f.amount = pick([1, 2, 3]); await f.view.fill(/^الكمية/, String(f.amount)); if (r() < .3) { f.day = pick(["2026-12-10", "2026-12-05"]); await f.view.fill(/^التاريخ/, f.day); } }
    else if (f.kind === "expense") { f.amount = pick([100, 150, 60.25]); await f.view.fill(/^التكلفة/, String(f.amount)); if (r() < .3) { f.day = pick(["2026-12-10", "2026-12-05"]); await f.view.fill(/^تاريخ المصروف/, f.day); } }
    else { f.amount = pick([10, 15, 20]); await f.view.fill(/^المبلغ المستلم/, String(f.amount)); if (f.view.text().includes("من الدافع؟") && !/checked/.test(f.view.html())) hit("سؤال الدافع"); }
    log.push(`كتابة ${f.kind} ${f.amount} ${f.day}`);
  };
  /** ضغطة حفظ. `force`: ولو كان الزر معطّلًا، كضغطة سبقت الرسم. */
  const save = async (force = false) => {
    const f = form!, name = f.view.buttons().find((b: string) => SAVE.test(b)); if (!name) return;
    const button = f.view.button(name), before = books(), moved = version(H) !== f.opened, sentBefore = w.net.sent.length, heard = w.net.replies.length, mode = w.net.next; w.screenOf.toast = ""; w.screenOf.saved = undefined;
    const holder = /^احفظ على (.+)$/.exec(name)?.[1];
    if (button.disabled) { if (!force) return; hit("ضغطة على زر معطّل"); if (f.kind === "service") button.onClick?.({}); await w.settle(); }
    else { await f.view.press(name); await w.settle(); }
    const after = books(), made = after.filter((x) => !before.some((y) => y.id === x.id)), sent = w.net.sent.slice(sentBefore)[0];
    log.push(`${name}${mode === "ok" ? "" : " (" + mode + ")"} ← ${sent ? sent.requestId.slice(0, 6) + " " + JSON.stringify(sent.data.ownership) : "لم يُرسل"}؛ كُتب ${JSON.stringify(made.map((x) => x.amount))}؛ ${w.screenOf.toast || w.screenOf.error || (w.screenOf.saved ? w.screenOf.saved.match : "")}`);
    if (made.length > 1) fail("أكثر من سجل بضغطة");
    f.written += made.length; if (f.written > 1) fail("نموذج واحد كتب سجلين");
    if (after.some((x) => before.some((y) => y.id === x.id && y.amount !== x.amount))) fail("تغيّر مبلغ سجل محفوظ");
    if (made.length) {
      const amount = f.kind === "service" ? Math.round(sent.data.expectedUnitPrice * f.amount * 100) / 100 : f.amount;
      if (made[0].amount !== amount) fail(`المكتوب ${made[0].amount} والمعروض ${amount}`);
      const number = Number(sent.data.ownership?.[H] ?? 0); if (!f.allowed.has(number)) fail(`انقبل رقم ملكية ${number} لم يُفتح عليه النموذج ولم يُؤكَّد`);
      if (holder) { const s = w.server.read(), item = f.kind === "service" ? "service_charge_" : "expense_", { itemShares } = await import("../functions/src/service-commands"); const on = itemShares(s, s.horses.find((h) => h.id === H)!, item + made[0].id, "2026-12-10").map((x) => x.name).join("، "); if (on !== holder) fail(`الزر «${holder}» والمبلغ على «${on}»`); hit("حُفظ على الاسم المؤكَّد"); }
    }
    if (w.screenOf.toast && !made.length) fail("«تم» ولم يُكتب شيء من هذه الضغطة");
    if (w.screenOf.toast) hit("تم");
    if (moved && !holder && made.length && f.kind !== "payment") fail("حُفظ بعد النقل بلا تأكيد");
    // السجل المحفوظ يُعرض بمبلغه من الخادم، لا من النموذج.
    const told = closed() && !made.length && (mode === "ok" || mode === "data-first") && sent ? (await w.arrive(), f.kind === "expense" ? w.card() : f.view.text()) : "";
    if (told) { const x = books().find((b) => b.id === (w.net.replies.slice(heard)[0]?.saved?.record?.id || sent.requestId)), m = /(?:المسجَّل|ما تريده): .*?([\d,]+\.\d\d) ر\.س/.exec(told); if (!x || !m || Number(m[1].replace(",", "")) !== x.amount) fail(`محفوظ من قبل بمبلغ ${x?.amount} والشاشة: ${told.slice(0, 200)}`); hit("كانت محفوظة"); }
    if (closed()) form = null;
  };
  const step = async (): Promise<unknown> => {
    if (!form) return open();
    const f = form as Form, k = r();
    if (k < .30) return save();
    if (k < .36) return save(true);
    if (k < .52) { w.net.next = pick(["lost-reply", "lost-reply", "lost-request", "data-first"] as const); hit(w.net.next); await save(); w.net.next = "ok"; return; }
    if (k < .64) return edit();
    if (k < .76) { const id = r() < .75 ? H : R, now = w.server.read().horses.find((h) => h.id === id)!.ownerId, to = pick(Object.keys(OWNERS).filter((o) => o !== now)), choice = pick(["keep", "move"] as const); await w.sell(to, choice, id); log.push(`بيع ${id} إلى ${to} ${choice}`); hit(id === H ? "بيع" : "بيع خيل آخر"); if (r() < .7) await w.arrive(); return; }
    if (k < .84) { await w.arrive(); log.push("وصلت البيانات"); return; }
    if (k < .93) { const name = f.view.buttons().find((b: string) => CONFIRM.test(b)); if (!name) return; await f.view.press(name); f.allowed.add(version(H)); log.push(name); hit("تأكيد"); return; }
    if (k < .96) { price = pick([85.75, 90]); await w.other("service.save", { kind: "horse", name: "حدوة", billing: "per_use", unit: "time", price }, "hoof_service"); log.push("سعر " + price); hit("سعر تغيّر"); return; }
    log.push("إغلاق"); hit("إغلاق"); form = null;
  };
  for (let i = 0; i < 26; i++) {
    await step(); const f = form as Form | null; if (!f || closed()) { form = null; continue; }
    if (f.kind !== "payment") { const said = NOTICE.test(f.view.text()), moved = version(H) !== f.opened; if (said !== moved) fail(moved ? "الخيل انتقل بلا تنبيه" : "تنبيه نقل والخيل لم ينتقل"); }
  }
  const s = w.server.read(), total = s.expenses.reduce((n, e) => n + Math.round(e.cost * 100), 0) + (s.horses.find((h) => h.id === H)!.serviceCharges || []).reduce((n: number, c: any) => n + Math.round(c.amount * 100), 0);
  if (Math.round((Object.values(w.owed()) as number[]).reduce((a, b) => a + b, 0) * 100) !== total) fail("مجموع الملاك غير مجموع السجلات");
}
test(`${seeds} تسلسلًا من البذرة ${from}`, async (t) => {
  const failed: string[] = [];
  for (let i = 0; i < seeds; i++) { try { await play(t, from + i); } catch (e) { failed.push((e as Error).message); } t.mock.restoreAll(); }
  if (process.env.SEND_VERBOSE) console.log(JSON.stringify(reached), "فشل", failed.length);
  assert.equal(failed.length, 0, `${failed.length} من ${seeds}\n${failed.slice(0, Number(process.env.SEND_SHOW || 2)).join("\n")}`);
  if (seeds >= 60) for (const k of ["تم", "كانت محفوظة", "تأكيد", "حُفظ على الاسم المؤكَّد", "بيع", "بيع خيل آخر", "إغلاق", "سعر تغيّر", "ضغطة على زر معطّل", "lost-reply", "lost-request", "data-first"]) assert.ok(reached[k], "لم يصل العشوائي إلى: " + k);
});
