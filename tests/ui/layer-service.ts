// إسطبلي (المرحلة ٣): بديل طبقات ما قبل الدخول في فحوص الواجهة المحلية (بلا خادم ولا قاعدة بيانات).
// بيانات مصطنعة داخل المتصفح فقط: ثلاثة إسطبلات منشورة، دعوة صالحة وأخرى منتهية، ولوحة مشرف بأعداد.
import { DEFAULT_TRANSPARENCY, emptyPage, matchesSearch, searchKeywords, searchToken, type PageState, type PublicService } from "../../functions/src/layer-text";
import { qaMemberSwitches, qaSwitches, saveQaSwitches } from "./switches-fixture";
import type { SwitchChange } from "../../functions/src/switches";
import type { ControlsData } from "../../src/member-controls-view";

export type PublicStable = {
  id: string; name: string; city: string; district: string; description: string; whatsapp: string; website: string;
  logo: number; cover: number; badges: string[]; services: PublicService[]; mapUrl?: string;
};
export type StableCard = { name: string; city: string; district: string; suspended: boolean; suspensionReason: string; page: string; logo: string };
export type InviteRow = { id: string; role: string; label: string; ownerRecordId: string; expiresAtMs: number; createdAtMs: number; usedByName: string; usedAtMs: number | null };
export type CreatedInvite = { id: string; token: string; role: string; label: string; expiresAtMs: number; stableName: string };
export type PageInfo = {
  page: PageState; cover: string; liveWhatsapp?: boolean;
  stable: { name: string; city: string; district: string; whatsapp: string; logo: number; suspended: boolean; suspensionReason: string };
};

const scenario = new URLSearchParams(location.search).get("scenario") || "";
// يُقرأ عند التحميل: الفحص يغيّر مسار الصفحة بعد ذلك فتضيع معه خانات العنوان.
const platformAccount = new URLSearchParams(location.search).get("platform");
const platformDenied = platformAccount === "denied";
const calls: unknown[][] = [];
(window as any).__layerQA = () => calls.map((c) => [...c]);
const PUBLIC: PublicStable[] = [
  { id: "qa_public_a", name: "إسطبل الواحة", city: "الرياض", district: "الثمامة", description: "إيواء ودروس ركوب للمبتدئين.", mapUrl: "https://maps.app.goo.gl/QAstable1", whatsapp: "966500000001", website: "", logo: 0, cover: 0, badges: ["شريك التجربة"],
    services: [{ name: "ركوب الخيل", duration: 60, visitorPrice: 150 }, { name: "زيارة الإسطبل", duration: 30, visitorPrice: 0 }] },
  { id: "qa_public_b", name: "مربط الصافنات", city: "جدة", district: "", description: "مربط خيل عربية أصيلة.", whatsapp: "", website: "https://example.org", logo: 0, cover: 0, badges: [], services: [] },
  { id: "qa_public_c", name: "إسطبل البادية", city: "الرياض", district: "العمارية", description: "إيواء وتدريب.", whatsapp: "", website: "", logo: 0, cover: 0, badges: [], services: [] },
].sort((x, y) => x.city.localeCompare(y.city, "ar") || x.name.localeCompare(y.name, "ar"));

