import { deepStrictEqual } from "node:assert";
import { test } from "node:test";
import { markdownAnchors, markdownTargets } from "./markdown-links.mjs";

test("ignores fenced example links, retains static links and duplicate headings", () => {
  const doc = [
    "# Stage 1 — \x60World\x60",
    "## Same [name](README.md)",
    "## Same name",
    "[local](../README.md#stage-1)",
    "~~~json",
    "[example](not-a-real-file.md)",
    "~~~",
    "[ref]: <path with spaces.md>",
    "<a id='stable-key'></a>",
  ].join("\n");
  deepStrictEqual([...markdownAnchors(doc)], ["stage-1--world", "same-name", "same-name-1", "stable-key"]);
  deepStrictEqual(markdownTargets(doc), ["README.md", "../README.md#stage-1", "path with spaces.md"]);
});

test("fences require matching delimiters and may use longer closing fences", () => {
  const doc = ["~~~md", "# hidden", "~~", "# still hidden", "~~~~", "# Visible"].join("\n");
  deepStrictEqual([...markdownAnchors(doc)], ["visible"]);
});
