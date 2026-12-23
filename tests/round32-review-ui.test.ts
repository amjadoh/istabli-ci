// إسطبلي (الجولة ٣٢، الإصلاح): اختبارات انحدار مراجعة الجولة ٣٢ المستقلة (round-32 review regression tests)، كما كتبها المراجع دون تعديل.
// مراجعة الجولة ٣٢ المستقلة (غير مودعة): N-02، تنبيه انتقال الكشف قبل حفظ تغيير المالك.
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Row } from "../functions/src/domain";
import { businessDay } from "../functions/src/dates";
import { horseAccount } from "../functions/src/accounts";
import { ownerChangeWarning } from "../src/billing-start";

const today = businessDay(new Date().toISOString());
const month = today.slice(0, 7);

test("R-4 (N-02): خيل عليه رسوم إيواء غير مسددة لم يحل موعدها بعد: تنتقل إلى المالك الجديد، والتنبيه لا يظهر", () => {
  const s = emptyState();
  s.owners = [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }];
  // الدفع آخر الشهر: إيواء هذا الشهر بند غير مسدد موعده نهاية الشهر.
  const h: Row = { id: "a", name: "خيل a", ownerId: "o1", ownerName: "فهد", status: "boarding", entryDate: month + "-01", dueDate: month + "-01",
    paymentTiming: "end", billingPolicy: "full_month", boardingFee: 1000 };
  s.horses = [h];
  const unpaid = horseAccount(s, h, today).items.reduce((n, i) => n + i.remaining, 0);
  assert.equal(unpaid, 1000, "على الخيل بند غير مسدد سينتقل مع الكشف");
  // البند (القسم ١، N-02): «وعلى الخيل بنود غير مسددة أو حجوزات مؤكدة» يظهر التنبيه.
  assert.notEqual(ownerChangeWarning(s, { ...h, ownerId: "o2" }, today, "admin"), "", "لا تنبيه مع أن 1,000 غير مسددة ستنتقل");
});

test("R-5 (N-08، جدول النصوص الصف 4): سطر الحجز الملغى بخروج الخيل في «حجوزاتي» مستعمل في الواجهة", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const used = readdirSync("src").filter((f) => /\.(tsx?|ts)$/.test(f))
    .some((f) => readFileSync("src/" + f, "utf8").includes("bookingCanceledHorseLeft"));
  assert.equal(used, true, "المفتاح bookingCanceledHorseLeft موجود في ar.ts/en.ts ولا يستعمله أي ملف في src");
});
