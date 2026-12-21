import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

test("كل عنصر في قائمة الحساب له أيقونة وسهم مثل باقي العناصر", () => {
  // إسطبلي: ظهرت «إرسال إشعار للأعضاء» و«إرسال بلاغ» و«دليل الإسطبلات» على الجوال كلمات متكسرة بلا أيقونة (مراجعة Claude، ٢٨ نوفمبر).
  const app = readFileSync("src/App.tsx", "utf8");
  const start = app.indexOf('<nav className="account-popover"');
  const end = app.indexOf("</nav>", start);
  assert.ok(start > 0 && end > start, "لم أجد قائمة الحساب");
  const menu = app.slice(start, end);
  const buttons = menu.match(/<button onClick=[\s\S]*?<\/button>/g) || [];
  assert.ok(buttons.length >= 10, "عدد عناصر القائمة أقل من المتوقع");
  for (const b of buttons) {
    assert.match(b, /size=\{18\}\/>/, `عنصر بلا أيقونة: ${b.slice(0, 120)}`);
    assert.match(b, /<ChevronLeft size=\{16\}\/>/, `عنصر بلا سهم: ${b.slice(0, 120)}`);
  }
});
