// إسطبلي (المرحلة ٣): منطق خالص لطبقات ما قبل الدخول، بلا اتصال بقاعدة البيانات، ويعمل في المتصفح والخادم معاً.
// الحدود، تنظيف النصوص، حالة الدعوة، فحص الصور، مفاتيح البحث، والحقول المسموح نشرها للعامة.
// (ما يحتاج التشفير — رموز الدعوة والمعرّفات المشتقة — في layer-rules.ts للخادم وحده.)

/** أقصى عدد إسطبلات ينشئها الحساب الواحد (الخادم يفرضه، وبوابة الإسطبل تقوله قبل النموذج). */
export const MAX_STABLES_PER_ACCOUNT = 3;
export const LAYER_LIMITS = {
  /** أقصى حجم للصورة بعد تصغيرها في المتصفح (شعار أو غلاف). */
  imageBytes: 200 * 1024,
  inviteDays: 7,
  openInvitesPerStable: 40,
  visitorJoinsPerAccount: 10,
  openRequestsPerVisitor: 3,
  /** إسطبلي: طلبات التسجيل المفتوحة لمالك الخيل في الإسطبل الواحد. */
  openRequestsPerOwner: 10,
  /** إسطبلي: حجوزات الزائر القائمة في الإسطبل الواحد، وما ينشئه في اليوم الواحد (يحسب الملغاة)، وفي اليوم الواحد من المواعيد. */
  openBookingsPerVisitor: 5,
  bookingsPerVisitorPerDay: 10,
  openBookingsPerVisitorPerDate: 2,
  /** إسطبلي: أطوال الأسماء المنسوخة إلى سجلات الآخرين. */
  personNameMax: 60,
  phoneMax: 30,
  serviceNameMax: 60,
  reportsPerAccountPerDay: 10,
  guestReportsPerStablePerDay: 20,
  guestReportsPerSenderPerStablePerDay: 2,
  badgesPerStable: 3,
  cityMax: 40,
  districtMax: 40,
  // إسطبلي (الجولة ٣٢، B-18، الصف 159): «التعريف (300 حرف)». تعريف منشور أطول يبقى في النسخة العامة كما هو، ويُطلب قصره عند الحفظ التالي.
  descriptionMax: 300,
  directoryPage: 12,
} as const;

/** خطأ في مدخلات المستخدم: رسالته تُعرض له كما هي. */
export class InputError extends Error {}

/** نص قصير نظيف: بلا أسطر ولا رموز تحكم ولا رموز اتجاه مخفية، بطول محدد. */
export function cleanText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== "string") throw new InputError(`اكتب ${label}`);
  const text = value
    .replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length < min) throw new InputError(`اكتب ${label}`);
  if (text.length > max) throw new InputError(`${label} طويل؛ اختصره إلى ${max} حرفًا`);
  return text;
}
export function optionalText(value: unknown, label: string, max: number): string {
  if (value === undefined || value === null || value === "") return "";
  return cleanText(value, label, 0, max);
}

const HIDDEN = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
/** إسطبلي: اسم شخص يُنسخ إلى سجلات يراها غيره (الطلبات، الحجوزات، سجل العمليات): نص دائماً، بلا رموز تحكم
 * أو اتجاه مخفية، بطول محدد. أي قيمة غير نصية (خريطة أو قائمة مخزّنة قديماً) تصير البديل. */
