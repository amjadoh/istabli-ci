// إسطبلي (T-157): إيصال كل أمر يحمل بصمة محتواه. المعرّف نفسه بالمحتوى نفسه: كانت محفوظة. وبمحتوى آخر: يُرفض بسبب مرمّز، ولا يُكتب شيء. كان الخادم يرد «تم» على دفعة 150 والمكتوب 100.
// البصمة تُحسب هنا من المحتوى بعد توحيده، لا من المتصفح، وتُحفظ في مجموعة لا يقرؤها أحد (commandReceipts في firestore.rules). ملف بلا مكتبات خادم: applyCommand يعمل في الشاشة أيضًا.
import type { Command } from "./domain";
import { businessDay } from "./dates";

/** ما يحرس الطلب ولا يُكتب: ما رآه النموذج (رقم الملكية، وشهر الاحتساب، والسعر، والمتبقي، ونسخة السجل)، وعلامة الموافقة، ومعرّف النموذج. القائمة الوحيدة: يقرؤها الخادم للبصمة، والمتصفح لمفتاح إعادة المحاولة. */
export const GUARD_FIELDS = ["ownership", "countedMonth", "expectedRevision", "expectedRemaining", "expectedUnitPrice", "expectedPrice", "expectedPolicy", "expectedFee", "expectedOffer", "expectedDay",
  "expectedSchedule", "expectedCorrectionId", "expectedBookingIds", "expectedQuantity", "expected", "version", "termsVersion", "acceptPolicy", "confirmSimilar", "confirmCancelBookings", "formId", "formRevision", "openRequestId"] as const;
