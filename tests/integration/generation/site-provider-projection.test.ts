import { expect, it } from "vitest";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { InstalledLayoutRegistry, type GenerationDecision } from "@scenurgy/generation";
import { buildSiteGeometry } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
  type SiteProviderLink,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";

const signal = new AbortController().signal;
const id = (name: string) => parseDurableId(name, "");
const compactDesign = "zoning-stock:compactDesign";
const compactType = "zoning-stock:Compact";
const compactProvider = "zoning-stock:compact";
const style = { period: 0.31, richness: 0.57, hue: 235 };

/** Standalone manifests from a larger catalogue, deliberately declaring apartment
 * slices before the compact house. The same real production building geometry is
 * exposed under separate test edition keys without faking footprint evidence. */
function installedStock(n = 70) {
  const home = siteBuildings.recipes.find(({ type }) => type === "built:Dwelling");
  const block = siteBuildings.recipes.find(({ type }) => type === "built:Apartments");
  if (!home || !block) throw Error("No independent building evidence");
  const symbols: SymbolDefinition[] = [];
  const recipes: SiteProviderLink[] = [];
  const visited = new Set<string>();
  /** @param source - Real independent native builder. @param type - Concrete local variant.
   * @param provider - Canonical operation. @param design - Optional exact authored choice. */
  function supply(source: SiteProviderLink, type: string, provider: string, design?: string) {
    symbols.push(
      { id: type, kind: "type", label: type, parents: ["site:Shelter"] },
      { id: provider, kind: "provider", label: provider, outputs: [type] },
    );
    if (design)
      symbols.push({ id: design, kind: "design", label: design, design: { type, edition: "v1" } });
    recipes.push({
      ...source,
      type,
      form: type,
      provider,
      services: ["site:Shelter"],
      ...(design && { design }),
      build(...args) {
        visited.add(provider);
        source.build(...args);
      },
    });
  }
  for (let i = 0; i < n; i++)
    supply(block, "zoning-stock:Block" + String(i), "zoning-stock:apartment" + String(i));
  supply(home, compactType, compactProvider, compactDesign);
  const pack: SiteProviderPack = { namespace: "zoning-stock", version: "1.0.0", symbols, recipes };
  return { pack, visited };
}

/** Drive the same indexed command and verification that Standard uses, without a browser-specific
 * fixture parser or a stubbed placement callback. @returns Saved journal and physical trial log. */
async function run({
  floors,
  tight,
  design,
  seed,
}: {
  floors: number;
  tight: boolean;
  design?: string;
  seed: number;
}) {
  const stock = installedStock();
  const kit = await installSiteProviders([stock.pack]);
  const root = {
    world: id("zoning:world"),
    timeline: id("zoning:live"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
  };
  const journal = new WorldJournal(root),
    before = journal.snapshot(),
    trace: GenerationDecision[] = [];
  const command = siteDraft(root, {
    size: 17,
    cellSize: 4,
    style,
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    items: [
      {
        id: "premise",
        form: "shelter",
        pin: [8, 8],
        floors,
        ...(tight && { region: [7, 7, 9, 9] }),
      },
    ],
    samples: [],
    links: [],
  });
  const request = {
    ...command,
    entities: command.entities.map((entity) =>
      design && entity.id === "premise" ? { ...entity, design } : entity,
    ),
  };
  const registry = new InstalledLayoutRegistry([siteLayoutCapability(kit)], {
    trace: (event) => trace.push(event),
  });
  const result = await registry.handle(journal, canonicalJson(request), signal);
  return { root, journal, before, kit, result, trace, stock };
}

it.each([
  [true, undefined, 8503],
  [false, compactDesign, 6249],
] as const)(
  "uses the actual compact building beyond 64 raw offers (tight: %s)",
  async (tight, design, seed) => {
    const { root, journal, kit, result, trace, stock } = await run({
      floors: 2,
      tight,
      ...(design && { design }),
      seed,
    });
    expect(
      [...kit.metadata.providerOutputsForType("site:Shelter", { setting: "site:setting" })].length,
    ).toBeGreaterThan(64);
    expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
    expect([...stock.visited]).toEqual([compactProvider]);
    expect(trace.filter((e) => e.phase === "providers")).toHaveLength(1);
    expect(journal.read().asset(id("site:premise"))?.recipe).toMatchObject({
      provider: compactProvider,
      outputType: compactType,
      packageDigest: kit.metadata.packPin("zoning-stock")?.digest,
    });
    const fresh = await restoreSite(journal, undefined, kit);
    const coldKit = await installSiteProviders([installedStock().pack]);
    const log = journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(root, structuredClone(log));
    const restored = await restoreSite(cold, undefined, coldKit);
    expect(restored.plan.placed.find(({ id }) => id === "premise")).toMatchObject({
      at: [8, 8],
      floors: 2,
      form: compactType,
    });
    expect(restored).toEqual(fresh);
    expect(await canonicalHash(cold.captureRootCheckpoint())).toBe(await canonicalHash(log));
    const geometry = buildSiteGeometry(restored.plan, "near", 0, 17, undefined, coldKit.stock);
    const faces = geometry.batches
      .flatMap((batch) => batch.parts)
      .filter(({ owner }) => owner === "premise")
      .reduce((n, part) => n + part.faceCount, 0);
    expect(faces).toBeGreaterThan(100);
  },
);

it.each([
  [compactDesign, 4, "RejectedAssignment"],
  [undefined, 2, "BudgetExceeded"],
] as const)(
  "does not substitute a rejected hard pin or publish an over-cap prefix",
  async (design, floors, reason) => {
    const { journal, before, result, trace, stock } = await run({
      floors,
      tight: false,
      ...(design && { design }),
      seed: 71,
    });
    expect(result).toEqual({ kind: "Unresolved", reason });
    expect(journal.head()).toBe(before.head);
    expect(journal.read()).toBe(before.view);
    expect(journal.batches(undefined, 1)).toEqual([]);
    expect(journal.receipt(id("site:generate"))).toBeUndefined();
    expect(trace.filter((e) => e.phase === "providers")).toHaveLength(0);
    expect(stock.visited.size).toBe(0);
  },
);

it("keeps a trusted installation ceiling independent from the per-role bound", async () => {
  await expect(installSiteProviders([installedStock(260).pack])).rejects.toMatchObject({
    code: "BudgetExceeded",
    path: "/site/installation",
  });
});