export function safeName(value: unknown, fallback = "", max: number = LAYER_LIMITS.personNameMax): string {
  if (typeof value !== "string") return fallback;
  const text = value.replace(HIDDEN, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
  return text || fallback;
}
/** إسطبلي: رقم جوال منسوخ: نص قصير بلا رموز مخفية، أو فارغ. */
export const safePhone = (value: unknown) => safeName(value, "", LAYER_LIMITS.phoneMax);

/** إسطبلي (العطل 76): جوال يُكتب في سجل المالك أو «حسابي» أو العضوية: أرقام (لاتينية أو عربية) وفواصلها المعتادة، من 8 إلى 15 رقمًا، أو فارغ. يُحفظ كما كُتب بأرقام لاتينية.
 *  `saved`: رقم محفوظ من قبل لم يتغيّر لا يمنع تعديل بقية السجل. */
export function recordPhone(value: unknown, saved?: unknown): string {
  const clean = (x: unknown) => typeof x === "string" ? x.replace(HIDDEN, "").replace(/\s+/g, " ").trim() : "", text = clean(value);
  if (!text || text === clean(saved)) return safePhone(text);
  const phone = text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
  if (phone.length > LAYER_LIMITS.phoneMax || !/^\d{8,15}$/.test(phone.replace(/[\s\-()+.]/g, ""))) throw new InputError("رقم الجوال غير صحيح");
  return phone;
}

/** رقم واتساب بصيغة دولية بلا رموز، أو فارغ. يقبل 05xxxxxxxx السعودي ويحوّله. */
export function cleanWhatsapp(value: unknown): string {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string") throw new InputError("رقم واتساب غير صحيح");
  const arabic = "٠١٢٣٤٥٦٧٨٩", persian = "۰۱۲۳۴۵۶۷۸۹";
  // إسطبلي: الرقم المنسوخ من واتساب أو جهات الاتصال يحمل رموز اتجاه مخفية، وقد يكون بأرقام فارسية.
  let digits = value.replace(HIDDEN, "").replace(/[٠-٩]/g, (d) => String(arabic.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(persian.indexOf(d))).replace(/[\s\-()+.]/g, "");
  if (!digits) return "";
  if (!/^\d+$/.test(digits)) throw new InputError("رقم واتساب أرقام فقط");
  if (digits.startsWith("00")) digits = digits.slice(2);
  // جوال سعودي بكل صيغه: 05xxxxxxxx، 5xxxxxxxx، 9660 5xxxxxxxx.
  if (/^05\d{8}$/.test(digits)) digits = "966" + digits.slice(1);
  else if (/^5\d{8}$/.test(digits)) digits = "966" + digits;
  else if (/^9660(5\d{8})$/.test(digits)) digits = "966" + digits.slice(4);
  if (digits.startsWith("0")) throw new InputError("اكتب رقم واتساب مع مفتاح الدولة، مثل 9665xxxxxxxx أو 05xxxxxxxx");
  if (/^966/.test(digits) && !/^9665\d{8}$/.test(digits) && !/^9661\d{7,8}$/.test(digits)) throw new InputError("رقم واتساب غير مكتمل؛ اكتبه مع مفتاح الدولة");
  if (digits.length < 8 || digits.length > 15) throw new InputError("رقم واتساب غير مكتمل؛ اكتبه مع مفتاح الدولة");
  return digits;
}

/** رابط خارجي: HTTPS فقط، بلا اسم مستخدم أو كلمة مرور، وبطول معقول. يعيد نصاً فارغاً إن لم يُكتب شيء. */
export function cleanHttpsUrl(value: unknown, label: string): string {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string" || value.length > 300) throw new InputError(`${label} غير صحيح`);
  let url: URL;
  try { url = new URL(value.trim()); }
  catch { throw new InputError(`${label} غير صحيح؛ الصق الرابط كاملًا ويبدأ بـ https://`); }
  if (url.protocol !== "https:" || url.username || url.password || !url.hostname.includes("."))
    throw new InputError(`${label} يجب أن يبدأ بـ https://`);
  return url.href;
}

/** إسطبلي: موقع الإسطبل: رابط خرائط Google فقط (maps.app.goo.gl أو google.com/maps أو maps.google.com). */
export function cleanMapUrl(value: unknown): string {
  const href = cleanHttpsUrl(value, "رابط الموقع على الخريطة");
  if (!href) return "";
  const url = new URL(href), host = url.hostname.toLowerCase();
  const ok = host === "maps.app.goo.gl" || host === "goo.gl" && url.pathname.startsWith("/maps")
    || host === "maps.google.com" || /^(www\.)?google\.[a-z.]{2,6}$/.test(host) && url.pathname.startsWith("/maps");
  if (!ok) throw new InputError("الصق رابط الموقع من خرائط Google (زر «مشاركة» ثم «نسخ الرابط»)");
  return href;
}

// ---------- شروط وأحكام الإسطبل ----------
/** نوعان منفصلان: الإيواء (لملاك الخيل) والزيارة والحجز (للزوار). */
export const TERMS_KINDS = ["boarding", "visit"] as const;
export type TermsKind = (typeof TERMS_KINDS)[number];
export const TERMS_MAX = 6000;
export const TERMS_LABEL: Record<TermsKind, string> = { boarding: "شروط وأحكام الإيواء", visit: "شروط وأحكام الزيارة والحجز" };
/** نص الشروط: أسطر متعددة بلا رموز تحكم أو اتجاه مخفية. فارغ = لا شروط لهذا النوع. */
export function cleanTermsText(value: unknown, label: string): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new InputError(`${label} غير صحيحة`);
  const text = value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, " ")
    .split("\n").map((line) => line.replace(/[ \t]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length > TERMS_MAX) throw new InputError(`${label} طويلة؛ اختصرها إلى ${TERMS_MAX} حرف`);
  if (text && text.length < 20) throw new InputError(`${label} قصيرة جدًا`);
  return text;
}
export type TermsEntry = { text: string; version: number; updatedAt: string };
export const readTermsDoc = (data: Record<string, any> | undefined): Record<TermsKind, TermsEntry> => {
  const one = (kind: TermsKind): TermsEntry => ({
    text: typeof data?.[kind]?.text === "string" ? data[kind].text : "",
    version: Number(data?.[kind]?.version) || 0,
    updatedAt: typeof data?.[kind]?.updatedAt === "string" ? data[kind].updatedAt : "",
  });
  return { boarding: one("boarding"), visit: one("visit") };
};
/** أي نوع من الشروط يلزم لهذا الأمر من هذه الصفة؟ الموظفون والمدير لا يُطلب منهم شيء. */
export function termsKindFor(action: string, role: string): TermsKind | null {
  if (action === "request.create" && (role === "visitor" || role === "owner" || role === "viewer")) return "boarding";
  if (action === "booking.create" && role === "visitor") return "visit";
  return null;
}

/** إسطبلي: نهاية الدعوة: آخر لحظة من اليوم السابع بتوقيت الرياض (+03:00 بلا توقيت صيفي). */
export function inviteExpiry(nowMs: number, days: number = LAYER_LIMITS.inviteDays): number {
  const riyadhDay = new Date(nowMs + 3 * 3600000 + days * 86400000).toISOString().slice(0, 10);
  return Date.parse(`${riyadhDay}T23:59:59.999+03:00`);
}
/** إسطبلي: يوم الرياض لمفاتيح الحدود اليومية (البلاغات، الملاحظات، الحجوزات). */
export const riyadhDay = (ms: number) => Number.isFinite(ms) ? new Date(ms + 3 * 3600000).toISOString().slice(0, 10) : "";

/** معرّف يرسله العميل لمنع التكرار: حروف وأرقام فقط. */
export function cleanRequestId(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{6,100}$/.test(value)) throw new InputError("معرف الطلب غير صحيح");
  return value;
}

