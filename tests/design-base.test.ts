// إسطبلي (T-141): الأساس المشترك للشكل: الحرف المفرد، وأيام الحجوزات، ولا مقاس تحت 12.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StableAvatar } from "../src/stable-avatar";
import { bookingDay } from "../src/service-rules";

test("إسطبل يبدأ اسمه بالهاء: «هـ» لا «ه» التي تشبه الرقم ٥", () => {
  assert.match(renderToStaticMarkup(createElement(StableAvatar, { name: "إسطبل الهدى" })), />هـ</);
  assert.match(renderToStaticMarkup(createElement(StableAvatar, { name: "إسطبل الأثيل" })), />أ</);
});
test("(C-34) تحت اليوم عدد حجوزاته القائمة، ويوم مضى وفيه مؤكد بلا حضور يتلوّن، والملغي والمرفوض لا يُعدّان", () => {
  const rows = ["pending", "confirmed", "attended", "no_show", "cancelled", "rejected", "late_cancelled"].map((status, i) => ({ id: String(i), date: "2026-12-20", status })) as any[];
  assert.deepEqual(bookingDay(rows, "2026-12-20", "2026-12-24"), { count: 4, late: true });
  assert.deepEqual(bookingDay(rows, "2026-12-20", "2026-12-20"), { count: 4, late: false }, "اليوم نفسه ليس متأخرًا");
  assert.deepEqual(bookingDay(rows.filter((r) => r.status !== "confirmed"), "2026-12-20", "2026-12-24"), { count: 3, late: false });
  assert.deepEqual(bookingDay(rows, "2026-12-21", "2026-12-24"), { count: 0, late: false });
});
test("لا مقاس خط تحت 12 في شاشات ما بعد الدخول، إلا أيام الحجز المحسوبة وكلمة الشعار في شاشة الفتح", () => {
  const site = /^(landing|landing-wide|site-mobile|tour|wide|qa-banner|construction-banner|user-preview)\.css$/;
  for (const file of readdirSync("src").filter((f) => f.endsWith(".css") && !site.test(f)))
    for (const rule of readFileSync("src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      if (/\.svc-days|\.startup-/.test(rule[1])) continue;
      for (const size of rule[2].matchAll(/(?:font-size\s*:\s*|font\s*:[^;]*?)([\d.]+)px/g)) assert.ok(Number(size[1]) >= 12, `${file} ${rule[1].trim()} ${size[1]}`);
    }
});
