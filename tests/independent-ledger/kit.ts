// الدفتر المستقل (مراجعة المحاسب، ٢٤ ديسمبر ٢٠٢٦): أدوات تنفيذ الأوامر وقراءة أرقام التطبيق. لا يوجد هنا أي حساب متوقع.
// ROOT=/مسار/نسخة/أخرى يشغّل الدفتر نفسه على نسخة ثانية من الكود للمقارنة.
import { mock } from "node:test";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
export const ROOT = process.env.ROOT || new URL("../..", import.meta.url).pathname.replace(/\/$/, "");
registerHooks({ load: (url: string, context: any, next: any) => url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context) } as any);
mock.timers.enable({ apis: ["Date"], now: new Date("2026-10-01T12:00:00Z") });
const load = (p: string) => existsSync(ROOT + p) ? import(ROOT + p) : Promise.resolve({} as any);
export const D: any = await load("/functions/src/domain.ts");
export const A: any = await load("/functions/src/accounts.ts");
export const F: any = await load("/functions/src/finance.ts");
export const R: any = await load("/functions/src/receipt-cash.ts");
export const FS: any = await load("/functions/src/feeding-stock.ts");
export const FU: any = await load("/functions/src/follow-up.ts");
export const MO: any = await load("/functions/src/monthly-overview.ts");
export const HS: any = await load("/functions/src/home-summary.ts");
export const PC: any = await load("/functions/src/purchase-correction.ts");
export const SV: any = await load("/functions/src/services.ts");
export const OS: any = await load("/src/owner-statement.ts");
export const XH: any = await load("/src/export-horses.ts");
export const SE: any = await load("/src/statement-export.ts");
export const RD: any = await load("/src/report-data.ts");
export const CH: any = await load("/functions/src/collection-history.ts");
export const MB: any = await load("/functions/src/month-balance.ts");
export const MS: any = await load("/functions/src/month-state.ts");
export const SC: any = await load("/functions/src/service-schedule.ts");
export const SD: any = await load("/src/service-day.tsx");
export const admin = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
export const cents = (n: unknown) => Math.round(Number(n || 0) * 100);
export const addDays = (day: string, n: number) => new Date(Date.parse(day + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export const nextM = (m: string) => { const [y, k] = m.split("-").map(Number); return new Date(Date.UTC(y, k, 1)).toISOString().slice(0, 7); };
export const prevM = (m: string) => { const [y, k] = m.split("-").map(Number); return new Date(Date.UTC(y, k - 2, 1)).toISOString().slice(0, 7); };
export const lastDay = (m: string) => { const [y, k] = m.split("-").map(Number); return new Date(Date.UTC(y, k, 0)).toISOString().slice(0, 10); };
export const months = (from: string, to: string) => { const out: string[] = []; for (let m = from; m <= to; m = nextM(m)) out.push(m); return out; };
/** `night.on`: الأوامر بعد منتصف الليل بالرياض (21:00–23:59 بتوقيت UTC من اليوم السابق). */
export const night = { on: false };
export const at = (day: string, time: string) => night.on && Number(time.slice(0, 2)) < 15 ? `${addDays(day, -1)}T${String(21 + Number(time.slice(0, 2)) % 3).padStart(2, "0")}${time.slice(2)}Z` : `${day}T${time}Z`;
export function setNow(day: string, time = "12:00:00") { mock.timers.setTime(Date.parse(at(day, time))); }

export class Sim {
  s: any; n = 0; day = ""; instant = ""; log: string[] = [];
  constructor(public tag = "x", owners = ["fahd:فهد", "saad:سعد", "nasser:ناصر"], start = "") {
    this.s = { ...D.emptyState(), owners: owners.map((o) => ({ id: o.split(":")[0], displayName: o.split(":")[1] })),
      settings: start ? [{ id: "main", accountingStartDate: start, inventoryPurchasesFromExpenses: true }] : [] };
  }
  id() { return `${this.tag}_${String(this.n + 1).padStart(4, "0")}`; }
  do(day: string, action: string, data: any = {}, id?: string, time = "09:00:00", actor: any = admin) {
    this.day = day; this.instant = at(day, time); setNow(day, time);
    const requestId = `${this.tag}_${String(++this.n).padStart(4, "0")}`;
    this.s = D.applyCommand(this.s, actor, { action, ...(id ? { id } : {}), requestId, data }, at(day, time));
    this.log.push(`${day} ${action} ${JSON.stringify(data).slice(0, 140)}`);
    return requestId;
  }
  try(...args: Parameters<Sim["do"]>) { try { return { id: this.do(...args), error: "" }; } catch (e) { return { id: "", error: (e as Error).message }; } }
  horse(day: string, name: string, owner: string, extra: any = {}) {
    return this.do(day, "horse.save", { name, ownerId: owner, status: "boarding", entryDate: day, dueDate: day, boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "start", feeding: [], ...extra });
  }
  h(id: string) { return this.s.horses.find((x: any) => x.id === id); }
  terms(id: string, more: any = {}) { const h = this.h(id); return { name: h.name, ownerId: h.ownerId, status: h.status, entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: h.feeding || [], ...more }; }
  rev(id: string) { return A.accountRevision(this.s, this.h(id)); }
  pay(day: string, id: string, amount: number, paidAt = day, extra: any = {}) { return this.do(day, "income.pay", { paymentType: "partial", periods: [], amount, paidAt, method: "cash", expectedRevision: this.rev(id), ...extra }, id); }
  void(day: string, receipt: string) { const r = this.s.income.find((x: any) => x.id === receipt); return this.do(day, "income.void", { reason: "خطأ", expectedRevision: this.rev(r.horseId) }, receipt); }
  correct(day: string, receipt: string, amount: number, paidAt: string, extra: any = {}) { const r = this.s.income.find((x: any) => x.id === receipt); return this.do(day, "income.correct", { reason: "خطأ", paymentType: "partial", periods: [], amount, paidAt, method: "bank", expectedRevision: this.rev(r.horseId), ...extra }, receipt); }
  meal(day: string, name = "شعير") { this.do(day, "meal.save", { name, unit: "كيس", minThreshold: 1 }); return this.s.mealTypes.at(-1).id; }
  buy(day: string, meal: string, amount: number, total: number, paidAt = day) { return this.do(day, "stock.purchase", { amount, total, paidAt, method: "cash", confirmSimilar: true }, meal); }
  fix(day: string, bill: string, amount: number, total: number) { const t = this.s.inventoryTransactions.find((x: any) => x.id === bill); return this.do(day, "stock.purchase.correct", { amount, total, reason: "فاتورة", expectedCorrectionId: t.latestCorrectionId || bill }, bill); }
  issue(day: string, meal: string, amount: number) { return this.do(day, "stock.move", { type: "remove", amount, reason: "صرف" }, meal); }
  expense(day: string, name: string, cost: number, extra: any = {}) { return this.do(day, "expense.save", { name, cost, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", allocationScope: "all_active", horseIds: [], incurredAt: day, ...extra }); }
  billed(day: string, name: string, cost: number, horses: string[], incurredAt = day) { return this.expense(day, name, cost, { chargedTo: "owner", allocationScope: "selected", horseIds: horses, incurredAt }); }
  roll(day: string) { return this.do(day, "finance.rollover", {}, undefined, "00:30:00"); }
  reopen(day: string, month: string) { return this.do(day, "finance.reopen", { month, reason: "تصحيح" }); }
  reclose(day: string, month: string) { return this.do(day, "finance.reclose", { month }); }
  sum(month: string, day = this.day): any { return F.financialSummary(this.s, month, day); }
  move(month: string, day = this.day): any { return F.monthMovement(this.s, month, this.sum(month, day)); }
  row(month: string, id: string, day = this.day): any { return this.sum(month, day).horses.find((x: any) => x.id === id); }
  card(month: string, id: string, day = this.day, owner?: string): any { return OS.horseMonthBalance(this.s, this.h(id), month, day, owner); }
}
export function rng(seed: number) {
  let t = seed >>> 0;
  const next = () => { t += 0x6d2b79f5; let n = Math.imul(t ^ (t >>> 15), 1 | t); n ^= n + Math.imul(n ^ (n >>> 7), 61 | n); return ((n ^ (n >>> 14)) >>> 0) / 4294967296; };
  return { next, pick: <T,>(l: readonly T[]) => l[Math.floor(next() * l.length)], chance: (p: number) => next() < p };
}
/** رسالة رفض من التطبيق عربية؛ وغيرها عطل في الكود يوقف التشغيل. */
export const isRefusal = (e: unknown) => /[\u0600-\u06ff]/.test((e as Error).message) && !(e instanceof TypeError);
export type Outcome = { steps: number; compared: number; differences: string };
/** اختلاف بين التطبيق والدفتر: يوقف التسلسل، ونصه فيه الأرقام وآخر الأوامر ليُعاد بيده. */
export class Mismatch extends Error {}
