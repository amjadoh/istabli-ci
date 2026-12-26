import { wholeItemId } from "../functions/src/accounts";
import { sharedFile } from "./shared-file";
import { deliverFile } from "./save-file";
import { displayUnit } from "./display-unit";
import { direction,language,t } from "./i18n";
import {reportData} from "./report-data";
import type {Row} from "../functions/src/domain";
import { FINANCE } from "./i18n/finance";
import { feedCostRows, statementBlocks, statementGroups } from "./statement-export";
import { layoutPrint, type PrintBlock } from "./print-table";
import { exportName, ownerNameOf, stableNameOf } from "./export-name";
import { ownerPaidDirect } from "./app-rules";
import { horseSheet } from "./export-horses";
// إسطبلي (الجولة ٢٥): لا قيمة خام في الملف (boarding، monthly، collected)؛ الكلمات نفسها التي في الشاشة وباللغة المختارة.
import { BRAND, BRAND_SITE_LOGO } from "./brand";
import { expenseFrequencyLabel, receiptStatusLabel } from "./record-labels";
import { TERMS } from "./terms";
import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { State } from "./service";
import { businessDay } from "../functions/src/dates";
import { activeReceipt, monthReceipts, receiptCash, receiptDay, receiptStands } from "../functions/src/receipt-cash";
import { stockQuantityAt } from "../functions/src/stock-values";
import {
  displayAmount,
  displayMonth,
  displayNumber,
  formatQuantity,
} from "./format";
import {
  cashCategory,
  isSupplierBill, supplierBill, expensePaid,
  monthEnd,
  paymentPeriod,
} from "../functions/src/finance";
import {

  monthlyExpense,
  expenseIsShared,
  isFeedPurchase,
  ownerExpense,
} from "../functions/src/estimates";
import { feedingAtDate, scheduledFeedingDates, feedingMeasure, feedingUnitPrice } from "../functions/src/feeding";
import { monthState } from "../functions/src/month-state";
import { datedName, openingItemName, receiptItem, savedName } from "./item-names";
/** لون brand.json (#RRGGBB) بصيغة Excel (AARRGGBB). */
export const excelColor = (hex: string) => "FF" + hex.replace("#", "").toUpperCase();
export async function exportExcel(
  s: State,
  month: string,
) {
  // إسطبلي (تنظيف ما قبل الإطلاق، البند ٤): التصدير لمالك الإسطبل وحده (زره في «التقارير» للمدير)، فالملف كامل دائمًا؛
  // حُذف مسار الملف بلا الأرقام المالية الذي لم يكن يصل إليه أحد.
  const place = new Map(s.income.map((i, n) => [i.id, n])), receipts = [...monthReceipts(s, month).owners,
    ...s.income.filter((i) => !activeReceipt(i) && i.status !== "pending" && !i.reversalAt && businessDay(i.collectedAt).slice(0, 7) === month)]
    .sort((a, b) => place.get(a.sourceReceiptId || a.id)! - place.get(b.sourceReceiptId || b.id)!);
  // إسطبلي (D-134، البند 7): حالة الشهر نفسها التي في شاشة المصروفات: لقطة الشهر المقفل ومعها ما سُدّد من مصروفاته بعد إقفاله.
  // و`live` لما يأخذ حالة الشهر بنفسه: الملخص، وورقة الخيل، وكمية المخزون. وكل قائمة إلى نهاية الشهر، فالملف واحد وهو مقفل أو مفتوح للتعديل.
  // ودفعات الزوار من القائمة نفسها التي تعرضها الصفحة: كانت في عنوانها وفي الملخص بلا صف في الورقة.
  const visitorReceipts = monthReceipts(s, month).visitors;
  const live = s, end = monthEnd(month), closed = s.financialPeriods.find((p) => p.id === month && p.closed);
  s = monthState(s, month);
  const expenses = s.expenses.filter((e) => e.frequency !== "once" || businessDay(e.incurredAt || e.createdAt) <= end);
  /** سجل البند المحفوظ في توزيع دفعة أو سداد مصروف، لتاريخه الأصلي (T-109). */
  const source = (horseId: string, x: Record<string, any>) => x.expenseId ? live.expenses.find((e) => e.id === x.expenseId)
    : ((live.horses.find((h) => h.id === horseId)?.serviceCharges || []) as Record<string, any>[]).find((c) => "service_charge_" + c.id === wholeItemId(String(x.id)));
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  book.creator = BRAND.name;
  const sheets: [string, string[], unknown[][]][] = [
    // إسطبلي (مراجعة الجولة ٣٠، م-2 ون-1): ورقة الخيل من export-horses.ts: «رسوم الإيواء» رسوم الشهر الفعلية، و«الخدمات» و«رسوم إيواء عن أشهر سابقة» عمودان.
    [t("horses"), ...horseSheet(live, month)],
    [
      t("paymentsReceived"),
      [
        t("horses"),
        t("owner"),
        t("amount2"),
        t("amountBeforeChange"),
        t("dueDate"),
        TERMS.collectionDate,
        t("paymentType"),
        TERMS.collectionMethod,
        FINANCE.credit + t("recordedAt2"),
        t("note"),
        t("status"), t("originalReceipt"), t("reasonForChange3"), t("changeDate"), t("by"),
      ],
      // إسطبلي (الجولة ٣٢، B-02): ملف الشهر فيه دفعات الشهر وحده (بيوم العمل لا بتوقيت UTC)، بلا الملغاة، والتاريخ يومًا لا وقتًا خامًا.
      // إسطبلي (العطل 56، D-131): والملغاة تظهر بحالتها كالمصححة، ومبلغهما في عمود «المبلغ قبل الإلغاء أو التصحيح» فلا يدخل مجموع «المبلغ».
      // إسطبلي (D-134، الحكم 2): مجموع «المبلغ» = «الدفعات المستلمة» في الملخص: ما أُلغي بعد إقفال شهره يبقى فيه بمبلغه، وتسويته بالسالب في شهر الإلغاء.
      receipts.map((i) => [
        i.horseName,
        i.ownerName,
        activeReceipt(i) || i.reversalAt ? i.amount : 0,
        activeReceipt(i) || i.reversalAt ? "" : i.amount,
        i.dueDate,
        businessDay(i.collectedAt),
        i.cashAdjustment ? t("correctionAdjustment") : (
          {
            partial: t("partialPayment2"),
            monthly: t("monthlyDues"),
            arrears: t("overduePayment"),
          } as Record<string, string>
        )[i.paymentType] || t("previousPaymentReceived"),
        (
          {
            bank: t("bankTransfer"),
            cash: t("cash"),
            card: t("card"),
            other: t("other"),
          } as Record<string, string>
        )[i.method] || "",
        i.advanceAmount || 0,
        i.notes || "",
        i.cashAdjustment ? t("correctionAdjustment") : receiptStatusLabel(i.status),
        i.sourceReceiptId || i.correctsReceiptId || "", i.changeReason || "", businessDay(i.changedAt), i.changedByName || "",
      ]).concat(visitorReceipts.map(({ account, row: p, day, cents, settled }) => ["", account.displayName, cents / 100, "", "", day, settled ? t("correctionAdjustment") : t("visitorPayments"),
        ({ bank: t("bankTransfer"), transfer: t("bankTransfer"), cash: t("cash"), card: t("card"), other: t("other") } as Record<string, string>)[p.method] || "", 0, "",
        settled ? t("correctionAdjustment") : t("visitorPayments"), p.id, "", "", ""])),
    ],
    [
      t("inventory"),
      [
        t("item"),
        t("purchaseUnit3"),
        t("balance2"),
        t("alertLevel"),
        t("purchaseUnitPrice"),
        t("feedUnit"),
        t("feedUnitsPerPurchaseUnit"),
        t("feedUnitPrice"),
      ],
      s.mealTypes.map((m) => [
        m.name,
        displayUnit(m.unit),
        closed?.summary?.stockQuantities ? Number(closed.summary.stockQuantities[m.id] || 0) : stockQuantityAt(live, m.id, month),
        m.minThreshold,
        m.pricePerUnit,
        displayUnit(feedingMeasure(m).unit),
        feedingMeasure(m).unitsPerPurchaseUnit,
        feedingUnitPrice(m),
      ]),
    ],
    [
      t("expenses"),
      [
        t("expense"),
        t("valuePerOccurrence"),
        t("frequency"),
        t("allocation"),
        t("category"),
        t("exportText1", {value1: displayMonth(month)}),
      ],
      expenses.map((e) => [
        datedName(savedName(e.name, e), e),
        e.cost,
        expenseFrequencyLabel(e.frequency),
        expenseIsShared(e) ? t("allActiveHorses") : t("selectedHorses"),
        isFeedPurchase(s, e)
          ? t("stockPurchaseExcludedFromUsageCosts")
          // إسطبلي (العطل 81، D-017): «على المالك» تكلفة ومعها استرداد بمبلغها، وسطرها مستقل عن «التشغيل» في الملخص.
          : ownerExpense(e) ? t("ownerBilledIncludedInCosts") : cashCategory(e) === "salary" ? t("salariesIncludedInCosts") : t("operationsIncludedInCosts"),
        monthlyExpense(e, month),
      ]),
    ],
  ];
  sheets.push([
    // إسطبلي (العطل 85): التوزيع كما حُفظ مع الدفعة، واسم الورقة يقول ذلك: قد يتغيّر ما تغطيه بعدها (بند أُلغي، أو نقل ملكية).
    t("paymentAllocations"),
    [t("receipt3"), t("horses"), t("owner"), TERMS.collectionDate, t("dueDate"), t("type"), t("amount2")],
    s.income.filter((i) => receiptStands(i, end) && receiptDay(i) <= end).flatMap((i) =>
      (i.allocations || []).map((x: any) => [
        i.id,
        i.horseName,
        i.ownerName,
        businessDay(i.collectedAt),
        x.dueDate,
        x.kind === "boarding" ? t("boardingFees") : x.kind === "opening" ? openingItemName(x) : datedName(savedName(receiptItem(x, live.expenses).name), source(i.horseId, x)),
        x.amount,
      ]),
    ),
  ]);
  sheets.push([
    t("paymentsReceivedAndAdjustments"),
    [t("receipt3"), t("horses"), t("owner"), TERMS.collectionDate, t("amount2"), t("type"), t("linkedReceipt")],
    receiptCash(s).filter(i => businessDay(i.collectedAt) <= end).map(i => [i.id, i.horseName, i.ownerName, businessDay(i.collectedAt), i.amount,
      i.cashAdjustment || i.cashRecognitionAt ? t("correctionAdjustment") : t("paymentReceived"),
      i.sourceReceiptId || i.correctsReceiptId || ""]),
  ]);
  sheets.push([
    t("feedingPlan2"),
    [t("horses"),t("item"),t("category"),t("quantity3"),t("frequency"),t("monthlyDates")],
    s.horses.flatMap(h=>feedingAtDate(h,month+"-31").map(plan=>{
      const meal=s.mealTypes.find(m=>m.id===plan.mealTypeId);
      const dates=scheduledFeedingDates(plan,month);
      const frequency=plan.frequency==="weekly" ? t("weekly") : plan.frequency==="monthly" ? (plan.timesPerMonth===1?t("onceAMonth"):t("severalTimesAMonth")) : t("daily");
      return [h.name,meal?.name || t("itemUnavailable"),meal?.itemKind==="supply"?t("horseSupplies2"):t("feed2"),
        formatQuantity(plan.quantity)+" "+displayUnit(feedingMeasure(meal || {}).unit),frequency,dates.length?dates.join(t("label")):t("datesNeeded")];
    })),
  ]);
  const report=reportData(live,month);
  // إسطبلي (العطل 29): اسم الإسطبل داخل الملف، أول سطر تحت العنوان.
  sheets.unshift([t("financialSummary"),[report.title,t("sar3")],[[t("stable"),stableNameOf(s)],...report.lines.map(([label,value])=>[label,value ?? t("breakdownUnavailable")])]]);
  sheets.push([
    t("expensePayments2"),
    [
      t("expense"),
      t("amount2"),
      TERMS.expensePaymentDate,
      t("periodCovered3"),
      t("status"),
      t("note"),
      t("reasonForCancellation"),
    ],
    s.expensePayments
      .filter(
        // إسطبلي (D-132): سداد مصروف أُلغي لا يظهر في التصدير؛ أثره في سجل السداد وسجل العمليات.
        (p) => !p.expenseCancelledAt && (paymentPeriod(p) === month || String(p.paidAt).slice(0, 7) === month),
      )
      .map((p) => [
        datedName(savedName(p.expenseName, p), source("", p)),
        p.amount,
        p.paidAt,
        paymentPeriod(p),
        p.status === "void" ? t("cancelled4") : t("paid3"),
        p.notes || "",
        p.voidReason || "",
      ]),
  ]);
  sheets.push([
    t("paymentsByPeriod"),
    [
      t("expense"),
      t("periodCommitment"),
      t("paymentForPeriod"),
      t("unpaid"),
      t("billedTo"),
    ],
    expenses.map((e) => { const of = isSupplierBill(e) ? supplierBill(s, e) : undefined, bill = of?.period === month ? of : undefined; return [
      // شراء آجل: إجمالي فاتورته الصحيح وما دُفع منها. وتسوية تصحيحها داخله، فلا تُعد غير مسددة وحدها (D-139).
      datedName(savedName(e.name, e), e) + (bill && e.supplier ? ` · ${e.supplier}${e.invoiceNumber ? ` · ${e.invoiceNumber}` : ""}` : ""),
      bill ? bill.total : monthlyExpense(e, month),
      bill ? bill.paid : expensePaid(s, e.id, month),
      bill ? bill.remaining : e.payLater ? 0 : Math.max(0, monthlyExpense(e, month) - expensePaid(s, e.id, month)),
      // إسطبلي (العطل 56): فاتورة دفعها مالك الخيل مباشرة ليست على الإسطبل.
      ownerPaidDirect(e) ? t("ownerPaidDirectly") : Object.keys(e.allocations || {}).length
        ? t("ownerBilledExpenses")
        : t("stable"),
    ]; }),
  ]);
  for (const [name, headers, rows] of sheets) {
    if (!rows.length) continue;
    const sheet = book.addWorksheet(name, {
      views: [{ rightToLeft: direction === "rtl", state: "frozen", ySplit: 1 }],
    });
    sheet.addRow(headers);
    rows.forEach((r) => sheet.addRow(r));
    // Retain actual numeric cell values for formulas and sorting. Only their display changes.
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      row.eachCell((cell, columnNumber) => {
        if (typeof cell.value !== "number") return;
        const header = headers[columnNumber - 1];
        const unitPrice = header.toLowerCase().includes(t("price4"));
        // إسطبلي (الجولة ٢٥): «دخل الخيل» و«صافي الخيل» عمودان ماليان بعد توحيد الاسم.
        const monetary = language === "en" ? /SAR|fee|payment|outstanding|cost|expense|total|income|result|\bnet\b|amount|value|commitment|dues|paid|^services$/i.test(header) :
          /ر\.س|رسوم|^الخدمات$|تحصيل|متبقي|تكلفة|مصروفات|إجمالي|الدخل|دخل|صافي|نتيجة|المبلغ|القيمة|قيمة|دفعة مقدّمة|التزام|سداد|المتبقي/.test(
            header,
          );
        cell.numFmt = unitPrice
          ? "#,##0.00######;-#,##0.00######;0.00"
          : monetary
            ? "#,##0.00;-#,##0.00;0.00"
            : "#,##0.########;-#,##0.########;0";
        cell.alignment = { ...cell.alignment, readingOrder: "ltr" };
      });
    });
    sheet.columns.forEach((c) => (c.width = 24));
    // إسطبلي (الجولة ٣٢، B-33، الصف 116 «الذهبي مرفوض»): لونا رأس الجدول من brand.json (ورق على حبر الفاتح)، لا قيمة مكتوبة هنا.
    sheet.getRow(1).font = { bold: true, color: { argb: excelColor(BRAND.colors.light.paper) } };
    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: excelColor(BRAND.colors.light.ink) },
    };
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: Math.max(1, rows.length + 1), column: headers.length },
    };
  }
  if (!book.worksheets.length) {
    const sheet = book.addWorksheet(t("report4"));
    sheet.addRow([t("noDataAvailable")]);
  }
  return save(
    new Blob([(await book.xlsx.writeBuffer()) as ArrayBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    exportName(stableNameOf(s), t("reportFile"), month) + ".xlsx",
  );
}
/** يعيد نص النتيجة (مكان الملف) لتعرضه الشاشة. */
async function save(blob: Blob, name: string): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    return deliverFile(name, BRAND.latinName, {
      exists: (path) => Filesystem.stat({ path, directory: Directory.Documents }).then(() => true, () => false),
      keep: (path) => Filesystem.writeFile({ path, data: base64, directory: Directory.Documents, recursive: true }),
      share: async (kept) => {
        // مجلد لكل عملية مشاركة: كشفان باسم واحد (مالكان متطابقا الاسم) لا يقع أحدهما على الآخر، فالرابط الأول لا يقرأ كشف الثاني؛ والاسم عند المستلم كما هو.
        const name = crypto.randomUUID() + "/" + kept;
        const file = await Filesystem.writeFile({ recursive: true, ...sharedFile(name), data: base64, directory: Directory.Cache });
        await Share.share({ title: t("reportMonth",{month:BRAND.name}), files: [file.uri] });
      },
    });
  } else {
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return t("fileDownloading", { name });
  }
}
/** `logo` في PDF: شعار الإسطبل المفتوح (data URL)، أو فارغ إن لم يرفعه. */
export async function exportPdf(s: State, month: string,saved?:Row,logo="") {
  const report=reportData(s,month,saved);
  const blocks: PrintBlock[] = [{ columns: [{ title: t("description2"), share: .68 }, { title: t("amount2"), share: .32, end: true }],
    rows: report.lines.map(([label,value])=>[label,value==null?t("breakdownUnavailable"):displayAmount(value)+t("sar2")]) }];
  return writePdf(blocks,report.title,[t("printedOn2")+businessDay(new Date().toISOString())],exportName(stableNameOf(s), t("reportFile"), month),{name:stableNameOf(s),logo});
}
export async function exportSavedExcel(s:State, month:string,saved:Row) {
  const report=reportData(s,month,saved);
  const {default:ExcelJS}=await import("exceljs");
  const book=new ExcelJS.Workbook();
  const sheet=book.addWorksheet(t("savedCopy2"),{views:[{rightToLeft:direction === "rtl"}]});
  sheet.addRow([report.title,t("sar3")]);
  sheet.addRow([t("stable"),stableNameOf(s)]);
  sheet.addRows(report.lines.map(([label,value])=>[label,value ?? t("breakdownUnavailable")]));
  sheet.getColumn(1).width=45;sheet.getColumn(2).width=24;sheet.getColumn(2).numFmt="#,##0.00";
  sheet.addRow([t("printedOn"),businessDay(new Date().toISOString())]);
  return save(new Blob([(await book.xlsx.writeBuffer()) as ArrayBuffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),exportName(stableNameOf(s), t("savedReportFile"), month)+".xlsx");
}
/** `internal`: ملف الإسطبل بتكلفة التغذية والمستلزمات (D-027)، مستقل عن كشف مالك الخيل واسمه وعنوانه يقولان إنه للإسطبل (D-015). */
export async function exportStatement(s: State, ownerId: string, day: string, format: "Excel" | "PDF", horseId?: string, internal = false, logo = "") {
  const groups = internal ? [feedCostRows(s, ownerId, day, horseId)] : statementGroups(s, ownerId, day, horseId), rows = groups.flat();
  const headers = internal ? [t("horses"),t("description2"),t("date"),t("amount2")] : [t("horses"),t("description2"),t("date"),t("amount2"),FINANCE.settled,FINANCE.remaining,t("status")];
  // إسطبلي (العطل 29): الإسطبل والمالك في اسم الملف وداخله.
  const stable = stableNameOf(s), owner = ownerNameOf(s, ownerId), title = internal ? t("feedCostStableOnly") : FINANCE.statement;
  const filename = exportName(stable, internal ? t("feedCostFile") : t("statementFile"), owner, horseId ? s.horses.find(h => h.id === horseId)?.name || horseId : t("allHorsesFile"), day);
  if (format === "PDF") {
    return writePdf(statementBlocks(groups, internal),title,[isolated(t("fileOwner",{name:owner}))+" · "+isolated(day)],filename,{name:stable,logo});
  }
  const {default: ExcelJS} = await import("exceljs");
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(internal ? t("feedCostFile") : FINANCE.statement,{views:[{rightToLeft:direction === "rtl",state:"frozen",ySplit:5}]});
  sheet.addRows([[title],[t("stable"),stable],[t("horseOwner"),owner],[t("date"),day]]);
  sheet.addRow(headers);
  sheet.addRows(rows);
  sheet.columns.forEach(column => { column.width = 24; });
  for (const column of [4,5,6]) sheet.getColumn(column).numFmt = "#,##0.00";
  for (const row of [1,5]) sheet.getRow(row).font = {bold:true};
  return save(new Blob([(await book.xlsx.writeBuffer()) as ArrayBuffer],{
    type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),filename + ".xlsx");
}
/** خانة في سطر PDF باتجاهها وحدها (العطل 90): السطر نص واحد، فكان رقم سند يبدأ برقم («63729913-6fea-…») ينقسم وأوله يلتصق بالتاريخ المجاور. الخانة كلها معزولة، وكل
 *  رقم أو معرّف أو تاريخ داخلها يُقرأ من اليسار كما كُتب (ومعه علامته «−50.00»). الرموز لا تُرسم. */
export const isolated = (cell: string) => "\u2068" + cell.replace(/\u2066[^\u2069]*\u2069|[+\-−]?[A-Za-z0-9](?:[ A-Za-z0-9.,:/_()&'+\-]*[A-Za-z0-9%])?/g,
  (run) => run.startsWith("\u2066") ? run : "\u2066" + run + "\u2069") + "\u2069";
/** صورة جاهزة للرسم، أو null إن لم تُحمَّل خلال 4 ثوانٍ: الملف يخرج بنصه كاملًا ولو غاب الشعار أو تعطلت الشبكة. */
async function picture(src: string) {
  if (!src || typeof Image === "undefined") return null;
  const image = new Image();
  image.src = src;
  return Promise.race([image.decode().then(() => image, () => null), new Promise<null>((done) => setTimeout(done, 4000, null))]);
}
/** إسطبلي (D-135، أمجد ٢٤ ديسمبر): الملف صادر من الإسطبل، فشعاره واسمه في رأسه، وشعار إسطبلي صغير في آخر كل صفحة. */
async function writePdf(blocks: PrintBlock[], title: string, about: string[], filename: string, stable: { name: string; logo: string }) {
  await document.fonts.ready;
  // الرسم على اللوحة لا ينتظر وزنًا لم يُرسم بعد في الصفحة.
  await Promise.all([400, 600].map((weight) => document.fonts.load?.(`${weight} 24px "Readex Pro"`, "كشف 1") ?? null));
  const [mark, brand] = await Promise.all([picture(stable.logo), picture(BRAND_SITE_LOGO.light)]);
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF(), canvas = document.createElement("canvas"), C = BRAND.colors.light;
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext("2d")!, rtl = direction === "rtl", edge = rtl ? 1170 : 70;
  const pages = layoutPrint(blocks, (text, font) => { ctx.font = font; return ctx.measureText(text).width; });
  const tones = { ink: C.ink, muted: "#F4ECE3", bad: C.danger }; // إسطبلي (T-141، سرج): muted لعناوين الأعمدة وحدها، وهي فوق شريط القهوة
  for (const [page, marks] of pages.entries()) {
    if (page) pdf.addPage();
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, 1240, 1754);
    ctx.direction = direction;
    // صورة بارتفاع `height` من جهة البداية على بُعد `from` من الحافة، بنسبتها الأصلية.
    const draw = (image: HTMLImageElement, from: number, top: number, height: number) => {
      const width = height * image.naturalWidth / image.naturalHeight;
      ctx.drawImage(image, rtl ? edge - from - width : edge + from, top, width, height);
      return width;
    };
    const beside = mark ? draw(mark, 0, 60, Math.min(150, 220 * mark.naturalHeight / mark.naturalWidth)) + 28 : 0, head = rtl ? edge - beside : edge + beside;
    ctx.textAlign = "start";
    ctx.fillStyle = C.ink;
    ctx.font = 'bold 44px "Readex Pro"';
    ctx.fillText(isolated(stable.name || title), head, 105, 1100 - beside);
    ctx.font = '30px "Readex Pro"';
    [stable.name && title, ...about].filter(Boolean).forEach((line, i) => ctx.fillText(line, head, 158 + i * 44, 1100 - beside));
    for (const m of marks) {
      if (m.kind === "band") { ctx.fillStyle = "#3A2516"; ctx.fillRect(70, m.y, 1100, m.height); }
      else if (m.kind === "line") { ctx.fillStyle = m.strong ? C.edge : C.line; ctx.fillRect(70, m.y - 1, 1100, m.strong ? 3 : 1); }
      else { ctx.font = m.font; ctx.textAlign = m.align; ctx.fillStyle = tones[m.tone]; ctx.fillText(isolated(m.text), rtl ? edge - m.x : edge + m.x, m.y); }
    }
    ctx.fillStyle = C.ink;
    ctx.textAlign = "start";
    ctx.font = '26px "Readex Pro"';
    ctx.fillText(t("issuedThrough",{brand:isolated(rtl ? BRAND.name : BRAND.latinName)}), brand ? (rtl ? edge - draw(brand, 0, 1622, 90) - 18 : edge + draw(brand, 0, 1622, 90) + 18) : edge, 1680);
    ctx.textAlign = "end";
    ctx.fillText(t("pageNumber",{number:displayNumber(page + 1)}), rtl ? 70 : 1170, 1680);
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 210, 297);
  }
  return save(pdf.output("blob"), filename + ".pdf");
}
