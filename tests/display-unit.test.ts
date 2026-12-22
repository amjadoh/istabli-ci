import test from "node:test";
import assert from "node:assert/strict";
import { displayUnit } from "../functions/src/display-unit";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Unit } from "../src/display-unit";

test("only the ten known inventory units are translated, and only in English", () => {
  for (const [ar, en] of Object.entries({
    "كجم":"kg", "جم":"g", "لتر":"L", "مل":"mL", "كيس":"bag", "ربطة":"bale",
    "حبة":"piece", "علبة":"box", "كرتون":"carton", "جالون":"gallon",
  })) {
    assert.equal(displayUnit(ar, "ar"), ar);
    assert.equal(displayUnit(ar, "en"), en);
  }
  for (const value of ["وحدة خاصة", "كيس 25 كجم", "Box", " كيس ", "constructor"]) {
    for (const language of ["ar","en"] as const) assert.equal(displayUnit(value, language), value);
    assert.equal(renderToStaticMarkup(createElement(Unit, {value})), '<bdi dir="auto">' + value + '</bdi>');
  }
});