// إسطبلي: بيانات الدليل المصطنعة، ليستثنيها فحص تسرب العربية في الواجهة الإنجليزية (نصوص أدخلها أصحاب الإسطبلات).
export const directoryFixture = () => PUBLIC;
const emptyDirectory = scenario === "directory-empty" || scenario === "guest-directory-empty";
export const listPublicCities = async () => emptyDirectory ? [] : [...new Set(PUBLIC.map(s => s.city))];
export async function listPublicStables(search: string, after?: unknown, city = "") {
  calls.push(["list", search]);
  if (scenario === "guest-directory-error") throw Object.assign(new Error("unavailable"), { code: "unavailable" });
  if (emptyDirectory) return { items: [], next: null };
  const token = searchToken(search);
  if (search.trim() && !token) return { items: [], next: null };
  // إسطبلي: نفس منطق الخدمة الحقيقية: أطول كلمة غير عامة، وبقية الكلمات تُطابق.
  const hits = PUBLIC.filter(x => !city || x.city === city).filter((x) => (!token || searchKeywords(x.name, x.city, x.district).includes(token)) && matchesSearch(search, x.name, x.city, x.district));
  const start = Number(after || 0), size = scenario === "directory-paged" ? 1 : 24;
  return { items: hits.slice(start, start + size), next: hits.length > start + size ? start + size : null };
}
export const getPublicStable = async (id: string) => PUBLIC.find((x) => x.id === id) || null;
// إسطبلي (العطل 91): coverPage=1 يعطي صفحة الإسطبل غلافًا فاتحًا وشعارًا، كلقطة السامسونج.
const QA_COVER = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320"><rect width="640" height="320" fill="#b4ccab"/><circle cx="320" cy="150" r="110" fill="#70482a"/></svg>');
const coverPage = new URLSearchParams(location.search).has("coverPage");
if (coverPage) Object.assign(PUBLIC.find((x) => x.id === "qa_public_a")!, { cover: 1, logo: 1 });
export const publicImage = async (_id = "", kind = "") => !coverPage ? "" : kind === "cover" ? QA_COVER : QA_STABLE_LOGO;
export const aboutTransparency = async () => DEFAULT_TRANSPARENCY;
// إسطبلي (الجولة ٣٠، طلب أمجد ٣ ديسمبر «خلي اسمه وشعاره يطلعون في صفحته»): headerLogo=1 يعطي الإسطبل المفتوح شعارًا مرفوعًا
// (رسم مصطنع مربع بلون واحد وحرف) ليظهر صغيرًا في الرأس بجانب اسمه بعد شعار إسطبلي.
const QA_STABLE_LOGO = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="18" fill="#1f6f5c"/><circle cx="48" cy="48" r="30" fill="#f2c14e"/><text x="48" y="60" font-size="34" text-anchor="middle" font-family="sans-serif" fill="#1f6f5c">Q</text></svg>');
const DEMO_LOGO = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#17594a"/><path d="M50 82c-3-16-2-26 1-38" stroke="#f2cf7d" stroke-width="6" fill="none" stroke-linecap="round"/><g stroke="#f2cf7d" stroke-width="6" fill="none" stroke-linecap="round"><path d="M51 42C40 28 28 30 21 40"/><path d="M51 42c11-14 23-12 30-2"/><path d="M51 42c-8-3-20 2-23 14"/><path d="M51 42c8-3 20 2 23 14"/><path d="M51 42c-2-10 0-17 4-22"/></g><path d="M26 84h48" stroke="#f2cf7d" stroke-width="5" stroke-linecap="round"/></svg>');
export const stableCard = async (): Promise<StableCard | null> => scenario === "demo"
  ? { name: "إسطبل الواحة", city: "الرياض", district: "العمارية", suspended: false, suspensionReason: "", page: "", logo: DEMO_LOGO } : new URLSearchParams(location.search).get("headerLogo") === "1"
  ? { name: "إسطبل الفحص", city: "الرياض", district: "", suspended: false, suspensionReason: "", page: "", logo: QA_STABLE_LOGO }
  : null;
export const memberLogo = async () => "";
export async function saveStableImage(kind: string, image: string | null) { calls.push(["image", kind, image ? "data" : null]); return { version: 1 }; }

