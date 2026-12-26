// T-135: سكربت الحماية ما يقدر يمسح القاعدة الأساسية ولا يطفي الحماية، والحي للحماية والجدول بس وبقفله.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { allowed, commands, counts, GROUPS, MAIN_DB, TEST_DB, usage } from "../scripts/live-safety.mjs";

const open = { ALLOW_LIVE_DEPLOY: "1", ALLOW_QA_DEPLOY: "1" };
test("كل أمر على مشروع البيئة نفسه، ولا أمر يمسح القاعدة الأساسية ولا يطفي الحماية", () => {
  const backup = "projects/istabli-qa/locations/me-central1/backups/0f1e2d3c";
  for (const action of ["status", "protect", "schedule", "clone", "restore", "drop"]) for (const args of commands("qa", action, backup)) {
    assert.equal(args[args.indexOf("--project") + 1], "istabli-qa", action);
    assert.ok(!args.includes("DISABLED"), action);
    if (args[0] === "firestore:databases:delete") assert.equal(args[1], TEST_DB);
    if (args[0] === "firestore:databases:restore") assert.equal(args[args.indexOf("--database") + 1], TEST_DB);
  }
  assert.deepEqual(commands("live", "protect")[0].slice(0, 2), ["firestore:databases:update", MAIN_DB]);
  assert.throws(() => commands("live", "restore", backup), /المشروع istabli/, "نسخة التجربة ما تنرجع على الحي");
  assert.throws(() => commands("qa", "delete"), /فعل غير معروف/);
  assert.throws(() => commands("prod", "status"));
});
test("القراءة مفتوحة، والكتابة بقفل البيئة، وعلى الحي الحماية والجدول بس", () => {
  for (const name of ["qa", "live"]) for (const action of ["status", "counts", "usage"]) assert.equal(allowed(name, action, {}), true);
  assert.equal(allowed("qa", "protect", {}), false);
  assert.equal(allowed("qa", "protect", { ALLOW_LIVE_DEPLOY: "1" }), false, "قفل الحي ما يفتح التجربة");
  assert.equal(allowed("live", "protect", open), true);
  for (const action of ["clone", "restore", "drop"]) { assert.equal(allowed("live", action, open), false, action); assert.equal(allowed("qa", action, open), true, action); }
});
test("العدّ يمر على كل مجموعة في القواعد والخادم", () => {
  const rules = readFileSync("firestore.rules", "utf8"), named = [...rules.matchAll(/match \/((?:[a-zA-Z]+\/(?:\{[^}]+\}|[a-z]+)\/?)+)/g)]
    .flatMap((m) => m[1].split("/").filter((x, i) => x && i % 2 === 0));
  assert.ok(named.includes("switches") && named.includes("horses"), "القواعد انقرت");
  // الخادم: collection("س")، والمسارات المكتوبة `stables/${id}/س/…` و`${base}/س/${id}`.
  const server = readdirSync("functions/src").filter((f) => f.endsWith(".ts")).map((f) => readFileSync("functions/src/" + f, "utf8")).join("\n");
  for (const m of server.matchAll(/collection(?:Group)?\("([a-zA-Z]+)"\)/g)) named.push(m[1]);
  for (const m of server.matchAll(/`((?:stables|users|publicStables|platform[A-Za-z]*|stableTerms|invites|accountLimits|\$\{base\}|\$\{stablePath\(stableId\)\})\/[^`\s]*)`/g))
    named.push(...m[1].replace(/^\$\{(?:base|stablePath\(stableId\))\}\//, "").split("/").filter((x, i) => i % 2 === 0 && /^[a-zA-Z]+$/.test(x)));
  assert.ok(named.includes("termsVersions") && named.includes("switchLog"), "الخادم انقرا");
  for (const group of new Set(named)) if (group !== "databases") assert.ok(GROUPS.includes(group), "ناقص: " + group);
});
test("العدّ على مشروع البيئة والقاعدة المطلوبة، وبالعدّ بس بلا قراءة وثيقة", async () => {
  const calls: [string, any][] = [], opened: string[] = [];
  const connect = async (project: string) => { opened.push(project); return { post: async (path: string, body: any) => { calls.push([path, body]); return { body: [{ result: { aggregateFields: { n: { integerValue: "3" } } } }] }; } }; };
  const rows = await counts("qa", TEST_DB, connect);
  assert.deepEqual(rows, GROUPS.map((g) => [g, 3])); assert.deepEqual(opened, ["istabli-qa"]);
  for (const [path, body] of calls) {
    assert.equal(path, "/projects/istabli-qa/databases/restore-test/documents:runAggregationQuery");
    assert.deepEqual(body.structuredAggregationQuery.aggregations, [{ alias: "n", count: {} }]);
  }
  await assert.rejects(counts("qa", "../other", connect), /قاعدة غير معروفة/); assert.equal(opened.length, 1);
});
test("الاستهلاك: أمس أول، ويوم بلا قراءات صفر في مكانه", async () => {
  const point = (daysAgo: number, n: number) => ({ interval: { endTime: new Date(Date.UTC(2026, 11, 25 - daysAgo)).toISOString() }, value: { int64Value: String(n) } });
  const connect = async () => ({ get: async (_path: string, { queryParams }: any) => ({ body: { timeSeries: [{ points: queryParams.filter.includes("read_count") ? [point(1, 90), point(3, 70)] : [] }] } }) });
  assert.deepEqual(await usage("qa", connect, Date.parse("2026-12-25T09:30:00Z")), { read_count: [0, 90, 0, 70, 0, 0, 0], write_count: [0, 0, 0, 0, 0, 0, 0] });
});