type Kind = "money" | "number" | "date" | "text" | "set" | "any";
const MONEY: Kind = "money", NUMBER: Kind = "number", DATE: Kind = "date", TEXT: Kind = "text", SET: Kind = "set", ANY: Kind = "any";
const added = { costMode: TEXT, unitPrice: NUMBER } as const;
const payment = { paymentType: TEXT, paidAt: DATE, amount: MONEY, periods: SET, method: TEXT, notes: TEXT, itemIds: SET, payerId: TEXT, reason: TEXT } as const;
/** كل نموذج يكتب مبلغًا، وحقول محتواه. حقل ليس هنا ولا في GUARD_FIELDS ولا FORM_ONLY يدخل البصمة كما وصل (فلا يمر بصمت)، ويطيح به tests/command-receipt.test.ts حتى يُصنَّف. */
export const CONTENT_FIELDS: Record<string, Record<string, Kind>> = {
  "expense.save": { name: TEXT, cost: MONEY, frequency: TEXT, startMonth: TEXT, incurredAt: DATE, allocationScope: TEXT, horseIds: SET, expenseKind: TEXT, expenseCategory: TEXT, chargedTo: TEXT, paidBy: TEXT,
    billedOwner: TEXT, mealTypeId: TEXT, monthScope: TEXT, month: TEXT },
  "expense.delete": {}, "expense.pay": { amount: MONEY, paidAt: DATE, notes: TEXT, period: TEXT }, "expense.payment.void": { reason: TEXT },
  "expense.start": { startDate: DATE, reason: TEXT }, "expense.salary.settle-history": { through: TEXT, reason: TEXT },
  "service.record": { horseId: TEXT, serviceId: TEXT, quantity: NUMBER, date: DATE, billedOwner: TEXT, notes: TEXT },
  "service.record.cancel": { chargeId: TEXT, reason: TEXT }, "service.performance": { chargeId: TEXT, decision: TEXT, quantity: NUMBER, reason: TEXT },
  "service.add.review": { decision: TEXT, price: MONEY, startDate: DATE, days: SET, reason: TEXT, times: NUMBER }, "service.add.respond": { decision: TEXT, price: MONEY, startDate: DATE, days: SET, reason: TEXT },
  "horse.services.save": { services: ANY }, "horse.service.pause": { serviceId: TEXT, from: DATE, to: DATE, reason: TEXT, feeRule: TEXT }, "horse.service.resume": { serviceId: TEXT, pauseId: TEXT },
  "booking.create": { serviceId: TEXT, date: DATE, time: TEXT, who: TEXT, horseId: TEXT, visitorId: TEXT, visitorName: TEXT, visitorPhone: TEXT },
  "booking.attendance": { attended: ANY }, "booking.fee.waive": { reason: TEXT, undo: ANY }, "booking.cancel": { reason: TEXT },
  "income.pay": payment, "income.correct": payment, "income.void": { reason: TEXT },
  "visitor.payment": { amount: MONEY, method: TEXT, paidAt: DATE, notes: TEXT }, "visitor.payment.void": { paymentId: TEXT, reason: TEXT },
  "stock.purchase": { amount: NUMBER, total: MONEY, paidAt: DATE, method: TEXT, payment: TEXT, notes: TEXT, supplier: TEXT, invoiceNumber: TEXT },
  "stock.purchase.correct": { amount: NUMBER, total: MONEY, reason: TEXT },
  "stock.move": { amount: NUMBER, type: TEXT, reason: TEXT, ...added }, "stock.reconcile": { actualQuantity: NUMBER, reason: TEXT, activate: ANY, ...added },
  "stock.value": { batchId: TEXT, quantity: NUMBER, consumed: NUMBER, receivedAt: DATE, total: MONEY, type: TEXT, unitPrice: NUMBER, amount: NUMBER, reason: TEXT },
  "horse.save": { name: TEXT, ownerId: TEXT, status: TEXT, entryDate: DATE, dueDate: DATE, boardingFee: MONEY, billingPolicy: TEXT, paymentTiming: TEXT, feeding: ANY, notes: TEXT, registrationNum: TEXT, photoURL: TEXT,
    feeFromMonth: TEXT, openingAmount: MONEY, ownerTransfer: TEXT, newOwner: ANY, age: TEXT, breed: TEXT, color: TEXT, gender: TEXT, boxNumber: TEXT },
  "horse.checkout": { exitDate: DATE, exitReason: TEXT, exitNote: TEXT, prepaidExit: TEXT }, "horse.restore": { entryDate: DATE },
  "request.review": { status: TEXT, supervisorNotes: TEXT, boardingFee: MONEY, services: ANY, billingStartMonth: TEXT, paymentTiming: TEXT }, "request.accept": { decision: TEXT },
};
/** قيم يحملها نموذج التعديل من السجل المحفوظ (يبدأ بنسخة منه)، ولا يقرؤها الخادم. */
export const FORM_ONLY: Record<string, readonly string[]> = {
  "expense.save": ["id", "allocations", "collectedHorseIds", "createdAt", "createdBy", "updatedAt", "editedByOther", "nameOwners", "recordedFor", "originalDate", "accrualStartDate", "accrualHistory", "lockedForPayments", "monthOnly",
    "stockTransactionId", "supplier", "invoiceNumber", "payLater", "ownerChargeId", "status"],
  "expense.pay": [], "stock.purchase": ["purchaseRequestId"], "stock.purchase.correct": ["correctedPurchaseId", "correctionRequestId", "payment", "supplierPaid"],
};
const guards = new Set<string>(GUARD_FIELDS);
const blank = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length);
/** قيمة بصيغة واحدة: نص بلا أطراف، ومصفوفة بترتيبها، وكائن بحقوله مرتبة وبلا الفارغ. */
function plain(v: unknown): unknown {
  if (typeof v === "string") return v.trim();
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, plain(x)] as const).filter(([, x]) => !blank(x)).sort(([a], [b]) => a < b ? -1 : 1));
  return v;
}
function unified(kind: Kind | undefined, v: unknown): unknown {
  if (blank(v)) return undefined;
  const n = Number(v);
  if (kind === "money") return Number.isFinite(n) ? Math.round(n * 100) : String(v).trim();
  if (kind === "number") return Number.isFinite(n) ? n : String(v).trim();
  if (kind === "date") return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? v : businessDay(v) || String(v).trim();
  if (kind === "text") return String(v).trim() || undefined;
  if (kind === "set") return Array.isArray(v) ? [...new Set(v.map(String))].sort() : String(v);
  return plain(v);
}
/** محتوى الأمر بعد توحيده، نصًا: الأرقام بقيمتها («100» و100.00 واحد)، والتواريخ بيومها، والحقول مرتبة، والفارغ كأنه لم يُرسل، وبلا الحراس. */
export function commandContent(c: Pick<Command, "action" | "id" | "data">): string {
  const kinds = CONTENT_FIELDS[c.action] || {}, only = FORM_ONLY[c.action] || [];
  const fields = Object.entries(c.data ?? {}).filter(([k]) => !guards.has(k) && !only.includes(k)).map(([k, v]) => [k, unified(kinds[k], v)] as const).filter(([, v]) => !blank(v));
  return JSON.stringify([c.action, c.id || "", Object.fromEntries(fields.sort(([a], [b]) => a < b ? -1 : 1))]);
}