const invites: InviteRow[] = [];
const tokens = new Map<string, string>();
export const inviteTokenOf = (id: string) => tokens.get(id) || "";
export async function createInvite(data: { role: string; ownerRecordId?: string; label?: string }): Promise<CreatedInvite> {
  calls.push(["invite", data.role, data.ownerRecordId || "", data.label || ""]);
  const id = "qa_invite_" + (invites.length + 1), token = ("QAinviteTOKEN" + invites.length).padEnd(43, "x");
  const row = { id, role: data.role, label: data.label || "", ownerRecordId: data.ownerRecordId || "", expiresAtMs: Date.now() + 7 * 86400000, createdAtMs: Date.now(), usedByName: "", usedAtMs: null };
  invites.unshift(row); tokens.set(id, token);
  return { id, token, role: row.role, label: row.label, expiresAtMs: row.expiresAtMs, stableName: "إسطبل الفحص" };
}
export const listInvites = async () => ({ open: [...invites], used: [] as InviteRow[] });
export async function revokeInvite(id: string) { calls.push(["revoke", id]); const at = invites.findIndex((x) => x.id === id); if (at >= 0) invites.splice(at, 1); return { ok: true }; }
// إسطبلي: QAfail… تعذر الاتصال في المرة الأولى؛ QAused… رابط قبله هذا الحساب نفسه من قبل (الخادم يقبله له وحده).
let failedOnce = false;
export async function previewInvite(token: string) {
  calls.push(["preview", token]);
  if (token.startsWith("QAfail") && !failedOnce) { failedOnce = true; throw Object.assign(new Error("internal"), { code: "functions/internal" }); }
  return token.startsWith("QAvalid") || token.startsWith("QAfail") ? { valid: true, stableName: "إسطبل الواحة", role: "owner", ...(token.startsWith("QAvalid") ? { logo: QA_STABLE_LOGO } : {}) } : { valid: false };
}
export async function acceptInvite(token: string, _termsVersion = 0) {
  calls.push(["accept", token]);
  if (!/^QA(valid|used|fail)/.test(token)) throw new Error("هذا الرابط لم يعد صالحًا. اطلب من إسطبلك رابطًا جديدًا");
  return { stableId: "qa_public_a", stableName: "إسطبل الواحة", role: "owner", joined: true };
}
// إسطبلي: مغادرة الإسطبل والبيانات التجريبية.
export async function leaveStable() { calls.push(["leave"]); return { ok: true }; }
let sampleActive = false;
export type SampleStatus = { active: boolean; created?: number; edited?: number; removed?: number; kept?: number };
export async function sampleData(action: string): Promise<SampleStatus> {
  calls.push(["sample", action]);
  if (action === "fill") { sampleActive = true; (window as any).__sampleQA?.(true); return { active: true, created: 40 }; }
  if (action === "clear") { sampleActive = false; (window as any).__sampleQA?.(false); return { active: false, removed: 38, kept: 2 }; }
  return { active: sampleActive };
}

// إسطبلي: page-live-whatsapp: صفحة منشورة فيها رقم واتساب، وخيار المسودة «أظهر الرقم» ملغى.
let page: PageState = scenario === "page-live-whatsapp" ? { ...emptyPage(), live: { version: 1 }, lastVersion: 1 } : emptyPage();
(window as any).__forgetInviteTokens = () => tokens.clear();
export const pageInfo = async (): Promise<PageInfo> => ({ page, cover: "", liveWhatsapp: scenario === "page-live-whatsapp", stable: { name: "إسطبل الفحص", city: "الرياض", district: "", whatsapp: "", logo: 0, suspended: false, suspensionReason: "" } });
export async function pageCommand(action: string, data: Record<string, any> = {}) {
  calls.push(["page", action]);
  if (action === "save") page = { ...page, options: { ...page.options, description: data.description, publishWhatsapp: data.publishWhatsapp, website: data.website } };
  if (action === "submit") {
    if (!page.options.description) throw new Error("اكتب وصفًا قصيرًا لإسطبلك أولًا");
    // مثل الخادم (D-128): النشر مباشر.
    page = { ...page, lastVersion: page.lastVersion + 1, live: { version: page.lastVersion + 1 }, hidden: null, request: null };
    return { ok: true, published: true };
  }
  // مثل الخادم: سحب المدير يترك الصفحة «مخفية» بيده.
  if (action === "withdraw") page = { ...page, live: null, request: null, hidden: { by: "manager", reason: "" } };
  return { ok: true };
}
// إسطبلي (D-130): «التحكم بالأعضاء».
// `lag`: قراءة ترجع نسخة الجهاز قبل الحفظ، كما يفعل Firestore ووثيقته مشترك فيها.
let held: typeof qaSwitches | undefined;
export const stableControls = async (): Promise<ControlsData> => structuredClone({ ...(held || qaSwitches), stables: 0 });
export const saveStableControls = async (changes: SwitchChange[], data: ControlsData): Promise<ControlsData> => {
  if ((window as any).__switchesQA.lag) held = structuredClone(qaSwitches);
  await saveQaSwitches("stable", changes, Number(data.stable?.version || 0));
  return structuredClone({ ...data, stable: qaSwitches.stable });
};
export const platformControls = async (stableId?: string): Promise<ControlsData> => structuredClone({ general: qaSwitches.general, stable: stableId ? qaSwitches.stable : { values: {} }, stables: 12 });
export const savePlatformControls = (changes: SwitchChange[], data: ControlsData) => saveQaSwitches("general", changes, Number(data.general?.version || 0));
export const visitorAllowed = async () => { const on = qaMemberSwitches({ role: "visitor" }); return { booking: on.visitBooking, boarding: on.visitBoarding }; };
export async function joinAsVisitor(stableId: string) { calls.push(["join", stableId]); return { stableId, role: "visitor", joined: true }; }
export async function platformCommand(action: string, data: Record<string, any> = {}): Promise<any> {
  calls.push(["platform", action]);
  if (action === "badges" && (data.badges || []).length > 3) throw new Error("الحد 3 شارات");
  if (action === "whoami") return { ok: true, admin: platformAccount === "admin" };
  if (platformDenied) throw Object.assign(new Error("هذه الصفحة لإدارة المنصة فقط"), { code: "functions/permission-denied" });
  if (action === "overview") return { stables: 2, pages: 1, reports: 1 };
  if (action === "inbox") return { items: [{ id: "stable_x", type: "stable", stableId: "qa_public_a", name: "إسطبل الواحة", city: "الرياض", tracking: "", version: 0, read: false, createdAtMs: Date.now() }] };
  if (action === "stables") return { items: [{ id: "qa_public_a", name: "إسطبل الواحة", city: "الرياض", district: "الثمامة", createdAt: new Date().toISOString(), suspended: false, suspensionReason: "", page: "published", pagePending: false, badges: ["شريك التجربة"], horses: 6, members: 4 }], more: false, before: "" };
  if (action === "reports") return {items:[
    {id:"qa_problem",kind:"problem",tracking:"PROBLEM01",text:"مشكلة تجريبية في الصفحة",status:"new"},
    {id:"qa_idea",kind:"suggestion",tracking:"IDEA0001",text:"اقتراح تجريبي للمنصة",status:"new"}
  ]};
  if (action === "reviews") return { items: [] };
  if (action === "about") return { transparency: "", fallback: DEFAULT_TRANSPARENCY };
  return { ok: true };
}
export async function reportMemberships() {
  const list = ((window as any).__reportIndex || []) as {id:string; role:string; name:string}[];
  return {members:list.filter(m => m.id !== "qa_orphan"), pageStatus:"none" as const};
}
export async function reportProblem(requestId: string, text: string, path: string, kind: string, destination: string, stableId?: string) { calls.push(["report", requestId, text, path, kind, destination, stableId]); return { tracking: "QA2345BC" }; }

