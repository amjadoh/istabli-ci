import test from "node:test";
import assert from "node:assert/strict";
import { legalLayout } from "../src/i18n/legal-layout";
import { translate } from "../src/i18n";
import { parseRoute } from "../src/layer-links";
const { checkStoreReady } = await import(new URL("../scripts/store-ready.mjs", import.meta.url).href);

for (const locale of ["ar","en"] as const) for (const page of ["privacy","terms"] as const) {
  test(locale + " public " + page, () => {
    assert.deepEqual(parseRoute("/" + page), {name: page});
    const blocks = legalLayout[page];
    assert.equal(blocks.filter(block => block.kind === "h2").length, page === "privacy" ? 11 : 12);
    const keys = blocks.flatMap(block => "items" in block ? [...block.items] : "rows" in block ? [...block.labels, ...block.rows.flat()] : [block.key]);
    for (const key of keys) {
      const text = translate(locale, key, {brand:"Brand",owner:"Owner",support:"Support",effective:"Date",deleteWord:"Delete",deleteLink:"/delete-account"});
      assert.ok(text.trim() && !text.includes("undefined"), key);
      if (locale === "en") assert.doesNotMatch(text, /[\u0600-\u06ff]/);
    }
  });
}
test("store readiness requires all three values only for publication checks", () => {
  const complete = {owner:"Example",support:"test@example.test",effective:"2026-01-01"};
  checkStoreReady("1", complete);
  for (const key of Object.keys(complete)) {
    const incomplete = {...complete,[key]:"  "};
    checkStoreReady("0", incomplete);
    assert.throws(() => checkStoreReady("1", incomplete), new RegExp(key));
  }
});
