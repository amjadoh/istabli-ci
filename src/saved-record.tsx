// إسطبلي (T-157): أمر كان محفوظًا من قبل (ضاع رده ثم أُعيد)، أو حُفظ أوله ورُفض تعديل بعده: ما يُعرض هو السجل المكتوب، من البيانات الحية التي يقرؤها العضو، لا ما في النموذج. والخادم يرسل معرّفه وحده.
import { businessDay, happenedOn } from "../functions/src/dates";
import type { Row, State } from "../functions/src/domain";
import { RECEIPT_REASON, type SavedReceipt } from "../functions/src/command-receipt";
import { ownerExpense } from "../functions/src/estimates";
import { itemShares } from "../functions/src/service-commands";
import { language, t } from "./i18n";
import { displayAmount as money, displayDate, displayQuantity } from "./format";
import { unitInText } from "./display-unit";
import { BOOKING_STATUS, chargeLabel } from "./service-copy";
import { savedName } from "./item-names";

export type SavedCommand = SavedReceipt & { action: string };
/** معرّف النموذج مع الأمر. `onSaved`: الشاشة تعرض السجل المحفوظ بنفسها؛ وبلاه يعرضه App في نافذته. */
export type Ticket = { requestId: string; onSaved?: (saved: SavedCommand) => void; /** المعرّف محفوظ بمحتوى آخر فلا يقبل غيره: يُغلق النموذج، ويُفتح من جديد بمعرّف جديد. */ onSpent?: () => void };
export const savedFrom = (action: string, result: { saved?: SavedReceipt } | null | undefined | void): SavedCommand | undefined => result?.saved ? { ...result.saved, action } : undefined;
/** رفض الخادم لأن المعرّف محفوظ بمحتوى آخر: برمزه، لا بنص الرسالة. */
export function savedFromError(action: string, error: unknown): SavedCommand | undefined {
  const details = (error as { details?: { reason?: string; record?: SavedReceipt["record"] } } | null)?.details;
  return details?.reason === RECEIPT_REASON ? { match: "different", action, ...(details.record ? { record: details.record } : {}) } : undefined;
}

export type SavedLine = { name: string; amount?: number; holder?: string; day?: string; cancelled?: boolean };
const names = (rows: string[]) => new Intl.ListFormat(language).format([...new Set(rows.filter(Boolean))]);
const holders = (s: State, h: Row, item: string) => itemShares(s, h, item, businessDay(new Date().toISOString())).map((x) => x.name);
/** السجل كما هو الآن: اسمه، ومبلغه، ومن هو عليه، ويومه. null: ليس في بيانات العضو (لم يصل بعد، أو حُذف). */
export function savedLine(s: State, record: SavedReceipt["record"]): SavedLine | null {
  if (!record) return null;
  const by = (rows: Row[] | undefined, id = record.id) => (rows || []).find((x) => x.id === id);
  if (record.kind === "expense") {
    const e = by(s.expenses);
    if (!e) return null;
    const horses = s.horses.filter((h) => (e.horseIds || []).includes(h.id));
    return { name: savedName(e.name, e), amount: Number(e.cost || 0), day: e.frequency === "once" ? happenedOn(e) : undefined,
      holder: e.paidBy === "owner_direct" ? names(horses.map((h) => String(h.ownerName || ""))) : ownerExpense(e) ? names(horses.flatMap((h) => holders(s, h, "expense_" + e.id))) : t("stable") };
  }
  if (record.kind === "charge") {
    const h = by(s.horses, record.horseId), c = by(h?.serviceCharges);
    return h && c ? { name: chargeLabel(c), amount: Number(c.amount || 0), day: String(c.originalDate || c.date), holder: c.cancelled ? undefined : names(holders(s, h, "service_charge_" + c.id)), cancelled: !!c.cancelled } : null;
  }
  if (record.kind === "income") {
    const r = by(s.income);
    return r ? { name: `${t("payment")} ${r.horseName || ""}`.trim(), amount: Number(r.amount || 0), day: businessDay(r.collectedAt), holder: String(r.ownerName || ""), cancelled: r.status === "void" || r.status === "replaced" } : null;
  }
  if (record.kind === "booking") {
    const b = by(s.bookings);
    return b ? { name: `${b.serviceName} · ${BOOKING_STATUS[b.status as keyof typeof BOOKING_STATUS] || b.status}`, amount: Number((b.fee > 0 && !b.feeWaiver ? b.fee : b.price) || 0), day: String(b.date), holder: String((b.who === "owner" ? b.ownerName : b.visitorName) || ""), cancelled: ["cancelled", "rejected"].includes(b.status) } : null;
  }
  if (record.kind === "expensePayment") {
    const p = by(s.expensePayments);
    return p ? { name: savedName(p.expenseName), amount: Number(p.amount || 0), day: businessDay(p.paidAt), cancelled: p.status === "void" } : null;
  }
  if (record.kind === "visitorPayment") {
    const a = by(s.visitorAccounts, record.accountId), p = by(a?.payments);
    return a && p ? { name: t("payment"), amount: Number(p.amount || 0), day: String(p.paidAt), holder: String(a.displayName || ""), cancelled: !!p.void } : null;
  }
  if (record.kind === "stock") {
    const x = by(s.inventoryTransactions);
    if (!x) return null;
    const latest = by(s.inventoryTransactions, x.latestCorrectionId) || x, quantity = Number(latest.correctedQuantity ?? x.amount ?? 0), total = latest.correctedTotal ?? x.total;
    return { name: [x.mealName, quantity ? `${displayQuantity(quantity)} ${x.unit ? unitInText(x.unit) : ""}`.trim() : ""].filter(Boolean).join(" · "), ...(total === undefined ? {} : { amount: Number(total) }), day: businessDay(x.paidAt || x.createdAt) };
  }
  if (record.kind === "horse") { const h = by(s.horses); return h ? { name: String(h.name), holder: String(h.ownerName || ""), ...(Number(h.boardingFee) > 0 ? { amount: Number(h.boardingFee) } : {}) } : null; }
  const r = by(s.registrationRequests), offered = r?.offeredPrice ?? r?.boardingFee ?? r?.requestedPrice;
  return r ? { name: [r.serviceName, r.horseName].filter(Boolean).join(" · "), holder: String(r.ownerName || ""), ...(offered === undefined ? {} : { amount: Number(offered) }) } : null;
}
/** سطر السجل: «حدوة (مرتان) · 171.50 ر.س · على فهد · 10/12/2026». */
export const savedLineText = (x: SavedLine) => [x.name, x.amount === undefined ? "" : `${money(x.amount)} ${t("currency")}`, x.holder ? t("savedFor", { name: x.holder }) : "", x.day ? displayDate(x.day) : "", x.cancelled ? t("savedCancelled") : ""].filter(Boolean).join(" · ");
export const savedTitle = (saved: SavedCommand) => t(saved.match === "different" ? "savedDifferent" : saved.match === "unknown" ? "savedUnknown" : "savedBefore");
/** السجل المحفوظ، وزر يفتحه للتعديل لمن يقدر عليه (`edit`)، وإلا من يصحّحه (`limit`). */
export function SavedRecord({ saved, state, edit, limit, onClose }: { saved: SavedCommand; state: State; edit?: { label: string; onClick: () => void }; limit?: string; onClose?: () => void }) {
  const line = savedLine(state, saved.record);
  return <div className="notice saved-record" role={saved.match === "different" ? "alert" : "status"}>
    <p>{savedTitle(saved)}</p>
    {line ? <p><b><bdi dir="auto">{savedLineText(line)}</bdi></b></p> : <p className="muted small">{t("savedWaiting")}</p>}
    {line && !edit && limit && <p className="muted small staff-limit">{limit}</p>}
    {((line && edit) || onClose) && <div className="actions">
      {line && edit && <button type="button" className="button outline" onClick={edit.onClick}>{edit.label}</button>}
      {onClose && <button type="button" className="button outline" onClick={onClose}>{t("close")}</button>}
    </div>}
  </div>;
}

