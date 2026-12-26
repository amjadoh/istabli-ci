import { language, t } from "./i18n";
// إسطبلي (المرحلة ٣): اتصال طبقات ما قبل الدخول بالخادم.
// ما يقرؤه العامة (دليل الإسطبلات وصفحاتها و«عن إسطبلي») يُقرأ مباشرة من النسخة العامة publicStables.
// وكل ما عداه عبر وظائف الخادم: صور الإسطبل، الدعوات، الصفحة العامة، الانضمام كزائر، مشرف المنصة، البلاغات.
import { collection, doc, getDoc, getDocs, limit, orderBy, query, startAfter, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { LAYER_LIMITS, searchKey, searchToken, matchesSearch, DEFAULT_TRANSPARENCY, readTermsDoc, type ReportKind, type PageState, type PublicService, type TermsKind, type TermsEntry } from "../functions/src/layer-text";
import { switchOn, type SwitchChange, type SwitchDoc, type SwitchValues } from "../functions/src/switches";
import type { ControlsData } from "./member-controls-view";
import { layerHandles } from "./service";

export type PublicStable = {
  id: string; name: string; city: string; district: string; description: string; whatsapp: string; website: string;
  logo: number; cover: number; badges: string[]; services: PublicService[]; mapUrl: string; reception?: ""|"open"|"wait"|"full"; receptionDate?:string; boardingPrice?:number|null;
};
export type StableCard = { name: string; city: string; district: string; suspended: boolean; suspensionReason: string; page: string; logo: string; boardingDueTiming?: string };
export type InviteRow = { addressed?:boolean; id: string; role: string; label: string; ownerRecordId: string; expiresAtMs: number; createdAtMs: number; usedByName: string; usedAtMs: number | null };
export type CreatedInvite = { id: string; token: string; role: string; label: string; expiresAtMs: number; stableName: string };
export type PageInfo = {
  page: PageState; cover: string;
  stable: { name: string; city: string; district: string; whatsapp: string; logo: number; suspended: boolean; suspensionReason: string };
  /** إسطبلي: هل في الصفحة المنشورة رقم واتساب الآن (مهما كانت المسودة). */
  liveWhatsapp?: boolean;
};

const NOT_READY = t("connectionUnavailableTryAgain");
async function call<T = any>(name: string, data: Record<string, unknown> = {}): Promise<T> {
  const { functions } = layerHandles();
  if (!functions) throw new Error(NOT_READY);
  return (await httpsCallable(functions, name, { timeout: 60000 })(data)).data as T;
}
function scoped<T = any>(name: string, data: Record<string, unknown> = {}): Promise<T> {
  const { stableId } = layerHandles();
  if (!stableId) throw new Error(t("chooseAStableFirst"));
  return call<T>(name, { ...data, stableId });
}
const imageUrl = (file: Record<string, any> | undefined) =>
  file?.data && typeof file.data.toBase64 === "function" ? `data:${file.contentType};base64,${file.data.toBase64()}` : "";
const publicStable = (id: string, data: Record<string, any>): PublicStable => ({
  id, name: String(data.name || ""), city: String(data.city || ""), district: String(data.district || ""),
  boardingPrice: typeof data.boardingPrice==="number"?data.boardingPrice:null,
  reception: data.reception === "open" || data.reception === "wait" || data.reception === "full" ? data.reception : "", receptionDate:String(data.receptionDate || ""),
  description: String(data.description || ""), whatsapp: String(data.whatsapp || ""), website: String(data.website || ""), mapUrl: String(data.mapUrl || ""),
  logo: Number(data.logo) || 0, cover: Number(data.cover) || 0,
  badges: Array.isArray(data.badges) ? data.badges.map(String) : [],
  services: Array.isArray(data.services) ? data.services.map((x: any) => ({ name: String(x.name || ""), duration: Number(x.duration) || 0, visitorPrice: Number(x.visitorPrice) || 0 })) : [],
});

// ---------- دليل الإسطبلات (بلا تسجيل دخول) ----------
/** نقفز بعد قيمة المدينة كاملة باستخدام فهرس cityKey، فنقرأ وثيقة واحدة لكل مدينة. */
export async function listPublicCities(): Promise<string[]> {
  const { db } = layerHandles();
  if (!db) throw new Error(NOT_READY);
  const cities: string[] = [];
  let last: string | undefined;
  for (;;) {
    const snapshot = await getDocs(query(collection(db, "publicStables"), orderBy("cityKey"),
      ...(last === undefined ? [] : [startAfter(last)]), limit(1)));
    if (snapshot.empty) return cities;
    const { city, cityKey } = snapshot.docs[0].data();
    if (typeof cityKey !== "string" || cityKey === last) throw new Error(NOT_READY);
    if (city) cities.push(String(city));
    last = cityKey;
  }
}
/** صفحة من الإسطبلات المنشورة، مرتبة بالمدينة ثم الاسم. البحث ببداية كلمة من الاسم أو المدينة أو الحي. */
export async function listPublicStables(search: string, after?: unknown, city = ""): Promise<{ items: PublicStable[]; next: unknown | null }> {
  const { db } = layerHandles();
  if (!db) throw new Error(NOT_READY);
  const token = searchToken(search), size = LAYER_LIMITS.directoryPage;
  if (search.trim() && !token) return { items: [], next: null };
  const snapshot = await getDocs(query(
    collection(db, "publicStables"),
    ...(city ? [where("cityKey", "==", searchKey(city))] : []),
    ...(token ? [where("keywords", "array-contains", token)] : []),
    orderBy("cityKey"), orderBy("nameKey"),
    ...(after ? [startAfter(after)] : []),
    limit(size + 1),
  ));
  const docs = snapshot.docs.slice(0, size);
  // إسطبلي: البحث يجري بأطول كلمة غير عامة، وبقية الكلمات تُطابق هنا («إسطبل الريان» لا يعيد كل «إسطبل …»).
  const items = docs.map((d) => publicStable(d.id, d.data())).filter((x) => matchesSearch(search, x.name, x.city, x.district));
  return { items, next: snapshot.docs.length > size ? docs[docs.length - 1] : null };
}
/** ما يتاح للزائر من صفحة أي إسطبل (D-130): مفاتيحه عامة، والمنع في الخادم، فقراءة تعذّرت لا تخفي شيئًا. */
export async function visitorAllowed() {
  const general = await switchDoc("platformPublic/switches").catch(() => undefined);
  return { booking: switchOn("visitBooking", "visitor", general), boarding: switchOn("visitBoarding", "visitor", general) };
}
export async function getPublicStable(id: string): Promise<PublicStable | null> {
  const { db } = layerHandles();
  if (!db) throw new Error(NOT_READY);
  const snapshot = await getDoc(doc(db, "publicStables", id));
  return snapshot.exists() ? publicStable(id, snapshot.data()) : null;
}
const imageCache = new Map<string, Promise<string>>();
/** شعار أو غلاف النسخة المعتمدة (نسخة عامة منفصلة عن الصور الداخلية). */
export function publicImage(id: string, kind: "logo" | "cover", version: number): Promise<string> {
  const { db } = layerHandles();
  if (!db || !version) return Promise.resolve("");
  const key = `${id}/${kind}/${version}`;
  if (!imageCache.has(key))
    imageCache.set(key, getDoc(doc(db, "publicStables", id, "images", kind)).then((s) => imageUrl(s.data())).catch(() => ""));
  return imageCache.get(key)!;
}
/** سطر الشفافية في «عن إسطبلي»: نص المشرف، أو النص الافتراضي إن لم يكتب شيئاً. */
export async function aboutTransparency(): Promise<string> {
  const { db } = layerHandles();
  if (!db) return DEFAULT_TRANSPARENCY;
  try { return String((await getDoc(doc(db, "platformPublic", "about"))).data()?.transparency || "") || DEFAULT_TRANSPARENCY; }
  catch { return DEFAULT_TRANSPARENCY; }
}

// ---------- داخل الإسطبل (عضو) ----------
/** بطاقة الإسطبل لأعضائه: المدينة والحالة والشعار. */
export async function stableCard(stableId: string): Promise<StableCard | null> {
  const { db } = layerHandles();
  if (!db) return null;
  const stable = (await getDoc(doc(db, "stables", stableId))).data();
  if (!stable) return null;
  const logo = Number(stable.logo) ? imageUrl((await getDoc(doc(db, "stables", stableId, "files", "logo"))).data()) : "";
  return {
    name: String(stable.name || ""), city: String(stable.city || ""), district: String(stable.district || ""),
    suspended: stable.status === "suspended", suspensionReason: "",
    page: String(stable.page?.state || "draft"), logo,
    // إسطبلي (الجولة ٢٧): نسخة الخادم من موعد استحقاق رسوم الإيواء، يقرؤها طالب الإيواء (الزائر لا يقرأ الإعدادات).
    boardingDueTiming: ["start", "end", "owner_choice"].includes(stable.boardingDueTiming) ? stable.boardingDueTiming : "",
  };
}
/** شعار إسطبل من إسطبلات الحساب (لشاشة اختيار الإسطبل). نص فارغ إن لم يكن له شعار. */
export async function memberLogo(stableId: string): Promise<string> {
  const { db } = layerHandles();
  if (!db) return "";
  try { return imageUrl((await getDoc(doc(db, "stables", stableId, "files", "logo"))).data()); } catch { return ""; }
}
// إسطبلي: مغادرة الإسطبل المفتوح (عضو غير المدير الأساسي): تُحذف عضويته فيه وحده.
export const leaveStable = () => scoped<{ ok: true }>("manageMember", { action: "leave" });
// إسطبلي: «جرّب ببيانات تجريبية» للمدير الأساسي.
export type SampleStatus = { active: boolean; pending?:boolean; created?: number; edited?: number; removed?: number; kept?: number };
export async function sampleData(action: "fill" | "clear" | "status", progress?: (stage:number)=>void) {
  if(action!=="fill") return scoped<SampleStatus>("sampleData",{action,language});
  const {stableId}=layerHandles();
  if(!stableId) throw new Error(t("chooseAStableFirst"));
  progress?.(1);
  const prepared=await call<{generation:number}>("sampleData",{stableId,action:"prepare",language});
  progress?.(2);
  return call<SampleStatus>("sampleData",{stableId,action:"finish",generation:prepared.generation,language});
}
export const saveStableImage = (kind: "logo" | "cover", image: string | null) => scoped<{ version: number }>("stableImage", { kind, image });

// ---------- روابط الدعوة ----------
// رمز الدعوة يعيده الخادم مرة واحدة عند الإنشاء ولا يحفظه؛ نبقيه في ذاكرة هذه الجلسة فقط ليُنسخ من قائمة الدعوات.
const freshTokens = new Map<string, string>();
export const inviteTokenOf = (inviteId: string) => freshTokens.get(inviteId) || "";
export async function createInvite(data: { recipientEmail?: string; replaceEmail?: boolean; role: string; ownerRecordId?: string; label?: string }): Promise<CreatedInvite> {
  const created = await scoped<CreatedInvite>("stableInvites", { ...data, action: "create" });
  freshTokens.set(created.id, created.token);
  return created;
}
export const listInvites = () => scoped<{ open: InviteRow[]; used: InviteRow[] }>("stableInvites", { action: "list" });
export const revokeInvite = (inviteId: string) => scoped("stableInvites", { action: "revoke", inviteId });
export const previewInvite = (token: string) => call<{ valid: boolean; otherAccount?: boolean; stableName?: string; logo?: string; role?: string; terms?: { text: string; version: number } }>("invitePreview", { token });
/** قبول الدعوة ثم فتح الإسطبل الذي انضم إليه الحساب. */
export async function acceptInvite(token: string, termsVersion = 0) {
  const result = await call<{ stableId: string; stableName: string; role: string; joined: boolean }>("inviteAccept", { token, ...(termsVersion ? { termsVersion } : {}) });
  layerHandles().enter(result.stableId);
  return result;
}

// ---------- الصفحة العامة (مدير الإسطبل) ----------
export const pageInfo = () => scoped<PageInfo>("stablePage", { action: "get" });
export const pageCommand = (action: "save" | "submit" | "withdraw" | "withdrawContact", data: Record<string, unknown> = {}) =>
  scoped("stablePage", { ...data, action });

// ---------- الزائر ----------
/** الانضمام زائراً لإسطبل منشور ثم فتحه. من له عضوية فيه يُفتح له كما هو. */
export async function joinAsVisitor(stableId: string) {
  const result = await call<{ stableId: string; role: string; joined: boolean }>("joinAsVisitor", { stableId });
  layerHandles().enter(stableId);
  return result;
}

// ---------- مشرف المنصة والبلاغات ----------
export const platformCommand = <T = any>(action: string, data: Record<string, unknown> = {}) => call<T>("platformAdmin", { ...data, action });
export const reportMemberships = (stableId?: string) =>
  call<{ members: import("./service").StableMembership[]; pageStatus: "none" | "former" | "blocked" }>("reportProblem", { action:"memberships", ...(stableId ? { stableId } : {}) });
export const reportProblem = (requestId: string, text: string, path: string, kind: ReportKind, destination: "stable" | "platform", stableId?: string, image?:string) =>
  call<{ tracking: string }>("reportProblem", { requestId, text, path, kind, destination, ...(image?{image}:{}), ...(stableId ? { stableId } : {}) });

// ---------- شروط وأحكام الإسطبل ----------
export type StableTerms = Record<TermsKind, TermsEntry>;
export type TermsAcceptance = { id: string; kind: string; version: number; name: string; email: string; action: string; acceptedAt: string };
/** الشروط الحالية لإسطبل (يقرؤها أي أحد: تُعرض قبل الموافقة وفي صفحة الإسطبل). بلا معرّف: الإسطبل المفتوح. */
export async function stableTerms(stableId?: string): Promise<StableTerms> {
  const { db, stableId: current } = layerHandles(), id = stableId || current;
  if (!db || !id) throw new Error(NOT_READY);
  return readTermsDoc((await getDoc(doc(db, "stableTerms", id))).data());
}
export const saveStableTerms = (kind: TermsKind, text: string) => scoped<{ version: number; changed: boolean }>("stableTerms", { action: "save", kind, text });
export const termsAcceptances = () => scoped<{ items: TermsAcceptance[] }>("stableTerms", { action: "acceptances" });

export const askPublicStable=(stableId:string,requestId:string,text:string)=>
  call<{tracking:string}>("reportProblem",{action:"inquiry",stableId,requestId,text,kind:"note",destination:"stable"});
export const deleteOwnAccount = (confirmation: string,stableNames:Record<string,string>={}) => call("deleteAccount", { confirmation,stableNames });

// ---------- التحكم بالأعضاء (D-130) ----------
const switchDoc = async (path: string): Promise<SwitchDoc> => {
  const { db } = layerHandles();
  if (!db) throw new Error(NOT_READY);
  return (await getDoc(doc(db, path))).data() as SwitchDoc;
};
/** مفاتيح الإسطبل المفتوح كما يقرؤها مالكه ونائبه: العام ووثيقة الإسطبل. */
export async function stableControls(): Promise<ControlsData> {
  const { stableId } = layerHandles();
  if (!stableId) throw new Error(t("chooseAStableFirst"));
  const [general, stable] = await Promise.all([switchDoc("platformPublic/switches"), switchDoc(`stables/${stableId}/switches/main`)]);
  return { general, stable, stables: 0 };
}
/** الوضع الجديد من رد الحفظ نفسه: الجهاز مشترك في الوثيقة، فقراءتها بعده قد ترجع نسخته السابقة. */
export const saveStableControls = async (changes: SwitchChange[], data: ControlsData): Promise<ControlsData> => {
  const { version, values } = await scoped<{ version: number; values: SwitchValues }>("memberSwitches", { action: "save", changes, expectedVersion: Number(data.stable?.version || 0), requestId: crypto.randomUUID() });
  return { ...data, stable: { version, values } };
};
/** المفاتيح العامة وعدد الإسطبلات، ومعها وضع إسطبل للعرض إن اختير. */
export async function platformControls(stableId?: string): Promise<ControlsData> {
  const found = await platformCommand<{ version: number; values: SwitchValues; stables: number; stable?: SwitchValues }>("switches", stableId ? { stableId } : {});
  return { general: { version: found.version, values: found.values }, stable: { values: found.stable || {} }, stables: found.stables };
}
/** الخادم يرفض أي إيقاف عام إلا بعدد الإسطبلات الذي رآه المدير في التنبيه (confirmedStables). */
export const savePlatformControls = async (changes: SwitchChange[], data: ControlsData): Promise<void> => {
  await platformCommand("switchesSave", { changes, expectedVersion: Number(data.general?.version || 0), confirmedStables: data.stables, requestId: crypto.randomUUID() });
};
