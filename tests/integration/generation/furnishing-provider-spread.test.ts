import { expect, it } from "vitest";
import { linkAssetProvider, sealAssetRecipe } from "@scenurgy/asset-sdk";
import type { AssetProviderPack, PreparedAsset } from "@scenurgy/asset-sdk";
import { canonicalHash, canonicalJson, parseSymbol } from "@scenurgy/contracts";
import type { PackPin } from "@scenurgy/contracts";
import type { GenerationDecision } from "@scenurgy/generation";
import {
  decodeChairParameters,
  floorPolicy as p,
  JoineryChairProvider,
  linkInteriorChair,
} from "@scenurgy/interior-pack";
import {
  extendFurnishing,
  furnishingCapability,
  installedFurnishing,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import type { FloorOperations } from "@scenurgy/interior-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { floorFixture } from "./floor-fixture";
import { settlePack, settleProvider } from "./reading-settle";

const signal = new AbortController().signal;
const shortId = parseSymbol("handcraft:compact", "");
const shortType = parseSymbol("handcraft:CompactSeat", "");

/** Independent choice of a compact library stool instead of the Guild's taller settle.
 * It shares indexed stock tools, but its input, implementation identity and recipe pin
 * are real choices under a separately registered package.
 * @param dependency - The public interior stock archive used by each implementation. */
function compactPack(dependency: PackPin): AssetProviderPack {
  return {
    current: {
      manifest: {
        namespace: "handcraft",
        version: "1.0.0",
        schemaVersion: 1,
        dependencies: [dependency],
        symbols: [
          { id: shortType, kind: "type", label: "Compact seat", parents: [p.seating] },
          { id: shortId, kind: "provider", label: "Low timber joinery", outputs: [shortType] },
        ],
      },
      link: (pin) => [
        linkAssetProvider({
          id: shortId,
          pin,
          params: () => decodeChairParameters({ width: 0.51, seatHeight: 0.42, backHeight: 0.35 }),
          prepared: (recipe: PreparedAsset) => recipe,
          create: () => {
            const chair = new JoineryChairProvider(pin.digest),
              geometry = linkInteriorChair(dependency).open();
            return {
              async prepare(input, control) {
                const out = await chair.prepare(input, control);
                if (out.kind !== "Witness") return out;
                const {
                  packageDigest,
                  catalog,
                  dependencyFingerprint,
                  recipeVersion,
                  construction,
                  parameters,
                  trim,
                } = out.value;
                return {
                  kind: "Witness" as const,
                  value: await sealAssetRecipe({
                    provider: shortId,
                    packageDigest,
                    catalog,
                    dependencyFingerprint,
                    recipeVersion,
                    construction,
                    parameters,
                    trim,
                  }),
                };
              },
              build: geometry.build.bind(geometry),
            };
          },
        }),
      ],
    },
  };
}

it("does not spend the entire low-ceiling allowance on one already rejected high seat", async () => {
  const stock = await installedFurnishing();
  const guild = settlePack(stock.pin).current,
    handcraft = compactPack(stock.pin).current;
  const edition = await extendFurnishing([guild.manifest, handcraft.manifest]),
    tallPin = edition.metadata.packPin("guild"),
    shortPin = edition.metadata.packPin("handcraft");
  if (!tallPin || !shortPin) throw Error("Missing independent pin");
  const fixture = await floorFixture(edition, [
    ...(await guild.link(tallPin)),
    ...(await handcraft.link(shortPin)),
  ]);
  const trace: GenerationDecision[] = [];
  const heights: { provider: string; top: number }[] = [];
  const operations: FloorOperations = {
    ...fixture.operations,
    async measure(job, stop) {
      const actual = await fixture.operations.measure(job, stop);
      if (actual.kind === "Witness")
        heights.push({ provider: job.provider, top: actual.placement.bounds.max[1] });
      return actual;
    },
  };
  const host = (maxBranches: number) =>
    installedWorldGeneration({ trace: (row) => trace.push(row) }, [
      furnishingCapability(edition, operations, { maxBranches }),
    ]);
  const offers = () =>
    trace.filter((r) => r.phase === "providers").map((r) => r.offers?.map((o) => o.provider));
  // Canonical rank does not follow insertion order. These are two independent
  // logical owners, not a fabricated relationship or a fixed-layout example.
  const entities = ["z-library", "a-library"].map((id) => ({
    id,
    type: p.seating,
    reuse: "new" as const,
  }));
  const original = { ...fixture.base, entities };
  const low = { ...original, scope: { ...original.scope, max: [4, 1, 4] as const } };
  const one = await host(1);
  const roomy = new WorldJournal(fixture.genesis);
  expect(await one.handle(roomy, original, signal)).toMatchObject({ kind: "Committed" });
  const old = roomy.captureRootCheckpoint();
  // Recorded from the ordered implementation before changing traversal. An
  // already successful canonical first choice keeps its whole archive unchanged.
  expect(await canonicalHash(old)).toBe(
    "7bb36269a624fadcefecc30da5ed64044729854aebb5c3f2fdcf41e99ecef00e",
  );
  expect(offers()).toEqual([[settleProvider, settleProvider]]);
  const origin = WorldJournal.recover(fixture.genesis, old);
  const restoreOnly: FloorOperations = {
    ...operations,
    propose: () => {
      throw Error("Cold readback must not replan");
    },
  };
  const previous = await restoreFurnishing(origin, restoreOnly, signal, edition);
  expect(previous.map((o) => o.provider)).toEqual([settleProvider, settleProvider]);
  expect(origin.captureRootCheckpoint()).toEqual(old);

  trace.length = heights.length = 0;
  const pinned = new WorldJournal(fixture.genesis);
  const exact = { ...low, entities: entities.map((e) => ({ ...e, type: shortType })) };
  expect(await one.handle(pinned, exact, signal)).toMatchObject({ kind: "Committed" });
  expect(offers()).toEqual([[shortId, shortId]]);
  expect(heights.length).toBeGreaterThan(0);
  expect(heights.every((h) => h.provider === shortId && h.top < 1)).toBe(true);

  trace.length = heights.length = 0;
  const journal = new WorldJournal(fixture.genesis),
    before = journal.read();
  expect(await one.handle(journal, low, signal)).toEqual({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(offers()).toEqual([[settleProvider, settleProvider]]);
  expect(heights.some((h) => h.provider === settleProvider && h.top > 1)).toBe(true);
  expect(journal.read()).toBe(before);
  expect(journal.batches(undefined, 1)).toEqual([]);
  expect(journal.commandReceipts(undefined, 1)).toEqual([]);

  trace.length = heights.length = 0;
  const two = await host(2);
  const result = await two.handle(journal, low, signal);
  expect(result, canonicalJson({ attempts: offers(), heights, trace })).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  expect(offers()).toEqual([
    [settleProvider, settleProvider],
    [shortId, shortId],
  ]);
  expect(trace).toContainEqual(
    expect.objectContaining({
      phase: "specialist",
      branch: 1,
      outcome: "rejected",
      reason: "RejectedAssignment",
    }),
  );
  expect(trace).toContainEqual(
    expect.objectContaining({
      phase: "verification",
      outcome: "verified",
    }),
  );
  const saved = journal.captureRootCheckpoint();
  expect(saved.batches).toHaveLength(1);
  expect(saved.receipts).toHaveLength(1);
  const cold = WorldJournal.recover(fixture.genesis, saved);
  const restored = await restoreFurnishing(cold, restoreOnly, signal, edition);
  expect(restored.map((o) => o.provider)).toEqual([shortId, shortId]);
  expect(restored.every((o) => o.packageDigest === shortPin.digest)).toBe(true);
  expect(cold.captureRootCheckpoint()).toEqual(saved);
}, 30000);
