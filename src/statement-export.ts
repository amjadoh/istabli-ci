import { t } from "./i18n";
import { FINANCE } from "./i18n/finance";
import type {Row,State} from "../functions/src/domain";
import {businessDay} from "../functions/src/dates";
import {horseAccount, incurredExpense, ownerViews, type AccountItem} from "../functions/src/accounts";
import {ownerItemName, transferredAccounts} from "../functions/src/owner-transfer";
import {dueInMonthLabel} from "./account-labels";
import {cents,isPrivateHorse} from "../functions/src/services";
import {displayAmount} from "./format";
import type {PrintBlock} from "./print-table";
import {horseStatement, splitStatement} from "./owner-statement";
import {horseFinance} from "../functions/src/finance";
import {datedName,openingItemName,savedName} from "./item-names";

/** بنود كشف خيل واحد كما في الكشف: المستحق والقادم والبنود، ثم سندات الدافع نفسه. */
function horseRows(name: string, horseId: string, ownerId: string, state: State, day: string, items: AccountItem[], credit: number,
  summary: { due: number; late: number; incurred: number; upcoming: { date: string; amount: number }[] }, currentOwner?: string) {
  // إسطبلي (الجولة ٢٧، ح-13 وD29): «المتبقي على هذا الخيل» حتى اليوم كما في الكشف؛ القادم في صفوف «القادم».
  // إسطبلي (B-21): أول صفوف الخيل كأول ما في كشفه، واسمه واحد. كان المبلغ نفسه صفين باسمين: «المستحق حتى اليوم» ثم هذا.
  const rows: (string | number)[][] = [[name,FINANCE.horseBalance,day,summary.due]];
  if (summary.late > 0) rows.push([name,FINANCE.late,day,summary.late]);
  if (credit) rows.push([name,FINANCE.credit,day,credit]);
  // إسطبلي (G-06): مصروف وقع فعلًا ولم يحل موعد دفع شهره: «مستحق {الشهر}» بتاريخ الكشف، والبند بتاريخ المصروف لا بتاريخ استحقاق.
  if (summary.incurred > 0) rows.push([name,dueInMonthLabel(day.slice(0,7)),day,summary.incurred]);
  for (const due of summary.upcoming) rows.push([name,FINANCE.next,due.date,due.amount]);
  for (const item of items) rows.push([name,item.kind==="opening" ? openingItemName(item) : datedName(savedName(item.name),item),incurredExpense(item,day) ? item.incurredAt! : item.dueDate,item.amount,item.paid,item.remaining]);
  for (const receipt of state.income.filter(r => r.horseId === horseId && String(r.ownerId ?? currentOwner) === ownerId && r.status !== "pending" && r.collectedAt && businessDay(r.collectedAt) <= day)) {
    rows.push([name,t("receipt2") + receipt.id,businessDay(receipt.collectedAt),receipt.amount,"","",
      receipt.status === "void" ? t("cancelled") : receipt.status === "replaced" ? t("corrected") : t("recorded")]);
  }
  return rows;
}
/** الكشف من حساب المالك المختار، حتى حين يكون المصدر معاينة بحالة أوسع.
 *  إسطبلي (D-015 وD-027، حكم محمد في D-131، س-14): كشف مالك الخيل واحد لمن يصدّره، بلا تكلفة التغذية: كان كشف الإدارة يضيفها، ولو أُرسل إلى مالك الخيل
 *  رآها. تفاصيل الإدارة (التغذية والمستلزمات) في ملف مستقل للإسطبل: feedCostRows. */
