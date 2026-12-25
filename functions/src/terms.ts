// إسطبلي: شروط وأحكام كل إسطبل (بطلب أمجد 2026-11-19).
// نوعان منفصلان يكتبهما مدير الإسطبل: الإيواء (لملاك الخيل) والزيارة والحجز (للزوار).
// - النص الحالي في stableTerms/{stableId}: يقرؤه الجميع (يُعرض قبل الموافقة وفي صفحة الإسطبل).
// - كل حفظ يغيّر النص نسخةٌ جديدة مرقّمة، ونصها محفوظ كما هو في termsVersions (لا تُعدَّل ولا تُحذف).
// - الموافقة سجل لا يُعدَّل في termsAcceptances: من وافق، على أي نسخة وبصمة نصها، ومتى، ومع أي طلب أو حجز.
//   تُكتب في نفس معاملة الطلب أو الحجز أو قبول الدعوة، فلا يوجد طلب بلا موافقة ولا موافقة بلا طلب.
import { createHash } from "node:crypto";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { HttpsError } from "./localized-error";
import { onCall } from "firebase-functions/v2/https";
import { ensure } from "./domain";
import { resolveAccess, type AccountIdentity } from "./access";
import { ensureSwitch } from "./switches-server";
import { stableIdOf, stablePath, memberPath, termsPath, termsVersionPath, termsAcceptancePath } from "./stables";
import {
  InputError, TERMS_KINDS, TERMS_LABEL, cleanTermsText, readTermsDoc, termsKindFor, safeName, safePhone,
  type TermsKind,
} from "./layer-rules";

type Verified = { u: { uid: string; email?: string; displayName?: string; phoneNumber?: string }; identity: AccountIdentity };
type Verify = (request: { auth?: { uid: string; token: any } }) => Promise<Verified>;
export const termsHash = (text: string) => createHash("sha256").update(text).digest("hex");
export const TERMS_REQUIRED = "اقرأ شروط الإسطبل ووافق عليها أولًا";
export const TERMS_CHANGED = "حدّث الإسطبل شروطه قبل لحظات؛ اقرأها ووافق عليها من جديد";

/**
 * بوابة الموافقة داخل معاملة قائمة: تُقرأ الشروط الحالية (قراءة واحدة قبل أي كتابة)، وإن كان لهذا النوع نص
 * فلا بد أن يحمل الطلب رقم النسخة الحالية. تعيد دالة تكتب سجل الموافقة (تُستدعى في طور الكتابة)، أو null.
 */
export async function termsGate(
  tx: Transaction, db: Firestore, stableId: string, kind: TermsKind | null, acceptedVersion: unknown,
  who: { uid: string; name: unknown; email: unknown; phone: unknown }, context: { action: string; requestId: string },
): Promise<null | (() => void)> {
  if (!kind) return null;
  const entry = readTermsDoc((await tx.get(db.doc(termsPath(stableId)))).data())[kind];
  if (!entry.text) return null;
  ensure(Number.isSafeInteger(acceptedVersion) && Number(acceptedVersion) > 0, TERMS_REQUIRED);
  ensure(acceptedVersion === entry.version, TERMS_CHANGED);
  const now = new Date().toISOString();
  return () => tx.set(db.doc(termsAcceptancePath(stableId, `${kind}_${context.requestId}`)), {
    kind, version: entry.version, textHash: termsHash(entry.text), uid: who.uid,
    name: safeName(who.name, ""), email: typeof who.email === "string" ? who.email.slice(0, 200) : "", phone: safePhone(who.phone),
    action: context.action, requestId: context.requestId, acceptedAt: now,
  });
}
export { termsKindFor };

export function termsFunctions(db: Firestore, options: Record<string, any>, verify: Verify) {
  const stableTerms = onCall(options, async (request) => {
    const who = await verify(request);
    const stableId = stableIdOf(request.data), action = request.data?.action;
    try {
      const admin = async (tx: Transaction) => {
        const snap = await tx.get(db.doc(memberPath(stableId, who.u.uid)));
        const role = resolveAccess(who.identity, snap.exists ? snap.data() : undefined), only = "شروط الإسطبل لمالك الإسطبل فقط";
        // إسطبلي (D-130، P-066): بمفتاح «تجهيز الحسابات وكتابة الشروط».
        ensure(role === "admin" || role === "employee", only);
        await ensureSwitch(tx, db, stableId, snap.data()!, "stableSetup", only);
        return snap.data()!;
      };
      if (action === "save") {
        const kind = request.data?.kind as TermsKind;
        if (!TERMS_KINDS.includes(kind)) throw new InputError("نوع الشروط غير معروف");
        const text = cleanTermsText(request.data?.text, TERMS_LABEL[kind]);
        return await db.runTransaction(async (tx) => {
          const me = await admin(tx);
          const ref = db.doc(termsPath(stableId)), current = readTermsDoc((await tx.get(ref)).data());
          if (current[kind].text === text) return { ok: true, version: current[kind].version, changed: false };
          const version = current[kind].version + 1, updatedAt = new Date().toISOString();
          tx.set(ref, { [kind]: { text, version, updatedAt } }, { merge: true });
          // النسخة المحفوظة دليل على ما وافق عليه الناس: تُنشأ مرة واحدة ولا تُستبدل.
          tx.create(db.doc(termsVersionPath(stableId, kind, version)), { kind, version, text, textHash: termsHash(text), savedBy: who.u.uid, savedAt: updatedAt });
          // إسطبلي (العطل 6، F-030): حفظ الشروط يظهر في «سجل العمليات».
          tx.create(db.doc(`${stablePath(stableId)}/activities/terms_${kind}_${version}`), { action: "terms.save", performedBy: who.u.uid, performedByName: safeName(me.displayName, "عضو"), createdAt: updatedAt });
          return { ok: true, version, changed: true };
        });
      }
      if (action === "acceptances") {
        await db.runTransaction((tx) => admin(tx));
        const snapshot = await db.collection(`stables/${stableId}/termsAcceptances`).orderBy("acceptedAt", "desc").limit(100).get();
        return {
          ok: true,
          items: snapshot.docs.map((doc) => ({
            id: doc.id, kind: String(doc.data().kind), version: Number(doc.data().version) || 0, name: String(doc.data().name || ""),
            email: String(doc.data().email || ""), action: String(doc.data().action || ""), acceptedAt: String(doc.data().acceptedAt || ""),
          })),
        };
      }
      throw new InputError("عملية غير معروفة");
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      if (e instanceof InputError) throw new HttpsError("invalid-argument", e.message);
      throw new HttpsError("failed-precondition", e instanceof Error ? e.message : "تعذر حفظ الشروط");
    }
  });
  return { stableTerms };
}