/** السجل الذي كتبه الأمر، بمعرّفاته وحدها: الشاشة تعرضه من بياناتها الحية، فلا يصل إلى أحد ما لا يقرؤه. مبلغ قد يكتب أكثر من وثيقة (شراء ومصروفه وسداده): هذا هو الأصل. */
export type SavedRef = { kind: "expense" | "expensePayment" | "charge" | "income" | "booking" | "visitorPayment" | "stock" | "horse" | "request"; id: string; horseId?: string; accountId?: string };
export function savedRef(c: Pick<Command, "action" | "id" | "data" | "requestId">): SavedRef | undefined {
  const id = String(c.id || c.requestId), made = c.requestId, d = c.data ?? {};
  switch (c.action) {
    case "expense.save": case "expense.delete": case "expense.start": case "expense.salary.settle-history": return { kind: "expense", id };
    case "expense.pay": return { kind: "expensePayment", id: made };
    case "expense.payment.void": return { kind: "expensePayment", id };
    case "service.record": return { kind: "charge", id: made, horseId: String(d.horseId || "") };
    case "service.record.cancel": case "service.performance": return { kind: "charge", id: String(d.chargeId || ""), horseId: id };
    case "income.pay": case "income.correct": return { kind: "income", id: made };
    case "income.void": return { kind: "income", id };
    case "visitor.payment": return { kind: "visitorPayment", id: made, accountId: id };
    case "visitor.payment.void": return { kind: "visitorPayment", id: String(d.paymentId || ""), accountId: id };
    case "stock.purchase": case "stock.purchase.correct": case "stock.move": case "stock.reconcile": case "stock.value": return { kind: "stock", id: made };
  }
  if (c.action.startsWith("booking.")) return { kind: "booking", id };
  if (c.action.startsWith("horse.")) return { kind: "horse", id };
  if (c.action.startsWith("request.") || c.action.startsWith("service.add.")) return { kind: "request", id };
  return undefined;
}
/** `same`: المحتوى نفسه. `different`: محتوى آخر، ولم يُكتب. `unknown`: إيصال أقدم من البصمة، فلا يُعرف. */
export type ReceiptMatch = "same" | "different" | "unknown";
/** ما يصل المتصفح عن أمر كان محفوظًا. البصمة نفسها لا تُرسل. */
export type SavedReceipt = { match: ReceiptMatch; record?: SavedRef };
export const RECEIPT_DIFFERENT = "حُفظت العملية الأولى من هذا النموذج، ولم يُحفظ التعديل بعدها. راجع السجل المحفوظ وعدّله منه.";
export const RECEIPT_REASON = "receipt-different";
