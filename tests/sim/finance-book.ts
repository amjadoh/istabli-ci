// دفتر مستقل للأحداث الخام. لا يعتمد على حالة التطبيق أو تسوياته أو أي دالة حساب فيه.
import { lastDay, shiftMonth, type Entry } from "./finance-events";
const cents = (n: number) => Math.round(n * 100);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
type Due = {
  key: string;
  month: string;
  due: string;
  amount: number;
  kind: "boarding" | "expense" | "service";
};
type Horse = {
  owner: string;
  entry: string;
  exit?: string;
  daily: boolean;
  dueAtStart: boolean;
  privateHorse: boolean;
  feeding: Record<string,number>;
  rates: {
    month: string;
    fee: number;
  }[];
};
type Cost = {
  id: string;
  month: string;
  amount: number;
  salary: boolean;
  recurring: boolean;
  horse?: string;
};
type Receipt = {
  horse: string;
  month: string;
  amount: number;
  old: number;
  parts: {
    key: string;
    amount: number;
  }[];
};
type Invoice = {
  meal: string;
  month: string;
  quantity: number;
  amount: number;
};
export class FinanceBook {
  horses = new Map<string, Horse>();
  costs: Cost[] = [];
  services = new Map<string, {
    price: number;
    visitorPrice?: number;
    percent: number;
  }>();
  subscriptions = new Map<string, {month:string; prices:Record<string,number>}[]>();
  monthlyServices = new Set<string>();
  bookings = new Map<string, {
    horse: string;
    price: number;
    visitorPrice?: number;
    percent: number;
  }>();
  charges: {
    key: string;
    horse: string;
    month: string;
    amount: number;
  }[] = [];
  /** إسطبلي (D-110): رسوم الزوار إيراد شهر الموعد (الجلسة يوم حضورها، ورسوم عدم الحضور يومها). */
  visitorCharges: { month: string; amount: number }[] = [];
  receipts = new Map<string, Receipt>();
  invoices = new Map<string, Invoice>();
  paid: {
    month: string;
    amount: number;
  }[] = [];
  issued = 0;
  // إسطبلي: نسعّر الصرف اليدوي من أرصدة الفواتير في الدفتر المستقل، بالهللة.
  manualCost = new Map<string,number>();
  manualUse = new Map<string,{quantity:number; cents:number}>();
  feedingThrough = "";
  activeFeed = new Set<string>();
  units = new Map<string,number>();
  feedUsed: {
    meal: string;
    day: string;
    horse: string;
    quantity: number;
    value: number;
  }[] = [];
  unpostedFeedBefore(day: string, meal: string) {
    let quantity = 0;
    for (let t = Date.parse(this.feedingThrough) + 86400000; t < Date.parse(day); t += 86400000) {
      const d = new Date(t).toISOString().slice(0, 10);
      for (const h of this.horses.values())
        if (h.entry <= d && (!h.exit || h.exit >= d))
          quantity += h.feeding[meal] || 0;
    }
    return quantity;
  }
  settleFeed(before: string) {
    if (!this.feedingThrough)
      return;
    for (let t = Date.parse(this.feedingThrough) + 86400000; t < Date.parse(before); t += 86400000) {
      const day = new Date(t).toISOString().slice(0, 10);
      for (const [id, h] of this.horses) {
        if (day < h.entry || (h.exit && h.exit < day))
          continue;
        for (const meal of this.activeFeed) {
          const quantity = (h.feeding[meal] || 0) / (this.units.get(meal) || 1);
          if (!quantity) continue;
          const invoice = [...this.invoices.values()].find(x => x.meal === meal)!;
          this.feedUsed.push({day,horse:id,meal,quantity,value:Math.round(invoice.amount * quantity / invoice.quantity)});
        }
      }
      this.feedingThrough = day;
    }
  }
  monthsSaved = new Map<string, ReturnType<FinanceBook["summary"]>>();
  savedHorseFigures = new Map<string, Map<string, ReturnType<FinanceBook["horseFigures"]>>>();
  closingNet = new Map<string, number>();
  constructor(readonly first: string) { }
  post(e: Entry) {
    const d = e.data, month = e.day.slice(0, 7), id = e.id || e.requestId;
    if (!e.by && !["owner.save", "service.save", "booking.create"].includes(e.action))
      this.settleFeed(e.day);
    switch (e.action) {
      case "stock.reconcile":
        this.activeFeed.add(id);
        this.feedingThrough = e.day;
        break;
      case "horse.save": {
        const prev = this.horses.get(id);
        const horse: Horse = prev || { owner: d.ownerId, privateHorse:d.status === "private", feeding:Object.fromEntries(d.feeding.map((f:{mealTypeId:string;quantity:number})=>[f.mealTypeId,f.quantity])), entry: d.entryDate, daily: d.billingPolicy === "per_day", dueAtStart: d.paymentTiming === "start", rates: [] };
        // إسطبلي (الجولة ٣٠، ق-3، approved-decisions.md:130): رسوم خيل قائم تغيّرت تسري من الشهر المختار، وافتراضيًا من الشهر القادم.
        const last = prev?.rates.at(-1)?.fee;
        const from = prev && last !== undefined && last !== cents(d.boardingFee) ? d.feeFromMonth || shiftMonth(month, 1) : month;
        horse.rates = [...horse.rates.filter((r) => r.month < from), { month: from, fee: cents(d.boardingFee) }];
        this.horses.set(id, horse);
        break;
      }
      case "horse.checkout":
        this.horses.get(id)!.exit = d.exitDate;
        break;
      case "expense.save":
        this.costs.push({ id, month: d.startMonth || month, amount: cents(d.cost), salary: d.expenseCategory === "salary",
          recurring: d.frequency === "monthly", horse: d.chargedTo === "owner" ? d.horseIds[0] : undefined });
        break;
      case "expense.pay":
        this.paid.push({ month: d.paidAt.slice(0, 7), amount: cents(d.amount) });
        break;
      case "stock.purchase":
        this.invoices.set(e.requestId, { meal: id, month, quantity: d.amount, amount: cents(d.total) });
        break;
      case "stock.purchase.correct":
        Object.assign(this.invoices.get(id)!, { quantity: d.amount, amount: cents(d.total) });
        break;
      case "stock.move": {
        this.issued += d.amount;
        let left = d.amount;
        for (const [lot, invoice] of this.invoices) {
          if (invoice.meal !== id || left <= 0) continue;
          const used = this.manualUse.get(lot) || {quantity:0,cents:0};
          const available = invoice.quantity-used.quantity;
          if (!available) continue;
          const take = Math.min(left,available);
          const cost = Math.round((invoice.amount-used.cents)*take/available);
          this.manualUse.set(lot,{quantity:used.quantity+take,cents:used.cents+cost});
          this.manualCost.set(month,(this.manualCost.get(month)||0)+cost);
          left -= take;
        }
        if(left) throw Error("تجاوز الصرف كمية الفواتير");
        break;
      }
      case "horse.services.save": {
        const history = this.subscriptions.get(id) || [];
        const prices = Object.fromEntries(d.services.filter((x:{serviceId:string})=>this.monthlyServices.has(x.serviceId)).map((x:{serviceId:string;price:number})=>[x.serviceId,cents(x.price)]));
        this.subscriptions.set(id,[...history.filter(v=>v.month!==month),{month,prices}]);
        break;
      }
      case "service.save":
        if (d.billing === "monthly") this.monthlyServices.add(id);
        this.services.set(id, { price: cents(d.ownerPrice ?? d.price), visitorPrice: cents(d.visitorPrice ?? d.price), percent: d.policy?.percent || 0 });
        break;
      case "service.record":
        this.charges.push({ key: "service_charge_" + e.requestId, horse: d.horseId, month, amount: this.services.get(d.serviceId)!.price * d.quantity });
        break;
      case "booking.create":
        this.bookings.set(id, { horse: d.horseId, ...this.services.get(d.serviceId)! });
        break;
      case "booking.attendance":
      case "booking.cancel": {
        const b = this.bookings.get(id)!;
        if (!b.horse) {
          const price = b.visitorPrice ?? b.price;
          // الإلغاء قبل المهلة مجاني: الحدث يذكر الرسوم المتوقعة (expectedFee).
          const fee = d.attended ? price : e.action === "booking.cancel" && d.expectedFee !== undefined ? cents(d.expectedFee) : Math.round(price * b.percent / 100);
          if (fee > 0) this.visitorCharges.push({ month, amount: fee });
          break;
        }
        const kind = e.action === "booking.cancel" ? "late_cancel" : d.attended ? "session" : "no_show";
        this.charges.push({ key: "service_charge_booking_" + kind + "_" + id, horse: b.horse, month, amount: d.attended ? b.price : Math.round(b.price * b.percent / 100) });
        break;
      }
      case "income.void":
        this.receipts.delete(id);
        break;
      case "income.correct":
      case "income.pay": {
        const original = this.receipts.get(id), horse = original?.horse || id;
        if (original)
          this.receipts.delete(id);
        const amount = cents(d.amount), paymentMonth = d.paidAt.slice(0, 7);
        const parts: Receipt["parts"] = [];
        let left = amount, old = 0;
        for (const item of this.statement(horse, e.day).items) {
          const selected = d.paymentType === "monthly" ? item.month === paymentMonth :
            d.paymentType === "arrears" ? d.periods.includes(item.month) : item.month <= paymentMonth;
          if (!selected || !left || !item.remaining)
            continue;
          const allocated = Math.min(left, item.remaining);
          parts.push({ key: item.key, amount: allocated });
          left -= allocated;
          if (item.month < paymentMonth)
            old += allocated;
        }
        this.receipts.set(e.requestId, { horse, month: paymentMonth, amount, old, parts });
        break;
      }
      case "finance.snapshot":
        this.monthsSaved.set(d.month, this.summary(e.day));
        this.savedHorseFigures.set(d.month, new Map([...this.horses.keys()].map(id => [id, this.horseFigures(id, e.day)])));
        this.closingNet.set(d.month, sum([...this.horses.keys()].map(id => {
          const a = this.account(id, e.day);
          return a.outstanding - a.credit;
        })));
        break;
      case "owner.save":
        break;
      case "meal.save":
        this.units.set(id,Number(String(d.unit).match(/(\d+) كجم/)?.[1]) || 1);
        break;
      case "finance.rollover": break;
      default: throw Error("حدث بلا قاعدة في الدفتر: " + e.action);
    }
  }
  lines(id: string, horizon: string) {
    const h = this.horses.get(id)!, result: Due[] = [];
    for (let m = this.first; m <= horizon.slice(0, 7); m = shiftMonth(m, 1)) {
      // إسطبلي (D-106، قرار أمجد ٢١ ديسمبر): يوم الخروج ما ينحسب؛ آخر يوم إقامة اليوم اللي قبله.
      const last = h.exit ? new Date(Date.parse(h.exit + "T12:00:00Z") - 86400000).toISOString().slice(0, 10) : "";
      const end = lastDay(m), from = h.entry > m + "-01" ? h.entry : m + "-01", to = last && last < end ? last : end;
      if (!h.privateHorse && from <= to && from <= horizon) {
        const plan = this.subscriptions.get(id)?.filter(x=>x.month<=m).at(-1);
        for (const [service,amount] of Object.entries(plan?.prices || {}))
          result.push({key:"service_"+service+"_"+m,month:m,due:h.dueAtStart?m+"-01":end,amount,kind:"service"});
        const days = (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
        const rate = h.rates.filter(r => r.month <= m).at(-1)!.fee;
        result.push({ key: "boarding_" + m + h.entry.slice(7), month: m, due: h.dueAtStart ? m+"-01" : end, amount: h.daily ? Math.round(rate * days / Number(end.slice(8))) : rate, kind: "boarding" });
      }
      for (const e of this.costs.filter(c => c.horse === id && c.month === m))
        result.push({ key: "expense_" + e.id, month: m, due: end, amount: e.amount, kind: "expense" });
      for (const c of this.charges.filter(c => c.horse === id && c.month === m))
        result.push({ key: c.key, month: m, due: end, amount: c.amount, kind: "service" });
    }
    return result;
  }
  statement(id: string, day: string) {
    const lines = this.lines(id, lastDay(day.slice(0, 7))).sort((a, b) => a.due.localeCompare(b.due) || a.key.localeCompare(b.key));
    const receipts = [...this.receipts.values()].filter(r => r.horse === id);
    const paid = sum(receipts.map(r => r.amount));
    const booked = new Map<string, number>();
    for (const r of receipts)
      for (const part of r.parts)
        booked.set(part.key, (booked.get(part.key) || 0) + part.amount);
    const items = lines.map(l => ({ ...l, remaining: l.amount - Math.min(l.amount, booked.get(l.key) || 0) }));
    let credit = paid - sum(items.map(l => l.amount - l.remaining));
    for (const l of items) {
      const offset = Math.min(credit, l.remaining);
      credit -= offset;
      l.remaining -= offset;
    }
    return { items, paid, credit };
  }
  horseFigures(id: string, day: string) {
    const month = day.slice(0, 7), end = lastDay(month);
    const eligible = [...this.horses].filter(([, h]) => h.entry <= end && (!h.exit || h.exit >= month + "-01")).map(([key]) => key).sort();
    const costs = this.costs.filter(c => c.month === month || c.recurring && c.month < month);
    const days = (key: string) => {
      const h = this.horses.get(key)!, from = h.entry > month + "-01" ? h.entry : month + "-01";
      const last = h.exit ? new Date(Date.parse(h.exit + "T12:00:00Z") - 86400000).toISOString().slice(0, 10) : end, to = last < end ? last : end;
      return to < from ? 0 : Math.round((Date.parse(to + "T12:00:00Z") - Date.parse(from + "T12:00:00Z")) / 86400000) + 1;
    };
    const totalDays = sum(eligible.map(days));
    const other = sum(costs.map(c => {
      if (c.horse)
        return c.horse === id ? c.amount : 0;
      if (!(totalDays > 0)) return 0;
      // إسطبلي (G-04، D-115، قرار أمجد ٢١ ديسمبر): التكلفة المشتركة بأيام وجود كل خيل في الشهر (يوم الدخول يُحسب ويوم الخروج لا، D-106)،
      // وخيول مالك الإسطبل تأخذ نصيبها. الباقي بالهللة لأكبر كسر، وعند التساوي للأسبق ترتيبًا. كان: بالتساوي على كل خيل حاضر في الشهر.
      const parts = eligible.map((key, i) => ({ key, i, base: Math.floor(c.amount * days(key) / totalDays), rest: c.amount * days(key) % totalDays }));
      let left = c.amount - sum(parts.map(p => p.base));
      for (const p of [...parts].sort((x, y) => y.rest - x.rest || x.i - y.i)) {
        if (left <= 0) break;
        p.base++; left--;
      }
      return parts.find(p => p.key === id)?.base || 0;
    }));
    const food = sum(this.feedUsed.filter(x => x.horse === id && x.day.startsWith(month)).map(x => x.value));
    const { items, credit } = this.statement(id, day), period = items.filter(i => i.month === month);
    const expected = sum(period.filter(i => i.kind === "boarding").map(i => i.amount));
    const recoveredExpected = sum(period.filter(i => i.kind === "expense").map(i => i.amount)), serviceExpected = sum(period.filter(i => i.kind === "service").map(i => i.amount));
    const revenue = expected + serviceExpected, total = other - recoveredExpected + food;
    const cash = sum([...this.receipts.values()].filter(r => r.horse === id && r.month === month).map(r => r.amount));
    const boardingOutstanding = sum(items.filter(i => i.kind === "boarding").map(i => i.remaining)), extrasOutstanding = sum(items.filter(i => i.kind !== "boarding").map(i => i.remaining));
    return { expected, recoveredExpected, serviceExpected, revenue, total, food, other:other-recoveredExpected, margin: revenue - total, cash, advanceCredit: credit, boardingOutstanding, extrasOutstanding, outstanding: boardingOutstanding + extrasOutstanding };
  }
  account(id: string, day: string) {
    const month = day.slice(0, 7), { items: lines, paid, credit } = this.statement(id, day);
    let arrears = 0, dueNow = 0, upcoming = 0, overdue = 0;
    for (const l of lines) {
      const left = l.remaining;
      if (l.month < month)
        arrears += left;
      else if (l.due <= day)
        dueNow += left;
      else
        upcoming += left;
      if (l.due < day)
        overdue += left;
    }
    return { charged: sum(lines.map(l => l.amount)), paid, credit, arrears, dueNow, upcoming, overdue, outstanding: arrears + dueNow + upcoming };
  }
  summary(day: string) {
    const month = day.slice(0, 7), costs = this.costs.filter(c => c.month === month || (c.recurring && c.month < month));
    const horses = [...this.horses.keys()];
    const lines = horses.flatMap(id => this.lines(id, lastDay(month))).filter(l => l.month === month);
    const expected = sum(lines.filter(l => l.kind === "boarding").map(l => l.amount));
    const recoveries = sum(lines.filter(l => l.kind === "expense").map(l => l.amount));
    const services = sum(lines.filter(l => l.kind === "service").map(l => l.amount));
    // إسطبلي: مصروفات المالك تُفصل من طرفي النتيجة، والصرف اليدوي محسوب من دفتر الدفعات المستقل.
    const revenue = expected + services;
    const salaryPlan = sum(costs.filter(c => c.salary).map(c => c.amount)), otherPlan = sum(costs.filter(c => !c.salary).map(c => c.amount));
    const purchases = sum([...this.invoices.values()].filter(i => i.month === month).map(i => i.amount));
    const salaryPaid = sum(this.paid.filter(p => p.month === month).map(p => p.amount));
    const receipts = [...this.receipts.values()].filter(r => r.month === month), collected = sum(receipts.map(r => r.amount)), collectedArrears = sum(receipts.map(r => r.old));
    const accounts = horses.map(id => this.account(id, day));
    const oldOwner = sum(accounts.map(a => a.arrears)), currentOwner = sum(accounts.map(a => a.dueNow + a.upcoming));
    const plannedPayments = salaryPlan + otherPlan + purchases, paid = purchases + salaryPaid;
    let oldUnpaid = 0;
    for (let m = this.first; m < month; m = shiftMonth(m, 1)) {
      oldUnpaid += sum(this.costs.filter(c => c.month === m || (c.recurring && c.month < m)).map(c => c.amount)) - sum(this.paid.filter(p => p.month === m).map(p => p.amount));
    }
    const feeding = sum(this.feedUsed.filter(x => x.day.startsWith(month)).map(x => x.value));
    const total=feeding+salaryPlan+otherPlan-recoveries+(this.manualCost.get(month)||0);
    const visitors = sum(this.visitorCharges.filter(c => c.month === month).map(c => c.amount));
    return { feeding, total, operatingBalance: revenue-total, visitors, expected, recoveries, services, revenue, collected, collectedArrears, collectedCurrent: collected - collectedArrears,
      other: otherPlan + salaryPlan-recoveries, otherPlan:otherPlan-recoveries, salaryPlan, purchases, plannedPayments, cost: plannedPayments, paid, inventoryPaid: purchases, salaryPaid, otherPaid: 0,
      cashBalance: collected - paid, fundingBalance: revenue + recoveries - plannedPayments, coverageDifference: collected - plannedPayments,
      outstanding: oldOwner + currentOwner, oldOwner, currentOwner, ownerBalance: oldOwner + currentOwner, currentUnpaid: salaryPlan + otherPlan - salaryPaid, oldUnpaid };
  }
  stock(meal:string) {
    const purchased = sum([...this.invoices.values()].filter(i=>i.meal===meal).map(i=>i.quantity));
    const fed = sum(this.feedUsed.filter(use=>use.meal===meal).map(use=>use.quantity));
    return purchased-fed-(meal==="seed-feed-barley"?this.issued:0);
  }
}
