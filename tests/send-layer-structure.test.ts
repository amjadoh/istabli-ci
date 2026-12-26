// إسطبلي (T-157): بنية طبقة الإرسال كما في الكود: رقم الملكية من ملف واحد، وكل نموذج يكتب مبلغًا بمعرّفه، وكل حقل يرسله مصنّف في بصمة الخادم، ولا اختبار شاشة يضيف الرقم الحالي لحاله.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { CONTENT_FIELDS, FORM_ONLY, GUARD_FIELDS } from "../functions/src/command-receipt";

const files = readdirSync("src").filter((f) => /\.tsx?$/.test(f)), read = (f: string) => readFileSync("src/" + f, "utf8");
const walk = (node: ts.Node, visit: (n: ts.Node) => void) => { visit(node); node.forEachChild((x) => walk(x, visit)); };
const source = (f: string) => ts.createSourceFile(f, read(f), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const prop = (o: ts.ObjectLiteralExpression, name: string) => o.properties.find((p) => p.name && (p.name as any).text === name) as ts.PropertyAssignment | undefined;
/** أسماء الحقول المكتوبة في كائن، ومنها ما يُنشر بشرط (`...(x ? { a } : {})`). */
const keys = (o: ts.Expression, out: string[] = []): string[] => {
  if (ts.isObjectLiteralExpression(o)) for (const p of o.properties) if (ts.isSpreadAssignment(p)) keys(p.expression, out); else if (p.name) out.push((p.name as any).text);
  if (ts.isParenthesizedExpression(o)) keys(o.expression, out);
  if (ts.isConditionalExpression(o)) { keys(o.whenTrue, out); keys(o.whenFalse, out); }
  return out;
};
const known = (action: string, field: string) => field in CONTENT_FIELDS[action] || (GUARD_FIELDS as readonly string[]).includes(field) || (FORM_ONLY[action] || []).includes(field);

test("رقم ملكية الخيل يُقرأ في src من ownership-pin.ts وحده، والآلية القديمة زالت", () => {
  assert.deepEqual(files.filter((f) => /\bownershipOf\(/.test(read(f))), ["ownership-pin.ts"]);
  assert.deepEqual(files.filter((f) => /useKept|openedOwnership|\.refused\(/.test(read(f))), []);
});
test("اختبارات الشاشة لا تضيف رقم الملكية الحالي لحالها (applyNow)", () => {
  for (const f of readdirSync("tests").filter((x) => /^(owner-guard-screens|send-.*)\.test\.ts$|^send-.*\.ts$/.test(x) && x !== "send-layer-structure.test.ts")) assert.doesNotMatch(readFileSync("tests/" + f, "utf8"), /applyNow/, f);
});
/** ضغطة أو تأكيد على سجل قائم، يحرسه في الخادم ما رُئي منه (حالته أو نسخته)، فإعادته بأي محتوى لا تكتب مبلغًا ثانيًا. وغيرها بمعرّف نموذجه. */
const GUARDED_PRESS: Record<string, string> = {
  "booking.attendance": "الحجز مؤكد مرة واحدة", "booking.fee.waive": "نسخة الحجز (expected)", "booking.cancel": "الحجز القائم يُلغى مرة", "request.accept": "نسخة العرض (expectedOffer)", "expense.delete": "المصروف يُحذف مرة",
};
test("كل نموذج في App يكتب مبلغًا يرسل معرّف فتحه، وحقوله مصنّفة", () => {
  const app = source("App.tsx"), without: string[] = [], unknown: string[] = [], seen = new Set<string>();
  walk(app, (n) => {
    if (!ts.isObjectLiteralExpression(n)) return;
    const submit = prop(n, "submit"); if (!submit) return;
    const commands: ts.ObjectLiteralExpression[] = []; walk(submit, (x) => { if (ts.isCallExpression(x) && x.expression.getText() === "execute" && ts.isObjectLiteralExpression(x.arguments[0])) commands.push(x.arguments[0]); });
    for (const c of commands) {
      const action = (prop(c, "action")!.initializer as ts.StringLiteral).text; if (!CONTENT_FIELDS[action]) continue; seen.add(action);
      if (!keys(c).includes("requestId")) without.push(action);
      const data = prop(c, "data")?.initializer, whole = data && (data.getText() === "d" || /\.\.\.d\b/.test(data.getText()));
      const fields = [...(data ? keys(data) : []), ...(whole ? [...keys(prop(n, "values")?.initializer || ts.factory.createObjectLiteralExpression())] : [])];
      if (whole) walk(prop(n, "fields")!, (x) => { if (ts.isObjectLiteralExpression(x)) { const name = prop(x, "name"), label = prop(x, "label"); if (name && label && ts.isStringLiteral(name.initializer)) fields.push(name.initializer.text); } });
      for (const f of fields) if (!["beforeOwnerCharge", "countedAt", "prepaidExit"].includes(f) && !known(action, f)) unknown.push(`${action}: ${f}`);
    }
  });
  assert.deepEqual([without, [...new Set(unknown)]], [[], []]);
  for (const action of ["expense.save", "expense.pay", "expense.payment.void", "stock.purchase", "stock.purchase.correct", "stock.move", "stock.reconcile", "stock.value", "horse.save", "horse.checkout", "horse.restore"]) assert.ok(seen.has(action), "نموذج لم يُفحص: " + action);
});
test("كل أمر مبلغ من شاشات الخدمات والحسابات بمعرّف نموذجه أو بحارس مكتوب، وحقوله مصنّفة", () => {
  const without: string[] = [], unknown: string[] = [], seen = new Set<string>();
  for (const f of files) walk(source(f), (n) => {
    if (!ts.isCallExpression(n) || !/^(act|send)$/.test(n.expression.getText()) || !n.arguments[0] || !ts.isStringLiteral(n.arguments[0])) return;
    const action = n.arguments[0].text; if (!CONTENT_FIELDS[action]) return; seen.add(action);
    if (n.arguments.length < 4 && !GUARDED_PRESS[action]) without.push(`${f}: ${action}`);
    if (n.arguments[2]) for (const field of keys(n.arguments[2])) if (!known(action, field)) unknown.push(`${action}: ${field}`);
  });
  assert.deepEqual([without, [...new Set(unknown)]], [[], []]);
  for (const action of ["service.record", "service.record.cancel", "horse.services.save", "visitor.payment", "visitor.payment.void", "booking.create", "service.performance", "horse.service.pause"]) assert.ok(seen.has(action), action);
  assert.match(read("account-ui.tsx"), /onPay\(commandData, requestId\)/); assert.match(read("account-ui.tsx"), /onChange\("income\.void", voidId, \{[^}]*\}, requestId\)/);
});
test("App يعرض السجل المحفوظ من البيانات الحية بدل «تم»، ونموذجا المصروف بتأكيد اسم المالك", () => {
  const app = read("App.tsx");
  assert.match(app, /alreadySaved\.current = savedFrom\(command\.action, result\)/); assert.match(app, /alreadySaved\.current = savedFromError\(command\.action, e\)/);
  assert.match(app, /if \(outcome\.current \|\| \(done && !alreadySaved\.current\)\) setToast/); assert.match(app, /<SavedRecord saved=\{detail\.saved\} state=\{s\}/);
  assert.match(app, /owners: \{ opened: openedOwners\(s\), on: horseExpenseOwners\(h\.id\) \}/); assert.match(app, /owners: \{ opened: openedOwners\(s\), on: \(live, v\) => expenseOwners\(live, v, e\) \}/);
});