// شروط الإسطبل: مشهد «terms» فيه شروط للنوعين، وبقية المشاهد بلا شروط.
const withTerms = new URLSearchParams(location.search).get("terms") === "1";
const EMPTY_TERMS = { text: "", version: 0, updatedAt: "" };
let terms: Record<string, { text: string; version: number; updatedAt: string }> = withTerms
  ? { boarding: { text: "١. الرسوم الشهرية تُدفع أول كل شهر.\n٢. يحق للإسطبل حبس الخيل حتى السداد.", version: 2, updatedAt: "2026-11-01T09:00:00.000Z" },
      visit: { text: "١. الالتزام بالموعد وتعليمات السلامة.\n٢. الأطفال بمرافقة ولي أمر.", version: 1, updatedAt: "2026-11-01T09:00:00.000Z" } }
  : { boarding: EMPTY_TERMS, visit: EMPTY_TERMS };
export type StableTerms = typeof terms;
export type TermsAcceptance = { id: string; kind: string; version: number; name: string; email: string; action: string; acceptedAt: string };
export async function stableTerms(_stableId?: string) { return terms as any; }
export async function saveStableTerms(kind: string, text: string) {
  calls.push(["terms.save", kind, text]);
  terms = { ...terms, [kind]: { text, version: terms[kind].version + 1, updatedAt: "2026-11-19T09:00:00.000Z" } };
  return { version: terms[kind].version, changed: true };
}
export async function termsAcceptances() {
  return { items: withTerms ? [{ id: "a1", kind: "boarding", version: 2, name: "فهد العتيبي", email: "owner@example.test", action: "request.create", acceptedAt: "2026-11-10T10:00:00.000Z" }] : [] as TermsAcceptance[] };
}

export const askPublicStable=(stableId:string,requestId:string,text:string)=>reportProblem(requestId,text,"","note","stable",stableId);
export async function deleteOwnAccount(confirmation: string) {
  if (confirmation !== "حذف") throw Error("اكتب كلمة حذف للتأكيد");
  return {accepted:true};
}