// ---------- رموز الدعوة ----------
export const INVITE_ROLES = ["admin", "owner", "employee", "viewer"] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];
export type InviteState = "open" | "used" | "revoked" | "expired" | "missing";
export function inviteState(invite: { status?: string; expiresAtMs?: number } | undefined, nowMs: number): InviteState {
  if (!invite) return "missing";
  if (invite.status === "used") return "used";
  if (invite.status === "revoked") return "revoked";
  if (invite.status !== "open") return "missing";
  if (!invite.expiresAtMs || nowMs >= invite.expiresAtMs) return "expired";
  return "open";
}

// ---------- الصور ----------
export type ImageType = "image/jpeg" | "image/png" | "image/webp";
/** نوع الصورة من محتواها الفعلي لا من اسمها. يرفض HTML وSVG وكل ما ليس صورة. */
export function sniffImage(bytes: Uint8Array): ImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return null;
}
/** صورة يرسلها التطبيق بعد تصغيرها: data URL أو base64 خام. يُفحص الحجم والنوع الفعلي، ويجب أن يطابق النوع المعلن. */
export function decodeImage(value: unknown): { bytes: Uint8Array; contentType: ImageType } {
  if (typeof value !== "string") throw new InputError("تعذر قراءة الصورة؛ اختر صورة أخرى");
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/.exec(value) || /^()([A-Za-z0-9+/]+=*)$/.exec(value);
  if (!match) throw new InputError("تعذر قراءة الصورة؛ اختر صورة JPG أو PNG أو WebP");
  if (match[2].length > Math.ceil((LAYER_LIMITS.imageBytes * 4) / 3) + 4) throw new InputError("الصورة كبيرة؛ اختر صورة أصغر");
  const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
  if (!bytes.length || bytes.length > LAYER_LIMITS.imageBytes) throw new InputError("الصورة كبيرة؛ اختر صورة أصغر");
  const contentType = sniffImage(bytes);
  if (!contentType || (match[1] && match[1] !== contentType)) throw new InputError("الملف ليس صورة؛ اختر صورة JPG أو PNG أو WebP");
  return { bytes, contentType };
}

