import { CalendarDays, ClipboardList, Compass, Home, LogIn, Package, User, Wallet } from "lucide-react";
export const HorseIcon = ({ size = 22 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
  >
    <path d="m5 20 2-7-3-2 6-7 3 2 4-3v5c4 4 4 8 2 12M7 13h5l-2 7M10 8h.1" />
  </svg>
);

const pages = {
 dashboard: ["الرئيسية",Home], horses:["الخيل",HorseIcon], inventory:["المخزون",Package],
 services:["الخدمات",CalendarDays], expenses:["المالية",Wallet], stables:["الإسطبلات",Compass],
 more:["حسابي",User], bookings:["حجوزاتي",CalendarDays], requests:["طلباتي",ClipboardList],
 income:["التحصيل",Wallet], welcome:["الترحيب",Home], directory:["دليل الإسطبلات",Compass], login:["الدخول",LogIn]
} as const;
type Page = keyof typeof pages;
function tabs(role?:string): Page[] {
 if(role==="admin" || role==="employee") return ["dashboard","horses","inventory","services","expenses"];
 if(role==="owner") return ["dashboard","horses","stables","services","more"];
 if(role==="visitor") return ["services","bookings","stables","more"];
 if(role==="viewer") return ["dashboard","requests","income","more"];
 return ["welcome","directory","login"];
}
export function RoleNavigation({role,active,onOpen}:{role?:string;active:string;onOpen:(page:string)=>void}){
 return <nav className="bottom-nav" aria-label="التنقل الرئيسي">{tabs(role).map(key=>{
   const [name,Icon]=pages[key];
   const selected=key===active || (key==="expenses" && ["reports","income"].includes(active));
   return <button key={key} type="button" data-tour-tab={key} className={selected?"active":""}
     aria-current={selected?"page":undefined} onClick={()=>onOpen(key)}>
     <Icon size={22}/><span>{key==="horses" && role==="owner"?"خيلي":name}</span></button>;
 })}</nav>;
}
