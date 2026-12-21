import { sharedFile } from "./shared-file";
import { displayUnit } from "./display-unit";
import { direction,language,t } from "./i18n";
import {reportData} from "./report-data";
import type {Row} from "../functions/src/domain";
import { FINANCE } from "./i18n/finance";
import { statementRows } from "./statement-export";
// إسطبلي (الجولة ٢٥): لا قيمة خام في الملف (boarding، monthly، collected)؛ الكلمات نفسها التي في الشاشة وباللغة المختارة.
import { BRAND } from "./brand";
import { statusLabels, expenseFrequencyLabel, receiptStatusLabel } from "./record-labels";
import { TERMS } from "./terms";
import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { State } from "./service";
import { businessDay } from "../functions/src/dates";
import { receiptCash, activeReceipt } from "../functions/src/receipt-cash";
import {
  displayAmount,
  displayMonth,
  displayNumber,
  formatQuantity,
} from "./format";
import {

  horseFinance,
  expensePaid,
} from "../functions/src/finance";
import {

  monthlyExpense,
  expenseIsShared,
  isFeedPurchase,
} from "../functions/src/estimates";
import { feedingAtDate, scheduledFeedingDates, feedingMeasure, feedingUnitPrice } from "../functions/src/feeding";
export async function exportExcel(
  s: State,
  month: string,
  includeFinancials = false,
) {
  const closed = includeFinancials
    ? s.financialPeriods.find((p) => p.id === month && p.closed)
    : undefined;
  if (closed?.basis) s = { ...s, ...closed.basis };
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  book.creator = BRAND.name;
  const sheets: [string, string[], unknown[][]][] = [
    [
      t("horses"),
      [
        t("horses"),
        t("owner"),
        t("status"),
        t("registration"),
        t("boardingFees"),
        t("paymentsReceivedThisMonth"),
        FINANCE.horseBalance + t("monthEnd2"),
        ...(includeFinancials
          ? [
              t("feedForHorses"),t("horseSupplies2"),t("usedForHorses"),
              t("operatingExpenses"),
              FINANCE.care,
              FINANCE.horseDue,
              FINANCE.result,
              t("costCompleteness"),
            ]
          : []),
      ],
      s.horses.map((h) => {
        const c = horseFinance(s, h, month);
        return [
          h.name,
          h.ownerName,
          statusLabels()[h.status] || h.status,
          h.registrationNum,
          h.boardingFee,
          c.cash,
          c.outstanding,
          ...(includeFinancials
            ? [
                c.horseFeed ?? t("breakdownUnavailable"),c.horseSupply ?? t("breakdownUnavailable"),c.horseFeed!=null ? c.food : t("breakdownUnavailable"),
                c.other,
                c.total,
                c.revenue,
                c.margin,
                c.complete ? t("complete") : c.missing.join(t("label")),
              ]
            : []),
        ];
      }),
    ],
    [
      t("paymentsReceived"),
      [
        t("horses"),
        t("owner"),
        t("amount2"),
        t("dueDate"),
        TERMS.collectionDate,
        t("paymentType"),
        TERMS.collectionMethod,
        FINANCE.credit + t("recordedAt2"),
        t("note"),
        t("status"), t("originalReceipt"), t("reasonForChange3"), t("changeDate"), t("by"),
      ],
      s.income.map((i) => [
        i.horseName,
        i.ownerName,
        i.amount,
        i.dueDate,
        i.collectedAt,
        (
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
        receiptStatusLabel(i.status),
        i.correctsReceiptId || "", i.changeReason || "", i.changedAt || "", i.changedByName || "",
      ]),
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
        m.currentStock,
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
        t("exportText1", {value1: month}),
      ],
      s.expenses.map((e) => [
        e.name,
        e.cost,
        expenseFrequencyLabel(e.frequency),
        expenseIsShared(e) ? t("allActiveHorses") : t("selectedHorses"),
        isFeedPurchase(s, e)
          ? t("stockPurchaseExcludedFromUsageCosts")
          : t("operationsIncludedInCosts"),
        monthlyExpense(e, month),
      ]),
    ],
  ];
  sheets.push([
    t("paymentAllocations"),
    [t("receipt3"), t("horses"), TERMS.collectionDate, t("dueDate"), t("type"), t("amount2")],
    s.income.filter(activeReceipt).flatMap((i) =>
      (i.allocations || []).map((x: any) => [
        i.id,
        i.horseName,
        businessDay(i.collectedAt),
        x.dueDate,
        x.kind === "boarding" ? t("boarding3") : x.name,
        x.amount,
      ]),
    ),
  ]);
  sheets.push([
    t("paymentsReceivedAndAdjustments"),
    [t("receipt3"), t("horses"), TERMS.collectionDate, t("amount2"), t("type"), t("linkedReceipt")],
    receiptCash(s).map(i => [i.id, i.horseName, businessDay(i.collectedAt), i.amount,
      i.cashAdjustment || i.cashRecognitionAt ? t("correctionAdjustment") : t("paymentReceived"),
      i.sourceReceiptId || i.correctsReceiptId || ""]),
  ]);
  if (includeFinancials)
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
  if (includeFinancials) {
    const report=reportData(s,month);
    sheets.unshift([t("financialSummary"),[report.title,t("sar3")],report.lines.map(([label,value])=>[label,value ?? t("breakdownUnavailable")])]);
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
          (p) => p.period === month || String(p.paidAt).slice(0, 7) === month,
        )
        .map((p) => [
          p.expenseName,
          p.amount,
          p.paidAt,
          p.period,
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
      s.expenses.map((e) => [
        e.name,
        monthlyExpense(e, month),
        expensePaid(s, e.id, month),
        Math.max(0, monthlyExpense(e, month) - expensePaid(s, e.id, month)),
        Object.keys(e.allocations || {}).length
          ? t("ownerBilledExpenses")
          : t("stable"),
      ]),
    ]);
  }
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
        const monetary = language === "en" ? /SAR|fee|payment|outstanding|cost|expense|total|income|result|\bnet\b|amount|value|commitment|dues|paid/i.test(header) :
          /ريال|رسوم|تحصيل|متبقي|تكلفة|مصروفات|إجمالي|الدخل|دخل|صافي|نتيجة|المبلغ|القيمة|قيمة|دفعة مقدّمة|التزام|سداد|المتبقي/.test(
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
    sheet.getRow(1).font = { bold: true, color: { argb: "FFDFC265" } };
    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF171916" },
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
  await save(
    new Blob([(await book.xlsx.writeBuffer()) as ArrayBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `${BRAND.latinName}-${month}.xlsx`,
  );
}
async function save(blob: Blob, name: string) {
  if (Capacitor.isNativePlatform()) {
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    const file = await Filesystem.writeFile({
      ...sharedFile(name),
      data: base64,
      directory: Directory.Cache,
    });
    await Share.share({ title: t("reportMonth",{month:BRAND.name}), files: [file.uri] });
  } else {
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
export async function exportPdf(s: State, month: string,saved?:Row) {
  const report=reportData(s,month,saved);
  const rows=report.lines.map(([label,value])=>label+" · "+(value==null?t("breakdownUnavailable"):displayAmount(value)+t("sar2")));
  await writePdf(rows,report.title,t("printedOn2")+businessDay(new Date().toISOString()),BRAND.latinName+"-"+month);
}
export async function exportSavedExcel(s:State, month:string,saved:Row) {
  const report=reportData(s,month,saved);
  const {default:ExcelJS}=await import("exceljs");
  const book=new ExcelJS.Workbook();
  const sheet=book.addWorksheet(t("savedCopy2"),{views:[{rightToLeft:direction === "rtl"}]});
  sheet.addRow([report.title,t("sar3")]);
  sheet.addRows(report.lines.map(([label,value])=>[label,value ?? t("breakdownUnavailable")]));
  sheet.getColumn(1).width=45;sheet.getColumn(2).width=24;sheet.getColumn(2).numFmt="#,##0.00";
  sheet.addRow([t("printedOn"),businessDay(new Date().toISOString())]);
  await save(new Blob([(await book.xlsx.writeBuffer()) as ArrayBuffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),BRAND.latinName+"-saved-"+month+".xlsx");
}
export async function exportStatement(s: State, ownerId: string, day: string, format: "Excel" | "PDF", horseId?: string) {
  const rows = statementRows(s, ownerId, day, horseId);
  const headers = [t("horses"),t("description2"),t("date"),t("amount2"),FINANCE.settled,FINANCE.remaining,t("status")];
  const filename = BRAND.latinName+"-" + day + "-" + (horseId || "horses");
  if (format === "PDF") {
    return writePdf(rows.map(row => row.map((v,i) => v === "" ? "" : (i >= 4 ? headers[i] + " " : "") +
      (typeof v === "number" ? displayAmount(v) : v)).filter(Boolean).join(" | ")),FINANCE.statement,day,filename);
  }
  const {default: ExcelJS} = await import("exceljs");
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(FINANCE.statement,{views:[{rightToLeft:direction === "rtl",state:"frozen",ySplit:1}]});
  sheet.addRow(headers);
  sheet.addRows(rows);
  sheet.columns.forEach(column => { column.width = 24; });
  for (const column of [4,5,6]) sheet.getColumn(column).numFmt = "#,##0.00";
  sheet.getRow(1).font = {bold:true};
  await save(new Blob([(await book.xlsx.writeBuffer()) as ArrayBuffer],{
    type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),filename + ".xlsx");
}
async function writePdf(rows: string[], title: string, period: string, filename: string) {
  await document.fonts.ready;
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF();
  for (let page = 0; page < Math.max(1,Math.ceil(rows.length / 24)); page++) {
    if (page) pdf.addPage();
    const canvas = document.createElement("canvas");
    canvas.width = 1240;
    canvas.height = 1754;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = BRAND.colors.light.paper;
    ctx.fillRect(0, 0, 1240, 1754);
    ctx.direction = direction;
    const edge = direction === "rtl" ? 1170 : 70;
    ctx.textAlign = "start";
    ctx.fillStyle = BRAND.colors.light.ink;
    ctx.font = 'bold 48px "Noto Sans Arabic"';
    ctx.fillText(`${BRAND.name} — ${title}`, edge, 100);
    ctx.font = '28px "Noto Sans Arabic"';
    ctx.fillText(period, edge, 165);
    rows
      .slice(page * 24, page * 24 + 24)
      .forEach((r, i) => ctx.fillText(r, edge, 250 + i * 55, 1100));
    ctx.fillText(t("pageNumber",{number:displayNumber(page + 1)}), edge, 1680);
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 210, 297);
  }
  await save(pdf.output("blob"), filename + ".pdf");
}
