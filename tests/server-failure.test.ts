// T-136 وT-084 (I7): الرفض العربي يصل بنصه، والعطل البرمجي رسالة عامة وسطر في سجل الخادم.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { errorText, OFFLINE_TEXT } from "../src/error-text";
import { authFailureAction } from "../src/auth-recovery";
import { HttpsError, logFailure, serverFailure } from "../functions/src/localized-error";
import { serverMessageKey } from "../functions/src/server-messages";

function logged(work: () => unknown) {
  const lines: unknown[][] = [], real = console.error;
  console.error = (...args: unknown[]) => { lines.push(args); };
  try { return { out: work() as HttpsError, lines }; } finally { console.error = real; }
}
test("رفض متوقع بنصه وبلا سجل", () => {
  const { out, lines } = logged(() => serverFailure(new Error("المبلغ أكبر من المتبقي"), "تعذر حفظ العملية", "operate income.pay"));
  assert.equal(out.message, "المبلغ أكبر من المتبقي"); assert.equal(out.code, "failed-precondition"); assert.equal(lines.length, 0);
});
test("عطل برمجي أو من قاعدة البيانات: رسالة عامة ومكتوب في السجل", () => {
  for (const e of [new TypeError("Cannot read properties of undefined"), Object.assign(new Error("9 FAILED_PRECONDITION: index"), { code: 9 }),
    new SyntaxError("Unexpected token 'ا', \"اسم\" is not valid JSON"), "نص"]) {
    const { out, lines } = logged(() => serverFailure(e, "تعذر حفظ العملية", "operate income.pay"));
    assert.equal(out.message, "تعذر حفظ العملية"); assert.equal(lines.length, 1);
    const line = JSON.parse(String(lines[0][0])); assert.equal(line.severity, "ERROR"); assert.match(line.message, /^unexpected operate income\.pay: /);
  }
});
test("رفض بصيغته يبقى كما هو", () => { const e = new HttpsError("unauthenticated", "سجل الدخول أولًا"); assert.equal(serverFailure(e, "س", "x"), e); });
test("رمز مكتوب يغيّر رمز الرفض ويبقي نصه", () => {
  const { out, lines } = logged(() => serverFailure(new HttpsError("invalid-argument", "حدد حسابك"), "س", "x", "permission-denied"));
  assert.equal(out.code, "permission-denied"); assert.equal(out.message, "حدد حسابك"); assert.equal(lines.length, 0);
  assert.equal(logged(() => serverFailure(new TypeError("x"), "الدخول غير مسموح", "account", "permission-denied")).out.code, "permission-denied");
});
test("عطل لا يُعرف معه أحُفظت العملية: رمز unavailable، فيبقى معرّف الطلب عند التطبيق ونص الانقطاع (D-133)", () => {
  for (const [code, text] of [[1, "x"], [2, "x"], [4, "x"], [8, "x"], [10, "x"], [13, "x"], [14, "x"], [16, "x"], [3, "The referenced transaction has expired"]] as const) {
    const { out, lines } = logged(() => serverFailure(Object.assign(new Error(text), { code }), "تعذر حفظ العملية", "operate income.pay", "failed-precondition"));
    assert.equal(out.code, "unavailable"); assert.equal(lines.length, 1);
    assert.equal(errorText(Object.assign(new Error(out.message), { code: "functions/" + out.code, details: out.details })), OFFLINE_TEXT);
  }
});
test("قائمة الرموز هي نفسها قائمة مكتبة Firestore", () => {
  const library = readFileSync("node_modules/@google-cloud/firestore/build/src/transaction.js", "utf8").split("function isRetryableTransactionError")[1].split("return true")[0];
  const codes = [...library.matchAll(/case (\d+)/g)].map((m) => Number(m[1])); assert.equal(codes.length, 8);
  for (let code = 1; code <= 16; code++)
    assert.equal(logged(() => serverFailure(Object.assign(new Error("x"), { code }), "س", "x")).out.code === "unavailable", codes.includes(code), String(code));
});
test("فتح الإسطبل: انقطاع قاعدة البيانات يعيد المحاولة، والرفض والعطل البرمجي يمنع", () => {
  const code = readFileSync("functions/src/index.ts", "utf8"); assert.match(code, /serverFailure\(e, "الدخول غير مسموح", "ensureProfile", "permission-denied"\)/);
  const action = (e: unknown) => authFailureAction({ code: "functions/" + logged(() => serverFailure(e, "الدخول غير مسموح", "ensureProfile", "permission-denied")).out.code });
  for (const code of [1, 2, 4, 8, 10, 13, 14, 16]) assert.equal(action(Object.assign(new Error("x"), { code })), "retry", String(code));
  assert.equal(action(new Error("الحساب موقوف")), "block"); assert.equal(action(new TypeError("x")), "block");
});
test("السجل بلا بريد ولا رقم طويل، ومسار الملف يبقى", () => {
  const { lines } = logged(() => logFailure("operate", Object.assign(new Error("x"), { stack: "Error: a.b+c@mail.example.com 0501234567 ٠٥٠١٢٣٤٥٦٧ ۰۵۰۱۲۳۴\n at /workspace/node_modules/@google-cloud/firestore/build/src/a.js:123456:7" })));
  assert.equal(JSON.parse(String(lines[0][0])).message, "unexpected operate: Error: <بريد> <رقم> <رقم> <رقم>\n at /workspace/node_modules/@google-cloud/firestore/build/src/a.js:123456:7");
});
test("كل رسالة عامة لها ترجمة", () => {
  const texts = readdirSync("functions/src").filter((f) => f.endsWith(".ts")).flatMap((f) =>
    [...readFileSync("functions/src/" + f, "utf8").matchAll(/(?:serverFailure|refuse)\((?:e|error), ?"([^"]+)"/g)].map((m) => m[1]));
  assert.ok(texts.length >= 18, String(texts.length));
  for (const text of texts) assert.ok(serverMessageKey(text), text);
});
test("ما بقي مكان يرجع نص أي خطأ للعميل، ولا سطر عطل بلا درجة", () => {
  for (const file of readdirSync("functions/src").filter((f) => f.endsWith(".ts") && f !== "localized-error.ts")) {
    const code = readFileSync("functions/src/" + file, "utf8");
    assert.doesNotMatch(code, /instanceof Error \?/, file);
    assert.doesNotMatch(code, /new HttpsError\([^)]*as Error\)\.message/, file);
    assert.doesNotMatch(code, /console\.error\(/, file);
  }
});
