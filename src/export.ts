import {feedCostSummary} from "./feed-cost-summary";
import { FINANCE } from "../functions/src/finance-terms";
import { statementRows } from "./statement-export";
import { BRAND } from "./brand";
import { TERMS } from "./terms";
import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { State } from "./service";
import { businessDay } from "../functions/src/dates";
import { receiptCash, activeReceipt, visitorCash } from "../functions/src/receipt-cash";
import {
  displayAmount,
  displayMonth,
  displayNumber,
  formatQuantity,
} from "./format";
import {
  monthMovement, financialSummary,
  horseFinance,
  expensePaid,
} from "../functions/src/finance";
import {
  horseCost,
  monthlyExpense,
  expenseIsShared,
  isFeedPurchase,
} from "../functions/src/estimates";
import { feedingMeasure, feedingUnitPrice } from "../functions/src/feeding";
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
      "الخيل",
      [
        "الخيل",
        "المالك",
        "الحالة",
        "التسجيل",
        "رسوم الإيواء",
        "التحصيل خلال الشهر",
        FINANCE.horseBalance + " · نهاية الشهر",
        ...(includeFinancials
          ? [
              FINANCE.recordedFeed, FINANCE.plannedFeed, "تسوية تكلفة سابقة", "علف محفوظ بلا تفصيل",
              "مصروفات التشغيل",
              FINANCE.care,
              FINANCE.horseDue,
              FINANCE.result,
              "اكتمال التكلفة",
            ]
          : []),
      ],
      s.horses.map((h) => {
        const c = horseFinance(s, h, month);
        const costs = includeFinancials ? feedCostSummary([c]).rows : [];
        return [
          h.name,
          h.ownerName,
          h.status,
          h.registrationNum,
          h.boardingFee,
          c.cash,
          c.outstanding,
          ...(includeFinancials
            ? [
                ...[FINANCE.recordedFeed,FINANCE.plannedFeed,"تسوية تكلفة سابقة","علف محفوظ بلا تفصيل"].map(name => costs.find(row => row.name === name)?.amount || 0),
                c.other,
                c.total,
                c.revenue,
                c.margin,
                c.complete ? "مكتملة" : c.missing.join("، "),
              ]
            : []),
        ];
      }),
    ],
    [
      "التحصيل",
      [
        "الخيل",
        "المالك",
        "المبلغ",
        "الاستحقاق",
        TERMS.collectionDate,
        "نوع الدفعة",
        TERMS.collectionMethod,
        FINANCE.credit + " وقت التسجيل",
        "الملاحظة",
        "الحالة", "السند الأصلي", "سبب التغيير", "تاريخ التغيير", "بواسطة",
      ],
      s.income.map((i) => [
        i.horseName,
        i.ownerName,
        i.amount,
        i.dueDate,
        i.collectedAt,
        (
          {
            partial: "سداد جزئي",
            monthly: "مستحق الشهر",
            arrears: "سداد المتأخر",
          } as Record<string, string>
        )[i.paymentType] || "تحصيل سابق",
        (
          {
            bank: "تحويل",
            cash: "نقدًا",
            card: "بطاقة",
            other: "أخرى",
          } as Record<string, string>
        )[i.method] || "",
        i.advanceAmount || 0,
        i.notes || "",
        i.status === "void" ? "ملغاة" : i.status === "replaced" ? "تم تصحيحها" : i.status,
        i.correctsReceiptId || "", i.changeReason || "", i.changedAt || "", i.changedByName || "",
      ]),
    ],
    [
      "المخزون",
      [
        "الصنف",
        "وحدة الشراء",
        "الرصيد",
        "حد التنبيه",
        "سعر وحدة الشراء",
        "وحدة التغذية",
        "وحدات التغذية في وحدة الشراء",
        "سعر وحدة التغذية",
      ],
      s.mealTypes.map((m) => [
        m.name,
        m.unit,
        m.currentStock,
        m.minThreshold,
        m.pricePerUnit,
        feedingMeasure(m).unit,
        feedingMeasure(m).unitsPerPurchaseUnit,
        feedingUnitPrice(m),
      ]),
    ],
    [
      "المصروفات",
      [
        "المصروف",
        "القيمة لكل تكرار",
        "التكرار",
        "التوزيع",
        "التصنيف",
        `قيمة ${month}`,
      ],
      s.expenses.map((e) => [
        e.name,
        e.cost,
        e.frequency,
        expenseIsShared(e) ? "جميع الخيل النشطة" : "الخيل المحددة",
        isFeedPurchase(s, e)
          ? "شراء علف — خارج تكلفة الاستهلاك"
          : "تشغيل — ضمن التكلفة",
        monthlyExpense(e, month),
      ]),
    ],
  ];
  sheets.push([
    "توزيع الدفعات",
    ["السند", "الخيل", TERMS.collectionDate, "الاستحقاق", "النوع", "المبلغ"],
    s.income.filter(activeReceipt).flatMap((i) =>
      (i.allocations || []).map((x: any) => [
        i.id,
        i.horseName,
        businessDay(i.collectedAt),
        x.dueDate,
        x.kind === "boarding" ? "إيواء" : x.name,
        x.amount,
      ]),
    ),
  ]);
  sheets.push([
    "التحصيل والتسويات",
    ["السند", "الخيل", TERMS.collectionDate, "المبلغ", "النوع", "السند المرتبط"],
    receiptCash(s).map(i => [i.id, i.horseName, businessDay(i.collectedAt), i.amount,
      i.cashAdjustment || i.cashRecognitionAt ? "تسوية تصحيح" : "تحصيل",
      i.sourceReceiptId || i.correctsReceiptId || ""]),
  ]);
  if (includeFinancials)
    sheets.push([
      "برنامج التغذية",
      ["الخيل", "الصنف", "الكمية", "التكرار", "عدد مرات الشهر", "تكلفة الشهر"],
      s.horses.flatMap((h) =>
        horseCost(s, h, month).foodItems.map((x: any) => [
          h.name,
          x.name,
          formatQuantity(x.quantity) + " " + x.unit,
          x.frequency === "monthly" ? "كمية المرة" : "إجمالي يومي",
          x.count,
          x.amount,
        ]),
      ),
    ]);
  if (includeFinancials) {
    const f = financialSummary(s, month);
    const movement=monthMovement(s,month,f);
    sheets.unshift([
      "الملخص المالي",
      ["البيان", "ريال", "الأساس"],
      [
        ["دفعات الزوار", movement.visitors, "الدفعات وتسوياتها في الشهر"],
        ["العلف المستهلك", f.consumption?.feed ?? "", "قيمة الصرف المسجل"],
        ["الصرف اليدوي من المخزون", f.consumption?.manual ?? "", "قيمة المستلزمات والأصناف المصروفة"],
        ["صافي الشهر", movement.net ?? "", "بعد الصرف المسجل والتكاليف التشغيلية"],
        [TERMS.expectedBoarding, f.expected, "وفق سياسة الإيواء المسجلة وأيام الإقامة"],
        [
          "المسترد من الملاك",
          f.recoveries,
          "مصروفات خاصة مستحقة على الملاك",
        ],
        [FINANCE.stableDue, f.revenue, "إيواء ومصروفات تُسترد من الملاك"],
        [
          "تكلفة التشغيل المقدّرة",
          f.total,
          "استهلاك التغذية والتشغيل دون تكرار الشراء",
        ],
        [
          TERMS.operatingResult,
          f.operatingBalance,
          f.incompleteCount
            ? "مبدئي — توجد بيانات تغذية ناقصة"
            : closed
              ? "محفوظ عند إغلاق الشهر"
              : "تقديري ببرنامج الشهر الجاري",
        ],
        ["التحصيل في الشهر", Math.round((f.collected+visitorCash(s,month))*100)/100, "دفعات الملاك والزوار وتسوياتها بتوقيت الرياض"],
        [
          "المدفوعات خلال الشهر",
          f.paid,
          "سداد المصروفات المسجل، باستثناء الملغى",
        ],
        ["مدفوع للمخزون", f.inventoryPaid || 0, "فواتير شراء سُددت"],
        ["مدفوع للرواتب", f.salaryPaid || 0, "سداد فعلي"],
        ["مدفوع لمصروفات أخرى", f.otherPaid ?? f.paid, "سداد فعلي"],
        [
          TERMS.cashDifference,
          f.cashBalance,
          "لا يشمل رصيدًا افتتاحيًا ولا يمثل رصيد البنك",
        ],
        [
          "المتبقي على الملاك",
          f.outstanding,
          "حتى نهاية الشهر، شامل الدورات السابقة",
        ],
        [
          "الالتزامات النقدية المقدّرة",
          f.plannedPayments,
          "تشغيل ومشتريات علف حسب التكرار",
        ],
        [
          "تغطية الالتزامات المتوقعة",
          f.fundingBalance,
          "الإجمالي المتوقع من الملاك ناقص الرواتب والتشغيل ومشتريات العلف حسب التكرار",
        ],
        [
          "مصدر التقرير",
          "",
          closed
            ? "شهر مغلق؛ الأسعار والتفاصيل من أساس الشهر المحفوظ"
            : "شهر مفتوح؛ أرقام مباشرة وقت التصدير",
        ],
      ],
    ]);
    sheets.push([
      "سداد المصروفات",
      [
        "المصروف",
        "المبلغ",
        TERMS.expensePaymentDate,
        "الفترة التي يخصها",
        "الحالة",
        "الملاحظة",
        "سبب الإلغاء",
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
          p.status === "void" ? "ملغى" : "سُدد",
          p.notes || "",
          p.voidReason || "",
        ]),
    ]);
    sheets.push([
      "سداد حسب الفترة",
      [
        "المصروف",
        "التزام الفترة",
        "سداد يخص الفترة",
        "المتبقي",
        "الجهة المتحملة",
      ],
      s.expenses.map((e) => [
        e.name,
        monthlyExpense(e, month),
        expensePaid(s, e.id, month),
        Math.max(0, monthlyExpense(e, month) - expensePaid(s, e.id, month)),
        Object.keys(e.allocations || {}).length
          ? "يُسترد من الملاك"
          : "الإسطبل",
      ]),
    ]);
  }
  for (const [name, headers, rows] of sheets) {
    if (!rows.length) continue;
    const sheet = book.addWorksheet(name, {
      views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }],
    });
    sheet.addRow(headers);
    rows.forEach((r) => sheet.addRow(r));
    // Retain actual numeric cell values for formulas and sorting. Only their display changes.
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      row.eachCell((cell, columnNumber) => {
        if (typeof cell.value !== "number") return;
        const header = headers[columnNumber - 1];
        const unitPrice = header.includes("سعر");
        const monetary =
          /ريال|رسوم|تحصيل|متبقي|تكلفة|مصروفات|إجمالي|الدخل|نتيجة|المبلغ|القيمة|قيمة|مقدم|التزام|سداد|المتبقي/.test(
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
    const sheet = book.addWorksheet("التقرير");
    sheet.addRow(["لا توجد بيانات متاحة"]);
  }
  await save(
    new Blob([(await book.xlsx.writeBuffer()) as ArrayBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `Istabli-${month}.xlsx`,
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
      path: name,
      data: base64,
      directory: Directory.Cache,
    });
    await Share.share({ title: `تقرير ${BRAND.name}`, files: [file.uri] });
  } else {
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
export async function exportPdf(s: State, month: string) {

  const summary=financialSummary(s,month);
  const movement=monthMovement(s,month,summary);
  const rows=[
    "إيرادات الشهر · "+displayAmount(movement.revenue)+" ر.س",
    "الإيواء · "+displayAmount(summary.expected),
    "الخدمات · "+displayAmount(summary.services),
    "المسترد من الملاك · "+displayAmount(summary.recoveries),
    "دفعات الزوار · "+displayAmount(movement.visitors),
    "الرواتب والمصروفات الأخرى · "+displayAmount(summary.other),
    "العلف المستهلك · "+(summary.consumption?displayAmount(summary.consumption.feed):"غير متاح"),
    "الصرف اليدوي من المخزون · "+(summary.consumption?displayAmount(summary.consumption.manual):"غير متاح"),
    movement.net===null?"صافي الشهر غير متاح لعدم اكتمال تكلفة الصرف":"صافي الشهر · "+displayAmount(movement.net)+" ر.س",
    ...s.horses.map(h=>h.name+" | "+(h.ownerName||"ملك خاص")+" | رسوم الإيواء "+displayAmount(h.boardingFee || 0)+" ر.س"),
  ];
  await writePdf(rows,"تقرير الشهر",displayMonth(month),"Istabli-" + month);
}
export async function exportStatement(s: State, ownerId: string, day: string, format: "Excel" | "PDF", horseId?: string) {
  const rows = statementRows(s, ownerId, day, horseId);
  const headers = ["الخيل","البيان","التاريخ","المبلغ",FINANCE.settled,FINANCE.remaining,"الحالة"];
  const filename = "Istabli-" + day + "-" + (horseId || "horses");
  if (format === "PDF") {
    return writePdf(rows.map(row => row.map((v,i) => v === "" ? "" : (i >= 4 ? headers[i] + " " : "") +
      (typeof v === "number" ? displayAmount(v) : v)).filter(Boolean).join(" | ")),FINANCE.statement,day,filename);
  }
  const {default: ExcelJS} = await import("exceljs");
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(FINANCE.statement,{views:[{rightToLeft:true,state:"frozen",ySplit:1}]});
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
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.fillStyle = BRAND.colors.light.ink;
    ctx.font = 'bold 48px "Noto Sans Arabic"';
    ctx.fillText(`${BRAND.name} — ${title}`, 1170, 100);
    ctx.font = '28px "Noto Sans Arabic"';
    ctx.fillText(period, 1170, 165);
    rows
      .slice(page * 24, page * 24 + 24)
      .forEach((r, i) => ctx.fillText(r, 1170, 250 + i * 55, 1100));
    ctx.fillText(`صفحة ${displayNumber(page + 1)}`, 1170, 1680);
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 210, 297);
  }
  await save(pdf.output("blob"), filename + ".pdf");
}
