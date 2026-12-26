// إسطبلي (T-157): طبقة الإرسال كاملة بلا بديل مصطنع: المكوّن الحقيقي، وexecute الحقيقية من src/service.ts، والخادم الحقيقي (operateRequest) فوق قاعدة وهمية. المصطنع وحده: الشبكة (يضيع الطلب أو رده)، والساعة.
import { screen } from "./screen";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { emptyState, ensure, type Row, type State } from "../functions/src/domain";
import { permissionServer, SID } from "./permission-server";
import { horseAccount } from "../functions/src/accounts";
import * as receipts from "../functions/src/command-receipt";
import { horseExpenseForm, savedFrom, savedFromError, SavedRecord } from "./send-parts";
const { HorseServicesPanel, VisitorAccounts, BookingFlow } = await import("../src/services-ui") as any, { FormView } = await import("../src/App") as any, { HorseAccount } = await import("../src/account-ui") as any;

export const H = "najma_horse", R = "rih_horse", OWNERS: Record<string, string> = { fahd: "فهد", saad: "سعد", nasser: "ناصر" };
/** `data-first`: وصلت بيانات العملية إلى الشاشة قبل ردها. */
export type Net = "ok" | "lost-reply" | "lost-request" | "data-first";
/** execute كما هي في src/service.ts، وحدودها وحدها مصطنعة. */
export function realExecute(server: (command: any) => Promise<any>, actor: any) {
  const src = readFileSync("src/service.ts", "utf8"), part = (from: string, to: string) => { const i = src.indexOf(from); assert.ok(i >= 0, from); return src.slice(i, src.indexOf(to, i)); };
  const code = part("const pendingCommands", "/** يزيد كلما") + (src.includes("const formRequests") ? part("const formRequests", "/** `returned`") : "") + part("export async function execute(", "export async function member(").replace("export async", "async") + "\nreturn execute;";
  const js = ts.transpileModule(`function make() {${code}}`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  const outer: Record<string, unknown> = { actor, authPhase: "ready", currentStable: SID, functions: {}, httpsCallable: () => async (c: any) => ({ data: await server(structuredClone(c)) }), ensure, t: (x: string) => x, expiredSessionRefusal: () => false, expireNow: () => {}, commandContent: (receipts as any).commandContent, RECEIPT_REASON: (receipts as any).RECEIPT_REASON };
  return new Function(...Object.keys(outer), js + "\nreturn make();")(...Object.values(outer)) as (c: any) => Promise<any>;
}
const HORSE = { status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [] };
export type World = Awaited<ReturnType<typeof world>>;
/** إسطبل فيه نجمة وريح لفهد، وحدوة 85.75 للمرة. `who`: من يضغط. الوقت 10 ديسمبر. */
export async function world(t: any, who: "primary" | "employee" = "primary") {
  const server = await permissionServer(t);
  server.load({ ...emptyState(), owners: Object.entries(OWNERS).map(([id, displayName]) => ({ id, displayName })) as Row[] } as State);
  let clock = 0, n = 0;
  const tick = () => new Date(Date.parse("2026-12-10T09:00:00.000Z") + ++clock * 1000).toISOString();
  /** أمر من جهاز آخر، برقم الملكية الذي عليه الآن. */
  const other = (action: string, data: Record<string, any>, id?: string, at = tick(), requestId = `other_${++n}_req`) => server.operate("primary", action, { ...data, ownership: Object.fromEntries(server.read().horses.map((h) => [h.id, Number(h.ownershipVersion || 0)])) }, id, at, requestId);
  await other("horse.save", { ...HORSE, name: "نجمة", ownerId: "fahd" }, undefined, "2026-12-01T06:00:00.000Z", H);
  await other("horse.save", { ...HORSE, name: "ريح", ownerId: "fahd" }, undefined, "2026-12-01T06:01:00.000Z", R);
  await other("service.save", { kind: "horse", name: "حدوة", billing: "per_use", unit: "time", price: 85.75 }, undefined, "2026-12-02T06:00:00.000Z", "hoof_service");
  const net = { next: "ok" as Net, sent: [] as any[], replies: [] as any[], arrive: async () => {} };
  const call = async (c: any) => {
    const mode = net.next; net.next = "ok"; net.sent.push(c);
    const gone = () => Object.assign(new Error("انقطع الاتصال"), { code: "functions/unavailable" });
    if (mode === "lost-request") throw gone();
    const { stableId: _s, action, id, data, requestId } = c;
    let reply: any;
    try { reply = await server.operate(who, action, data, id, tick(), requestId); }
    catch (e: any) { if (mode === "lost-reply") throw gone(); throw Object.assign(new Error(e.message), { code: "functions/" + e.code, details: e.details && JSON.parse(JSON.stringify(e.details)) }); }
    if (mode === "lost-reply") throw gone();
    net.replies.push(reply);
    if (mode === "data-first") await net.arrive();
    return JSON.parse(JSON.stringify(reply));
  };
  const actor = { uid: who, role: who === "employee" ? "employee" : "admin", displayName: "س", dataReady: true }, execute = realExecute(call, actor);
  /** ما وصل الشاشة من بيانات. يتأخر عن الخادم حتى `arrive`. */
  let shown = server.read();
  const screenOf = { saved: undefined as any, toast: "", error: "" };
  const reset = () => Object.assign(screenOf, { saved: undefined, toast: "", error: "" });
  /** `act` كما في App.tsx: الرسالة، أو السجل المحفوظ لمن يعرضه، أو الخطأ. */
  const act = async (action: string, id?: string, data?: any, ticket?: any) => {
    reset();
    try { const saved = savedFrom(action, await execute({ action, id, data, ...(ticket ? { requestId: ticket.requestId } : {}) })); if (saved) (ticket?.onSaved || ((x: any) => { screenOf.saved = x; }))(saved); else screenOf.toast = "تم"; return true; }
    catch (e: any) { const saved = savedFromError(action, e); if (saved) (ticket?.onSaved || ((x: any) => { screenOf.saved = x; }))(saved); else screenOf.error = e.message; if (saved) ticket?.onSpent?.(); return false; }
  };
  const horse = (id = H, s = shown) => s.horses.find((h) => h.id === id)!;
  type View = { text(): string; settle(): Promise<void> } & Record<string, any>;
  const views: { view: View; props: any; refresh: () => void }[] = [];
  const track = (component: any, props: any, refresh: (p: any) => void) => { const view = screen(component, props) as unknown as View; const it = { view, props, refresh: () => refresh(props) }; views.splice(0, views.length, it); return view; };
  const settle = async () => { for (const x of views) { x.refresh(); await x.view.settle(); await x.view.settle(); } };
  net.arrive = async () => { shown = server.read(); for (const x of views) x.refresh(); await views[0]?.view.settle(); };
  return {
    server, net, other, act, execute, screenOf, horse, settle, state: () => shown,
    /** وصلت بيانات الخادم إلى الشاشة. */
    arrive: async () => { shown = server.read(); await settle(); },
    sell: (to: string, choice: string | undefined, id = H) => { const h = horse(id, server.read()); return other("horse.save", { ...HORSE, name: h.name, dueDate: h.dueDate, ownerId: to, ...(choice ? { ownerTransfer: choice } : {}) }, id); },
    services: () => track(HorseServicesPanel, { horse: horse(), state: shown, actor, act }, (p) => { p.state = shown; p.horse = horse(); }),
    account: (extra: any = {}) => {
      const send = async (action: string, id: string, data: any, requestId: string) => { reset(); const saved = savedFrom(action, await execute({ action, id, requestId, data })); if (!saved) screenOf.toast = "تم"; return saved; };
      return track(HorseAccount, { horse: horse(), state: shown, canPay: true, canModify: true, stableExport: true, initialView: "pay", onPay: (data: any, requestId: string) => send("income.pay", H, data, requestId), onChange: (action: string, id: string, data: any, requestId: string) => send(action, id, data, requestId), ...extra }, (p) => { p.state = shown; p.horse = horse(); });
    },
    visitors: () => track(VisitorAccounts, { state: shown, act, admin: true }, (p) => { p.state = shown; }),
    booking: () => track(BookingFlow, { state: shown, actor, act, mode: "staff" }, (p) => { p.state = shown; }),
    /** «مصروف على الخيل» كما يفتحه App: يُغلق بعد الحفظ، ويُعرض السجل إن كان محفوظًا. */
    expense: () => {
      const form = horseExpenseForm(horse(), shown, () => shown, execute), props: any = { form, state: shown, busy: false, open: true, onSubmit: (d: any, ownership: any) => { reset(); props.busy = true;
        void form.submit(d, { requestId: (form as any).requestId, ownership }).then((r: any) => { const saved = savedFrom("expense.save", r); if (saved) screenOf.saved = saved; else screenOf.toast = "تم"; props.open = false; },
          (e: any) => { const saved = savedFromError("expense.save", e); if (saved) { screenOf.saved = saved; props.open = false; } else screenOf.error = e.message; }).finally(() => { props.busy = false; }); } };
      return Object.assign(track(FormView, props, (p) => { p.state = shown; }), { open: () => props.open });
    },
    /** بطاقة السجل المحفوظ كما يعرضها App من البيانات الحية. */
    card: () => screenOf.saved ? (screen(SavedRecord, { saved: screenOf.saved, state: shown } as any) as any).text() as string : "",
    charges: () => (horse(H, server.read()).serviceCharges || []).filter((c: Row) => !c.cancelled) as Row[],
    owed: (id = H) => { const s = server.read(), h = horse(id, s); return Object.fromEntries(Object.keys(OWNERS).map((o) => [o, horseAccount(s, h, "2026-12-10", undefined, o).charged]).filter(([, n]) => n)); },
  };
}
