import { t } from "./i18n";
import { ClipboardList, Compass, Home, LogIn, User, Wallet } from "lucide-react";
import { CalendarIcon, HorseHeadIcon, SackIcon } from "./look-sarj";
/** أيقونة «الخيل» في الشريط وقائمة الحساب. */
export const HorseIcon = HorseHeadIcon;

const pages = {
 dashboard: [t("home"),Home], horses:[t("horses"),HorseIcon], inventory:[t("inventory"),SackIcon],
 services:[t("servicesBookings2"),CalendarIcon], expenses:[t("finance"),Wallet], stables:[t("stableDirectory"),Compass],
 more:[t("myAccount"),User], bookings:[t("myBookings"),CalendarIcon], requests:[t("myRequests"),ClipboardList],
 income:[t("paymentsReceived"),Wallet], welcome:[t("welcome"),Home], directory:[t("stableDirectory"),Compass], login:[t("signIn"),LogIn]
} as const;
type Page = keyof typeof pages;
function tabs(role?:string): Page[] {
 if(role==="admin" || role==="employee") return ["dashboard","horses","inventory","services","expenses"];
 if(role==="owner" || role==="viewer") return ["dashboard","horses","stables","services","more"];
 if(role==="visitor") return ["services","bookings","stables","more"];
 return ["welcome","directory","login"];
}
export const isMainTab = (role: string, page: string) => tabs(role).some(key => key === page);
/** إسطبلي (الجولة ٣٠، طلب أمجد ٣ ديسمبر): الصفحة الرئيسية لكل حساب هي أول تبويب في شريطه («الرئيسية» للإدارة والملاك والمشاهد،
 *  و«الخدمات والحجوزات» للزائر)؛ شعار الرأس يفتحها كما يفتحها زرها في الشريط. */
export const homeTab = (role?: string): string => tabs(role)[0];
export function RoleNavigation({role,active,onOpen}:{role?:string;active:string;onOpen:(page:string)=>void}){
 return <nav className="bottom-nav" data-guest={role ? undefined : ""} aria-label={t("mainNavigation")}>{tabs(role).map(key=>{
   const [name,Icon]=pages[key];
   const selected=key===active || (key==="expenses" && ["reports","income"].includes(active));
   return <button key={key} type="button" data-tour-tab={key} className={selected?"active":""}
     aria-current={selected?"page":undefined} onClick={()=>onOpen(key)}>
     <Icon size={22}/><span>{key==="horses" && (role==="owner" || role==="viewer")?t("myHorses"):name}</span></button>;
 })}</nav>;
}
