// Development-only acceptance guard. Neither World nor the Gallery runtime reads the audit.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { discover } from "../apps/client/gallery/catalog";
import { discoverWardrobe, type WardrobeModule } from "../apps/client/gallery/wardrobe-registry";

const classes = ["direct", "composite", "passive", "unresolved"] as const;
const families = new Set([
  "access",
  "articulation",
  "console",
  "docking",
  "equipment",
  "flight",
  "flow",
  "hoist",
  "lift",
  "light",
  "operate",
  "pose",
  "rest",
  "rock",
  "rotor",
  "scene",
  "seat",
  "storage",
  "time-display",
  "transport",
]);
type Classification = (typeof classes)[number];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isClassification(value: unknown): value is Classification {
  return classes.some((classification) => classification === value);
}

/** Enumerate the same trusted modules as the Gallery worker without building any asset. */
const { catalog } = await discoverWardrobe(
  discover(import.meta.glob<{ default: readonly GalleryBuilder[] }>("../asset-packs/*/gallery.ts")),
  import.meta.glob<WardrobeModule>("../asset-packs/*/wearables.ts"),
);
const path = resolve(process.cwd(), "docs/asset-interaction-audit.json");
const manifest: unknown = JSON.parse(readFileSync(path, "utf8"));
if (!isRecord(manifest) || manifest.schemaVersion !== 1 || !isRecord(manifest.entries))
  throw new Error("Invalid interaction audit schema");

const installed = new Set(catalog.items.map(({ key }) => key));
const entries = Object.keys(manifest.entries);
const audited = new Set(entries);
const errors = [
  ...catalog.warnings,
  ...[...installed]
    .filter((key) => !audited.has(key))
    .sort()
    .map((key) => "Needs review: " + key),
  ...entries
    .filter((key) => !installed.has(key))
    .sort()
    .map((key) => "No longer registered: " + key),
];
const canonicalOrder = [...entries].sort();
if (entries.some((key, index) => key !== canonicalOrder[index]))
  errors.push("Audit keys must be sorted");
const counts: Record<Classification, number> = {
  direct: 0,
  composite: 0,
  passive: 0,
  unresolved: 0,
};
for (const [key, entry] of Object.entries(manifest.entries)) {
  if (
    !isRecord(entry) ||
    !isClassification(entry.classification) ||
    !Array.isArray(entry.families)
  ) {
    errors.push("Invalid entry: " + key);
    continue;
  }
  const { classification, reason } = entry;
  const declared: readonly unknown[] = entry.families;
  const hasCandidates = classification === "direct" || classification === "composite";
  if (
    hasCandidates !== declared.length > 0 ||
    declared.some((family) => typeof family !== "string" || !families.has(family)) ||
    new Set(declared).size !== declared.length ||
    ((!hasCandidates || reason !== undefined) && (typeof reason !== "string" || !reason.trim()))
  ) {
    errors.push("Invalid families or missing review reason: " + key);
    continue;
  }
  counts[classification]++;
}
// Keep implemented and verified Gallery mechanisms separate from the
// classification of what could eventually be authored. This is a lower
// bound from existing tests, never a claim about every candidate or World.
const coveragePath = resolve(process.cwd(), "docs/asset-interaction-coverage.json");
const coverage: unknown = JSON.parse(readFileSync(coveragePath, "utf8"));
if (
  !isRecord(coverage) ||
  coverage.schemaVersion !== 1 ||
  coverage.scope !== "gallery-retained-runtime" ||
  !isRecord(coverage.entries)
)
  throw new Error("Invalid interaction coverage schema");
const verified = Object.entries(coverage.entries);
for (const [card, proof] of verified) {
  if (
    !installed.has(card) ||
    !isRecord(proof) ||
    !Array.isArray(proof.controls) ||
    !proof.controls.length ||
    !proof.controls.every((x) => typeof x === "string" && x.trim().length > 0) ||
    typeof proof.evidence !== "string" ||
    !/^tests\/[a-z0-9/-]+\.(test|spec)\.ts$/u.test(proof.evidence) ||
    !existsSync(resolve(process.cwd(), proof.evidence))
  )
    errors.push("Invalid enacted Gallery coverage: " + card);
}
if (errors.length) throw new Error("Gallery interaction audit failed:\n" + errors.join("\n"));
console.log(
  JSON.stringify(
    {
      cards: installed.size,
      packs: new Set(catalog.items.map(({ pack }) => pack)).size,
      evidencedGalleryCards: verified.length,
      ...counts,
    },
    null,
    2,
  ),
);
