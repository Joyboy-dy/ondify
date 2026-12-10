import { expect, test } from "bun:test";
import { Refused, afterFailure, assetsOf } from "./downloads";

test("the offline page keeps each script, style and font once", () => {
  const html =
    '<link rel="modulepreload" href="/assets/main-1a.js"><link rel="stylesheet" href="/assets/styles-2b.css">' +
    '<script type="module">import("/assets/main-1a.js")</script><a href="/hors-ligne">Hors ligne</a>';
  expect(assetsOf(html)).toEqual(["/assets/main-1a.js", "/assets/styles-2b.css"]);
  const css = '@font-face{src:url("/fonts/Manrope-variable.ttf") format("truetype")}';
  expect(assetsOf(css)).toEqual(["/fonts/Manrope-variable.ttf"]);
});

test("a download that failed waits, is told about, or leaves the list", () => {
  const cut = new TypeError("Failed to fetch");
  expect(afterFailure(cut, false)).toBe("wait");
  // The browser still says "online": nothing will bring the track by itself.
  expect(afterFailure(cut, true)).toBe("later");
  expect(afterFailure(new Refused(503), true)).toBe("later");
  expect(afterFailure(new Refused(401), true)).toBe("later");
  expect(afterFailure(new Refused(404), true)).toBe("gone");
  expect(afterFailure(new DOMException("full", "QuotaExceededError"), true)).toBe("no-room");
});
