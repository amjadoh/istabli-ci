// إسطبلي (D-127): البلاغ يختار جهته (D-035)، وقرار المنصة يصل الإدارة، والطلب الذي رُوجع بلا زر مراجعة.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { layerFunctions } from "../functions/src/layers";
import { reportTargets } from "../src/report-targets";

const sid = "stable_alpha", other = "stable_bravo";
function server() {
  const rows = new Map<string, Record<string, any>>(), writes: string[] = [];
  const doc = (path: string): any => ({ path, id: path.split("/").pop(), collection: (key: string) => collection(path + "/" + key), get: async () => snap(path) });
  const query = (base: string, filters: [string, any][]): any => ({ base, filters, where: (f: string, _: string, v: any) => query(base, [...filters, [f, v]]), limit: () => query(base, filters),
    orderBy: () => query(base, filters), get: async () => list({ base, filters }) });
  const collection = (base: string): any => ({ ...query(base, []), doc: (id: string) => doc(base + "/" + id) });
  const snap = (p: string) => ({ id: p.split("/").pop(), ref: doc(p), exists: rows.has(p), data: () => rows.get(p) });
  const list = (q: any) => ({ docs: [...rows.keys()].filter((p) => p.slice(0, p.lastIndexOf("/")) === q.base && q.filters.every(([f, v]: any) => rows.get(p)?.[f] === v)).map(snap) });
  const put = (r: any, v: any, o?: any) => { writes.push(r.path); rows.set(r.path, o?.merge ? { ...rows.get(r.path), ...v } : v); };
  const db = { doc, collection, runTransaction: (fn: any) => fn({ get: (r: any) => (r.path ? snap(r.path) : list(r)), set: put, create: put,
    update: (r: any, v: any) => put(r, v, { merge: true }), delete: (r: any) => { writes.push(r.path); rows.delete(r.path); } }) };
  const member = (stable: string, uid: string, role: string, extra = {}) => rows.set(`stables/${stable}/users/${uid}`, { email: uid + "@example.test", role, membershipApproved: true, disabled: false, ...extra });
  const api = layerFunctions(db as any, {}, async (r: any) => ({ u: { uid: r.auth.uid, email: r.auth.uid + "@example.test", displayName: r.auth.uid },
    identity: { email: r.auth.uid + "@example.test", emailVerified: true, signInProvider: "google.com", linkedProviders: ["google.com"] } }) as any);
  return { rows, writes, member, run: (name: "reportProblem" | "platformAdmin", uid: string, data: any) => (api[name] as any).run({ auth: { uid }, data }) };
}
test("D-035: العضو يختار إدارة إسطبله أو إدارة التطبيق، ومالك الإسطبل بلاغه للتطبيق وحده", () => {
  const member = (role: string, id = "s1", name = "نجد") => ({ id, name, role });
  for (const role of ["employee", "owner", "viewer", "visitor"])
    assert.deepEqual(reportTargets([member(role)]).map((x) => [x.label, x.destination, x.stableId]), [["إدارة نجد", "stable", "s1"], ["إدارة التطبيق", "platform", "s1"]]);
  assert.deepEqual(reportTargets([member("admin")]).map((x) => [x.label, x.destination]), [["إدارة التطبيق", "platform"]]);
  assert.equal(reportTargets([member("owner"), member("admin", "s2", "الريان")]).filter((x) => x.destination === "platform").length, 1);
  assert.deepEqual(reportTargets([]).map((x) => x.destination), ["platform"]);
});
test("D-035: بلاغ العضو لإدارة التطبيق لا يكتب في الإسطبل، وبلاغه للإسطبل لا يصل المنصة، والمالك لا يرسل لنفسه", async () => {
  const s = server();
  s.member(sid, "guest", "visitor"); s.member(sid, "boss", "admin");
  const report = (uid: string, destination: string, requestId: string) => s.run("reportProblem", uid, { stableId: sid, kind: "problem", destination, text: "الشاشة لا تفتح", requestId });
  await report("guest", "platform", "report_app_1");
  assert.ok(s.writes.length && s.writes.every((p) => /^platform(Reports|Inbox|ReportUsage)\//.test(p)), s.writes.join(" "));
  s.writes.length = 0;
  await report("guest", "stable", "report_stable_1");
  assert.ok(s.writes.every((p) => p.startsWith("stables/" + sid + "/") || p.startsWith("platformReportUsage/")));
  await assert.rejects(() => report("boss", "stable", "report_boss_1"), /اختر جهة البلاغ/);
});
test("سؤال الزائر يصل الإدارة باسم «سؤال» لا «بلاغ»", async () => {
  const s = server();
  s.member(sid, "guest", "visitor"); s.member(sid, "boss", "admin");
  s.rows.set("stables/" + sid, {}); s.rows.set("publicStables/" + sid, {});
  await s.run("reportProblem", "guest", { action: "inquiry", stableId: sid, kind: "note", destination: "stable", text: "هل تستقبلون الأطفال؟", requestId: "question_1" });
  const alert = [...s.rows].find(([p]) => p.startsWith(`stables/${sid}/users/boss/staffAlerts/`))![1];
  assert.deepEqual([alert.title, alert.body, alert.inquiry], ["سؤال جديد من زائر", "هل تستقبلون الأطفال؟", true]);
});
test("رفض الصفحة العامة يصل مالك الإسطبل ونائبه بسببه وحدهما، والطلب بعدها بلا «راجع الصفحة»", async () => {
  process.env.PLATFORM_ADMIN_EMAILS = "chief@example.test";
  const s = server();
  s.member(sid, "boss", "admin", { primary: true }); s.member(sid, "deputy", "admin"); s.member(sid, "off", "admin", { disabled: true }); s.member(sid, "staff", "employee"); s.member(other, "rival", "admin");
  s.rows.set("stables/" + sid, { name: "نجد" });
  s.rows.set(`stables/${sid}/page/state`, { version: 2, request: { version: 2, status: "pending" }, options: {} });
  s.rows.set("platformReviews/" + sid, { version: 2, content: { name: "نجد" } });
  s.rows.set(`platformInbox/page_${sid}_2`, { type: "page", stableId: sid, version: 2, read: false });
  s.rows.set(`platformInbox/page_${sid}_1`, { type: "page", stableId: sid, version: 1, read: true });
  const inbox = async () => Object.fromEntries((await s.run("platformAdmin", "chief", { action: "inbox" })).items.map((x: any) => [x.version, x.pending]));
  assert.deepEqual(await inbox(), { 1: false, 2: true });
  await s.run("platformAdmin", "chief", { action: "decide", stableId: sid, version: 2, approve: false, reason: "الوصف يحتاج توضيحًا" });
  const alerts = [...s.rows].filter(([p]) => p.includes("/staffAlerts/"));
  assert.deepEqual(alerts.map(([p]) => p.split("/")[3]).sort(), ["boss", "deputy"]);
  assert.ok(alerts.every(([p, x]) => p.startsWith(`stables/${sid}/`) && x.kind === "page_rejected" && x.body.includes("الوصف يحتاج توضيحًا")));
  assert.deepEqual(await inbox(), { 1: false, 2: false });
  assert.match(readFileSync("src/platform-ui.tsx", "utf8"), /item\.pending === false \? /);
});
