/**
 * الدخول والصلاحية. إسطبلي (المرحلة ٢): لا صلاحية عامة لأي بريد.
 * الصفة تأتي من عضوية الحساب داخل الإسطبل المطلوب فقط (stables/{stableId}/users/{uid})،
 * والمدير الأساسي لكل إسطبل هو صاحب الحقل primary في عضويته (منشئ الإسطبل)، ويكتبه الخادم وحده.
 */
export const normalizeEmail = (email: string) => email.trim().toLowerCase();
/** هوية الحساب كما يتحقق منها الخادم: بريد الحساب، هل تأكد، طريقة الدخول في الرمز، والطرق المربوطة بالحساب الآن. */
export type AccountIdentity = {
  email?: string;
  /** صحيح فقط إذا كان البريد مؤكَّداً في سجل الحساب وفي رمز الدخول معاً. */
  emailVerified: boolean;
  signInProvider?: string;
  /** طرق الدخول المربوطة بالحساب الآن في سجل الدخول (providerData). */
  linkedProviders?: readonly string[];
  disabled?: boolean;
};
/**
 * إسطبلي: طرق الدخول المقبولة: حساب Google، أو بريد إلكتروني وكلمة مرور. كل ما عداهما (مجهول، جوال، رمز مخصص،
 * Apple…) مرفوض. والبريد المؤكَّد شرط في الطريقتين، لأن العضوية في الإسطبل تُطابَق ببريد الحساب.
 */
export const ACCEPTED_SIGN_IN_PROVIDERS: readonly string[] = ["google.com", "password"];
export const ROLES = ["admin", "employee", "owner", "viewer", "visitor"] as const;
/** معرّف الإسطبل كما يقبله الخادم في كل طلب. */
export const STABLE_ID = /^[A-Za-z0-9_-]{6,64}$/;
export const validStableId = (value: unknown): value is string =>
  typeof value === "string" && STABLE_ID.test(value);
/** نفس الرفض لمن ليس عضواً ولمن طلب إسطبلاً غير موجود: لا يُعرف من الرد هل الإسطبل موجود. */
export const NOT_A_MEMBER = "هذا البريد غير مسجل لدى الإسطبل. اطلب من مالك الإسطبل إضافته أولًا";
export const UNVERIFIED_EMAIL = "أكّد بريدك الإلكتروني أولًا";
export const UNACCEPTED_ACCOUNT = "سجّل الدخول بحساب بريده مؤكَّد";
/**
 * إسطبلي: الفحص الوحيد لهوية الحساب في الخادم (تقابله isVerifiedAccount في firestore.rules).
 * لماذا لا يُؤتمن حساب بريد وكلمة مرور قبل تأكيد بريده (زوايا الاستيلاء على الحساب):
 *  (أ) من سجّل ببريد غيره لا يستطيع تأكيده، فلا ينجح له أي طلب ولا تُقرأ له أي وثيقة.
 *  (ب) إن دخل صاحب البريد لاحقاً بحساب Google، يربط Firebase حساب Google بالحساب نفسه ويحذف كلمة المرور غير المؤكَّدة
 *      ويُبطل الجلسات السابقة. ولا نعتمد على ذلك وحده: طريقة الدخول في الرمز يجب أن تكون مربوطة بالحساب الآن
 *      (linkedProviders)، فجلسة قديمة بكلمة مرور حُذفت تُرفض هنا، ووقت إبطال الجلسات يُفحص في index.ts.
 *  (ج) البريد يجب أن يكون مؤكَّداً في سجل الحساب وفي رمز الدخول معاً (يجمعهما المستدعي في emailVerified)؛
 *      بعد التأكيد يجدّد التطبيق رمزه.
 *  (د) إضافة عضو ببريده والدعوات تربط العضوية بمعرّف الحساب وبريده؛ ولا يدخلها إلا من مرّ من هذا الفحص ببريد مطابق.
 *  (هـ) إعادة تعيين كلمة المرور برابط البريد تؤكد البريد أيضاً. هذا مقصود وآمن: من فتح الرابط يملك صندوق البريد.
 */
export function requireVerifiedAccount(identity: AccountIdentity) {
  if (identity.disabled) throw new Error("الحساب معطل");
  if (
    !identity.email ||
    !identity.signInProvider ||
    !ACCEPTED_SIGN_IN_PROVIDERS.includes(identity.signInProvider) ||
    !identity.linkedProviders?.includes(identity.signInProvider)
  )
    throw new Error(UNACCEPTED_ACCOUNT);
  if (!identity.emailVerified) throw new Error(UNVERIFIED_EMAIL);
}
export const LEFT_STABLE = "غادرت هذا الإسطبل. للعودة انضم له من جديد من دليل الإسطبلات";
/** profile = وثيقة عضوية الحساب داخل الإسطبل المطلوب (أو لا شيء إن لم يكن عضواً فيه). */
export function resolveAccess(
  identity: AccountIdentity,
  profile?: Record<string, any>,
) {
  requireVerifiedAccount(identity);
  // من غادر الإسطبل بنفسه يعود بالانضمام من جديد؛ رسالة «معطل أو محذوف» كانت توحي بأن الإدارة أزالته.
  if (profile?.deleted && profile.leftBySelf === true)
    throw new Error(LEFT_STABLE);
  if (profile?.disabled || profile?.deleted)
    throw new Error("الحساب معطل أو محذوف");
  const email = normalizeEmail(identity.email!);
  if (profile && normalizeEmail(profile.email || "") !== email)
    throw new Error("البريد لا يطابق العضوية المسجلة");
  if (!profile || profile.membershipApproved !== true)
    throw new Error(NOT_A_MEMBER);
  if (!(ROLES as readonly string[]).includes(profile.role))
    throw new Error("نوع العضوية غير معروف. راجع مالك الإسطبل");
  return profile.role as string;
}
/** المدير الأساسي للإسطبل: عضو مدير يحمل primary (منشئ الإسطبل). */
export const isPrimaryManager = (profile?: Record<string, any>) =>
  !!profile && profile.primary === true && profile.role === "admin";

/** Only the founder can grant or manage another manager membership. */
export function canManageMembership(caller: Record<string, any>, targetRole?: string, nextRole?: string) {
  return caller.role === "admin" && (isPrimaryManager(caller) || (targetRole !== "admin" && nextRole !== "admin"));
}
/** إسطبلي (D-128، P-058): أنواع الدعوات التي يديرها الموظف: مالك خيل ووكيله. */
export const STAFF_INVITE_ROLES: readonly string[] = ["owner", "viewer"];
/**
 * من يدعو من؟ منفصلة عن إدارة العضويات (canManageMembership تبقى لمالك الإسطبل ونائبه): الموظف يدعو مالك خيل أو وكيلًا فقط.
 * تُفحص عند إنشاء الدعوة، وعرضها، وإلغائها، وعند قبولها على عضوية من أنشأها وقتها.
 */
export const canInvite = (caller: Record<string, any>, role: string) =>
  caller.role === "employee" ? STAFF_INVITE_ROLES.includes(role) : canManageMembership(caller, undefined, role);
/** عضوية فعّالة: معتمدة وغير موقوفة ولا مزالة. */
export const activeMember = (member?: Record<string, any>) =>
  !!member && !member.disabled && !member.deleted && member.membershipApproved === true;
