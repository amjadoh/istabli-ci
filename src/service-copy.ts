import { t,language } from "./i18n";
import * as services from "../functions/src/services";
import type { Row } from "../functions/src/domain";
import type { Schedule } from "../functions/src/service-schedule";
import { countPhrase, displayAmount } from "./format";
import { savedName } from "./item-names";
export const DAY_NAMES=[t("sunday"),t("monday"),t("tuesday"),t("wednesday"),t("thursday"),t("friday"),t("saturday")];
// إسطبلي: اسم اليوم المختصر في شبكة أيام الحجز. بالعربية كما كان (بلا «ال»)، وبالإنجليزية ثلاثة أحرف حتى لا تخرج الشبكة عن الشاشة.
export const shortDay=(name:string,lang:string)=>lang==="ar"?name.replace("ال",""):name.slice(0,3);
export const DAY_SHORT=DAY_NAMES.map(name=>shortDay(name,language));
export const SERVICE_UNITS={session:{label:t("sessionUnit")},time:{label:t("occurrence")},day:{label:t("dayUnit")}};
export const DURATION_LABELS:Record<number,string>={30:t("halfHour"),60:t("oneHour"),90:t("ninetyMinutes")};
export const BOOKING_STATUS:typeof services.BOOKING_STATUS={pending:t("awaitingConfirmation"),confirmed:t("confirmedStatus"),attended:t("attended"),no_show:t("noShow"),cancelled:t("cancelledStatus"),late_cancelled:t("lateCancelled"),rejected:t("declined")};
export const unitLabel=(unit:unknown)=>SERVICE_UNITS[unit as keyof typeof SERVICE_UNITS]?.label || t("occurrence");
/** إسطبلي (الجولة ٣٢، C-06، الصف 67: «حسب عدد المرات» و«100 لكل جلسة»): وحدة سعر الخدمة من مفتاح واحد في كل الشاشات:
 *  «لكل جلسة» للحجز، و«شهريًا» للشهرية، وما يُحسب حسب عدد المرات بوحدته: «لكل جلسة» أو «لكل يوم» أو «لكل مرة» (العطل 39: كانت وحدته «جلسة» وسعره
 *  «لكل مرة»). لا «الجلسة» ولا «بالشهر» ولا «/ وحدة». */
const priceUnit=(s:Row)=>s.kind==="booking"?"session":s.billing==="monthly"?"month":s.unit==="session"||s.unit==="day"?s.unit:"time";
export const unitText=(s:Row)=>t(({session:"perSessionUnit",month:"monthlyUnit",day:"perDayUnit",time:"perUseUnit"} as const)[priceUnit(s) as "time"]);
/** «{المبلغ} ر.س لكل جلسة» / «… لكل مرة» / «… شهريًا»؛ المبلغ بمنزلتين كبقية التطبيق. */
export const priceText=(s:Row,amount:unknown)=>
  t(({session:"amountPerSession",month:"amountMonthly",day:"amountPerDay",time:"amountPerUse"} as const)[priceUnit(s) as "time"],{amount:displayAmount(amount)});
/** إسطبلي (العطل 71): موعد مجدول بلا مبلغ: سببه بدل «0.00 ر.س». "" لما له مبلغ أو أُلغي. */
export const zeroChargeNote=(c:Row)=>c.source!=="scheduled" || c.cancelled || Number(c.amount)>0 ? "" : c.pending ? t("pendingConfirmationScheduled")
  : c.coveredBy ? t("chargeCoveredByRecord") : c.billing==="monthly" ? t("fixedMonthly") : "";
export function chargeLabel(c:Row){return savedName(c.name)+(Number(c.quantity)>1?" ("+countPhrase(Number(c.quantity),services.countUnit(c.unit))+")":"");}
export const timeLeftText=(hours:number)=>hours>=1?t("timeHours",{hours:Math.floor(hours)}):t("timeMinutes",{minutes:Math.max(1,Math.round(hours*60))});
export function scheduleLabel(s?:Schedule|null){return s?s.days.map(d=>DAY_NAMES[d]).join(language==="ar"?"، ":", ")+" · "+s.time+" · "+t(s.mode==="auto"?"autoService":"confirmService"):"";}
export function policyDisplay(policy:services.BookingPolicy,price:number,who:"owner"|"visitor"){
  if(language==="ar") return services.policyWording(policy.text);
  const canonical=services.bookingPolicy({id:"",policy},price,who);
  if(canonical.text!==services.policyWording(policy.text)) return policy.text;
  const {freeHours:hours,noShow,percent}=policy;
  const move=hours===0?t("moveAnytime"):t("moveDeadline",{hours});
  if(!(price>0))return t(who==="owner"?"policyFreeOwner":"policyFreeVisitor")+" "+move;
  const fee=noShow==="full"?t("fullFee"):noShow==="none"?t("noFee"):t("percentFee",{percent});
  // إسطبلي (D-020): رسمين: الإلغاء المتأخر وعدم الحضور كل واحد بسطره.
  if(policy.late){
    const rule=(r:{noShow:string;percent?:number})=>r.noShow==="full"?t("ruleFullFee"):r.noShow==="none"?t("ruleNoFee"):t("rulePercentFee",{percent:r.percent??0});
    return t("cancelDeadline",{hours})+" "+move+" "+t("twoFeesLine",{late:rule(policy.late),noShow:rule(policy)});
  }
  return t("cancelDeadline",{hours})+" "+move+" "+fee;
}
