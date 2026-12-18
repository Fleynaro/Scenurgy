/** Run locally with: npx --no-install vite-node asset-packs/real-cities/source/snapshot-catalog.ts [--check].
 * Discovery receives serializable light descriptors; actual data/implementations are lazy. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cards from "../gallery-full";
const dst = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../catalogue.generated.json",
  ),
  text = JSON.stringify(cards);
if (process.argv.includes("--check")) {
  if (fs.readFileSync(dst, "utf8") !== text)
    throw Error("The checked-in Models manifest is stale.");
} else fs.writeFileSync(dst, text);
console.log(
  cards.length +
    " asset card descriptors; " +
    (process.argv.includes("--check") ? "checked" : "written"),
);
