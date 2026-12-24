// إسطبلي (الجولة ٣٣، المسار S): حسابا العرض الجديدان على المحاكي: «ريم الوكيلة» وكيلة «فهد العتيبي» (viewer بسجله نفسه) و«خالد النائب»،
// لرحلات الوكيل في dl/real-trials-plan.md (٢-٥، م٥-01..م٥-06). وأزرار الدخول التجريبي لا تُشحن في البناء الحي (check-login-build).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEMO_ACCOUNTS } from "../src/demo-accounts";
import { t } from "../src/i18n";

test("حسابا العرض: demo-agent بلقب «وكيل المالك» وdemo-deputy بلقب «نائب مالك الإسطبل»، بمفاتيح موجودة، ومعرّفات وبريد فريدة", () => {
  const agent = DEMO_ACCOUNTS.find((a) => a.sub === "demo-agent")!, deputy = DEMO_ACCOUNTS.find((a) => a.sub === "demo-deputy")!;
  assert.deepEqual([agent.email, agent.name, agent.label, agent.note], ["agent@demo.example", "ريم الوكيلة", t("ownerSAgent"), t("followsTheOwnerSHorsesAndAccounts")]);
  assert.deepEqual([deputy.email, deputy.name, deputy.label, deputy.note], ["deputy@demo.example", "خالد النائب", t("deputyStableOwner"), t("manageTheWholeStable")]);
  assert.deepEqual([agent.label, deputy.label], ["وكيل المالك", "نائب مالك الإسطبل"]);
  // إسطبلي (الجولة ٣٣): سبعة حسابات عرض (كانت خمسة: المدير، الموظف، مالك الخيل، الزائر، مشرف المنصة).
  assert.equal(DEMO_ACCOUNTS.length, 7);
  assert.equal(new Set(DEMO_ACCOUNTS.map((a) => a.sub)).size, 7);
  assert.equal(new Set(DEMO_ACCOUNTS.map((a) => a.email)).size, 7);
  for (const a of DEMO_ACCOUNTS) assert.match(a.email, /@demo\.example$/);
});

test("بيانات العرض: الوكيلة viewer بسجل مالك فهد نفسه (معرّفه = حسابه)، والنائب admin؛ في التجهيز الأول وفي عرض جُهز قبل الجولة ٣٣", () => {
  const seed = readFileSync("scripts/seed.ts", "utf8");
  assert.ok(seed.includes(`await member(agent, "viewer", "0554444444", owner.uid);`));
  assert.ok(seed.includes(`await member(deputy, "admin", "0555555555");`));
  assert.ok(seed.includes(`...(ownerRecordId ? { ownerRecordId } : {})`));
  // مالك الخيل يُضاف بلا ownerRecordId، فسجل مالكه معرّفه حسابه (manageMember create: ownerId = u.uid)، وهو ما تربطه الوكيلة.
  assert.ok(seed.includes(`await member(ownerUser, "owner", "0552222222");`));
  assert.ok(readFileSync("functions/src/index.ts", "utf8").includes(`data.ownerRecordId || (data.role === "owner" ? u.uid : "")`));
  // مرتان: بعد عضويات التجهيز الأول، وفي فرع «بيانات العرض موجودة من قبل».
  assert.equal(seed.split("await seedProxies(stableId);").length - 1, 2);
});

test("check-login-build: أزرار الدخول التجريبي (ومنها الحسابان الجديدان) لا تمر في البناء الحي، وتلزم في بناء المحاكي", async () => {
  const script = "../scripts/check-login-build.mjs";
  const { checkLoginBuild } = (await import(script)) as { checkLoginBuild: (dir: string, emulator?: boolean) => void };
  const dir = mkdtempSync(join(tmpdir(), "r33-login-"));
  try {
    mkdirSync(join(dir, "assets"));
    writeFileSync(join(dir, "assets", "app.js"), `x="demo-logins";y="agent@demo.example"`);
    assert.throws(() => checkLoginBuild(dir, false), /أزرار الدخول التجريبي/);
    assert.doesNotThrow(() => checkLoginBuild(dir, true));
    writeFileSync(join(dir, "assets", "app.js"), `x="sign-in"`);
    assert.doesNotThrow(() => checkLoginBuild(dir, false));
    assert.throws(() => checkLoginBuild(dir, true), /أزرار الدخول التجريبي/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  // الأزرار كلها من DEMO_ACCOUNTS داخل قسم demo-logins وحده.
  const ui = readFileSync("src/sign-in-ui.tsx", "utf8");
  assert.match(ui, /\{demoMode && onDemo && \(\s*<section className="demo-logins"[^]*?\{DEMO_ACCOUNTS\.map\(/);
});
