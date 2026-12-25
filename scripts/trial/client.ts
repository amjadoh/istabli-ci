// تجربة الحجم: عميل صغير بنفس شكل scripts/emulator-client.ts (دخول، call، قراءة من قاعدة البيانات برمز الحساب)،
// لكنه يعمل بطلبات HTTP مباشرة (بلا مكتبات Firebase) كي يتحمل مئات الحسابات على سيرفر صغير، وعلى هدفين:
//   --target=emulator : المحاكي المحلي (demo-stables) بحسابات بريد وكلمة مرور تُنشأ فيه.
//   --target=live     : المشروع الحقيقي، فقط مع ALLOW_LIVE_TRIAL=1 وبحسابات التجربة الوهمية من خارج المستودع.
// كل طلب يمر من المسارات العامة نفسها التي يسلكها التطبيق: رمز دخول الحساب ← الوظائف المستدعاة وقواعد قاعدة البيانات.
// لا صلاحيات إدارية ولا حساب خدمة على المشروع الحقيقي. كل طلب يُسجَّل (النتيجة، الرمز، الرسالة، الزمن).
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MAX_RETRIES, backoffMs, decodeFields, limiter, quotaProblem, retryable, sanitize } from "./pure";

export const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
export const NOTES_DIR = process.env.ISTABLI_TRIAL_OUTPUT || join(homedir(), "work/notes/istabli-trial");
const LIVE_PROJECT = "istabli";
const LIVE_ACCOUNTS = join(homedir(), "work/.secrets/istabli/trial-accounts.json");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type Role = "platform" | "manager" | "staff" | "owner" | "visitor" | "anonymous";
export type TrialAccount = { role: Role; n: number; email: string; name: string; uid?: string };
export type TargetName = "emulator" | "live";
export type Target = {
  name: TargetName; projectId: string; apiKey: string; password: string; accounts: TrialAccount[];
  identityUrl: (method: string) => string; tokenUrl: string; callUrl: (name: string) => string; documents: string;
  /** المحاكي فقط: عنوان إدارة الحسابات لإنشاء حسابات مؤكَّدة. */
  emulatorAuth?: string;
};

