import { expect, test } from "bun:test";
import { assetsOf } from "./downloads";

test("the offline page keeps each script, style and font once", () => {
  const html =
    '<link rel="modulepreload" href="/assets/main-1a.js"><link rel="stylesheet" href="/assets/styles-2b.css">' +
    '<script type="module">import("/assets/main-1a.js")</script><a href="/hors-ligne">Hors ligne</a>';
  expect(assetsOf(html)).toEqual(["/assets/main-1a.js", "/assets/styles-2b.css"]);
  const css = '@font-face{src:url("/fonts/Manrope-variable.ttf") format("truetype")}';
  expect(assetsOf(css)).toEqual(["/fonts/Manrope-variable.ttf"]);
});
