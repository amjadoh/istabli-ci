import { businessDay } from "./dates";
import { accountingStart, accountingView } from "./accounting-boundary";
import { monthCents, standsOn, voidableEntries } from "./settlement";
import type { Row, State } from "./domain";

const cents = (n: unknown) => Math.round(Number(n) * 100);
/** Receipt balances use active receipts; cash also includes linked closed-period corrections. */
export const activeReceipt = (r: Row) => !["pending", "void", "replaced"].includes(r.status);
/** وقت قيد الدفعة: استلامها، أو تسويتها إن صُحّحت بعد إقفال شهر استلامها. */
const recordedAt = (r: Row) => r.cashRecognitionAt || r.collectedAt;
export const receiptDay = (r: Row) => businessDay(recordedAt(r));
/** الدفعة قائمة في كشف يوم `day` (الحكم 1): إلغاء سُجّل بعد إقفال شهرها لم يقع قبل يومه. */
export const receiptStands = (r: Row, day: string) => r.status !== "pending" && standsOn(!activeReceipt(r), r.reversalAt, day);
/** قيود الدفعات المستلمة من الملاك: كل دفعة في شهرها، وإلغاؤها أو تصحيحها بعد إقفاله سطر بالسالب في شهر تسويته. */
export function receiptCash(s: Pick<State, "income">): Row[] {
  return s.income.filter((r) => r.status !== "pending").flatMap((r) =>
    voidableEntries(recordedAt(r), cents(r.amount), !activeReceipt(r), r.reversalAt).map((x): Row => x.settled ? {
      id: r.id + "_reversal", sourceReceiptId: r.id, horseId: r.horseId,
      horseName: r.horseName, ownerId: r.ownerId, ownerName: r.ownerName,
      amount: -Number(r.amount), collectedAt: r.reversalAt,
      dueDate: r.dueDate, status: "collected", cashAdjustment: true,
      notes: r.changeReason, method: r.method,
    } : { ...r, collectedAt: recordedAt(r) }));
}

/** سجل المالك يرتّب الدفعات بتاريخ التحصيل، ويعرض النسخة الصحيحة من السند مرة واحدة. */
export function ownerReceiptSummary(state: Pick<State, "income">, ownerId: string) {
  const rows = state.income.filter(r => r.ownerId === ownerId && activeReceipt(r));
  rows.sort((a, b) => String(b.collectedAt || "").localeCompare(String(a.collectedAt || "")) ||
    String(b.createdAt || "").localeCompare(String(a.createdAt || "")) || b.id.localeCompare(a.id));
  return { latest: rows[0], total: rows.reduce((n, r) => n + cents(r.amount), 0) / 100 };
}

/** قيود الزوار من بداية الحسابات: رسومهم بتاريخها ودفعاتهم بتاريخ الدفع، وإلغاء ما أُقفل شهره بتاريخ الإلغاء. */
function visitorEntries(state: State, list: "charges" | "payments", at: "date" | "paidAt") {
  const start = accountingStart(state);
  return (state.visitorAccounts || []).flatMap((account) => ((account[list] || []) as Row[])
    .filter((row) => businessDay(row[at]) >= start && Number.isFinite(cents(row.amount)))
    .flatMap((row) => voidableEntries(row[at], cents(row.amount), !!row.void, row.reversalDate).map((x) => ({ ...x, account, row }))));
}
/**
 * إسطبلي (D-110، قرار أمجد ٢١ ديسمبر): إيراد الزائر ينحسب في شهر الموعد، عشان لو ما جا ينلغي.
 * الإيراد = رسوم حساب الزائر (الجلسة بتاريخ موعدها، ورسوم عدم الحضور أو الإلغاء المتأخر بتاريخها)، مو تاريخ الدفع.
 * رسوم انلغت بعد إقفال شهرها تبقى في تقريره المحفوظ وتنطرح في شهر الإلغاء (`reversalDate`).
 */
export const visitorRevenue = (state: State, month: string) => monthCents(visitorEntries(state, "charges", "date"), month) / 100;

/** إسطبلي (D-134، الحكم 2): دفعات الملاك في شهر، ومنها سطر التسوية بالسالب. مجموعها هو «الدفعات المستلمة» في التقرير. */
export const ownerReceipts = (s: Pick<State, "income">, month: string, ownerId?: string) =>
  receiptCash(s).filter((r) => businessDay(r.collectedAt).slice(0, 7) === month && (!ownerId || r.ownerId === ownerId));
export const receiptsTotal = (rows: Row[]) => rows.reduce((n, r) => n + (cents(r.amount) || 0), 0) / 100;
/** «الدفعات المستلمة» في شهر من بداية الحسابات: الأسطر ومجموعها من مكان واحد لعنوان الصفحة وقائمتيها والرسم والملف. `ownerId`: دفعات مالك واحد، بلا الزوار.
 *  كان العنوان يطرح دفعة أُلغيت بعد إقفال شهرها والقائمة تخفيها، وكان مالك الخيل يرى −1,000 بلا الدفعة نفسها. */
export function monthReceipts(state: State, month: string, ownerId?: string) {
  const owners = ownerReceipts(accountingView(state), month, ownerId);
  const visitors = ownerId ? [] : visitorEntries(state, "payments", "paidAt").filter((x) => x.day.slice(0, 7) === month);
  return { owners, visitors, total: (cents(receiptsTotal(owners)) + monthCents(visitors, month)) / 100 };
}

/** قبض الزوار مستقل عن استحقاقات الملاك. إلغاء فترة مغلقة يُسوّى بتاريخ الإلغاء. */
export const visitorCash = (state: State, month: string, through = month + "-31") =>
  monthCents(visitorEntries(state, "payments", "paidAt").filter((x) => x.day <= through), month) / 100;
