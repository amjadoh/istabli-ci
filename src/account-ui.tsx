import { t } from "./i18n";
import { DecimalInput } from "./decimal-input";
import { FINANCE } from "./i18n/finance";
import {horseStatement} from "./owner-statement";
import { TERMS } from "./terms";
import { paymentBlockReason, previewShowsCredit, statementTotalsLabels } from "./account-labels";
import { useRef, useState } from "react";
import type { State, Row } from "../functions/src/domain";
import {
  horseAccount,
  planPayment,
  accountRevision,
  isReceipt, preserveAccountCharges,
} from "../functions/src/accounts";
import { businessDay } from "../functions/src/dates";
import { displayAmount, displayUpcoming, displayDate, displayMonthName, isolateNumber } from "./format";
const money = displayAmount;
const monthName = displayMonthName;
/** Monthly service items carry their month (for example "المسبح 2026-11"); show the month by name. */
const itemName = (x: any) => String(x.name || "").replace(/ (\d{4}-\d{2})$/, (_, m: string) => ` · ${monthName(m)}`);
const methods: Record<string, string> = {
  bank: t("bankTransfer"),
  cash: t("cash"),
  card: t("card"),
  other: t("other"),
};
export function ReceiptDetails({ receipt: r, onCorrect, onVoid, children }: {
  receipt: Row; children?: React.ReactNode; onCorrect?: () => void; onVoid?: () => void;
}) {
  return (
    <details className="account-receipt">
      <summary>
        {money(r.amount)} {t("sar")} {displayDate(r.collectedAt)} · {r.status === "void" ? t("cancelled") : r.status === "replaced" ? t("corrected") : r.cashAdjustment ? t("correctionAdjustment") : r.correctsReceiptId ? t("correctedCopy") : t("recorded")}
      </summary>
      <p className="small muted">
        <bdi dir="auto">{r.horseName}</bdi> {t("receipt")} {isolateNumber(String(r.id))} · {methods[r.method] || t("paymentMethodUnavailable")}
      </p>
      {children}
      {r.accountVersion ? (
        (r.allocations || []).map((x: any) => (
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
        r.expenseShares?.map((x: any) => (
          <p key={x.expenseId}>
            <bdi dir="auto">{x.name}</bdi>: {money(x.amount)} {t("currency")}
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
export function HorseAccount({
  state,
  horse,
  canPay,
  onPay,
  canModify = false,
  onChange, onExport,
}: {
  state: State;
  horse: Row;
  canPay: boolean;
  onPay: (data: Record<string, any>, requestId: string) => Promise<void>;
  canModify?: boolean;
  onExport?: (format: "Excel" | "PDF", all: boolean) => void;
  onChange?: (action: "income.correct" | "income.void", receiptId: string, data: Record<string, any>, requestId: string) => Promise<void>;
}) {
  const today = businessDay(new Date().toISOString()),
    [format, setFormat] = useState<"Excel" | "PDF">("Excel"),
    [view, setView] = useState<"statement" | "pay">("statement"),
    [selectedType, setType] = useState("partial"),
    [paidAt, setDate] = useState(today),
    [amount, setAmount] = useState(""),
    [periods, setPeriods] = useState<string[]>([]),
    [method, setMethod] = useState("bank"),
    [notes, setNotes] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [editingId, setEditingId] = useState<string | null>(null),
    [voidId, setVoidId] = useState<string | null>(null),
    [reason, setReason] = useState("");
  const saving = useRef(false);
  const receiptRequest = useRef<string | null>(null);
  const editing = state.income.find(r => r.id === editingId);
  const paymentState = structuredClone(state);
  const paymentHorse = paymentState.horses.find(h => h.id === horse.id)!;
  if (editing) {
    preserveAccountCharges(paymentState, paymentHorse, today);
    paymentState.income.find(r => r.id === editing.id)!.status = "replaced";
  }
  const account = horseAccount(paymentState, paymentHorse, today),
    month = paidAt.slice(0, 7),
    validDate = /^\d{4}-\d{2}-\d{2}$/.test(paidAt);
  const schedule = view === "statement" ? horseStatement(state,horse,today,account) : undefined;
  // Older unpaid months must be settled first: monthly is locked and arrears takes over.
  const ownerCharges=account.items.filter(i=>i.kind==="expense" && i.dueDate<=today);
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
  const selectedData = { ...data, periods: validPeriods };
  const initialPlan = planPayment(paymentState, paymentHorse, selectedData, today);
  const chargedAmount =
    paymentType === "monthly" && !editing ? initialPlan.selectedBalance : Number(amount);
  const plan = planPayment(
    paymentState,
    paymentHorse,
    { ...selectedData, amount: chargedAmount },
    today,
  );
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
  const blocked =
    !validDate ||
    !Number.isFinite(chargedAmount) ||
    chargedAmount <= 0 ||
    paidAt > today ||
    (!!editing && !reason.trim()) ||
    (paymentType === "arrears" &&
      (!validPeriods.length || (!editing && chargedAmount > plan.selectedBalance)));
  // إسطبلي (الجولة ٢٦، D27): الزر المعطّل يقول السبب وما العمل.
  const blockReason = blocked ? paymentBlockReason({ validDate, paidAt, today, amount: chargedAmount, editing: !!editing, reason,
    paymentType, selectedMonths: validPeriods.length, selectedBalance: plan.selectedBalance }) : "";
  const totalsLabels = statementTotalsLabels(today);
  function startCorrection(r: Row) {
    setEditingId(r.id); setVoidId(null); setView("pay"); setError(""); setReason("");
    // Legacy receipts paid one known month: open them on that month instead of a free partial payment.
    setType(r.accountVersion ? r.paymentType || "partial" : "arrears"); setDate(businessDay(r.collectedAt));
    setAmount(String(r.amount)); setMethod(r.method || "bank"); setNotes(r.notes || "");
    setPeriods([...new Set<string>(r.accountVersion
      ? (r.allocations || []).map((x: Row) => x.dueDate.slice(0, 7))
      : r.dueDate ? [businessDay(r.dueDate).slice(0, 7)] : [])]);
    receiptRequest.current = null;
  }
  async function cancelReceipt(e: React.FormEvent) {
    e.preventDefault();
    if (saving.current || !voidId || !onChange || !reason.trim()) return;
    saving.current = true; setBusy(true); setError("");
    try {
      receiptRequest.current ||= crypto.randomUUID();
      await onChange("income.void", voidId, { reason, expectedRevision: accountRevision(state, horse) }, receiptRequest.current);
      setVoidId(null); setReason(""); receiptRequest.current = null;
    } catch(e) { setError(e instanceof Error ? e.message : t("unableToCancelPayment")); }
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
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving.current || blocked) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      receiptRequest.current ||= crypto.randomUUID();
      const commandData = {
          ...selectedData,
          amount: chargedAmount,
          expectedRevision: accountRevision(state, horse),
          ...(editing ? { reason } : {}),
        };
      if (editing && canModify && onChange) await onChange("income.correct", editing.id, commandData, receiptRequest.current);
      else await onPay(commandData, receiptRequest.current);
      receiptRequest.current = null;
      setView("statement");
      setEditingId(null); setReason("");
      setAmount("");
      setPeriods([]);
      setNotes("");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("unableToRecordPayment"));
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
    <div className="horse-account">
      <p className="eyebrow">
        <bdi dir="auto">{horse.name}</bdi> · <bdi dir="auto">{horse.ownerName}</bdi>
      </p>
      <div className="tabs">
        <button
          className={view === "statement" ? "selected" : ""}
          disabled={busy}
          onClick={() => { setView("statement"); setEditingId(null); setError(""); }}
        >
          {t("accountStatement")}
        </button>
        {canPay && (
          <button
            className={view === "pay" ? "selected" : ""}
            disabled={busy}
            onClick={() => { setView("pay"); setEditingId(null); setVoidId(null); setReason(""); setAmount(""); setDate(today); setType(overdue(today.slice(0, 7)).length ? "arrears" : "partial"); setMethod("bank"); setPeriods([]); setNotes(""); setError(""); receiptRequest.current = null; }}
          >
            {t("recordPayment")}
          </button>
        )}
      </div>
      {view === "statement" && schedule ? (
        <>
          <div className="account-balance">
            <span>{FINANCE.horseBalance}</span>
            <div className="big-number">
              {money(account.outstanding)} <small>{t("currency")}</small>
            </div>
            {account.credit > 0 && <p>{FINANCE.credit} {money(account.credit)} {t("currency")}</p>}
            <dl className="ledger">
              {schedule.late > 0 && <><dt>{FINANCE.late}</dt><dd>{money(schedule.late)} {t("currency")}</dd></>}
              <dt>{FINANCE.today}</dt><dd>{money(schedule.dueToday)} {t("currency")}</dd>
              {schedule.upcoming.length > 0 && <><dt>{FINANCE.next}</dt><dd>{displayUpcoming(schedule.upcoming)}</dd></>}
            </dl>
            <small>
              {t("chargesThroughTheEndOf")} {monthName(today.slice(0, 7))} {t("ownerPaymentsThrough")} {displayDate(today)}
            </small>
          </div>
          <div className="account-totals">
            <span>
              {totalsLabels.charged} <b>{money(account.charged)}</b>
            </span>
            <span>
              {totalsLabels.paid} <b>{money(account.paid)}</b>
            </span>
          </div>
          {onExport && <div className="actions">
            <label>{t("exportFormat")} <select value={format} onChange={e => setFormat(e.target.value === "PDF" ? "PDF" : "Excel")}><option>Excel</option><option>PDF</option></select></label>
            <button type="button" className="button outline" onClick={() => onExport(format,false)}>{t("exportThisHorse")}</button>
            <button type="button" className="button outline" onClick={() => onExport(format,true)}>{t("exportAllMyHorses")}</button>
          </div>}
          {ownerCharges.length>0 && <section><h3>{t("ownerBilledExpenses")}</h3>
            {(["amount","paid","remaining"] as const).map((key,i)=><p key={key}>{[t("due2"),t("paid3"),t("outstanding")][i]} {money(ownerCharges.reduce((n,x)=>n+Math.round(x[key]*100),0)/100)}</p>)}</section>}
          <h3>{t("duesAndOwnerPaymentAllocations")}</h3>
          {account.items.length ? (
            account.items.map((x) => (
              <div className="account-cycle" key={x.id}>
                <div className="spread">
                  <b>
                    {x.kind === "boarding"
                      ? monthName(x.dueDate.slice(0, 7))
                      : itemName(x)}
                  </b>
                  <span className={`pill ${x.remaining && x.dueDate < today ? "red" : ""}`}>
                    {!x.remaining
                      ? FINANCE.settled
                      : x.dueDate < today
                        ? x.paid ? FINANCE.late + t("partialPayment3") : FINANCE.late
                        : x.dueDate === today
                          ? x.paid ? FINANCE.today + t("partialPayment3") : FINANCE.today
                          : x.paid ? FINANCE.next + t("partialPayment3") : FINANCE.next}
                  </span>
                </div>
                <p className="small">
                  {t("dueDate")} {displayDate(x.dueDate)} {t("amount")} {money(x.amount)} {t("currency")}
                </p>
                <p className="small">
                  {t("paid3")} {money(x.paid)} {t("outstanding3")} {money(x.remaining)} {t("currency")}
                </p>
              </div>
            ))
          ) : (
            <p>{t("noDuesRecorded")}</p>
          )}
          <h3>{t("ownerPaymentHistory")}</h3>
          {(canModify ? state.income.filter(r => r.horseId === horse.id && r.status !== "pending") : account.receipts).length ? (
            (canModify ? state.income.filter(r => r.horseId === horse.id && r.status !== "pending").slice().sort((a,b) => String(b.createdAt || b.collectedAt).localeCompare(String(a.createdAt || a.collectedAt))) : account.receipts).map((r) => (
              <ReceiptDetails key={r.id} receipt={r}
                onCorrect={canModify && onChange && !busy ? () => startCorrection(r) : undefined}
                onVoid={canModify && onChange && !busy ? () => { setVoidId(r.id); setReason(""); setError(""); receiptRequest.current = null; } : undefined} />
            ))
          ) : (
            <p>{t("noPaymentsRecordedForThisHorse")}</p>
          )}
          {voidId && <form onSubmit={e => void cancelReceipt(e)} aria-label={t("confirmPaymentCancellation")}>
            <fieldset disabled={busy}>
              <legend>{t("cancelPayment2")}</legend>
              <p>{t("amountToRemove")} {money(state.income.find(r => r.id === voidId)?.amount || 0)} {t("sarFromPaymentsReceivedOutstandingAndAdvance")}</p>
              <label className="field"><span>{t("reasonForCancellationRequired")}</span><textarea required aria-required="true" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></label>
              {error && <p role="alert">{error}</p>}
              <button className="button gold" disabled={busy || !reason.trim()}>{t("confirmPaymentCancellation")}</button>
              <button className="button outline" type="button" onClick={() => { setVoidId(null); setError(""); }}>{t("back2")}</button>
            </fieldset>
          </form>}
        </>
      ) : (
        <form onSubmit={(e) => void submit(e)}>
          <fieldset disabled={busy}>
            {editing && <div className="notice"><b>{t("correctPayment")} {money(editing.amount)} {t("currency")}</b><p>{t("theOriginalReceiptStaysOnFileWith")}</p><label className="field"><span>{t("reasonForCorrectionRequired")}</span><textarea required aria-required="true" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></label></div>}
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
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {monthlyLocked && (
              <p className="notice" role="status">
                {t("ownerOverdueAmount")} {money(overdue(month).reduce((n, x) => n + x.remaining, 0))} {t("sarMonthlyDuesIsLockedSelectThe")}
              </p>
            )}
            <label className="field">
              <span>{TERMS.collectionDate}</span>
              <input
                type="date"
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
                {arrears.length ? (
                  arrears.map((m) => (
                    <label className="check-field" key={m}>
                      <input
                        type="checkbox"
                        checked={validPeriods.includes(m)}
                        onChange={(e) => selectMonths(m, e.target.checked)}
                      />
                      <span>
                        {monthName(m)} · {editing && balance(m) === 0 ? t("paidFromAnotherPayment") : t("AppText11", {value1: money(balance(m))})}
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
                max={paymentType === "arrears" && !editing ? plan.selectedBalance : 1000000}
                required
                readOnly={paymentType === "monthly" && !editing}
                value={paymentType === "monthly" && !editing ? chargedAmount : amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            {paymentType === "partial" && (
              <p className="small muted">
                {t("appliedToTheOldestDuesThroughThe")}
              </p>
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
                {previewShowsCredit(paymentType, plan.advance) && (
                  <p>{FINANCE.credit}: {money(plan.advance)} {t("currency")}</p>
                )}
                {paymentType === "arrears" && (
                  <p>
                    {t("outstandingForSelectedMonths")}{" "}
                    {money(Math.max(0, plan.selectedBalance - chargedAmount))}{" "}
                    {t("currency")}
                  </p>
                )}
                <p>{FINANCE.horseBalance}: {money(plan.remaining)} {t("currency")}</p>
              </div>
            )}
            {error && (
              <p role="alert" className="notice">
                {error}
              </p>
            )}
            {blockReason && !busy && (
              <p className="small muted" id="payment-block-reason" role="status">{blockReason}</p>
            )}
            <button
              className="button gold"
              disabled={busy || blocked}
              aria-describedby={blockReason ? "payment-block-reason" : undefined}
              type="submit"
            >
              {busy ? t("saving") : editing ? t("savePaymentCorrection") : t("confirmAmountReceived")}
            </button>
          </fieldset>
        </form>
      )}
    </div>
  );
}
