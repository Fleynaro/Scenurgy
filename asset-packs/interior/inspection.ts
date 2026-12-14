import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Catalog } from "@scenurgy/contracts";
import type { RuleInspection } from "@scenurgy/generation/planning";
import { floorRuleGuide, historicalFloorRuleGuide } from "./index";
import { floorContext, floorPrograms, installedFurnishing } from "./specialists/furnishing/catalog";

/** @param metadata - Host-verified installation, potentially extended with additional providers.
 * @param setting - Scoped discovery context.
 * @returns The program pinned by the layout manifest or no contribution for another edition.
 * The layout pin covers its dependencies. Comparing the entire catalog lock here would exclude
 * independent provider extensions. Compile with the actual caller's catalog in either case. */
export async function inspect(
  metadata: Catalog,
  setting: string,
): Promise<RuleInspection | undefined> {
  const pin = metadata.packPin("layout");
  if (!pin || setting !== floorContext.setting) return undefined;
  const [stock, legacy] = await Promise.all([installedFurnishing(), installedFurnishing(true)]);
  const editions = [
    { name: "Stock-only furniture layout", edition: stock, guide: floorRuleGuide },
    { name: "Historical furniture layout", edition: legacy, guide: historicalFloorRuleGuide },
  ];
  const match = editions.find(
    ({ edition }) => edition.metadata.packPin(pin.namespace)?.digest === pin.digest,
  );
  if (!match) return undefined;
  // This disposable revision-zero address admits only the formal program. No writer is opened.
  const compiled = await floorPrograms(
    {
      world: parseDurableId("inspector:metadata", ""),
      timeline: parseDurableId("inspector:catalog", ""),
      seed: parseWorldSeed(0),
      catalog: metadata.lock,
      writerEpoch: 1,
      revision: 0,
      nextSequence: 1,
    },
    { metadata, station: match.edition.station, rules: match.edition.rules },
  );
  return {
    pack: "Interior",
    sources: {
      layout: "asset-packs/interior/semantics/layout.ts",
      interior: "asset-packs/interior/index.ts",
    },
    guide: match.guide,
    constructive: match.edition.goals,
    relational: compiled.programs,
    retained: editions
      .filter(({ edition }) => edition.metadata.lock !== metadata.lock)
      .map(({ name, edition }) => ({ name, metadata: edition.metadata })),
  };
}