// ---------- البحث في دليل الإسطبلات ----------
/** توحيد الكتابة العربية للبحث: بلا تشكيل ولا تطويل، وتوحيد الهمزات والتاء المربوطة والياء. */
export function searchKey(text: string): string {
  return String(text || "")
    .normalize("NFKC").toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
const bare = (word: string) => word.replace(/^ال(?=.{2,})/, "");
/** كلمات البحث لصفحة عامة: بدايات كل كلمة في الاسم والمدينة والحي (مع «ال» وبدونها). */
export function searchKeywords(...texts: string[]): string[] {
  const found = new Set<string>();
  for (const word of searchKey(texts.join(" ")).split(" ").filter(Boolean))
    for (const form of new Set([word, bare(word)]))
      for (let size = 2; size <= Math.min(form.length, 12); size++) found.add(form.slice(0, size));
  return [...found].slice(0, 150);
}
// إسطبلي: كلمات عامة تتكرر في أسماء الإسطبلات (بعد توحيد الكتابة)؛ لا تصلح وحدها للبحث.
const GENERIC_WORDS = new Set(["اسطبل", "اصطبل", "اسطبلات", "مربط", "مرابط", "مزرعه", "نادي", "مركز", "اكاديميه", "مدرسه", "منتجع", "خيل", "خيول"]);
const searchWords = (input: string) =>
  searchKey(input).split(" ").map((word) => bare(word).slice(0, 12)).filter((word) => word.length >= 2 && word !== "ال");
/** ما يكتبه الباحث ← كلمة واحدة يُبحث ببدايتها: أطول كلمة ليست عامة (بلا «ال»). نص فارغ إن لم تصلح للبحث. */
export function searchToken(input: string): string {
  const words = searchWords(input).sort((x, y) => y.length - x.length);
  return words.find((word) => !GENERIC_WORDS.has(word)) || words[0] || "";
}
/** إسطبلي: بقية كلمات البحث تُطابق في المتصفح على نتيجة الصفحة (اسم الإسطبل ومدينته وحيه). */
export function matchesSearch(input: string, ...texts: string[]): boolean {
  const have = searchKeywords(...texts);
  return searchWords(input).filter((word) => !GENERIC_WORDS.has(word)).every((word) => have.includes(word));
}

// ---------- الصفحة العامة ----------
export type Reception = "" | "open" | "wait" | "full";
export const receptionLabel = (value: unknown) => value === "open" ? "توجد أماكن للإيواء" : value === "wait" ? "قائمة انتظار" : value === "full" ? "مكتمل حاليًا" : "لم تُحدّد حالة الاستقبال";
export function readReception(value:unknown):Reception {
  if(value === "open" || value === "wait" || value === "full" || value === "") return value;
  throw new Error("اختر حالة الاستقبال");
}
export type PageContent = {
  reception?:Reception; receptionDate?:string; boardingPrice?:number|null;
  name: string; city: string; district: string; description: string;
  whatsapp: string; website: string; logo: boolean; cover: boolean;
  /** إسطبلي: رابط موقع الإسطبل على خرائط Google (اختياري في النسخ القديمة). */
  mapUrl?: string;
};
export type PublicService = { name: string; duration: number; visitorPrice: number };
/** خدمات الحجز النشطة كما تُعرض للعامة: الاسم والمدة وسعر الزائر فقط. */
export function publicServices(services: Record<string, any>[]): PublicService[] {
  return services
    .filter((x) => x.kind === "booking" && x.active !== false)
    .map((x) => ({ name: String(x.name || "").slice(0, 100), duration: Number(x.duration) || 0, visitorPrice: Number(x.visitorPrice) || 0 }))
    .sort((x, y) => x.name.localeCompare(y.name, "ar"))
    .slice(0, 30);
}
/** الحقول الوحيدة المسموح وجودها في publicStables/{id}. أي حقل غيرها يُفشل الفحوص. */
export const PUBLIC_STABLE_KEYS = [
  "name", "city", "district", "description", "whatsapp", "website", "logo", "cover", "badges",
  "services", "version", "cityKey", "nameKey", "keywords", "publishedAt", "mapUrl", "reception", "receptionDate", "boardingPrice",
] as const;
/**
 * إسطبلي (D-128، P-080، «خليها مخفية الان»): الشارات مخفية من الدليل وصفحة الإسطبل وإدارة المنصة. الكود والبيانات المحفوظة باقية؛
 * true هنا وحده يعيدها في الأماكن الثلاثة.
 */
export const BADGES_VISIBLE: boolean = false;
/**
 * إسطبلي (D-128، P-064 وP-067): تغيير «بيانات الإسطبل» ينتقل إلى صفحته المنشورة: الاسم والمدينة والحي، ورقم واتساب إن كان ظاهرًا فيها الآن
 * ومالك الإسطبل يعرضه (رقم لم يُنشر لا يُنشر من هنا). يعيد الحقول المتغيرة مع مفاتيح البحث، أو null إن لم يتغير شيء معروض.
 */
export function publishedDetailsChange(live: Record<string, any>, details: { name: string; city: string; district: string; whatsapp: string }, showWhatsapp: boolean) {
  // الرقم المعروض نفسه يبقى كما هو؛ وتغييره يعرض الجديد إن كان مالك الإسطبل يعرضه، وإلا يُسحب القديم.
  const whatsapp = live.whatsapp === details.whatsapp ? details.whatsapp : live.whatsapp && showWhatsapp ? details.whatsapp : "";
  const next = { name: details.name, city: details.city, district: details.district, whatsapp };
  if ((Object.keys(next) as (keyof typeof next)[]).every((key) => String(live[key] || "") === next[key])) return null;
  return { ...next, cityKey: searchKey(next.city), nameKey: searchKey(next.name), keywords: searchKeywords(next.name, next.city, next.district) };
}
/** حدث «صفحة منشورة» في وارد مدير المنصة: جديدة أو معدّلة. ظاهرة من لحظتها، ويقدر يخفيها (P-078). */
export const publishedPageEvent = (stableId: string, version: number, content: { name: string; city: string }, change: "new" | "edit", createdAt: string) =>
  ({ type: "page", published: true, change, stableId, version, name: content.name, city: content.city, read: false, createdAt });
/** النسخة العامة: تُبنى من النسخة التي راجعها المشرف بالذات، بحقول مسموحة صراحة فقط. */
export function publicDocument(content: PageContent, version: number, badges: string[], services: PublicService[], publishedAt: unknown) {
  return {
    name: content.name,
    city: content.city,
    district: content.district,
    description: content.description,
    whatsapp: content.whatsapp,
    website: content.website,
    mapUrl: content.mapUrl || "",
    boardingPrice: typeof content.boardingPrice==="number" && Number.isFinite(content.boardingPrice) && content.boardingPrice>=0 ? content.boardingPrice : null,
    reception: readReception(content.reception ?? ""),
    receptionDate: content.reception && /^\d{4}-\d{2}-\d{2}$/.test(content.receptionDate || "") ? content.receptionDate : "",
    logo: content.logo ? version : 0,
    cover: content.cover ? version : 0,
    badges,
    services,
    version,
    cityKey: searchKey(content.city),
    nameKey: searchKey(content.name),
    keywords: searchKeywords(content.name, content.city, content.district),
    publishedAt,
  };
}
export type PageState = {
  options: { description: string; publishWhatsapp: boolean; website: string; cover: number; mapUrl?: string; reception?:Reception; receptionDate?:string };
  lastVersion: number;
  request: null | { version: number; status: "pending" | "rejected" | "withdrawn"; reason?: string };
  live: null | { version: number };
  hidden: null | { by: "manager" | "platform"; reason: string };
  badges: string[];
};
export const emptyPage = (): PageState => ({
  options: { description: "", publishWhatsapp: false, website: "", cover: 0 },
  lastVersion: 0, request: null, live: null, hidden: null, badges: [],
});
export const readPage = (data: Record<string, any> | undefined): PageState => ({
  ...emptyPage(), ...(data || {}), options: { ...emptyPage().options, ...(data?.options || {}) },
});
/** ملخص حالة الصفحة كما يُحفظ على وثيقة الإسطبل (يقرؤه المدير وقائمة المشرف). */
export function pageSummary(page: PageState) {
  return {
    state: page.live ? "published" : page.hidden ? "hidden" : page.request?.status === "pending" ? "pending" : "draft",
    pending: page.request?.status === "pending",
  };
}

// ---------- مشرف المنصة والبلاغات ----------
/** قائمة بريد مشرفي المنصة من إعداد الخادم (لا من الواجهة ولا من قاعدة البيانات). */
export function platformAdmins(setting: string | undefined): string[] {
  return (setting || "").split(",").map((email) => email.trim().toLowerCase())
    .filter((email) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email));
}
export const isPlatformAdmin = (setting: string | undefined, email: string | undefined, verified: boolean) =>
  verified && !!email && platformAdmins(setting).includes(email.trim().toLowerCase());
// إسطبلي: حد البلاغات اليومي يتجدد في منتصف ليل الرياض (كان 03:00 بتوقيت الرياض مع رسالة «حاول غدًا»).
export const dayKey = (ms: number) => riyadhDay(ms);
export const DEFAULT_TRANSPARENCY =
  "مشرف المنصة يرى اسم الإسطبل ومدينته وتاريخ تسجيله وأعداد خيله وأعضائه فقط، ولا يرى بياناته الداخلية.";
/** مسار الصفحة المرفق بالبلاغ: بلا رموز دعوات ولا معرّفات. */
export const reportPath = (value: unknown) =>
  typeof value === "string" ? value.slice(0, 60).replace(/\/(i|s)\/[^/]+/g, "/$1/…") : "";

export const REPORT_KINDS = { problem: "مشكلة", suggestion: "اقتراح", note:"ملاحظة" } as const;
export type ReportKind = keyof typeof REPORT_KINDS;
export function reportKind(value: unknown): ReportKind {
  if (value !== "problem" && value !== "suggestion" && value !== "note") throw new InputError("اختر نوع البلاغ");
  return value;
}
