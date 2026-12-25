import { test } from "node:test";
import assert from "node:assert/strict";
import * as format from "../src/format";

test("حقل المبلغ يحفظ الهللات المكتوبة بالعربية والفارسية واللاتينية", () => {
  for (const value of ["١٢٥٫٥٠", "۱۲۵٫۵۰", "125.50"])
    assert.equal(Number(format.decimalInputValue(value)), 125.50);
  assert.equal(format.decimalInputValue("١٬٢٥٠٫٠٥"), "1250.05");
  assert.ok(Number.isNaN(Number(format.decimalInputValue("١٢٫٥٫٠"))));
  assert.ok(Number.isNaN(Number(format.decimalInputValue("١٢٬٥٠"))));
});