export const statementRows = (state: State, ownerId: string, day: string, horseId?: string) => statementGroups(state, ownerId, day, horseId).flat();
/** صفوف الكشف مجموعة لكل خيل من مصدرها. لا يُعرف أول الخيل من نص الصف: مصروف قد يحمل اسم أي عنوان في الكشف، وخيلان قد يتطابق اسماهما. */
export function statementGroups(state: State, ownerId: string, day: string, horseId?: string) {
  const rows: (string | number)[][][] = [];
  // إسطبلي (T-153، P-008): الملف يُرسل إلى مالك الخيل، فمصروف سُجّل والخيل لغيره باسم محايد، كسنده وكشفه المحفوظ.
  const own = (h: Row, items: AccountItem[]) => items.map((x) => ({...x, name: ownerItemName(state,h,x,ownerId)}));
  for (const h of state.horses.filter(h => h.ownerId === ownerId && !isPrivateHorse(h) && (!horseId || h.id === horseId))) {
    const account = horseAccount(state,h,day);
    rows.push(horseRows(h.name,h.id,ownerId,state,day,own(h,account.items),account.credit,horseStatement(state,h,day,account),h.ownerId));
  }
  // إسطبلي (العطل 25، D-021): وما بقي له أو عليه من خيل انتقلت إلى غيره، كما في رئيسيته و«سجل الملاك». للفريق من فترات الملاك، وللمالك من كشفه المحفوظ.
  const label = (name: unknown) => `${name} (${t("transferredHorse")})`, seen = new Set<string>();
  for (const h of state.horses.filter(h => h.ownerId !== ownerId && (!horseId || h.id === horseId) && ownerViews(state,h).some(v => v.key === ownerId))) {
    const account = horseAccount(state,h,day,undefined,ownerId);
    seen.add(h.id);
    if (account.outstanding > 0 || account.credit > 0) rows.push(horseRows(label(h.name),h.id,ownerId,state,day,own(h,account.items),account.credit,horseStatement(state,h,day,account,ownerId)));
  }
  for (const x of transferredAccounts(state,ownerId).filter(x => !seen.has(String(x.horseId)) && (!horseId || x.horseId === horseId) && (Number(x.outstanding) > 0 || Number(x.credit) > 0))) {
    const items = (x.items || []) as AccountItem[], h = {id: String(x.horseId), name: x.horseName} as unknown as Row;
    rows.push(horseRows(label(x.horseName),h.id,ownerId,state,day,items,Number(x.credit || 0),splitStatement(items,h,day)));
  }
  return rows;
}
/** إسطبلي (D-027 وD-131): «اما الادارة كل التفاصيل»: تكلفة التغذية والمستلزمات لكل خيل في الشهر، لملف الإسطبل وحده (P-050). */
export const feedCostRows = (state: State, ownerId: string, day: string, horseId?: string): (string | number)[][] =>
  state.horses.filter(h => h.ownerId === ownerId && !isPrivateHorse(h) && (!horseId || h.id === horseId))
    .map(h => [h.name, t("feedAndSupplies2") + " " + day.slice(0, 7), day, horseFinance(state, h, day.slice(0, 7)).food]);
/** صفوف الكشف ← أقسام الملف المطبوع (T-139): لكل خيل أرقامه، ثم بنوده، ثم دفعاته. المبالغ كما جاءت من الكشف؛ الجمع الوحيد هنا بالهللات:
 *  «المستحق حتى اليوم» على كل الخيل، ومجموع ملف تكلفة التغذية. `horses`: صفوف كل خيل وحدها (statementGroups)، وملف التغذية مجموعة واحدة. */
export function statementBlocks(horses: (string | number)[][][], internal: boolean): PrintBlock[] {
  const number = (v: string | number) => typeof v === "number" ? displayAmount(v) : String(v), sar = (v: string | number) => number(v) + t("sar2");
  const sum = (list: (string | number)[][]) => list.reduce((n, r) => n + cents(r[3]), 0) / 100;
  const end = (title: string, share: number) => ({ title, share, end: true });
  const rows = horses.flat();
  if (internal) return [{ columns: [{ title: t("horses"), share: .3 }, { title: t("description2"), share: .42 }, end(t("amount2"), .28)],
    rows: rows.map((r) => [String(r[0]), String(r[1]), number(r[3])]), ...(rows.length > 1 ? { total: { label: t("feedAndSupplies2"), value: sar(sum(rows)) } } : {}) }];
  const all: PrintBlock[] = horses.length > 1 ? [{ figures: [{ label: FINANCE.due, value: sar(sum(horses.map((h) => h[0]))) }] }] : [];
  return [...all, ...horses.flatMap((own): PrintBlock[] => {
    const items = own.filter((r) => r.length > 4 && r[4] !== ""), receipts = own.filter((r) => r.length > 4 && r[4] === "");
    return [{ title: String(own[0][0]),
      figures: own.filter((r) => r.length === 4).map((r) => ({ label: r[1] === FINANCE.next ? `${r[1]} · ${r[2]}` : String(r[1]), value: sar(r[3]), ...(r[1] === FINANCE.late ? { tone: "bad" as const } : {}) })),
      columns: [{ title: t("description2"), share: .34 }, { title: t("date"), share: .15 }, end(t("amount2"), .17), end(FINANCE.settled, .17), end(FINANCE.remaining, .17)],
      rows: items.map((r) => [String(r[1]), String(r[2]), number(r[3]), number(r[4]), number(r[5])]) },
    // اسم الخيل في عنوان دفعاته: يتكرر أعلى الصفحة، فلا تبدأ صفحة بسند لا يُعرف لأي خيل.
    ...(receipts.length ? [{ title: `${own[0][0]} · ${t("paymentsReceived")}`, columns: [{ title: t("description2"), share: .46 }, { title: t("date"), share: .18 }, end(t("amount2"), .18), { title: t("status"), share: .18 }],
      rows: receipts.map((r) => [String(r[1]), String(r[2]), number(r[3]), String(r[6])]) }] : [])];
  })];
}
