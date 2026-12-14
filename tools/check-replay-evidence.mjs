import { readdirSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

// Require explicit positive and negative reports from the browser fixture.
// A missing report or an infrastructure error is not a successful negative control.
const root = "test-results/browser";
const entries = readdirSync(root, { withFileTypes: true, recursive: true });
const find = (name) => entries.filter((entry) => entry.isFile() && entry.name === name)
  .map((entry) => join(entry.parentPath, entry.name));
const positives = find("echo-report.json");
const negatives = find("negative-control-report.json");
if (positives.length !== 2 || negatives.length !== 2) {
  throw new Error("Expected reports from both dev and production profiles");
}
for (const path of positives) {
  const result = spawnSync(process.execPath, ["tools/reproduce.mjs", "--report", path], { stdio: "inherit" });
  if (result.status !== 0) throw new Error("Positive fixture replay failed: " + path);
}
for (const path of negatives) {
  const result = spawnSync(process.execPath, ["tools/reproduce.mjs", "--report", path], { encoding: "utf8" });
  console.log(result.stdout);
  console.error(result.stderr);
  const output = (result.stdout ?? "") + (result.stderr ?? "");
  if (result.status !== 1 || !output.includes('"expected":1729') || !output.includes('"actual":1728')) {
    throw new Error("Negative control must fail for the expected oracle mismatch: " + path);
  }
}
console.log("Positive and deliberately failing oracle reports replayed in both profiles.");
