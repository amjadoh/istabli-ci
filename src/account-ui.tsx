import { Download } from "lucide-react";
import { HorsePhoto, horsePicture } from "./finance-ui";
import { Amount, Currency, Label, Stitch, bigSize } from "./look-sarj";
import { errorText } from "./error-text";
import { LeaveAsk } from "./leave-ask";
import { language, t } from "./i18n";
import { DateInput } from "./date-input";
import { DecimalInput } from "./decimal-input";
import { FINANCE } from "./i18n/finance";
import {chargedAfterMonth, horseStatement, balanceAfterPayment } from "./owner-statement";
import { TERMS } from "./terms";
import { advanceOverLimit, dueInMonthLabel, overduePreset, paymentBlockReason, previewShowsCredit, servicePauseText, statementTotalsLabels } from "./account-labels";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { State, Row } from "../functions/src/domain";
import {
  horseAccount, incurredExpense, ownerViews,
  planPayment,
  accountRevision, correctionAdvanceLimit, receiptAdvanceNow,
  isReceipt, preserveAccountCharges,
} from "../functions/src/accounts";
import { previousOwnerPaymentLimit } from "../functions/src/owner-transfer";
import { ownershipChangedText, seenOwnership, useFormRequest, usePinned } from "./ownership-pin";
import { savedFromError, SavedRecord, similarAsk, type SavedCommand } from "./saved-record";
import { businessDay } from "../functions/src/dates";
import { isPrivateHorse } from "../functions/src/services";
import { openingItemName, originalDateText, receiptItem, savedName } from "./item-names";
import { displayAmount, displayUpcoming, displayDate, displayMonthName, isolateNumber } from "./format";
const money = displayAmount;
const monthName = displayMonthName;
/** Monthly service items carry their month (for example "المسبح 2026-11"); show the month by name. */
// إسطبلي (الجولة ٢٧): «رصيد سابق» باسمه بلغة الواجهة.
const itemName = (x: any) => x.kind === "opening" ? openingItemName(x) : savedName(x.name).replace(/ (\d{4}-\d{2})$/, (_, m: string) => ` · ${monthName(m)}`);
const methods: Record<string, string> = {
  bank: t("bankTransfer"),
  cash: t("cash"),
  card: t("card"),
  other: t("other"),
};
// إسطبلي (الجولة ٣٢، B-10): اسم الخيل أول السطر المطوي في قائمة «الدفعات المستلمة» وحدها (showHorse)؛ داخل كشف خيل واحد يكون تكرارًا.
// إسطبلي (الجولة ٣٢، A-01 وA-15): `open` يفتح السند (السند الجديد بعد الحفظ، والسند الذي يُلغى ونموذج إلغائه داخله).
// إسطبلي (العطل 24، D-131): السند باسم الدافع (`ownerName` المحفوظ فيه): سطر داخله دائمًا، وفي السطر المطوي في قائمة الدفعات (showHorse) وحين يكون
// الدافع غير مالك الخيل الحالي (`otherPayer`)، فلا تُحسب دفعة المالك السابق للجديد.
export function ReceiptDetails({ receipt: r, onCorrect, onVoid, children, showHorse = false, otherPayer = false, open = false, expenses }: {
  receipt: Row; children?: React.ReactNode; onCorrect?: () => void; onVoid?: () => void; showHorse?: boolean; otherPayer?: boolean; open?: boolean; expenses?: Row[];
}) {
  return (
    <details className="account-receipt" data-receipt={r.id} open={open || undefined}>
      <summary>
        {showHorse && <><bdi dir="auto">{r.horseName}</bdi> · </>}
        {(showHorse || otherPayer) && r.ownerName && <><bdi dir="auto">{r.ownerName}</bdi> · </>}
        {money(r.amount)} {t("sar")} {displayDate(r.collectedAt)} · {r.status === "void" ? t("cancelled") : r.status === "replaced" ? t("corrected") : r.cashAdjustment ? t("correctionAdjustment") : r.correctsReceiptId ? t("correctedCopy") : t("recorded")}
      </summary>
      <p className="small muted">
        <bdi dir="auto">{r.horseName}</bdi> {t("receipt")} {isolateNumber(String(r.id))} · {methods[r.method] || t("paymentMethodUnavailable")}
      </p>
      {r.ownerName && <p className="small receipt-payer">{t("paymentByOwner", { owner: String(r.ownerName) })}</p>}
      {children}
      {r.accountVersion ? (
        (r.allocations || []).map((x: any) => receiptItem(x, expenses)).map((x: any) => (
          <p className="small" key={x.id}>
            {x.kind === "boarding" ? monthName(x.dueDate.slice(0, 7)) : itemName(x)}:{" "}
            {money(x.amount)} {t("currency")}
          </p>
        ))
      ) : (
        <p className="small">
          {t("dueDate")} {displayDate(r.dueDate)} {t("boarding")} {money(r.boardingFee ?? r.amount)} {t("currency")}
        </p>
      )}
      {r.advanceAmount > 0 && (
        <p>{FINANCE.credit} {t("recordedAt")} {money(r.advanceAmount)} {t("currency")}</p>
      )}
      {!r.accountVersion &&
        r.expenseShares?.map((x: any) => receiptItem(x, expenses)).map((x: any) => (
          <p key={x.expenseId}>
            <bdi dir="auto">{savedName(x.name)}</bdi>: {money(x.amount)} {t("currency")}
          </p>
        ))}
      {r.notes && <p><bdi dir="auto">{r.notes}</bdi></p>}
      {r.correctsReceiptId && <p className="small">{t("replacesReceipt")} {isolateNumber(r.correctsReceiptId)}</p>}
      {r.replacedBy && <p className="small">{t("correctedReceipt")} {isolateNumber(r.replacedBy)}</p>}
      {r.changeReason && <p className="small">{t("reasonForChange")} {r.changeReason}</p>}
      {r.changedAt && <p className="small">{t("by")} {r.changedByName || t("stableOwner")} · {displayDate(r.changedAt)}</p>}
      {(r.reversalAt || r.cashRecognitionAt) && <p className="notice small">{t("paymentAdjustmentIn")} {displayDate(r.reversalAt || r.cashRecognitionAt)}{t("theClosedMonthSReportRetainsIts")}</p>}
      {isReceipt(r) && (onCorrect || onVoid) && <div className="account-types">
        {onCorrect && <button className="button outline" type="button" onClick={onCorrect}>{t("correctPayment2")}</button>}
        {onVoid && <button className="button outline" type="button" onClick={onVoid}>{t("cancelPayment2")}</button>}
      </div>}
    </details>
  );
}
type Member = { role?: string; dataReady?: boolean } | null | undefined;
/** إسطبلي (الجولة ٣٢، A-01، الصف 103): «تسجيل دفعة» لمن يسجل الدفعات اليوم: مالك الإسطبل ونائبه والموظف. مالك الخيل ووكيله لا يسجلان أبدًا. */
export const canRecordPayment = (member: Member) =>
  !!member && (member.role === "admin" || member.role === "employee") && member.dataReady !== false;
