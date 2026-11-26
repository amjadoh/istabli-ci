// دخول بحسابات Google مصطنعة على المحاكي واستدعاء وظائف الخادم كما يفعل التطبيق (للبيانات التجريبية والتجارب).
import { readFileSync } from "node:fs";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";

export const PROJECT = "demo-stables";
export const ports = JSON.parse(readFileSync(new URL(process.env.EMULATOR_CONFIG || "../firebase.demo.json", import.meta.url), "utf8")).emulators;
const HOST = "127.0.0.1";
let counter = 0;

export type Account = { sub: string; email: string; name: string };
export type Client = Awaited<ReturnType<typeof signIn>>;
/** الوظائف المربوطة بإسطبل: يُرسل معها معرّف الإسطبل الذي يعمل عليه الحساب (كما يفعل التطبيق). */
const STABLE_SCOPED = new Set(["ensureProfile", "operate", "manageMember", "appFeedback", "sendManagementMessage",
  // إسطبلي (المرحلة ٣): وظائف الطبقات المربوطة بإسطبل.
  "stableImage", "stableInvites", "stablePage"]);

export async function signIn(account: Account, stableId = "") {
  const app = initializeApp({ apiKey: "demo-key", projectId: PROJECT }, `client-${process.pid}-${counter++}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${HOST}:${ports.auth.port}`, { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, HOST, ports.firestore.port);
  const functions = getFunctions(app);
  connectFunctionsEmulator(functions, HOST, ports.functions.port);
  const result = await signInWithCredential(auth, GoogleAuthProvider.credential(
    JSON.stringify({ sub: account.sub, email: account.email, email_verified: true, name: account.name })));
  const call = async (name: string, data: any) => {
    // معرّف الإسطبل يُضاف تلقائياً ما لم يحدده المستدعي صراحة (اختبارات العزل ترسل إسطبلاً آخر عمداً).
    const payload = STABLE_SCOPED.has(name) && client.stableId && data?.stableId === undefined
      ? { ...data, stableId: client.stableId } : data;
    try {
      return (await httpsCallable(functions, name, { timeout: 120_000 })(payload)).data as any;
    } catch (e) {
      throw new Error(`${name} ${data?.action || ""} ${data?.requestId || ""}: ${(e as Error).message}`);
    }
  };
  const client = {
    uid: result.user.uid, email: account.email, name: account.name, db, call,
    /** الإسطبل الذي يعمل عليه هذا الحساب. */
    stableId,
    use(id: string) { client.stableId = id; return client; },
    /** مسار داخل إسطبل الحساب: path("horses/x") ← stables/{stableId}/horses/x */
    path: (sub: string) => `stables/${client.stableId}/${sub}`,
    /** عملية بمعرّف طلب ثابت (seed-<step>)؛ عند الإنشاء يسمّي الخادم السجل الجديد بمعرّف الطلب. */
    op: (action: string, step: string, data: Record<string, unknown> = {}, id?: string) =>
      call("operate", { action, requestId: `seed-${step}`, ...(id ? { id } : {}), data }),
  };
  return client;
}
