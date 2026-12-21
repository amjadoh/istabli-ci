import { language } from "./i18n";
import { t } from "./i18n";
import { FINANCE } from "./i18n/finance";
import type {State} from "../functions/src/domain";
import {businessDay} from "../functions/src/dates";
import {horseAccount, incurredExpense} from "../functions/src/accounts";
import {dueInMonthLabel} from "./account-labels";
import {isPrivateHorse} from "../functions/src/services";
import {horseStatement} from "./owner-statement";
import {horseFinance} from "../functions/src/finance";
import {openingItemName} from "./item-names";

/** الكشف من حساب المالك المختار، حتى حين يكون المصدر معاينة بحالة أوسع. */
/** إسطبلي (D-027، قرار أمجد ٢١ ديسمبر): مالك الخيل يصدّر «تفاصيل كم عليه بدون تكلفة التغذية»، والإدارة (`management`) كل التفاصيل:
 *  نفس الكشف ومعه تكلفة التغذية والمستلزمات لكل خيل في الشهر. */
export function statementRows(state: State, ownerId: string, day: string, horseId?: string, management = false) {
  const rows: (string | number)[][] = [];
  for (const h of state.horses.filter(h => h.ownerId === ownerId && !isPrivateHorse(h) && (!horseId || h.id === horseId))) {
    const account = horseAccount(state,h,day);
    const summary = horseStatement(state,h,day,account);
    rows.push([h.name,FINANCE.due,day,summary.due]);
    if (summary.late > 0) rows.push([h.name,FINANCE.late,day,summary.late]);
    // إسطبلي (الجولة ٢٧، ح-13 وD29): «المتبقي على هذا الخيل» حتى اليوم كما في الكشف؛ القادم في صفوف «القادم».
    rows.push([h.name,FINANCE.horseBalance,day,summary.due]);
    if (account.credit) rows.push([h.name,FINANCE.credit,day,account.credit]);
    // إسطبلي (G-06): مصروف وقع فعلًا ولم يحل موعد دفع شهره: «مستحق {الشهر}» بتاريخ الكشف، والبند بتاريخ المصروف لا بتاريخ استحقاق.
    if (summary.incurred > 0) rows.push([h.name,dueInMonthLabel(day.slice(0,7)),day,summary.incurred]);
    for (const due of summary.upcoming) rows.push([h.name,FINANCE.next,due.date,due.amount]);
    for (const item of account.items) rows.push([h.name,item.kind==="boarding" && language==="en" ? t("boarding2")+" "+item.name.slice(-7) : item.kind==="opening" ? openingItemName(item) : item.name,incurredExpense(item,day) ? item.incurredAt! : item.dueDate,item.amount,item.paid,item.remaining]);
    for (const receipt of state.income.filter(r => r.horseId === h.id && r.status !== "pending" && r.collectedAt && businessDay(r.collectedAt) <= day)) {
      rows.push([h.name,t("receipt2") + receipt.id,businessDay(receipt.collectedAt),receipt.amount,"","",
        receipt.status === "void" ? t("cancelled") : receipt.status === "replaced" ? t("corrected") : t("recorded")]);
    }
    if (management) rows.push([h.name, t("feedAndSupplies2") + " " + day.slice(0, 7), day, horseFinance(state, h, day.slice(0, 7)).food]);
  }
  return rows;
}