/** إسطبلي (الجولة ٣٢، A-17): الخيل التي يتنقل بينها منتقي الكشف: خيل مالك الخيل المفتوح وحده (لا خيل «ملك الإسطبل»)، لكل من يفتح الكشف. */
export const statementHorses = (state: Pick<State, "horses" | "ownerPeriods">, horse: Row, owner?: string) =>
  // كشف مالك سابق: خيله الحالية وما انتقل منه.
  owner ? state.horses.filter((h) => !isPrivateHorse(h) && ownerViews(state, h).some((x) => x.id === owner)) : horse.ownerId ? state.horses.filter((h) => h.ownerId === horse.ownerId && !isPrivateHorse(h)) : [];
/** إسطبلي (الجولة ٣٢، B-21): مالك الكشف الذي يُصدَّر: مالك الخيل لنفسه، ومالك الإسطبل ونائبه لمالك الخيل المفتوح. إسطبلي (D-128، P-038): والموظف كذلك، من بياناته هو (employeeLedger، بلا رواتب). */
export function statementExportOwner(member: { role?: string; ownerRecordId?: string; uid?: string } | null | undefined, horse: Row, viewed?: string): string | undefined {
  if (!member) return undefined;
  if (member.role === "owner" || member.role === "viewer") return member.ownerRecordId || member.uid;
  // `viewed`: مالك سابق فُتح كشفه من صفه. كان يُصدَّر كشف مالك الخيل الحالي باسمه ومبالغه.
  if (member.role === "admin" || member.role === "employee") return viewed || horse.ownerId || undefined;
  return undefined;
}
/** إسطبلي (الجولة ٣٢، A-01): السند المفتوح أعلى السجل، وبقية السندات بترتيبها. */
export function receiptsWithOpenFirst<T extends { id: string }>(rows: T[], openId?: string | null): T[] {
  const index = openId ? rows.findIndex((r) => r.id === openId) : -1;
  return index > 0 ? [rows[index], ...rows.slice(0, index), ...rows.slice(index + 1)] : rows;
}
export { LEAVE_ASK_STYLE, revealLeaveAsk, LeaveAsk } from "./leave-ask";
/** إسطبلي (الجولة ٣٢، A-01 وA-02، الصفان 101 و154): آخر ما في بطاقة الخيل المفتوحة: «تسجيل دفعة» لمن يسجل، و«كشف الحساب والدفعات» آخرًا. */
export function HorseCardAccountActions({ canPay, onPay, onStatement }: { canPay: boolean; onPay: () => void; onStatement: () => void }) {
  return (
    <div className="actions horse-card-account">
      {canPay && <button type="button" className="button" onClick={onPay}>{t("recordPayment3")}</button>}
      <button type="button" className="button outline" onClick={onStatement}>{FINANCE.ownerStatement}</button>
    </div>
  );
}
type PayFields = { selectedType: string; paidAt: string; amount: string; periods: string[]; method: string; notes: string; reason: string };
const payKey = (v: PayFields) => JSON.stringify(v);
export function HorseAccount({
  state,
  horse,
  canPay,
  onPay,
  canModify = false,
  top,
  onChange, onExport,
  initialView = "statement",
  openReceiptId = null,
  initialSaved,
  owner,
  exportScope = "mine",
  stableExport = false,
  onDirtyChange,
}: {
  state: State;
  horse: Row;
  canPay: boolean;
  /** يعيد `SavedCommand` إن كانت الدفعة محفوظة من قبل، فيُعرض السند المكتوب لا «تم» (T-157). */
  onPay: (data: Record<string, any>, requestId: string) => Promise<SavedCommand | void>;
  /** اختيار الخيل، في رأس الكشف فوق اسمه والتبويبين. */
  top?: ReactNode;
  canModify?: boolean;
  onExport?: (format: "Excel" | "PDF", all: boolean, internal?: boolean) => void;
  /** إسطبلي (D-027 وD-131): لفريق الإسطبل وحده: ملف مستقل بتكلفة التغذية والمستلزمات. */
  stableExport?: boolean;
  onChange?: (action: "income.correct" | "income.void", receiptId: string, data: Record<string, any>, requestId: string) => Promise<SavedCommand | void>;
  /** إسطبلي (T-157): ما قاله الخادم عن الدفعة الأخيرة، إن أُعيد رسم النافذة قبل عرضه. */
  initialSaved?: SavedCommand;
  /** إسطبلي (الجولة ٣٢، A-01): زر «تسجيل دفعة» في بطاقة الخيل يفتح الكشف على نموذج الدفعة. */
  initialView?: "statement" | "pay";
  /** إسطبلي (الجولة ٣٢، A-01): السند المفتوح أعلى السجل. */
  openReceiptId?: string | null;
  /** إسطبلي (مراجعة الجولة السادسة): مالك سابق للخيل فُتح كشفه من صفه في المستحقات: الكشف والسندات والتصدير له وحده. */
  owner?: string;
  /** إسطبلي (الجولة ٣٢، B-21): «تصدير جميع خيلي» لمالك الخيل، و«تصدير كل خيل المالك» للإدارة. */
  exportScope?: "mine" | "owner";
  /** إسطبلي (الجولة ٣٢، B-27): في نموذج الدفعة مدخلات لم تُحفظ. */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const today = businessDay(new Date().toISOString());
  // إسطبلي (الجولة الخامسة، البند 14، D-021): مالك سابق بقي عليه مبلغ من الخيل («يبقى على المالك القديم»): نموذج الدفعة يسأل «من الدافع؟»،
  // وكل ما في النموذج (المتأخر، والتوزيع، والمعاينة) من كشف الدافع. خيل بلا دين قديم: لا سؤال ولا تغيير. المالك الجديد لا يقرأ فترات غيره، فلا يراه.
  const previousDebts = canPay || canModify ? ownerViews(state, horse).filter((x) => x.key !== undefined)
    .map((x) => ({ id: x.id, name: x.name, outstanding: horseAccount(state, horse, today, undefined, x.key).outstanding })).filter((x) => x.outstanding > 0) : [];
  const asksPayer = previousDebts.length > 0, currentOwner = String(horse.ownerId ?? "");
  // إسطبلي (الجولة ٣٢، B-27، الصف 102): لا تحديد تلقائي للأشهر؛ النوع الافتراضي «سداد المتأخر» حين يوجد متأخر، والأشهر فارغة.
  const startType = (payer?: string) => horseAccount(state, horse, today, undefined, payer).items.some((x) => x.remaining > 0 && x.dueDate.slice(0, 7) < today.slice(0, 7)) ? "arrears" : "partial";
  const blank = (type: string): PayFields => ({ selectedType: type, paidAt: today, amount: "", periods: [], method: "bank", notes: "", reason: "" });
  const startsOnPay = initialView === "pay" && canPay;
  const [initialType] = useState(() => startsOnPay ? startType() : "partial");
  const [format, setFormat] = useState<"Excel" | "PDF">("Excel"),
    [view, setView] = useState<"statement" | "pay">(startsOnPay ? "pay" : "statement"),
    [baseline, setBaseline] = useState(() => payKey(blank(initialType))),
    [openReceipt, setOpenReceipt] = useState<string | null>(openReceiptId),
    [leaveAsk, setLeaveAsk] = useState<null | (() => void)>(null),
    [payer, setPayer] = useState(""),
    [selectedType, setType] = useState(initialType),
    [paidAt, setDate] = useState(today),
    [amount, setAmount] = useState(""),
    [periods, setPeriods] = useState<string[]>([]),
    [method, setMethod] = useState("bank"),
    [notes, setNotes] = useState(""),
    // إسطبلي (D-108): التوزيع اليدوي: بنود الكشف اللي يختارها الموظف (null = تلقائي على الأقدم أول).
    [manualItems, setManualItems] = useState<string[] | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [editingId, setEditingId] = useState<string | null>(null),
    [voidId, setVoidId] = useState<string | null>(null),
    [reason, setReason] = useState("");
  const saving = useRef(false);
  const [saved, setSaved] = useState<SavedCommand | undefined>(initialSaved), [asked, setAsked] = useState("");
  // إسطبلي (T-157): معرّف واحد من فتح النموذج إلى إغلاقه: الدفعة، وتصحيح كل سند، وإلغاؤه.
  const requestId = useFormRequest(view === "pay" ? "pay:" + (editingId || "") : voidId ? "void:" + voidId : false);
  /** كانت محفوظة: السند المكتوب مفتوح في الكشف، بمبلغه. */
  const showSaved = (x: SavedCommand) => { setSaved(x); setOpenReceipt(x.record?.id || null); setView("statement"); setEditingId(null); setVoidId(null); setReason(""); setAmount(""); setPeriods([]); setNotes(""); setManualItems(null); setPayer(""); setError(""); setAsked(""); setBaseline(payKey(blank("partial"))); };
  const editing = state.income.find(r => r.id === editingId);
  // صاحب الكشف في النموذج: من اختير دافعًا، وفي التصحيح صاحب الدفعة الأصلية (كالخادم). undefined = المالك الحالي.
  const payerId = editing ? String(editing.ownerId ?? currentOwner) : payer;
  const viewed = owner && owner !== currentOwner ? ownerViews(state, horse).find((x) => x.key === owner) : undefined;
  const payerKey = view === "statement" ? viewed?.key : payerId && payerId !== currentOwner ? payerId : undefined;
  const payerName = payerKey ? ownerViews(state, horse).find((x) => x.key === payerKey)?.name || String(editing?.ownerName || "") : String(horse.ownerName || "");
  const payerMissing = asksPayer && !editing && !payer;
  const paymentState = structuredClone(state);
  const paymentHorse = paymentState.horses.find(h => h.id === horse.id)!;
  if (editing) {
    preserveAccountCharges(paymentState, paymentHorse, today);
    paymentState.income.find(r => r.id === editing.id)!.status = "replaced";
  }
  const account = horseAccount(paymentState, paymentHorse, today, undefined, payerKey),
    month = paidAt.slice(0, 7),
    validDate = /^\d{4}-\d{2}-\d{2}$/.test(paidAt);
  const schedule = view === "statement" ? horseStatement(state,horse,today,account,viewed?.key) : undefined;
  const chargedLater=chargedAfterMonth(account.items,today);
  // Older unpaid months must be settled first: monthly is locked and arrears takes over.
  const ownerCharges=account.items.filter(i=>i.kind==="expense" && (i.dueDate<=today || incurredExpense(i,today)));
  const overdue = (before: string) => account.items.filter((x) => x.remaining > 0 && x.dueDate.slice(0, 7) < before);
  const monthlyLocked = !editing && overdue(month).length > 0;
  const paymentType = monthlyLocked && selectedType === "monthly" ? "arrears" : selectedType;
  const data = { paymentType, paidAt, amount, periods, method, notes };
  // A correction may move a payment to any month of the statement, not only up to its date.
  const periodLimit = editing ? today.slice(0, 7) : month;
  const validPeriods = periods.filter(
    (m) =>
      m <= periodLimit &&
      account.items.some((x) => x.dueDate.slice(0, 7) === m && (editing || x.remaining > 0)),
  );
  const manualOn = paymentType === "partial" && !editing && manualItems !== null;
  // بنود يقدر يختارها: عليها متبقٍ وحل موعدها لين شهر تاريخ الاستلام أو قبله.
  // إسطبلي (G-06): ومصروف وقع فعلًا يُسدَّد في أي وقت، ولو كان موعد دفع شهره لم يحل بعد.
  // إسطبلي (العطل 47، D-108): فاتورة «على المالك» تُختار ولو كانت البند الوحيد، فتبقى الدفعة عليها.
  const manualChoices = account.items.filter((x) => x.remaining > 0 && (x.dueDate.slice(0, 7) <= month || (validDate && incurredExpense(x, paidAt))));
  const chosenItems = manualOn ? manualItems!.filter((id) => manualChoices.some((x) => x.id === id)) : [];
  const selectedData = { ...data, periods: validPeriods, ...(manualOn && chosenItems.length ? { itemIds: chosenItems } : {}), ...(payerKey && !editing ? { payerId: payerKey } : {}) };
  const initialPlan = planPayment(paymentState, paymentHorse, selectedData, today, payerKey, editing);
  const chargedAmount =
    paymentType === "monthly" && !editing ? initialPlan.selectedBalance : Number(amount);
  const plan = planPayment(
    paymentState,
    paymentHorse,
    { ...selectedData, amount: chargedAmount },
    today,
    payerKey,
    editing,
  );
  // إسطبلي (العطل 9): «المتبقي حتى نهاية الشهر» بعد الدفعة بالرقم الذي ستعرضه البطاقة والكشف بعد حفظها.
  const remainingAfter = view === "pay" && validDate && Number.isFinite(chargedAmount) && chargedAmount > 0
    ? balanceAfterPayment(paymentState, paymentHorse, { amount: chargedAmount, allocations: plan.allocations, paidAt }, today, payerKey) : plan.remaining;
  const arrears = [
    ...new Set(
      account.items
        .filter((x) => (editing || x.remaining > 0) && x.dueDate.slice(0, 7) <= periodLimit)
        .map((x) => x.dueDate.slice(0, 7)),
    ),
  ].sort();
  const balance = (m: string) =>
    Math.round(
      account.items
        .filter((x) => x.dueDate.slice(0, 7) === m)
        .reduce((n, x) => n + x.remaining, 0) * 100,
    ) / 100;
  const advanceLimit = editing ? correctionAdvanceLimit(editing, receiptAdvanceNow(horseAccount(state, horse, today, undefined, payerKey), account)) : Infinity;
  // إسطبلي (D-131): المالك السابق لا يدفع أكثر مما بقي عليه من الخيل المنتقل (حدّ الخادم نفسه).
  const payerLimit = payerKey ? previousOwnerPaymentLimit(account.outstanding, editing) : Infinity;
  const blocked =
    payerMissing ||
    !validDate ||
    !Number.isFinite(chargedAmount) ||
    chargedAmount <= 0 ||
    paidAt > today ||
    (!!editing && !reason.trim()) ||
    (paymentType === "arrears" &&
      (!validPeriods.length || (!editing && chargedAmount > plan.selectedBalance))) ||
    (manualOn && (!chosenItems.length || chargedAmount > plan.selectedBalance)) ||
    chargedAmount > payerLimit ||
    // إسطبلي (الجولة ٢٩، مراجعة ن-1): حدّ الخادم نفسه للدفعة المقدّمة في التصحيح.
    advanceOverLimit(!!editing, plan.advance, advanceLimit);
  // إسطبلي (الجولة ٢٦، D27): الزر المعطّل يقول السبب وما العمل.
  const blockReason = blocked ? paymentBlockReason({ payerMissing, validDate, paidAt, today, amount: chargedAmount, editing: !!editing, reason,
    paymentType, selectedMonths: validPeriods.length, selectedBalance: plan.selectedBalance, advance: plan.advance, advanceLimit, payerLimit,
    incurredDue: validDate && account.items.some((x) => x.remaining > 0 && incurredExpense(x, paidAt)) }) : "";
  const totalsLabels = statementTotalsLabels(today, !stableExport);
  // إسطبلي (الجولة ٣٢، B-27، الصف 102): «تأكيد قبل ترك مدخلات» الدفعة: مدخلات نموذج الدفعة تغيّرت عمّا فُتح عليه.
  const dirty = view === "pay" && payKey({ selectedType, paidAt, amount, periods, method, notes, reason }) !== baseline;
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty]);
  useEffect(() => {
    if (!openReceipt || typeof document === "undefined") return;
    document.querySelector(`[data-receipt="${CSS.escape(openReceipt)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [openReceipt, view]);
  const guard = (leave: () => void) => dirty ? setLeaveAsk(() => leave) : leave();
  // تغيير الدافع يبدأ النموذج من كشفه: لا يبقى مبلغ ولا أشهر ولا بنود من كشف غيره.
  const choosePayer = (id: string) => {
    const type = startType(id === currentOwner ? undefined : id);
    setPayer(id); setType(type); setBaseline(payKey(blank(type))); setAmount(""); setPeriods([]); setManualItems(null); setError("");
  };
  const openPay = () => {
    // من كشف مالك سابق بقي عليه مبلغ: هو الدافع. ومن سدّد كل ما عليه: السؤال كما هو.
    const from = viewed && previousDebts.some((x) => x.id === viewed.id) ? viewed.id : "";
    setPayer(from);
    const type = startType(from || undefined);
    setView("pay"); setEditingId(null); setVoidId(null); setReason(""); setAmount(""); setDate(today); setType(type); setMethod("bank"); setPeriods([]); setNotes(""); setManualItems(null); setError("");
    setBaseline(payKey(blank(type))); setAsked("");
  };
  function startCorrection(r: Row) {
    setEditingId(r.id); setVoidId(null); setView("pay"); setError(""); setReason("");
    // Legacy receipts paid one known month: open them on that month instead of a free partial payment.
    setType(r.accountVersion ? r.paymentType || "partial" : "arrears"); setDate(businessDay(r.collectedAt));
    setAmount(String(r.amount)); setMethod(r.method || "bank"); setNotes(r.notes || "");
    const chosen = [...new Set<string>(r.accountVersion
      ? (r.allocations || []).map((x: Row) => x.dueDate.slice(0, 7))
      : r.dueDate ? [businessDay(r.dueDate).slice(0, 7)] : [])];
    setPeriods(chosen);
    setPayer("");
    setBaseline(payKey({ selectedType: r.accountVersion ? r.paymentType || "partial" : "arrears", paidAt: businessDay(r.collectedAt), amount: String(r.amount),
      periods: chosen, method: r.method || "bank", notes: r.notes || "", reason: "" }));
  }
  // إسطبلي (T-153): الدفعة وتصحيحها وإلغاؤها على المالك الذي عُرض وقت فتح النموذج.
  const { value: ownership, moved } = usePinned(seenOwnership(state, [horse.id]), view === "pay" || !!voidId, () => { setView("statement"); setEditingId(null); setVoidId(null); setReason(""); setAmount(""); setPayer(""); setAsked(""); });
  async function cancelReceipt(e: React.FormEvent) {
    e.preventDefault();
    if (saving.current || !voidId || !onChange || !reason.trim()) return;
    saving.current = true; setBusy(true); setError("");
    try {
      const before = await onChange("income.void", voidId, { reason, expectedRevision: accountRevision(state, horse), ownership }, requestId);
      if (before) showSaved(before); else { setVoidId(null); setReason(""); setSaved(undefined); }
    } catch(e) { const before = savedFromError("income.void", e); if (before) showSaved(before); else setError(errorText(e) || t("unableToCancelPayment")); }
    finally { saving.current = false; setBusy(false); }
  }
  const selectMonths = (m: string, checked: boolean) => {
    const selected = checked
      ? [...new Set([...validPeriods, m])]
      : validPeriods.filter((x) => x !== m);
    setPeriods(selected);
    setAmount(
      String(
        Math.round(selected.reduce((n, x) => n + balance(x), 0) * 100) / 100,
      ),
    );
  };
  // إسطبلي (الجولة ٣٢، B-27، الصف 102): «تحديد كل الأشهر» زر صريح؛ يحدد كل شهر في القائمة ويضع مجموعها.
  const selectAllMonths = () => {
    const all = arrears.filter((m) => editing || balance(m) > 0);
    setPeriods(all);
    setAmount(String(Math.round(all.reduce((n, x) => n + balance(x), 0) * 100) / 100));
  };
  const question = view !== "pay" || editing || blocked ? "" : similarAsk(state, { kind: "income", horseId: horse.id, amount: chargedAmount, day: paidAt, ownerId: payerKey || currentOwner }, requestId), asking = !!question && question === asked;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving.current || blocked) return;
    // إسطبلي (T-157): دفعة مطابقة سُجّلت قبل قليل (من جهاز آخر مثلًا): يُسأل عنها، ولا تُمنع.
    if (question && !asking) { setAsked(question); return; }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const commandData = {
          ...selectedData,
          amount: chargedAmount,
          expectedRevision: accountRevision(state, horse),
          ownership,
          ...(editing ? { reason } : {}),
        };
      const before = editing && canModify && onChange ? await onChange("income.correct", editing.id, commandData, requestId) : await onPay(commandData, requestId);
      if (before) { showSaved(before); return; }
      setSaved(undefined); setAsked("");
      // إسطبلي (الجولة ٣٢، A-01، الصف 101): بعد الحفظ السند نفسه (معرّفه معرّف الطلب) مفتوحًا أعلى السجل.
      setOpenReceipt(requestId);
      setView("statement");
      setEditingId(null); setReason("");
      setAmount("");
      setPeriods([]);
      setNotes("");
      setManualItems(null);
      setPayer("");
      setBaseline(payKey(blank("partial")));
    } catch (e) {
      const before = savedFromError(editing ? "income.correct" : "income.pay", e);
      if (before) showSaved(before); else setError(errorText(e) || t("unableToRecordPayment"));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  if (
    horse.status === "private" ||
    (horse.status === "archived" && horse.previousStatus === "private")
  )
    return (
      <div className="notice">
        {t("privatelyOwnedStableHorseTrackItsCost")}
      </div>
    );
  return (
    <div className="horse-account" data-view={view}>
      {moved && <p className="notice error" role="alert">{ownershipChangedText()}</p>}
      {saved && view === "statement" && <SavedRecord saved={saved} state={state} limit={stableExport && !canModify ? t("savedCorrectedByManager") : undefined} onClose={() => setSaved(undefined)}
        edit={((r) => canModify && onChange && !busy && r && isReceipt(r) ? { label: t("editSavedRecord"), onClick: () => { setSaved(undefined); startCorrection(r); } } : undefined)(state.income.find((r) => r.id === saved.record?.id))} />}
      {/* إسطبلي (D-144): رأس الكشف بصورة الخيل المفتوح، ومعه اختيار الخيل والتبويبان. الصورة زخرفة، وخيل بلا صورة: القهوة وحدها. */}
      <div className="sj-account-top">
      {horsePicture(horse) && <div className="sj-account-art" aria-hidden="true"><HorsePhoto horse={horse} /></div>}
      {top}
      <p className="eyebrow">
        <bdi dir="auto">{horse.name}</bdi> · <bdi dir="auto">{viewed ? viewed.name : horse.ownerName}</bdi>{viewed && <> · {t("previousOwner")}</>}
      </p>
      {/* إسطبلي (A-33): تبويبان لمن يسجّل الدفعات وحده. مالك الخيل ووكيله يفتحان الكشف نفسه، فكان لهما زر واحد باسم النافذة لا يفعل شيئًا. */}
      {canPay && <div className="tabs">
        <button
          className={view === "statement" ? "selected" : ""}
          disabled={busy}
          onClick={() => guard(() => { setView("statement"); setEditingId(null); setError(""); })}
        >
          {/* إسطبلي (الجولة ٣٢، A-08، الصف 157): اسم واحد للكشف في الأزرار والعنوان. */}
          {FINANCE.ownerStatement}
        </button>
        <button
          className={view === "pay" ? "selected" : ""}
          disabled={busy || !!editing}
          onClick={() => guard(openPay)}
        >
          {t(editing ? "correctPayment2" : "recordPayment")}
        </button>
      </div>}
      </div>
      {leaveAsk && <LeaveAsk onDiscard={() => { const leave = leaveAsk; setLeaveAsk(null); leave(); }} onKeep={() => setLeaveAsk(null)} />}
      {view === "statement" && schedule ? (
        <>
          <div className="account-balance sj-patch"><Stitch />
            <span>{FINANCE.horseBalance}</span>
            <div className={"big-number " + bigSize(money(schedule.due))}>
              {/* إسطبلي (الجولة ٢٧، ح-13 وD29): «المتبقي» = المتأخر + المستحق اليوم؛ القادم تحته ولا يدخل فيه (القاموس). */}
              <Amount value={schedule.due} currency={false} /> <small className="sj-cur">{t("currency")}</small>
            </div>
            {account.credit > 0 && <p>{FINANCE.credit} {money(account.credit)} {t("currency")}</p>}
            <dl className="ledger">
              {schedule.late > 0 && <><dt>{FINANCE.late}</dt><dd>{money(schedule.late)} {t("currency")}</dd></>}
              {schedule.dueToday > 0 && <><dt>{FINANCE.today}</dt><dd>{money(schedule.dueToday)} {t("currency")}</dd></>}
              {/* إسطبلي (G-06، قرار أمجد ٢١ ديسمبر): مصروف وقع فعلًا ولم يحل موعد دفع شهره: «مستحق {الشهر}» بلا تاريخ استحقاق، لا «القادم». */}
              {schedule.incurred > 0 && <><dt>{dueInMonthLabel(today.slice(0, 7))}</dt><dd>{money(schedule.incurred)} {t("currency")}</dd></>}
              {schedule.upcoming.length > 0 && <><dt>{FINANCE.next}</dt><dd>{displayUpcoming(schedule.upcoming)}</dd></>}
              {/* إسطبلي (العطل 9 وT-121): الرقم الكبير «حتى اليوم»، وهذا رقم الرئيسية وبطاقة الخيل «حتى نهاية الشهر»، حين يختلفان. */}
              {schedule.monthCard.total !== schedule.due && <><dt>{t("balanceThroughMonthLine", { month: monthName(today.slice(0, 7)) })}</dt>
                <dd data-figure="month-balance">{money(schedule.monthCard.total)} {t("currency")}</dd></>}
            </dl>
            {/* إسطبلي (الجولة ٢٧، إصلاح البند ٧): الرقم الكبير حتى اليوم، فمداه تحته «حتى <اليوم>». مدى البنود والدفعات في المجموعين أدناه. */}
            <small>{t("throughDate", { date: displayDate(today) })}</small>
          </div>
          <div className="account-totals">
            <span>
              {totalsLabels.charged} <b>{money(account.charged)}</b>
              {/* خدمات الشهر التي تُستحق أول الشهر القادم داخل المجموع وخارج «المتبقي حتى نهاية الشهر» فوقه: يُذكر الفرق. */}
              {chargedLater > 0 && <small>{t("recordedDuesLater", { amount: money(chargedLater), month: monthName(today.slice(0, 7)) })}</small>}
            </span>
            <span>
              {totalsLabels.paid} <b>{money(account.paid)}</b>
            </span>
          </div>
          {onExport && <div className="actions">
            <div className="sj-format" role="group" aria-label={t("exportFormat")}><span aria-hidden="true">{t("exportFormat")}</span> <span className="svc-seg">{(["Excel", "PDF"] as const).map(kind => <button type="button" key={kind} aria-pressed={format === kind} onClick={() => setFormat(kind)}>{kind}</button>)}</span></div>
            <button type="button" className="button outline" onClick={() => onExport(format,false)}>{t("exportThisHorse")}<Download size={18} aria-hidden="true" /></button>
            <button type="button" className="button outline" onClick={() => onExport(format,true)}>{exportScope === "owner" ? t("exportAllOwnerHorses") : t("exportAllMyHorses")}<Download size={18} aria-hidden="true" /></button>
            {stableExport && !viewed && <button type="button" className="text-link export-stable-only" onClick={() => onExport(format,true,true)}>{t("exportFeedCostStableOnly")}<Download size={18} aria-hidden="true" /></button>}
          </div>}
          {ownerCharges.length>0 && <section><h3>{t("ownerBilledExpenses")}</h3>
            {(["amount","paid","remaining"] as const).map((key,i)=><p key={key}>{[t("due2"),t("paid3"),t("outstanding")][i]} {money(ownerCharges.reduce((n,x)=>n+Math.round(x[key]*100),0)/100)}</p>)}</section>}
          {previousDebts.filter((x) => !viewed || x.id === viewed.id).map((x) => <div className="notice previous-owner-debt" key={x.id}>
            <b>{t("previousOwnersBalance")}</b>
            <p>{t("previousOwnerPaymentLine", { owner: x.name, amount: money(x.outstanding) })}</p>
            {canPay && <button type="button" className="button outline" disabled={busy} onClick={() => { openPay(); choosePayer(x.id); }}>{t("recordPayment3")}</button>}
          </div>)}
          <h3>{t("duesAndOwnerPaymentAllocations")}</h3>
          {account.items.length ? (
            account.items.map((x) => (
              <div className={"account-cycle " + (!x.remaining ? "is-paid" : (x.dueDate < today ? "is-late" : "is-next") + (x.paid ? " is-part" : ""))} key={x.id}>
                <div className="spread">
                  <b>
                    {x.kind === "boarding"
                      ? monthName(x.dueDate.slice(0, 7))
                      : itemName(x)}
                    {/* إسطبلي (الجولة ٣٠، م٧-١): الخدمة الموقوفة أيامًا واختيار رسومها، لمالك الخيل ولمالك الإسطبل. */}
                    {x.pause && <small className="muted account-pause" data-pause-rule={x.pause.rule}> · {servicePauseText(x.pause)}</small>}
                    {/* إسطبلي (D-124): شهر بدء الخدمة يذكر تاريخ البدء الذي احتُسبت منه. */}
                    {x.startDate && !x.served && <small className="muted account-service-start"> · {t("serviceStartsOn", { date: displayDate(x.startDate) })}</small>}
                    {/* إسطبلي (T-123): خدمة أُوقفت في الشهر: أيام تقديمها. */}
                    {x.served && <small className="muted account-service-served"> · {t("serviceServedDays", { periods: x.served.map((p) => t("serviceServedPeriod", { from: displayDate(p.from), to: displayDate(p.to) })).join(language === "ar" ? "، و" : ", then ") })}</small>}
                  </b>
                  <span className={`pill ${x.remaining && x.dueDate < today ? "red" : ""}`}>
                    {!x.remaining
                      ? FINANCE.settled
                      : x.dueDate < today
                        ? x.paid ? FINANCE.late + t("partialPayment3") : FINANCE.late
                        : x.dueDate === today
                          ? x.paid ? FINANCE.today + t("partialPayment3") : FINANCE.today
                          : incurredExpense(x, today)
                            ? x.paid ? dueInMonthLabel(today.slice(0, 7)) + t("partialPayment3") : dueInMonthLabel(today.slice(0, 7))
                          : x.paid ? FINANCE.next + t("partialPayment3") : FINANCE.next}
                  </span>
                </div>
                <p className="small">
                  {incurredExpense(x, today) ? <>{t("expenseDate")} {displayDate(x.incurredAt!)}</> : <>{t("dueDate")} {displayDate(x.dueDate)}</>} {t("amount")} <b>{money(x.amount)} <small className="sj-cur">{t("currency")}</small></b>
                </p>
                {x.originalDate && <p className="muted small original-date">{originalDateText(x)}</p>}
                <p className="sj-three">
                  <span><small>{t("paid3")}</small> <b>{money(x.paid)}</b></span>{" "}
                  <span><small><Label text={t("outstanding3")} /></small> <b className={x.remaining > 0 && x.dueDate < today ? "value-negative" : undefined}>{money(x.remaining)} <small className="sj-cur">{t("currency")}</small></b></span>
                </p>
              </div>
            ))
          ) : (
            <p>{t("noDuesRecorded")}</p>
          )}
          <h3>{t("ownerPaymentHistory")}</h3>
          {(() => {
            const receipts = receiptsWithOpenFirst(viewed ? state.income.filter((r) => r.horseId === horse.id && String(r.ownerId ?? "") === viewed.id && (canModify ? r.status !== "pending" : isReceipt(r)))
              .sort((a, b) => String(b.createdAt || b.collectedAt).localeCompare(String(a.createdAt || a.collectedAt))) : canModify ? state.income.filter(r => r.horseId === horse.id && r.status !== "pending").slice().sort((a,b) => String(b.createdAt || b.collectedAt).localeCompare(String(a.createdAt || a.collectedAt)))
              // إسطبلي (العطل 24): والموظف يرى سند المالك السابق الذي سجّله، باسم دافعه.
              : canPay ? state.income.filter((r) => r.horseId === horse.id && isReceipt(r) && businessDay(r.collectedAt) <= today).sort((a, b) => String(b.collectedAt).localeCompare(String(a.collectedAt))) : account.receipts, openReceipt);
            return receipts.length ? receipts.map((r) => (
              <ReceiptDetails key={r.id} receipt={r} expenses={state.expenses} otherPayer={String(r.ownerId ?? currentOwner) !== currentOwner} open={r.id === openReceipt || r.id === voidId}
                onCorrect={canModify && onChange && !busy ? () => startCorrection(r) : undefined}
                onVoid={canModify && onChange && !busy ? () => { setVoidId(r.id); setReason(""); setError(""); } : undefined}>
                {/* إسطبلي (الجولة ٣٢، A-15): نموذج إلغاء الدفعة داخل السند المستهدف، لا بعد كل السندات. */}
                {voidId === r.id && <form onSubmit={e => void cancelReceipt(e)} aria-label={t("confirmPaymentCancellation")}>
                  <fieldset disabled={busy}>
                    <legend>{t("cancelPayment2")}</legend>
                    <p>{t("amountToRemove")} {money(r.amount || 0)} {t("sarFromPaymentsReceivedOutstandingAndAdvance")}</p>
                    <label className="field"><span>{t("reasonForCancellationRequired")}</span><textarea required aria-required="true" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></label>
                    {error && <p role="alert" className="notice error">{error}</p>}
                    <button className="button gold" disabled={busy || !reason.trim()}>{t("confirmPaymentCancellation")}</button>
                    <button className="button outline" type="button" onClick={() => { setVoidId(null); setError(""); }}>{t("back2")}</button>
                  </fieldset>
                </form>}
              </ReceiptDetails>
            )) : <p>{t("noPaymentsRecordedForThisHorse")}</p>;
          })()}
        </>
      ) : (
        <form onSubmit={(e) => void submit(e)}>
          <fieldset disabled={busy}>
            {editing && <div className="notice"><b>{t("correctPayment")} {money(editing.amount)} {t("currency")}</b><p>{t("theOriginalReceiptStaysOnFileWith")}</p><label className="field"><span>{t("reasonForCorrectionRequired")}</span><textarea required aria-required="true" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></label></div>}
            {editing && payerKey && <p className="notice">{t("paymentByOwner", { owner: payerName })}</p>}
            {asksPayer && !editing && <fieldset className="field field-choice payment-payer">
              <legend>{t("whoIsPaying")} <b>*</b></legend>
              {[{ id: currentOwner, label: t("currentOwnerWithAmount", { owner: String(horse.ownerName || ""), amount: money(horseAccount(state, horse, today).outstanding) }) },
                ...previousDebts.map((x) => ({ id: x.id, label: t("previousOwnerWithAmount", { owner: x.name, amount: money(x.outstanding) }) }))].map((x) => (
                <label className="check-field" key={x.id}>
                  <input type="radio" name="payment-payer" value={x.id} checked={payer === x.id} onChange={() => choosePayer(x.id)} /> {x.label}
                </label>
              ))}
            </fieldset>}
            <legend>{t("paymentType")}</legend>
            <div className="account-types">
              {[
                ["partial", t("partialPayment2")],
                ["monthly", t("monthlyDues")],
                ["arrears", t("overduePayment")],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  disabled={key === "monthly" && monthlyLocked}
                  className={`button ${paymentType === key ? "gold" : "outline"}`}
                  aria-pressed={paymentType === key}
                  onClick={() => {
                    setType(key);
                    setError("");
                    if (key === "arrears" && !editing) {
                      const preset = overduePreset(account.items, today, periodLimit);
                      setPeriods(preset.periods); setAmount(preset.amount > 0 ? String(preset.amount) : "");
                    }
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {monthlyLocked && (
              <p className="notice" role="status">
                {/* إسطبلي (الجولة ٣٢، V-07): لا يطلب تحديد شهر الاستلام إن لم يبقَ عليه شيء. */}
                {t("ownerOverdueAmount")} {money(overdue(month).reduce((n, x) => n + x.remaining, 0))} {balance(month) > 0 ? t("sarMonthlyDuesIsLockedSelectThe") : t("sarMonthlyDuesUnavailableSelectOverdue")}
              </p>
            )}
            <label className="field">
              <span>{TERMS.collectionDate}</span>
              <DateInput
                value={paidAt}
                min={horse.entryDate || undefined}
                max={today}
                required
                onChange={(e) => {
                  setDate(e.target.value);
                  setPeriods([]);
                }}
              />
            </label>
            {paymentType === "monthly" && validDate && (
              <p className="notice">
                {t("duesFor")} {monthName(month)} {t("basedOnTheDateReceivedOutstanding")}{" "}
                {money(plan.selectedBalance)} {t("currency")}
              </p>
            )}
            {paymentType === "arrears" && (
              <div className="notice">
                <b>{editing ? t("monthCoveredByThisPayment") : t("unpaidMonthsThroughTheMonthOfReceipt")}</b>
                {arrears.length > 1 && <button type="button" className="button outline small select-all-months" onClick={selectAllMonths}>{t("selectAllMonths")}</button>}
                {arrears.length ? (
                  arrears.map((m) => (
                    <label className="check-field" key={m}>
                      <input
                        type="checkbox"
                        checked={validPeriods.includes(m)}
                        onChange={(e) => selectMonths(m, e.target.checked)}
                      />
                      <span>
                        {monthName(m)}{/* إسطبلي (الجولة ٢٧): الشهر الذي فيه «رصيد سابق» يذكره باسمه. */}
                        {account.items.filter((x) => x.kind === "opening" && x.dueDate.slice(0, 7) === m).map((x) => ` (${openingItemName(x)})`).join("")}
                        {" · "}{editing && balance(m) === 0 ? t("paidFromAnotherPayment") : t("AppText11", {value1: money(balance(m))})}
                      </span>
                    </label>
                  ))
                ) : (
                  <p>{t("noUnpaidMonthsThroughTheMonthOf")}</p>
                )}
              </div>
            )}
            <p className="small muted">{t("ifTheOwnerPaysForSeveralHorses")}</p>
            <label className="field">
              <span>{t("amountReceivedSar")}</span>
              <DecimalInput
                min="0.01"
                step="0.01"
                max={Math.min(paymentType === "arrears" && !editing ? plan.selectedBalance : 1000000, payerLimit)}
                required
                readOnly={paymentType === "monthly" && !editing}
                value={paymentType === "monthly" && !editing ? chargedAmount : amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            {paymentType === "partial" && !manualOn && (
              <p className="small muted">
                {t("appliedToTheOldestDuesThroughThe")}
                {!editing && (manualChoices.length > 1 || manualChoices.some((x) => x.kind === "expense")) && <> <button type="button" className="button outline small" onClick={() => setManualItems([])}>{t("changePaymentAllocation")}</button></>}
              </p>
            )}
            {manualOn && (
              <div className="notice">
                <b>{t("chooseWhatThisPaymentCovers")}</b>
                {manualChoices.map((x) => (
                  <label className="check-field" key={x.id}>
                    <input type="checkbox" checked={chosenItems.includes(x.id)}
                      onChange={(e) => setManualItems(e.target.checked ? [...chosenItems, x.id] : chosenItems.filter((id) => id !== x.id))} />
                    <span>{x.kind === "boarding" ? `${t("boardingFees")} · ${monthName(x.dueDate.slice(0, 7))}` : itemName(x)}{" · "}{money(x.remaining)} {t("currency")}</span>
                  </label>
                ))}
                <button type="button" className="button outline small" onClick={() => setManualItems(null)}>{t("applyToOldestFirst")}</button>
              </div>
            )}
            {paymentType === "arrears" && (
              <p className="small muted">
                {t("selectTheMonthsForASmallerPayment")}
              </p>
            )}
            <label className="field">
              <span>{TERMS.collectionMethod}</span>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                {Object.entries(methods).map(([v, n]) => (
                  <option key={v} value={v}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t("noteOptional")}</span>
              <input
                value={notes}
                maxLength={500}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
            {Number.isFinite(chargedAmount) && chargedAmount > 0 && (
              <div className="notice" aria-live="polite">
                <b>{t("paymentAllocationBeforeSaving")}</b>
                {plan.allocations.map((x) => (
                  <p className="small" key={x.id}>
                    {x.kind === "boarding"
                      ? monthName(x.dueDate.slice(0, 7))
                      : itemName(x)}
                    : {money(x.amount)} {t("currency")}
                    {x.amount <
                    (account.items.find((i) => i.id === x.id)?.remaining || 0)
                      ? t("partialPayment")
                      : ""}
                  </p>
                ))}
                {previewShowsCredit(paymentType, plan.advance, !!editing, advanceLimit) && (
                  <p>{FINANCE.credit}: {money(plan.advance)} {t("currency")}</p>
                )}
                {paymentType === "arrears" && (
                  <p>
                    {t("outstandingForSelectedMonths")}{" "}
                    {money(Math.max(0, plan.selectedBalance - chargedAmount))}{" "}
                    {t("currency")}
                  </p>
                )}
                {/* إسطبلي (الجولة ٢٧، إصلاح البند ٢): الرقم بعد الدفعة يشمل القادم حتى نهاية الشهر (الدفعة الجزئية تسدده)، فيُسمّى بمداه. */}
                <p>{t("horseBalanceThroughMonth", { month: monthName(today.slice(0, 7)) })}: {money(remainingAfter)} {t("currency")}</p>
              </div>
            )}
            {error && (
              <p role="alert" className="notice error">
                {error}
              </p>
            )}
            {blockReason && !busy && (
              <p className="small muted" id="payment-block-reason" role="status">{blockReason}</p>
            )}
            {asking && <p className="notice warning" role="status">{question}</p>}
            <button
              className="button gold"
              disabled={busy || blocked}
              aria-describedby={blockReason ? "payment-block-reason" : undefined}
              type="submit"
            >
              {/* إسطبلي (الجولة ٣٣، م١-05): زر حفظ الدفعة «حفظ» كبقية النماذج (كان «تأكيد استلام المبلغ»). */}
              {busy ? t("saving") : editing ? t("savePaymentCorrection") : asking ? t("recordAgain") : t("save")}
            </button>
          </fieldset>
        </form>
      )}
    </div>
  );
}
