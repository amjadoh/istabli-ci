import { applyCommand, emptyState, visibleState, type Actor, type State, type Command } from "../../functions/src/domain";
import { accountRevision, horseAccount } from "../../functions/src/accounts";
import { collectionHistory } from "../../functions/src/collection-history";
import { horseFinance } from "../../functions/src/finance";
import { monthlyOverview } from "../../functions/src/monthly-overview";
import { unpaidExpenses } from "../../functions/src/unpaid-expenses";
import { inventorySufficiency, incomeStatement, ownerReceivablesToDate } from "../../functions/src/home-summary";
import { operationalFollowUp } from "../../functions/src/follow-up";
import { bookingPolicy } from "../../functions/src/services";
import { FinanceBook } from "./finance-book";
import { lastDay, shiftMonth, type Entry } from "./finance-events";
export const manager: Actor = { uid: "audit-manager", role: "admin", displayName: "مدير التجربة" };
export const operator: Actor = { uid: "audit-staff", role: "employee", displayName: "موظف التشغيل" };
export const owner = (uid: string): Actor => ({ uid, role: "owner", displayName: "مالك التجربة" });
export function command(s: State, e: Entry): Command {
  const data = { ...e.data };
  if (e.action.startsWith("income.")) {
    const id = e.action === "income.pay" ? e.id : s.income.find(r => r.id === e.id)?.horseId;
    data.expectedRevision = accountRevision(s, s.horses.find(h => h.id === id)!);
  }
  if (e.action === "booking.create")
    data.expectedPolicy = bookingPolicy(s.services.find(x => x.id === data.serviceId)!, data.expectedPrice, data.who === "visitor" ? "visitor" : "owner").text;
  if (e.action === "horse.save" && e.id)
    data.dueDate = s.horses.find(h => h.id === e.id)!.dueDate;
  return { action: e.action, requestId: e.requestId, ...(e.id ? { id: e.id } : {}), data };
}
const fields: Record<string, string> = {
  "expected": "رسوم الإيواء",
  "services": "رسوم الخدمات",
  "recoveries": "المصروفات المستردة",
  "revenue": "الإيراد المستحق",
  "collected": "المحصّل",
  "feeding": "قيمة العلف المستهلك",
  "total": "تكلفة الرعاية",
  "operatingBalance": "نتيجة الرعاية",
  "other": "تكاليف التشغيل",
  "salaryPlan": "الرواتب المستحقة",
  "otherPlan": "تشغيل عدا الرواتب",
  "purchases": "شراء المخزون",
  "cost": "تكلفة الفترة",
  "plannedPayments": "إجمالي تكلفة الفترة",
  "salaryPaid": "الرواتب المدفوعة",
  "paid": "إجمالي المسدد",
  "inventoryPaid": "المدفوع للمخزون",
  "otherPaid": "المدفوع الآخر",
  "cashBalance": "صافي الحركة النقدية",
  "fundingBalance": "صافي الفترة",
  "outstanding": "الباقي الكلي",
  "coverageDifference": "التحصيل ناقص التكاليف",
  "oldOwner": "باقي الأشهر السابقة على الملاك",
  "currentOwner": "باقي الشهر على الملاك",
  "ownerBalance": "باقي حسابات الملاك",
  "oldUnpaid": "التزامات الأشهر السابقة",
  "currentUnpaid": "التزامات الشهر",
  "collectedArrears": "تحصيل متأخرات",
  "collectedCurrent": "باقي تحصيل الشهر",
  "credit": "الرصيد المقدّم",
  "charged": "مجموع بنود الكشف",
  "arrears": "متأخرات الأشهر السابقة",
  "dueNow": "المستحق هذا الشهر حتى اليوم",
  "upcoming": "يستحق لاحقًا",
  "overdue": "متأخر حتى أمس",
  "dueToday": "يستحق اليوم",
  "due": "المستحق حتى اليوم",
  "priorArrears": "متأخرات سابقة",
  "margin": "فائض الخيل",
  "cash": "تحصيل الخيل",
  "serviceExpected": "خدمات الخيل",
  "recoveredExpected": "المحمّل على المالك",
  "food": "علف الخيل",
  "advanceCredit": "الرصيد المقدّم",
  "boardingOutstanding": "باقي الإيواء",
  "extrasOutstanding": "باقي الخدمات والمصروفات",
  "net": "الصافي",
  "operating": "التشغيل والرواتب",
  "priorPeriods": "التزامات سابقة",
  "currentMonth": "التزامات الشهر"
};
export class Reconciliation {
  failures = new Map<string, string>();
  checks = 0;
  constructor(readonly sid: string, readonly book: FinanceBook) { }
  checkOpening(state: State, day: string) {
    const previous = shiftMonth(day.slice(0, 7), -1), want = this.book.closingNet.get(previous);
    if (want === undefined)
      return;
    let net = 0;
    for (const h of state.horses) {
      const a = horseAccount(state, h, day);
      net += Math.round((a.outstanding - a.credit) * 100);
      for (const item of a.items.filter(x => x.dueDate.slice(0, 7) === day.slice(0, 7)))
        net -= Math.round(item.amount * 100);
    }
    this.checks++;
    if (want !== net)
      this.failures.set("ترحيل " + day, `الإسطبل ${this.sid} | رصيد الافتتاح قبل الحركات الجديدة | المتوقع ${want} | المسجل ${net} | ${day} بداية الشهر`);
  }
  verifyAccounts(state: State, day: string, event: string, ownerId?: string) {
    for (const [id, horse] of this.book.horses) {
      if (ownerId && horse.owner !== ownerId)
        continue;
      const h = state.horses.find(x => x.id === id);
      const actual = h ? horseAccount(state, h, day) : undefined;
      const { overdue, ...account } = this.book.account(id, day);
      for (const name of Object.keys(account) as (keyof typeof account)[]) {
        const want = account[name], got = Math.round((actual?.[name] ?? NaN) * 100);
        const key = day.slice(0, 7) + " · " + (ownerId ? "كشف المالك" : "كشف التشغيل") + " · " + id + " · " + fields[name];
        this.checks++;
        if (want !== got && !this.failures.has(key))
          this.failures.set(key, `الإسطبل ${this.sid} | ${key} | المتوقع ${want} | المسجل ${got} | أول فرق ${day} · ${event}`);
      }
    }
  }
  verify(s: State, day: string, event: string) {
    const m = day.slice(0, 7), book = this.book, expected = book.summary(day);
    const eq = (label: string, want: number, actual: number, scale = 100) => {
      this.checks++;
      const got = Math.round(actual * scale), key = m + " · " + label;
      if (got !== want && !this.failures.has(key))
        this.failures.set(key, `الإسطبل ${this.sid} | ${key} | المتوقع ${want} | المسجل ${got} | أول فرق ${day} · ${event}`);
    };
    const subset = (label: string, obj: Record<string, any>, reference: Record<string, number>) => {
      for (const [key, value] of Object.entries(reference))
        eq(label + " · " + (fields[key] || key), value, obj[key]);
    };
    const receipts = s.income.filter(r => !["pending", "replaced", "void"].includes(r.status));
    eq("عدد السندات النشطة", book.receipts.size, receipts.length, 1);
    for (const [id, receipt] of book.receipts) {
      const row = receipts.find(r => r.id === id);
      eq("قيمة السند " + id, receipt.amount, row?.amount ?? NaN);
      eq("المقدّم وقت السند " + id, receipt.amount - receipt.parts.reduce((n, p) => n + p.amount, 0), row?.advanceAmount ?? NaN);
      eq("عدد بنود السند " + id, receipt.parts.length, row?.allocations?.length ?? NaN, 1);
      for (const part of receipt.parts) {
        const allocation = row?.allocations?.find((x: {id:string}) => x.id === part.key);
        eq("توزيع السند " + id + " · " + part.key, part.amount, allocation?.amount ?? NaN);
      }
    }
    // إسطبلي: تطابق مستقل لكل وحدة شراء ولكل كمية تغذية يومية في بذرة العرض.
    for (const meal of new Set(["seed-feed-barley","seed-feed-alfalfa",...book.units.keys()])) {
      eq("رصيد المخزون · "+meal, Math.round(book.stock(meal)*100), s.mealTypes.find(x=>x.id===meal)?.currentStock || 0);
    }
    const inventory = inventorySufficiency(s, day);
    const required = new Set([...book.horses.values()].flatMap(h=>Object.keys(h.feeding)));
    eq("عدد أصناف الكفاية", required.size, inventory.items.length, 1);
    for (const item of inventory.items) {
      let need = 0;
      for (const h of book.horses.values()) {
        const start = [m+"-01", h.entry].sort().at(-1)!, end = [lastDay(m), h.exit || lastDay(m)].sort()[0];
        need += Math.max(0,1+(Date.parse(end)-Date.parse(start))/86400000)*(h.feeding[item.id] || 0);
      }
      const stock = book.stock(item.id)*(book.units.get(item.id) || 1);
      const pending = book.activeFeed.has(item.id) ? book.unpostedFeedBefore(day,item.id) : 0;
      eq("المخزون · احتياج بأجزاء وحدة التغذية من مئة "+item.id,Math.round(need*100),item.need);
      eq("المخزون · المتاح بأجزاء وحدة التغذية من مئة "+item.id,Math.round((stock-pending)*100),item.available);
      eq("المخزون · نسبة التغطية "+item.id,Math.round((stock-pending)*100/need),item.coverage ?? 0,1);
    }
    const forecast = operationalFollowUp(s, day).forecast;
    subset("الحركة الفعلية", forecast.actual, { net: expected.cashBalance, collected: expected.collected, paid: expected.paid });
    subset("التزامات التوقع", forecast.payables, { priorPeriods: expected.oldUnpaid, currentMonth: expected.currentUnpaid, total: expected.oldUnpaid + expected.currentUnpaid });
    // إسطبلي (العطل 51، D-131): التوقع يضم المستحق على الزوار. الدفتر لا يسجل لهم دفعات، فالمستحق كل رسومهم حتى الشهر.
    const visitorsDue = book.visitorCharges.filter((c) => c.month <= m).reduce((n, c) => n + c.amount, 0);
    eq("المستحق على الزوار", visitorsDue, forecast.visitorsDue);
    eq("الحركة المتوقعة", expected.cashBalance + expected.outstanding + visitorsDue - expected.oldUnpaid - expected.currentUnpaid, forecast.projectedMovement);
    const adminView = visibleState(s, manager), emp = visibleState(s, operator);
    // النائب مدير غير أساسي. المساران يمران ببوابة الصفة نفسها في التطبيق.
    const deputy = visibleState(s, { ...manager, uid: "audit-deputy" });
    for (const [label, state] of [["المدير", adminView], ["النائب", deputy]] as const) {
      const f = monthlyOverview(state, m), rows = unpaidExpenses(state, m), part = (old: boolean) => rows.filter((x) => x.historical === old).reduce((n, x) => n + Math.round(x.remaining * 100), 0) / 100;
      // حقول شيلت من النظرة الشهرية لأن ما تعرضها شاشة (T-132 ب). وغير المسدد يُقارن بدالته الواحدة، وأرصدة الملاك بـ«تحصيل الرئيسية» تحته.
      const { collectedArrears: _a, collectedCurrent: _b, otherPlan: _c, cost: _d, coverageDifference: _e, oldOwner: _f, currentOwner: _g, ownerBalance: _h, ...shown } = expected;
      subset(label, { ...f, oldUnpaid: part(true), currentUnpaid: part(false), unpaid: part(true) + part(false) }, shown);
      const net = incomeStatement(state, m, m);
      // إسطبلي: صافي الشهر بعد الاستهلاك الفعلي. تغطية المشتريات ما زالت مفحوصة في fundingBalance.
      // إسطبلي: دفتر الاختبار يضم الصرف اليدوي بالفعل في نتيجة التشغيل.
      // إسطبلي (D-110): وإيراد الزوار بشهر الموعد.
      const operatingNet = expected.operatingBalance + expected.visitors;
      eq(label + " · صافي الشهر", operatingNet, net.net);
      // إسطبلي (D-017، قرار أمجد ٢١ ديسمبر): «مصروفات على المالك» في قائمة الدخل إيراد (استرداد) وتكلفة بنفس المبلغ: الإيراد يزيد بها
      // والصافي ما يتغير، فالهامش = الصافي ÷ (الإيواء والخدمات والزوار والاسترداد). الاسترداد من دفتر الاختبار نفسه (بنود المصروف في الكشف).
      const statementRevenue = expected.revenue + expected.visitors + expected.recoveries;
      eq(label + " · إيراد قائمة الدخل", statementRevenue, net.revenue);
      eq(label + " · مصروفات على المالك في قائمة الدخل", expected.recoveries, net.recoveries);
      eq(label + " · نسبة الهامش بأعشار النقطة المئوية", statementRevenue ? Math.round(operatingNet * 1000 / statementRevenue) : 0, net.margin ?? 0, 10);
    }
    const saved = [...book.monthsSaved].filter(([period]) => period < m).map(([, summary]) => summary);
    const range = incomeStatement(s, book.first, m);
    // إسطبلي (D-017): إيراد قائمة الدخل يضم الاسترداد، و«التشغيل» صافي منه (other في الدفتر)، والاسترداد سطر تكلفة لحاله: الصافي ما يتغير.
    const sums = [...saved, expected].reduce((totals, f) => ({ revenue: totals.revenue + f.revenue + f.visitors + f.recoveries, recoveries: totals.recoveries + f.recoveries,
      operating: totals.operating + f.other, purchases: totals.purchases + f.purchases, net: totals.net + f.revenue + f.visitors - f.other }),
      { revenue: 0, recoveries: 0, operating: 0, purchases: 0, net: 0 });
    // إسطبلي: طرح القيمة التي خرجت فعليًا من دفعات المخزون عبر أشهر الفترة.
    // إسطبلي: مزامنة بداية الشهر تسجل وجبة آخر يوم بعد أخذ لقطة ذلك الشهر.
    for (const use of book.feedUsed) if (use.day.slice(0,7)>=book.first && use.day.slice(0,7)<=m) sums.net -= use.value;
    for (const [period,cents] of book.manualCost) if (period >= book.first && period <= m) sums.net -= cents;
    subset("قائمة دخل الأشهر حتى " + m, range, sums);
    let chargesDue = 0, settled = 0, upcoming = 0, overdue = 0, dueToday = 0;
    const ownerTotals = new Map<string, {
      remaining: number;
      overdue: number;
    }>();
    for (const [id, h] of book.horses) {
      const figures = book.horseFigures(id, day), record = s.horses.find(x => x.id === id);
      if (record)
        subset("تفاصيل الخيل " + id, horseFinance(s, record, m), figures);
      const want = book.account(id, day), { overdue: late, ...statement } = want;
      for (const [label, state] of [["كشف الإدارة", s], ["كشف المالك", visibleState(s, owner(h.owner))], ["كشف التشغيل", emp]] as const) {
        const horse = state.horses.find(x => x.id === id);
        if (!horse) {
          eq(label + " · خيل " + id, 1, 0, 1);
          continue;
        }
        const a = horseAccount(state, horse, day);
        subset(label + " · " + id, a, statement);
        if (label === "كشف المالك") {
          const hf = horseFinance(state, horse, m);
          subset("بطاقة المالك " + id, hf, { revenue: figures.revenue, expected: figures.expected, cash: figures.cash, outstanding: figures.outstanding });
        }
        const items = book.statement(id, day).items;
        eq(label + " · عدد البنود " + id, items.length, a.items.length, 1);
        for (const item of items) {
          const actual = a.items.find(x => x.id === item.key);
          eq(label + " · مبلغ " + item.key + " " + id, item.amount, actual?.amount ?? NaN);
          eq(label + " · متبقي " + item.key + " " + id, item.remaining, actual?.remaining ?? NaN);
        }
        eq(label + " · حفظ المال " + id, want.paid, (a.charged - a.outstanding) + a.credit);
      }
      const assigned = book.lines(id, lastDay(m)).filter(l => l.due <= day).reduce((n, x) => n + x.amount, 0);
      chargesDue += assigned;
      settled += assigned - want.arrears - want.dueNow;
      upcoming += want.upcoming;
      overdue += late;
      dueToday += want.arrears + want.dueNow - late;
      const total = ownerTotals.get(h.owner) || { remaining: 0, overdue: 0 };
      total.remaining += want.outstanding;
      total.overdue += late;
      ownerTotals.set(h.owner, total);
    }
    for (const [id, total] of ownerTotals) {
      const view = visibleState(s, owner(id)), accounts = view.horses.map(h => horseAccount(view, h, day));
      eq("مجموع المالك " + id, total.remaining, accounts.reduce((n, x) => n + x.outstanding, 0));
      eq("متأخر المالك " + id, total.overdue, accounts.flatMap(x => x.items).filter(x => x.dueDate < day).reduce((n, x) => n + x.remaining, 0));
      for (const [i, point] of collectionHistory(view, day).entries()) {
        const period = shiftMonth(m, i - 5);
        const cash = [...book.receipts.values()].filter(r => r.month === period && book.horses.get(r.horse)?.owner === id).reduce((n, r) => n + r.amount, 0);
        eq("تحصيل المالك " + id + " " + period, cash, point.v);
      }
    }
    const r = ownerReceivablesToDate(s, day);
    subset("تحصيل الرئيسية", r, { due: chargesDue, collected: settled, outstanding: chargesDue - settled, priorArrears: expected.oldOwner, upcoming });
    eq("نسبة التحصيل بأعشار النقطة المئوية", chargesDue ? Math.round(settled * 1000 / chargesDue) : 0, r.rate ?? 0, 10);
    subset("مهام موظف التشغيل", operationalFollowUp(emp, day).collectionTotals, { overdue, dueToday, upcoming });
    for (const [i, v] of collectionHistory(s, day).entries()) {
      const period = shiftMonth(m, i - 5), saved = book.monthsSaved.get(period);
      eq("شهر الرسم " + i, Number(period.replace("-", "")), Number(v.m.replace("-", "")), 1);
      eq("تحصيل الرسم " + period, (saved || (period === m ? expected : undefined))?.collected || 0, v.v);
    }
    for (const [period, want] of book.monthsSaved) {
      const snapshot = s.financialReports.find(r => r.id === period)?.summary || {};
      const fields = { expected: want.expected, services: want.services, recoveries: want.recoveries, revenue: want.revenue, collected: want.collected,
        purchases: want.purchases, other: want.other, paid: want.paid, salaryPaid: want.salaryPaid, plannedPayments: want.cost, fundingBalance: want.fundingBalance,
        outstanding: want.outstanding, cashBalance: want.cashBalance };
      subset("التقرير المحفوظ " + period, snapshot, { ...fields, feeding: want.feeding, total: want.total, operatingBalance: want.operatingBalance });
      for (const [id, figures] of book.savedHorseFigures.get(period) || []) {
        const horse = snapshot.horses?.find((h: {
          id: string;
        }) => h.id === id);
        subset("تقرير " + period + " · " + id, horse || {}, figures);
      }
      if (period < m)
        subset("الفترة المغلقة " + period, s.financialPeriods.find(p => p.id === period && p.closed)?.summary || {}, fields);
    }
  }
}
export function calendar(first: string, through: string) {
  const days: string[] = [];
  for (let t = Date.parse(first + "-01"); t <= Date.parse(through); t += 86400000)
    days.push(new Date(t).toISOString().slice(0, 10));
  return days;
}
export function localTrial(first: string, events: Entry[], through = lastDay(shiftMonth(first, 2)), sid = "تجربة", linkedOwner = "audit-owner") {
  let s = emptyState();
  s.owners.push({ id: linkedOwner, displayName: "مالك التجربة" });
  const book = new FinanceBook(first), audit = new Reconciliation(sid, book);
  for (const day of calendar(first, through)) {
    if (day.endsWith("-01"))
      audit.checkOpening(s, day);
    for (const e of events.filter(x => x.day === day)) {
      try {
        s = applyCommand(s, e.by ? owner(linkedOwner) : manager, command(s, e), e.at);
      }
      catch (err) {
        throw Error(sid + " · " + day + " · " + e.requestId + " · " + err);
      }
      book.post(e);
      audit.verify(s, day, e.requestId);
    }
    audit.verify(s, day, "نهاية اليوم");
  }
  return { s, book, audit };
}
