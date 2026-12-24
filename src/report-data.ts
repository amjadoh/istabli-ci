import { language,translate,type Language } from "./i18n";
import type { ar } from "./i18n/ar";
import { FINANCE, FINANCE_EN } from "../functions/src/finance-terms";
import type {Row,State} from "../functions/src/domain";
import {financialSummary,monthMovement} from "../functions/src/finance";
import {businessDay} from "../functions/src/dates";

const stockLabels:Record<string,keyof typeof ar>={activateStock:"confirmStockAndEnableDeductions",valueStock:"approveStockValue",correctStock:"correctExcessStock"};
export function stockAdjustmentLabel(row:{key?:string;label?:string}, locale:Language=language) {
  const key=stockLabels[row.key || ""];
  return key ? translate(locale,key) : row.label ?? "—";
}
export function reportTitle(month:string, day:string, closed:boolean, savedAt?:string, locale:Language=language) {
  const t = translate.bind(null,locale);
  // إسطبلي (الجولة ٢٥): أرقام لاتينية كبقية التواريخ والمبالغ في البطاقة نفسها (كان «٢٠٢٦ · ٣٠ نوفمبر» فوق «2,929.30»).
  const date=(d:string,options:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat(locale==="ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-US-u-ca-gregory-nu-latn",{...options,timeZone:"Asia/Riyadh"}).format(new Date(d+"T12:00:00Z"));
  const title=t("reportMonth",{month:date(month+"-01",{month:"long",year:"numeric"})});
  if(savedAt && businessDay(savedAt)) return title+t("savedOn")+date(businessDay(savedAt),{day:"numeric",month:"long"});
  // إسطبلي (D-018، قرار أمجد ٢١ ديسمبر): «حتى تاريخ» يوم العرض والطباعة.
  if(month===day.slice(0,7)) return title+t("viewed")+date(day,{day:"numeric",month:"long"});
  return title+(closed?"":t("notClosed"));
}
/** حصص الملاك السابقين لخيل انتقلت ملكيته (financialSummary). تقرير محفوظ قبلها بلا حصص: كما حُفظ. */
export const previousOwnersOf=(h:Row):{ownerName:string;outstanding:number;credit:number}[]=>h.previousOwners || [];
export function reportCredits(horses:Row[] = [], locale:Language=language): [string,number][] {
  // إسطبلي (الجولة الخامسة، البند 18): مقدّمة كل مالك باسمه.
  return horses.filter(h=>!h.privateHorse).flatMap(h=>[
    ...(h.advanceCredit>0 ? [[h.name+" · "+(locale==="ar"?FINANCE:FINANCE_EN).credit,h.advanceCredit] as [string,number]] : []),
    ...previousOwnersOf(h).filter(x=>x.credit>0).map(x=>[h.name+translate(locale,"previousOwnerCredit",{owner:x.ownerName}),x.credit] as [string,number])]);
}
/** المقبوض من الزوار في الشهر. تقرير محفوظ قبل D-110 فيه «visitors» نقدًا بس. */
const visitorCashOf=(movement?:Row|null):number|null|undefined=>movement ? (movement.visitorCash ?? movement.visitors) : movement;
export function reportData(state:State,month:string,saved?:Row,locale:Language=language) {
  const t = translate.bind(null,locale);
  const closed=state.financialPeriods.some(p=>p.id===month && p.closed);
  const f=saved ? saved.summary : financialSummary(state,month);
  const movement=saved ? f.movement : monthMovement(state,month,f);
  // إسطبلي (D-017): الإيرادات والتكاليف تشمل «مصروفات على المالك» (استرداد وتكلفة بنفس المبلغ). تقرير محفوظ بالنسخة ٢ قبل D-017
  // حفظها خارج الاثنين، فتنضاف لهما بنفس المبلغ والصافي كما حُفظ. والنسخة ١ كانت تشملها أصلًا.
  const legacyCharge=saved && f.reportVersion===2 && movement && !movement.recoveriesIncluded ? -Number(f.recoveries || 0) : 0;
  const c=f.consumption;
  const lines:[string,number|null][]=[
    [t("revenue"),movement?.revenue==null ? null : movement.revenue-legacyCharge],[t("boardingFees"),f.expected],[t("services"),f.services],
    // إسطبلي (الجولة ٣٠، ق-1): رسوم أشهر مقفلة يُعترف بها في هذا الشهر، سطر مستقل يظهر حين يوجد.
    ...(Number(f.priorBoarding || 0) > 0 ? [[t("priorMonthsBoarding"),f.priorBoarding] as [string,number]] : []),
    // إسطبلي (الجولة ٣١، م٤): «خدمات عن أشهر سابقة» سطر مستقل.
    ...(Number(f.priorServices || 0) > 0 ? [[t("priorMonthsServices"),f.priorServices] as [string,number]] : []),[t("visitors2"),movement?.visitors],
    [t("ownerBilledExpenses"),f.recoveries],[t("costs2"),movement?.cost==null ? null : movement.cost-legacyCharge],[t("salaries2"),f.salary],
    [t("operations2"),f.salary!=null ? Math.round((f.other-f.salary)*100)/100 : null],
    [t("feedAndSupplies2"),c ? Math.round((c.feed+c.manual+(c.countDifference||0))*100)/100 : null],
    [t("feedForHorses"),c?.horseFeed],[t("horseSupplies2"),c?.horseSupply],[t("usedForHorses"),c?.feed],
    [t("manualUse3"),c?.manual],[t(Number(c?.countDifference)<0 ? "countSurplusLowersCost" : "countDifference"),c?.countDifference],[t("monthlyNet"),movement?.net],
    [t("opening2"),f.openingStockValue],[t("bought2"),f.invoicePurchases],...(Array.isArray(f.stockAdjustments) ? f.stockAdjustments.map((r:{key?:string;label?:string;value:number})=>[stockAdjustmentLabel(r,locale),r.value] as [string,number]) : []),[t("inStock4"),f.stockValue],
    // إسطبلي (D-110): النقد بتاريخ الدفع («دفعات الزوار»)، والإيراد فوق بشهر الموعد.
    [t("visitorPayments"),visitorCashOf(movement)],
    [t("paymentsReceived"),visitorCashOf(movement)!=null ? Math.round((f.collected+visitorCashOf(movement)!)*100)/100 : null],
    [t("paymentsOut"),f.paid],[t("netCash"),visitorCashOf(movement)!=null ? Math.round((f.cashBalance+visitorCashOf(movement)!)*100)/100 : null],
  ];
  lines.push(...reportCredits(f.horses,locale));
  if(!c && f.total!=null) lines.push([t("savedTotalCost"),f.total]);
  for(const h of f.horses || []) {
    const detail=c?.byHorse?.[h.id];
    lines.push([h.name+t("boarding5"),h.expected],[h.name+t("services2"),h.serviceExpected],
      ...(Number(h.priorBoarding || 0) > 0 ? [[h.name+" · "+t("priorMonthsBoarding"),h.priorBoarding] as [string,number]] : []),
      ...(Number(h.priorServices || 0) > 0 ? [[h.name+" · "+t("priorMonthsServices"),h.priorServices] as [string,number]] : []),
      // إسطبلي (مراجعة الجولة ٣٠، ن-1): لا سطر «دخل الخيل» بجانب أجزائه؛ «رسوم الإيواء» و«الخدمات» (والأشهر السابقة) كالبطاقة.
      [h.name+t("ownerBilledExpenses2"),h.recoveredExpected],[h.name+t("outstanding5"),h.outstanding],
      ...previousOwnersOf(h).filter(x=>x.outstanding>0).map(x=>[h.name+t("previousOwnerOutstanding",{owner:x.ownerName}),x.outstanding] as [string,number]),
      [h.name+t("feedForHorses2"),c?.byHorse ? (detail?.feed || 0)/100 : null],
      [h.name+t("horseSupplies3"),c?.byHorse ? (detail?.supply || 0)/100 : null],
      [h.name+t("usedForHorses3"),c?.horseCents ? (c.horseCents[h.id] || 0)/100 : null]);
  }
  return {title:saved && !businessDay(saved.createdAt) ? t("report3")+month+t("saveDateUnavailable2") : reportTitle(month,businessDay(new Date().toISOString()),closed,saved?.createdAt,locale),lines};
}
