import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { posix } from "node:path";
import { markdownAnchors, markdownTargets } from "./markdown-links.mjs";

// Git, not a hardcoded list of roots, defines maintained paths. Include new
// nonignored files so README coverage is checked before their first commit.
const tracked = new Set(
  execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean),
);
// Ignore paths deliberately removed in the working tree, even before the
// deletion is staged. Their remaining inbound links must still be reported.
for (const path of execFileSync("git", ["ls-files", "-z", "--deleted"], { encoding: "utf8" }).split(
  "\0",
))
  if (path) tracked.delete(path);
const directories = new Set(["."]);
for (const path of tracked) {
  for (
    let directory = posix.dirname(path);
    !directories.has(directory);
    directory = posix.dirname(directory)
  ) {
    directories.add(directory);
  }
}

const failures = [];
for (const directory of directories) {
  const readme = posix.join(directory, "README.md");
  if (!tracked.has(readme)) failures.push(directory + ": missing README.md");
}

const markdown = new Map();
for (const path of tracked) {
  if (path.endsWith(".md")) markdown.set(path, await readFile(path, "utf8"));
}
const anchors = new Map([...markdown].map(([path, content]) => [path, markdownAnchors(content)]));

// Keep each pack's locally visible agent rules aligned with the canonical
// material policy. Discover packages from tracked files, including new ones.
const sharedAssetRules = "asset-packs/AGENTS.md";
const renderGates = [
  "#6-visual-realism-and-efficient-pbr",
  "#7-reusable-context-scenes-and-material-quality",
  "#8-continuous-solid-fracture-and-object-specific-section-materials",
  "#9-runtime-interactions-and-simulation-controls",
];
const packRules = new Set();
for (const path of tracked) {
  if (/^asset-packs\/[^/]+\/package\.json$/.test(path)) {
    packRules.add(posix.join(posix.dirname(path), "AGENTS.md"));
  }
  if (path.startsWith("asset-packs/") && path.endsWith("/AGENTS.md") && path !== sharedAssetRules)
    packRules.add(path);
}
for (const rules of packRules) {
  const content = markdown.get(rules);
  const base = posix.relative(posix.dirname(rules), sharedAssetRules);
  if (content === undefined) {
    failures.push(rules + ": missing local asset-pack instructions");
  } else {
    const links = new Set(markdownTargets(content));
    for (const gate of renderGates)
      if (!links.has(base + gate))
        failures.push(rules + ": missing explicit link to " + base + gate);
  }
}

for (const [path, content] of markdown) {
  for (const target of markdownTargets(content)) {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) continue;
    try {
      const separator = target.indexOf("#");
      const filePart = separator < 0 ? target : target.slice(0, separator);
      const fragment = separator < 0 ? "" : decodeURIComponent(target.slice(separator + 1));
      const destination =
        filePart === ""
          ? path
          : posix
              .normalize(posix.join(posix.dirname(path), decodeURIComponent(filePart)))
              .replace(/\/$/, "");
      // A repository-relative link may target a maintained directory or a file.
      if (!tracked.has(destination) && !directories.has(destination)) {
        failures.push(path + ": missing target " + target);
        continue;
      }
      if (fragment && anchors.has(destination) && !anchors.get(destination).has(fragment)) {
        failures.push(path + ": missing anchor " + target);
      }
    } catch {
      failures.push(path + ": malformed local URL " + target);
    }
  }
}

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log(
    "Checked " +
      directories.size +
      " maintained directories and " +
      markdown.size +
      " Markdown files (file links and ATX/explicit anchors). Substance and schema validation remain separate.",
  );
}
