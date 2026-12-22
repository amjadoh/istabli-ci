import { businessDay } from "./dates";
import { accountingStart } from "./accounting-boundary";
import type { Row, State } from "./domain";

/** Receipt balances use active receipts; cash also includes linked closed-period corrections. */
export const activeReceipt = (r: Row) => !["pending", "void", "replaced"].includes(r.status);
export function receiptCash(s: Pick<State, "income">): Row[] {
  return s.income.flatMap(r => {
    const rows: Row[] = [];
    if (activeReceipt(r)) rows.push({ ...r, collectedAt: r.cashRecognitionAt || r.collectedAt });
    if (r.reversalAt && ["void", "replaced"].includes(r.status)) rows.push({
      id: r.id + "_reversal", sourceReceiptId: r.id, horseId: r.horseId,
      horseName: r.horseName, ownerId: r.ownerId, ownerName: r.ownerName,
      amount: -Number(r.amount), collectedAt: r.reversalAt,
      dueDate: r.dueDate, status: "collected", cashAdjustment: true,
      notes: r.changeReason, method: r.method,
    });
    return rows;
  });
}

/** سجل المالك يرتّب الدفعات بتاريخ التحصيل، ويعرض النسخة الصحيحة من السند مرة واحدة. */
export function ownerReceiptSummary(state: Pick<State, "income">, ownerId: string) {
  const rows = state.income.filter(r => r.ownerId === ownerId && activeReceipt(r));
  rows.sort((a, b) => String(b.collectedAt || "").localeCompare(String(a.collectedAt || "")) ||
    String(b.createdAt || "").localeCompare(String(a.createdAt || "")) || b.id.localeCompare(a.id));
  return { latest: rows[0], total: rows.reduce((cents, r) => cents + Math.round(Number(r.amount) * 100), 0) / 100 };
}

/**
 * إسطبلي (D-110، قرار أمجد ٢١ ديسمبر): إيراد الزائر ينحسب في شهر الموعد، عشان لو ما جا ينلغي.
 * الإيراد = رسوم حساب الزائر (الجلسة بتاريخ موعدها، ورسوم عدم الحضور أو الإلغاء المتأخر بتاريخها)، مو تاريخ الدفع.
 * رسوم انلغت بعد إقفال شهرها تبقى في تقريره المحفوظ وتنطرح في شهر الإلغاء (`reversalDate`).
 */
export function visitorRevenue(state: State, month: string) {
  const start = accountingStart(state);
  const inMonth = (d: string) => !!d && d >= start && d.slice(0, 7) === month;
  let cents = 0;
  for (const account of state.visitorAccounts || []) for (const c of account.charges || []) {
    const day = businessDay(c.date), value = Math.round(Number(c.amount) * 100);
    if (!Number.isFinite(value)) continue;
    if ((!c.void || c.reversalDate) && inMonth(day)) cents += value;
    if (c.void && c.reversalDate && inMonth(businessDay(c.reversalDate))) cents -= value;
  }
  return cents / 100;
}

/** قبض الزوار مستقل عن استحقاقات الملاك. إلغاء فترة مغلقة يُسوّى بتاريخ الإلغاء. */
export function visitorCash(state: State, month:string, through=month+"-31") {
  const start=accountingStart(state);
  const included=(d:string)=>!!d && d >= start && d<=through && d.slice(0,7)===month;
  let cents=0;
  for(const account of state.visitorAccounts || []) for(const p of account.payments || []) {
    const day=businessDay(p.paidAt), value=Math.round(Number(p.amount)*100);
    if(day<start || !Number.isFinite(value)) continue;
    if((!p.void || p.reversalDate) && included(day)) cents+=value;
    if(p.void && included(p.reversalDate)) cents-=value;
  }
  return cents/100;
}