import test from "node:test";
import assert from "node:assert/strict";
import {
  displayAmount,
  displayNumber,
  displayPercent,
  displayPrice,
  displayQuantity,
  formatAmount,
  formatNumber,
  formatPercent,
  formatPrice,
  formatQuantity,
} from "../src/format";

const isolate = (text: string) => `\u2066${text}\u2069`;

test("whitespace and nonnumeric types are missing rather than coerced to numbers", () => {
  for (const value of [" ", "\t", "\n", " \t\r\n ", {}, [], [12], true]) {
    for (const format of [
      formatAmount,
      formatNumber,
      formatQuantity,
      formatPrice,
      formatPercent,
      displayAmount,
      displayNumber,
      displayQuantity,
      displayPrice,
      displayPercent,
    ]) {
      assert.equal(format(value), "—", format.name);
    }
  }
});

test("remaining numeric formatters and displays leave invalid markers bare", () => {
  for (const value of [undefined, null, "", "bad", NaN, Infinity, -Infinity, false]) {
    for (const format of [
      formatNumber,
      formatPrice,
      displayNumber,
      displayQuantity,
      displayPrice,
      displayPercent,
    ]) {
      assert.equal(format(value), "—", format.name);
    }
  }
});

test("nonfinite or malformed numeric strings are missing in every formatter", () => {
  for (const value of ["NaN", "Infinity", "-Infinity", " Infinity ", "1,000", "12abc", " "]) {
    for (const format of [
      formatAmount,
      formatNumber,
      formatQuantity,
      formatPrice,
      formatPercent,
      displayAmount,
      displayNumber,
      displayQuantity,
      displayPrice,
      displayPercent,
    ]) {
      assert.equal(format(value), "—", `${format.name}(${JSON.stringify(value)})`);
    }
  }
});

test("tiny negative numbers round to unsigned zero at each precision", () => {
  assert.equal(displayAmount(-0.004), isolate("0.00"));
  assert.equal(displayQuantity(-0.000000001), isolate("0"));
  assert.equal(displayAmount(-0), isolate("0.00"));
  assert.equal(formatAmount(" -0.004 "), "0.00");
  assert.equal(formatNumber("-0.000000001"), "0");
  assert.equal(formatNumber(-0.000000001), "0");
  assert.equal(formatPrice(-0.000000001), "0.00");
  assert.equal(formatPercent(-0.001), "0%");
  assert.equal(displayNumber(-0.000000001), isolate("0"));
  assert.equal(displayPrice(-0.000000001), isolate("0.00"));
  assert.equal(displayPercent(-0.001), isolate("0%"));
});

test("large values keep grouping and displays isolate the entire formatted text", () => {
  const value = -9876543210.125;
  for (const [format, display, expected] of [
    [formatAmount, displayAmount, "-9,876,543,210.13"],
    [formatNumber, displayNumber, "-9,876,543,210.125"],
    [formatQuantity, displayQuantity, "-9,876,543,210.125"],
    [formatPrice, displayPrice, "-9,876,543,210.125"],
    [formatPercent, displayPercent, "-9,876,543,210.13%"],
  ] as const) {
    assert.equal(format(value), expected, format.name);
    assert.equal(display(value), isolate(expected), display.name);
  }
});

test("very large values and numeric strings are grouped without scientific notation", () => {
  assert.equal(formatNumber(Number.MAX_SAFE_INTEGER), "9,007,199,254,740,991");
  assert.equal(displayNumber(Number.MAX_SAFE_INTEGER), isolate("9,007,199,254,740,991"));
  assert.equal(formatAmount(1e21), "1,000,000,000,000,000,000,000.00");
  assert.equal(formatQuantity(" 1234567 "), "1,234,567");
  assert.equal(displayPercent("1234567.891"), isolate("1,234,567.89%"));
  for (const [text, inner] of [
    [displayAmount(1e21), "1,000,000,000,000,000,000,000.00"],
    [displayPrice(1234567), "1,234,567.00"],
  ] as const) {
    assert.equal(text, isolate(inner));
    assert.doesNotMatch(inner, /[eE⁦-⁩]/);
  }
});
