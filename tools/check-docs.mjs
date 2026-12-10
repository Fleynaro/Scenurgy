import { readdir, stat, readFile } from "node:fs/promises";
import { dirname, resolve, relative } from "node:path";

// Check maintained workspace directories, not generated dependency or evidence trees.
const roots = ["apps", "packages", "tests", "tools", ".github"];
const failures = [];
async function inspect(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const readme = entries.find((entry) => entry.isFile() && entry.name === "README.md");
  if (!readme) failures.push(directory + ": missing README.md");
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory() && !["node_modules", "dist", "coverage", "test-results"].includes(entry.name)) await inspect(path);
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    const markdown = await readFile(path, "utf8");
    for (const match of markdown.matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = match[1];
      if (!target || /^(?:https?:|mailto:|#)/.test(target)) continue;
      const file = target.split("#")[0];
      if (!file) continue;
      try { await stat(resolve(dirname(path), decodeURIComponent(file))); }
      catch { failures.push(relative(process.cwd(), path) + ": broken link " + target); }
    }
  }
}
for (const root of roots) await inspect(resolve(root));
if (failures.length) { console.error(failures.join("\n")); process.exitCode = 1; }
else console.log("Workspace README presence and local file links passed; anchor and substance review remain separate.");