function envFile(path: string): Record<string, string> {
  return Object.fromEntries(readFileSync(path, "utf8").split("\n").filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")]));
}
const pad = (n: number) => String(n).padStart(3, "0");
/** حسابات المحاكي: نفس صفات وأعداد حسابات التجربة الحقيقية، على نطاق وهمي. مشرف المنصة ببريد إعداد المحاكي. */
function emulatorAccounts(): TrialAccount[] {
  const admin = envFile(join(root, "functions/.env.demo-stables")).PLATFORM_ADMIN_EMAILS.split(",")[0].trim();
  const group = (role: Role, count: number, label: string) => Array.from({ length: count }, (_, i) =>
    ({ role, n: i + 1, email: `${role}${pad(i + 1)}@istabli-test.invalid`, name: `${label} ${i + 1}` }));
  return [{ role: "platform", n: 1, email: admin, name: "مشرف التجربة 1" }, ...group("manager", 17, "مدير تجربة"),
    ...group("staff", 10, "موظف تجربة"), ...group("owner", 40, "مالك تجربة"), ...group("visitor", 300, "زائر تجربة")];
}

export function loadTarget(name: TargetName): Target {
  if (name === "live") {
    if (process.env.ALLOW_LIVE_TRIAL !== "1")
      throw new Error("⛔ الهدف الحقيقي يحتاج ALLOW_LIVE_TRIAL=1 (بموافقة أمجد على تجربة الحجم).");
    const env = envFile(join(root, ".env.live"));
    const apiKey = env.VITE_FIREBASE_API_KEY, region = env.VITE_FUNCTIONS_REGION, projectId = env.VITE_PROJECT_ID;
    if (!apiKey || !region || projectId !== LIVE_PROJECT) throw new Error("إعداد .env.live ناقص أو لمشروع آخر");
    if (!existsSync(LIVE_ACCOUNTS)) throw new Error("ملف حسابات التجربة غير موجود خارج المستودع");
    const file = JSON.parse(readFileSync(LIVE_ACCOUNTS, "utf8"));
    const accounts = (file.accounts as TrialAccount[]).filter((a) => a.email.endsWith("@" + file.domain));
    if (file.domain !== "istabli-test.invalid" || accounts.length !== file.accounts.length) throw new Error("حسابات التجربة ليست كلها على النطاق الوهمي");
    return {
      name, projectId, apiKey, password: file.password, accounts,
      identityUrl: (method) => `https://identitytoolkit.googleapis.com/v1/accounts:${method}?key=${apiKey}`,
      tokenUrl: `https://securetoken.googleapis.com/v1/token?key=${apiKey}`,
      callUrl: (fn) => `https://${region}-${projectId}.cloudfunctions.net/${fn}`,
      documents: `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`,
    };
  }
  const projectId = "demo-stables";
  const ports = JSON.parse(readFileSync(join(root, "scripts", process.env.EMULATOR_CONFIG || "../firebase.json"), "utf8")).emulators;
  const host = "127.0.0.1", auth = `http://${host}:${ports.auth.port}`;
  if (!(process.env.FIRESTORE_EMULATOR_HOST || "").endsWith(`:${ports.firestore.port}`))
    throw new Error("هدف المحاكي يعمل داخل firebase emulators:exec بنفس ملف الإعداد (EMULATOR_CONFIG)");
  const region = envFile(join(root, "functions/.env.demo-stables")).FUNCTIONS_REGION || "us-central1";
  return {
    name, projectId, apiKey: "demo-key", password: "trial-emulator-only", accounts: emulatorAccounts(), emulatorAuth: auth,
    identityUrl: (method) => `${auth}/identitytoolkit.googleapis.com/v1/accounts:${method}?key=demo-key`,
    tokenUrl: `${auth}/securetoken.googleapis.com/v1/token?key=demo-key`,
    callUrl: (fn) => `http://${host}:${ports.functions.port}/${projectId}/${region}/${fn}`,
    documents: `http://${host}:${ports.firestore.port}/v1/projects/${projectId}/databases/(default)/documents`,
  };
}

// ---------- سجل الطلبات ----------
export type Outcome = "ok" | "expected-refusal" | "unexpected-failure" | "unexpected-success" | "wrong-refusal" | "check-failed";
export type CallRecord = {
  at: string; stage: string; feature: string; callable: string; action: string; role: Role; account: string; stable: string;
  expected: string; outcome: Outcome; http: number; status: string; message: string; ms: number; attempts: number; writes?: number; payload?: unknown;
};
export type Expect = "ok" | RegExp;
export type CallOptions = { feature: string; expect?: Expect; stable?: string; note?: string };
export class TrialError extends Error {}
export class FatalError extends Error {}

export class Harness {
  readonly records: CallRecord[] = [];
  readonly run = limiter(6);
  /** الإسطبلات التي أنشأها مديرو التجربة وحدها؛ أي طلب لإسطبل آخر يُرفض قبل إرساله. */
  private allowed = new Set<string>();
  private clients = new Map<string, Promise<Client>>();
  fatal = "";
  stage = "";
  constructor(readonly target: Target, private logFile: string) { mkdirSync(dirname(logFile), { recursive: true }); }

  allowStable(id: string) { this.allowed.add(id); }
  /** معرّفات مختلَقة (لا إسطبل لها) لاختبارات الرفض. */
  static readonly FAKE_STABLES = new Set(["st000000000000000000000000", "stffffffffffffffffffffffff"]);
  guard(stableId: unknown) {
    if (typeof stableId !== "string" || !/^st[a-f0-9]{24}$/.test(stableId)) return; // معرّف غير صالح عمداً: يرفضه الخادم بصيغته
    if (!this.allowed.has(stableId) && !Harness.FAKE_STABLES.has(stableId))
      throw new FatalError(`⛔ محاولة الوصول إلى إسطبل لم ينشئه مدير تجربة (${stableId.slice(0, 8)}…)؛ أُوقفت التجربة`);
  }
  guardPath(path: string) {
    const m = /^(?:stables|publicStables|stableTerms|platformReviews)\/([^/]+)/.exec(path);
    if (m) this.guard(m[1]);
  }

  record(r: CallRecord) {
    this.records.push(r);
    appendFileSync(this.logFile, JSON.stringify(r) + "\n");
    if (r.outcome !== "ok" && r.outcome !== "expected-refusal")
      console.log(`  ✗ [${r.feature}] ${r.role} ${r.account} ${r.callable}${r.action ? " " + r.action : ""}: ${r.outcome} (${r.http} ${r.status}) ${r.message.slice(0, 160)}`);
  }
  /** فحص اتساق (ليس طلباً): يُسجَّل كسطر في التقرير. */
  check(feature: string, label: string, ok: boolean, detail = "", stable = "") {
    this.record({ at: new Date().toISOString(), stage: this.stage, feature, callable: "check", action: label, role: "anonymous", account: "", stable,
      expected: "ok", outcome: ok ? "ok" : "check-failed", http: 0, status: "", message: ok ? "" : detail, ms: 0, attempts: 0 });
    return ok;
  }
  unexpected() { return this.records.filter((r) => r.outcome !== "ok" && r.outcome !== "expected-refusal").length; }

  /** طلب HTTP واحد مع الحد من التزامن، تذبذب صغير، وإعادة المحاولة بتأخير أسّي عند الضغط أو الانقطاع. */
  async http(url: string, init: { method: string; headers?: Record<string, string>; body?: string }, timeoutMs = 130_000) {
    if (this.fatal) throw new FatalError(this.fatal);
    let attempts = 0;
    for (;;) {
      attempts++;
      const result = await this.run(async () => {
        await sleep(40 + Math.random() * 160);
        const started = Date.now();
        try {
          const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
          const text = await response.text();
          let json: any = null;
          try { json = text ? JSON.parse(text) : null; } catch { /* ليس JSON */ }
          return { http: response.status, json, text, ms: Date.now() - started };
        } catch (e) {
          return { http: 0, json: null, text: String((e as Error).message || e), ms: Date.now() - started };
        }
      });
      const error = Array.isArray(result.json) ? result.json[0]?.error : result.json?.error;
      const status = String(error?.status || ""), message = String(error?.message || (result.http >= 400 || result.http === 0 ? result.text.slice(0, 300) : ""));
      if (result.http >= 400 || result.http === 0) {
        if (quotaProblem(result.http, status, message)) {
          this.fatal = `خطأ حصة أو فوترة: ${result.http} ${status} ${message.slice(0, 200)}`;
          throw new FatalError(this.fatal);
        }
        if (retryable(result.http, status, message) && attempts <= MAX_RETRIES) { await sleep(backoffMs(attempts)); continue; }
      }
      return { ...result, status, message, attempts, failed: result.http >= 400 || result.http === 0 };
    }
  }

  private async identity(method: string, body: Record<string, unknown>) {
    const r = await this.http(this.target.identityUrl(method), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }, 30_000);
    return r;
  }
  /** المحاكي فقط: ينشئ الحساب بكلمة مرور ويؤكد بريده واسمه (كما جُهّزت الحسابات الوهمية في المشروع الحقيقي). */
  private async ensureEmulatorAccount(account: TrialAccount) {
    const t = this.target;
    const made = await this.identity("signUp", { email: account.email, password: t.password, returnSecureToken: true });
    if (made.failed && !/EMAIL_EXISTS/.test(made.message)) throw new TrialError(`إنشاء حساب المحاكي: ${made.message}`);
    if (made.failed) return;
    const r = await this.http(`${t.emulatorAuth}/identitytoolkit.googleapis.com/v1/projects/${t.projectId}/accounts:update`, {
      method: "POST", headers: { "content-type": "application/json", authorization: "Bearer owner" },
      body: JSON.stringify({ localId: made.json.localId, emailVerified: true, displayName: account.name }),
    }, 30_000);
    if (r.failed) throw new TrialError(`تأكيد حساب المحاكي: ${r.message}`);
  }

  /** دخول الحساب مرة واحدة في التشغيل (الطلبات المتزامنة لنفس الحساب تنتظر الدخول نفسه). */
  signIn(account: TrialAccount, options: { unverified?: boolean } = {}): Promise<Client> {
    let pending = this.clients.get(account.email);
    if (!pending) {
      pending = this.signInOnce(account, options);
      this.clients.set(account.email, pending);
      pending.catch(() => this.clients.delete(account.email));
    }
    return pending;
  }
  private async signInOnce(account: TrialAccount, options: { unverified?: boolean }): Promise<Client> {
    if (this.target.name === "emulator" && !options.unverified) await this.ensureEmulatorAccount(account);
    if (this.target.name === "emulator" && options.unverified) {
      const made = await this.identity("signUp", { email: account.email, password: this.target.password, returnSecureToken: true });
      if (made.failed && !/EMAIL_EXISTS/.test(made.message)) throw new TrialError(`إنشاء حساب غير مؤكَّد: ${made.message}`);
    }
    const r = await this.identity("signInWithPassword", { email: account.email, password: this.target.password, returnSecureToken: true });
    if (r.failed) throw new TrialError(`تعذر دخول ${account.email}: ${r.http} ${r.message}`);
    if (account.uid && account.uid !== r.json.localId) throw new TrialError(`معرّف ${account.email} لا يطابق ملف الحسابات`);
    return new Client(this, account, r.json.localId, { idToken: r.json.idToken, refreshToken: r.json.refreshToken, expiresAt: Date.now() + Number(r.json.expiresIn) * 1000 });
  }
  /** عميل بلا دخول (القراءات العامة، وفحص رفض الطلب بلا رمز)، أو برمز معطوب. */
  anonymous(badToken = ""): Client {
    return new Client(this, { role: "anonymous", n: 0, email: badToken ? "bad-token" : "no-token", name: "" }, "", { idToken: badToken, refreshToken: "", expiresAt: Number.MAX_SAFE_INTEGER });
  }
  async refresh(client: Client) {
    const r = await this.http(this.target.tokenUrl, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(client.session.refreshToken)}`,
    }, 30_000);
    if (r.failed) throw new TrialError(`تعذر تجديد رمز ${client.email}: ${r.http} ${r.message}`);
    Object.assign(client.session, { idToken: r.json.id_token, refreshToken: r.json.refresh_token, expiresAt: Date.now() + Number(r.json.expires_in) * 1000 });
  }
}

/** الوظائف المربوطة بإسطبل: يُضاف لها معرّف إسطبل الحساب تلقائياً ما لم يحدده المستدعي (كما في emulator-client). */
const STABLE_SCOPED = new Set(["ensureProfile", "operate", "manageMember", "appFeedback", "sendManagementMessage",
  "stableImage", "stableInvites", "stablePage", "stableTerms", "sampleData", "joinAsVisitor"]);
type Where = [field: string, op: "==" | "array-contains" | ">=" | "<=", value: string | number | boolean];
export type Query = { where?: Where[]; orderBy?: string[]; limit?: number; startAfter?: (string | number)[] };
const encode = (v: string | number | boolean) =>
  typeof v === "string" ? { stringValue: v } : typeof v === "boolean" ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
const OPS = { "==": "EQUAL", "array-contains": "ARRAY_CONTAINS", ">=": "GREATER_THAN_OR_EQUAL", "<=": "LESS_THAN_OR_EQUAL" } as const;

export type Session = { idToken: string; refreshToken: string; expiresAt: number; refreshing?: Promise<void> };
export class Client {
  /** session مشتركة بين نسخ الحساب نفسه (كل نسخة مربوطة بإسطبل)، فتجديد الرمز مرة يكفيها كلها. */
  constructor(private h: Harness, readonly account: TrialAccount, readonly uid: string, readonly session: Session, public stableId = "") {}
  /** نفس الحساب مربوطاً بإسطبل آخر. */
  at(stableId: string) { return new Client(this.h, this.account, this.uid, this.session, stableId); }
  get email() { return this.account.email; }
  get name() { return this.account.name; }
  get role() { return this.account.role; }
  get tag() { return this.account.email.split("@")[0]; }
  path(sub: string) { return `stables/${this.stableId}/${sub}`; }
  private async headers() {
    const s = this.session;
    if (s.refreshToken && Date.now() > s.expiresAt - 5 * 60_000)
      await (s.refreshing ||= this.h.refresh(this).finally(() => { s.refreshing = undefined; }));
    return { "content-type": "application/json", ...(s.idToken ? { authorization: `Bearer ${s.idToken}` } : {}) };
  }
  private finish(o: CallOptions, callable: string, action: string, stable: string, r: { http: number; status: string; message: string; ms: number; attempts: number; failed: boolean; json?: any }, payload: unknown) {
    const expect = o.expect ?? "ok";
    let outcome: Outcome;
    if (expect === "ok") outcome = r.failed ? "unexpected-failure" : "ok";
    else outcome = !r.failed ? "unexpected-success" : expect.test(`${r.status} ${r.message}`) ? "expected-refusal" : "wrong-refusal";
    this.h.record({ at: new Date().toISOString(), stage: this.h.stage, feature: o.feature, callable, action, role: this.role, account: this.tag, stable,
      expected: expect === "ok" ? "ok" : String(expect), outcome, http: r.http, status: r.status, message: r.message, ms: r.ms, attempts: r.attempts,
      ...(outcome==="ok" && callable==="sampleData" && action==="fill" && Number.isInteger(r.json?.result?.writes) ? {writes:r.json.result.writes} : {}),
      ...(outcome === "ok" || outcome === "expected-refusal" ? {} : { payload: sanitize(payload) }) });
    return outcome;
  }

  /**
   * استدعاء وظيفة خادم كما يفعل التطبيق. expect: "ok" (الافتراضي) أو نمط رسالة الرفض المتوقعة.
   * يعيد بيانات الرد عند النجاح. فشل غير متوقع يرمي TrialError (فتتوقف سلسلة هذا الحساب وحده)؛ الرفض المتوقع يعيد undefined.
   */
  async call(name: string, data: Record<string, any>, o: CallOptions): Promise<any> {
    const payload = STABLE_SCOPED.has(name) && this.stableId && data?.stableId === undefined ? { ...data, stableId: this.stableId } : data;
    this.h.guard(payload?.stableId);
    const r = await this.h.http(this.h.target.callUrl(name), { method: "POST", headers: await this.headers(), body: JSON.stringify({ data: payload }) });
    const outcome = this.finish(o, name, String(data?.action || ""), o.stable ?? String(payload?.stableId ?? ""), r, payload);
    if (outcome === "unexpected-failure") throw new TrialError(`${name} ${data?.action || ""}: ${r.message}`);
    return outcome === "ok" ? r.json?.result : undefined;
  }
  /** أمر من أوامر الإسطبل بمعرّف طلب ثابت. */
  op(action: string, requestId: string, data: Record<string, unknown>, o: CallOptions, id?: string) {
    return this.call("operate", { action, requestId, ...(id ? { id } : {}), data }, o);
  }

  /** قراءة وثيقة من قاعدة البيانات برمز الحساب (تحرسها القواعد). expect: "ok" أو "denied" أو "missing". */
  async get(path: string, o: { feature: string; expect?: "ok" | "denied" | "missing" }): Promise<Record<string, any> | null> {
    this.h.guardPath(path);
    const r = await this.h.http(`${this.h.target.documents}/${path}`, { method: "GET", headers: await this.headers() }, 30_000);
    const expect = o.expect ?? "ok";
    const pattern = expect === "denied" ? /PERMISSION_DENIED|UNAUTHENTICATED/ : expect === "missing" ? /NOT_FOUND/ : "ok";
    this.finish({ feature: o.feature, expect: pattern }, "firestore:get", path.replace(/(^|\/)(st[a-f0-9]{24}|trial-[a-z]+-\d+)/g, "$1…"), /^(?:stables|publicStables|stableTerms)\/([^/]+)/.exec(path)?.[1] || "", r, { path });
    return r.failed ? null : { id: path.split("/").pop(), ...decodeFields(r.json?.fields) };
  }
  private structured(collectionId: string, q: Query) {
    const filters = (q.where || []).map(([field, op, value]) => ({ fieldFilter: { field: { fieldPath: field }, op: OPS[op], value: encode(value) } }));
    return {
      from: [{ collectionId }],
      ...(filters.length ? { where: filters.length === 1 ? filters[0] : { compositeFilter: { op: "AND", filters } } } : {}),
      ...(q.orderBy ? { orderBy: q.orderBy.map((fieldPath) => ({ field: { fieldPath }, direction: "ASCENDING" })) } : {}),
      ...(q.startAfter ? { startAt: { values: q.startAfter.map(encode), before: false } } : {}),
      ...(q.limit ? { limit: q.limit } : {}),
    };
  }
  /** استعلام عن مجموعة (parent فارغ = مجموعة جذرية). يعيد الوثائق، أو null عند الرفض. */
  async query(parent: string, collectionId: string, q: Query, o: { feature: string; expect?: "ok" | "denied" }): Promise<Record<string, any>[] | null> {
    this.h.guardPath(parent);
    const url = `${this.h.target.documents}${parent ? "/" + parent : ""}:runQuery`;
    const r = await this.h.http(url, { method: "POST", headers: await this.headers(), body: JSON.stringify({ structuredQuery: this.structured(collectionId, q) }) }, 30_000);
    this.finish({ feature: o.feature, expect: o.expect === "denied" ? /PERMISSION_DENIED|UNAUTHENTICATED/ : "ok" }, "firestore:query", collectionId, /^stables\/([^/]+)/.exec(parent)?.[1] || "", r, { parent, collectionId, q });
    if (r.failed) return null;
    return (r.json as any[]).filter((row) => row.document).map((row) => ({ id: String(row.document.name).split("/").pop(), ...decodeFields(row.document.fields) }));
  }
  /** عدد وثائق استعلام (استعلام عدّ، تحرسه القواعد كالاستعراض). */
  async count(parent: string, collectionId: string, q: Query, o: { feature: string }): Promise<number | null> {
    this.h.guardPath(parent);
    const url = `${this.h.target.documents}${parent ? "/" + parent : ""}:runAggregationQuery`;
    const body = { structuredAggregationQuery: { structuredQuery: this.structured(collectionId, q), aggregations: [{ alias: "n", count: {} }] } };
    const r = await this.h.http(url, { method: "POST", headers: await this.headers(), body: JSON.stringify(body) }, 30_000);
    this.finish({ feature: o.feature }, "firestore:count", collectionId, /^stables\/([^/]+)/.exec(parent)?.[1] || "", r, { parent, collectionId, q });
    return r.failed ? null : Number((r.json as any[])[0]?.result?.aggregateFields?.n?.integerValue ?? 0);
  }
}