/** إسطبلي (T-157): سجل مطابق حُفظ خلال ساعة: من جهاز آخر، أو قبل تحديث الصفحة، أو من نموذج أُغلق. يُسأل عنه ولا يُمنع: زيارتان في يوم واحد قد تكونان صحيحتين. */
export const SIMILAR_MINUTES = 60;
type Draft = { kind: "expense"; name: unknown; cost: unknown; day: string; frequency?: string; horseIds: readonly string[] } | { kind: "charge"; horseId: string; serviceId: string; day: string } | { kind: "income"; horseId: string; amount: unknown; day: string; ownerId?: string };
/** `own`: معرّف النموذج نفسه: سجله هو ليس «سجلًا آخر»، وإعادته يعرفها الخادم. */
export function similarRecord(s: State, draft: Draft, own: string, now = Date.now()): SavedReceipt["record"] | undefined {
  const recent = (x: Row) => { const at = now - Date.parse(String(x.createdAt || "")); return x.id !== own && at < SIMILAR_MINUTES * 60000 && at > -5 * 60000; };
  const cents = (x: unknown) => Math.round(Number(x || 0) * 100), text = (x: unknown) => String(x ?? "").trim();
  if (draft.kind === "expense") {
    const set = (ids: readonly string[] | undefined) => [...(ids || [])].sort().join(), horses = set(draft.horseIds), frequency = draft.frequency || "once";
    const found = s.expenses.find((e) => recent(e) && e.frequency === frequency && (frequency !== "once" || happenedOn(e) === draft.day) && set(e.horseIds) === horses &&
      (horses ? cents(e.cost) === cents(draft.cost) || text(e.name) === text(draft.name) : cents(e.cost) === cents(draft.cost) && text(e.name) === text(draft.name)));
    return found && { kind: "expense", id: found.id };
  }
  if (draft.kind === "charge") {
    const found = ((s.horses.find((h) => h.id === draft.horseId)?.serviceCharges || []) as Row[]).find((c) => recent(c) && !c.cancelled && c.source === "record" && c.serviceId === draft.serviceId && String(c.originalDate || c.date) === draft.day);
    return found && { kind: "charge", id: found.id, horseId: draft.horseId };
  }
  const found = s.income.find((r) => recent(r) && r.horseId === draft.horseId && r.status !== "void" && r.status !== "replaced" && cents(r.amount) === cents(draft.amount) && businessDay(r.collectedAt) === draft.day && (!draft.ownerId || String(r.ownerId ?? "") === draft.ownerId));
  return found && { kind: "income", id: found.id };
}
/** سؤال قبل الحفظ، أو "" بلا سجل مطابق. */
export function similarAsk(s: State, draft: Draft, own: string): string {
  const line = savedLine(s, similarRecord(s, draft, own));
  return line ? t("similarRecordAsk", { record: savedLineText(line) }) : "";
}
