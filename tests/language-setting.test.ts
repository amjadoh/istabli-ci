import test from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {LanguageChoice} from "../src/i18n/language-choice";

test("account setting shows both languages and marks the selected one", () => {
  const html = renderToStaticMarkup(createElement(LanguageChoice,{setting:true}));
  assert.match(html, /<h2>اللغة<\/h2>/);
  assert.match(html, /lang="ar" aria-pressed="true">العربية/);
  assert.match(html, /lang="en" aria-pressed="false">English/);
});
test("the welcome switch still offers just the other language", () => {
  const html = renderToStaticMarkup(createElement(LanguageChoice));
  assert.equal(html.match(/<button/g)?.length,1);
  assert.match(html, /lang="en">English/);
});
