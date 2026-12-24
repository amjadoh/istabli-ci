// إسطبلي (٢٢ ديسمبر ٢٠٢٦، تجربة السامسونج): العطل 5 (إلغاء الدعوة بتأكيد)، والعطل 6 (الدعوات والشروط في سجل العمليات)، والعطل 11 (خروج مشرف المنصة).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Firestore } from "firebase-admin/firestore";
import { layerFunctions } from "../functions/src/layers";
import { termsFunctions } from "../functions/src/terms";
import { actionLabel } from "../src/action-labels";

/** قاعدة بيانات في الذاكرة تكفي لمعالج الخادم الحقيقي (وثائق، ومعاملة، واستعلام مساواة). */
function memoryDb(seed: Record<string, Record<string, unknown>>) {
  const docs = new Map(Object.entries(seed));
  const ref = (path: string) => ({ path });
  const snap = (path: string) => ({ exists: docs.has(path), id: path.split("/").at(-1), ref: ref(path), data: () => docs.get(path) });
  const query = (collection: string, filters: [string, unknown][] = []): Record<string, unknown> => ({
    where: (field: string, _op: string, value: unknown) => query(collection, [...filters, [field, value]]), limit: () => query(collection, filters),
    run: () => ({ docs: [...docs.keys()].filter((p) => p.startsWith(collection + "/") && filters.every(([f, v]) => docs.get(p)![f] === v)).map(snap) }),
  });
  const tx = {
    get: async (x: { path?: string; run?: () => unknown }) => (x.path ? snap(x.path) : x.run!()),
    set: (r: { path: string }, data: Record<string, unknown>) => void docs.set(r.path, { ...docs.get(r.path), ...data }),
    create: (r: { path: string }, data: Record<string, unknown>) => { assert.ok(!docs.has(r.path), r.path); docs.set(r.path, data); },
    update: (r: { path: string }, data: Record<string, unknown>) => void docs.set(r.path, { ...docs.get(r.path), ...data }),
    delete: (r: { path: string }) => void docs.delete(r.path),
  };
  return { docs, db: { doc: ref, collection: query, runTransaction: (fn: (t: typeof tx) => unknown) => fn(tx) } as unknown as Firestore };
}
const SID = "stable_alpha";
function server() {
  const member = { role: "admin", primary: true, displayName: "أمجد المالك", membershipApproved: true, disabled: false, email: "owner@example.test" };
  const { docs, db } = memoryDb({ [`stables/${SID}`]: { name: "إسطبل" }, [`stables/${SID}/users/boss`]: member });
  const verify = async () => ({ u: { uid: "boss", email: "owner@example.test" }, identity: { email: "owner@example.test", emailVerified: true, signInProvider: "password", linkedProviders: ["password"] } }) as never;
  const call = (fn: unknown, data: Record<string, unknown>) => (fn as { run: (r: unknown) => Promise<Record<string, unknown>> }).run({ data: { stableId: SID, ...data }, auth: { uid: "boss" } });
  const log = () => [...docs].filter(([p]) => p.startsWith(`stables/${SID}/activities/`)).map(([, d]) => d);
  return { call, log, invites: layerFunctions(db, {}, verify).stableInvites, terms: termsFunctions(db, {}, verify).stableTerms };
}
test("العطل 6: إنشاء الدعوة وإلغاؤها وحفظ الشروط تظهر في سجل العمليات باسم من نفّذها، وبلا بريد ولا رابط", async () => {
  const { call, log, invites, terms } = server();
  const made = await call(invites, { action: "create", role: "employee", label: "سالم", recipientEmail: "salem@example.test" });
  await call(invites, { action: "revoke", inviteId: made.id });
  await call(invites, { action: "revoke", inviteId: made.id });
  await call(terms, { action: "save", kind: "boarding", text: "شروط الإيواء في الإسطبل." });
  await call(terms, { action: "save", kind: "boarding", text: "شروط الإيواء في الإسطبل." });
  assert.deepEqual(log().map((x) => x.action), ["invite.create", "invite.revoke", "terms.save"], "الإلغاء المكرر والحفظ بلا تغيير لا يتكرران");
  for (const row of log()) {
    assert.deepEqual([row.performedBy, row.performedByName], ["boss", "أمجد المالك"]);
    assert.doesNotMatch(JSON.stringify(row), /salem|سالم/);
    assert.ok(!JSON.stringify(row).includes(String(made.token)));
    assert.notEqual(actionLabel(String(row.action)), actionLabel("غير معروف"));
  }
});
test("العطل 5: زر «إلغاء الدعوة» يفتح تأكيدًا، والإلغاء من زر التأكيد وحده", () => {
  const ui = readFileSync("src/stable-admin-ui.tsx", "utf8");
  const calls = [...ui.matchAll(/revokeInvite\(invite\.id\)/g)].map((m) => ui.slice(m.index - 330, m.index));
  assert.equal(calls.length, 2, "«رابط جديد»، والتأكيد");
  assert.ok(calls.some((x) => x.includes("data-confirm-cancel")));
  assert.match(ui, /onClick=\{\(\) => setCancelling\(invite\.id\)\}>\{t\("cancelInvitation"\)\}/);
});
test("العطل 11: صفحة إدارة المنصة فيها «حسابي» بتسجيل الخروج واللغة، و«حذف الحساب» آخرها لا أولها", () => {
  const page = readFileSync("src/platform-ui.tsx", "utf8"), account = page.slice(page.indexOf("id={PLATFORM_ACCOUNT}"));
  assert.match(account, /<LanguageChoice \/>[\s\S]*onClick=\{onLogout\}>\{t\("signOut"\)\}[\s\S]*\/delete-account/);
  assert.equal(page.split("/delete-account").length - 1, 1);
  assert.match(readFileSync("src/App.tsx", "utf8"), /<PlatformAdmin [^\n]*onLogout=\{\(\) => void logout\(\)/);
  assert.match(readFileSync("src/layers-ui.tsx", "utf8"), /className="header-login" onClick=\{\(\) => \(onAccount \|\| openMyAccount\)\(\)\}>\{t\("myAccount"\)\}/);
});
