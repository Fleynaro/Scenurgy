import { expect, it } from "vitest";
import { linkAssetProvider, sealAssetRecipe } from "@scenurgy/asset-sdk";
import type {
  BuildRequest,
  PreparedAsset,
  ProviderControl,
  ProviderData,
  ProviderInput,
} from "@scenurgy/asset-sdk";
import { author, parseDurableId, parseSymbol } from "@scenurgy/contracts";
import type { GenerationDraft, PackPin } from "@scenurgy/contracts";
import {
  decodeChairParameters,
  floorPolicy as p,
  JoineryChairProvider,
  linkInteriorChair,
} from "@scenurgy/interior-pack";
import type { ChairParameters } from "@scenurgy/interior-pack";
import { WorldJournal } from "@scenurgy/world";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import {
  extendFurnishing,
  furnishingGeneration,
  installedFurnishing,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import type { FloorOperations } from "@scenurgy/interior-pack/specialists";
import { floorFixture } from "./floor-fixture";

const type = "guild:ReadingSettle";
const provider = parseSymbol("guild:highBack", "");
const stop = new AbortController().signal;
const desk = parseDurableId("layout:desk", "");

/** A separately registered wide high-backed settle, sharing only the underlying public
 * stock construction algorithm. Both streams contain the taller timber and the actual
 * preparation has its own operation, manifest digest and reconstructed durable recipe. */
class ReadingSettleProvider extends JoineryChairProvider {
  /** @param input - Fresh validated stock choices, further constrained by this authored design.
   * @param control - Real compute lifetime and work budget. @returns Actual independently pinned construction. */
  public override async prepare(input: ProviderInput<ChairParameters>, control: ProviderControl) {
    const result = await super.prepare(
      { ...input, params: { ...input.params, width: 0.69, seatHeight: 0.56, backHeight: 0.58 } },
      control,
    );
    if (result.kind !== "Witness") return result;
    const {
      packageDigest,
      catalog,
      dependencyFingerprint,
      recipeVersion,
      construction,
      parameters,
      trim,
    } = result.value;
    return {
      kind: "Witness" as const,
      value: await sealAssetRecipe({
        provider,
        packageDigest,
        catalog,
        dependencyFingerprint,
        recipeVersion,
        construction,
        parameters,
        trim,
      }),
    };
  }
}

/** @param pin - Own verified manifest. @param dependency - Pinned public construction codec.
 * @returns A normal SDK installation link. The decoder and mesher validate the actual chosen recipe on cold reads. */
function linkSettle(pin: PackPin, dependency: PackPin) {
  return linkAssetProvider({
    id: provider,
    pin,
    params: decodeChairParameters,
    prepared: (recipe: PreparedAsset) => recipe,
    create: () => {
      const settle = new ReadingSettleProvider(pin.digest);
      const geometry = linkInteriorChair(dependency).open();
      return { prepare: settle.prepare.bind(settle), build: geometry.build.bind(geometry) };
    },
  });
}

/** @returns Linked extension, a real reference-geometry probe and its observed (not predicted) heights. */
async function fixture() {
  const original = await installedFurnishing();
  const edition = await extendFurnishing([
    {
      namespace: "guild",
      version: "1.0.0",
      schemaVersion: 1,
      dependencies: [original.pin],
      symbols: [
        { id: type, label: "Reading settle", kind: "type", parents: [p.seating] },
        { id: provider, label: "High-backed timber settle", kind: "provider", outputs: [type] },
      ],
    },
  ]);
  const pin = edition.metadata.packPin("guild");
  if (!pin) throw Error("Missing independent furniture pin");
  const world = await floorFixture(edition, [linkSettle(pin, original.pin)]);
  const measured: { readonly type: string; readonly height: number }[] = [];
  const operations: FloorOperations = {
    ...world.operations,
    measure: async (job, signal) => {
      const proof = await world.operations.measure(job, signal);
      if (proof.kind === "Witness")
        measured.push({ type: job.type, height: proof.placement.bounds.max[1] });
      return proof;
    },
  };
  const demand: GenerationDraft = {
    ...world.base,
    entities: [{ id: "desk", type: p.surface, reuse: "new" }],
    constraints: [author.require("equip", p.seatedUse, author.ref("desk"))],
  };
  return { ...world, edition, pin, operations, demand, measured };
}

it("binds an independent seating sibling, preserves its physical recipe and recovers its relation with no replanning", async () => {
  const { edition, pin, genesis, journal, operations, demand, measured } = await fixture();
  const host = await furnishingGeneration(journal, operations, { edition });
  // This obligatory finish targets chairs. The selected settle is a sibling, so it must
  // neither inherit the chair's timber requirement nor need a joinery schema in floorPolicy.
  const draft = {
    ...demand,
    rules: [
      {
        id: "local:chairWood",
        match: { type: p.member, as: "item", within: { ref: "desk" }, via: p.assigned },
        derive: [author.require("dark", p.wood, author.variable("item"), "walnut")],
      },
    ],
  };
  expect(await host.handle(draft, stop)).toMatchObject({ kind: "Committed" });
  const assigned = journal.read().relations(desk, p.assigned, "out", undefined, 3);
  expect(assigned).toHaveLength(1);
  const seat = assigned[0]?.to;
  if (!seat) throw Error("Missing assigned seat");
  expect(journal.read().entity(seat)?.types).toEqual([type]);
  expect(journal.read().asset(seat)?.recipe).toMatchObject({
    provider,
    packageDigest: pin.digest,
    parameters: { wood: "oak", backHeight: 0.58 },
  });
  expect(measured.some((row) => row.type === type && row.height > 1.1)).toBe(true);
  const cold = WorldJournal.recover(genesis, {
    head: journal.head(),
    batches: journal.batches(undefined, 4),
    receipts: journal.commandReceipts(undefined, 4),
  });
  const roles = await restoreFurnishing(
    cold,
    {
      ...operations,
      propose() {
        throw Error("Recovered assets must not be replanned");
      },
    },
    stop,
    edition,
  );
  expect(roles.find((row) => row.owner === seat)).toMatchObject({
    type,
    provider,
    packageDigest: pin.digest,
    station: "desk",
  });
  expect(cold.read().asset(seat)).toEqual(journal.read().asset(seat));
});

it("exhausts exactly one geometric trial below the settle's actual height then retries the original command and commits the shorter provider alone", async () => {
  const { edition, journal, operations, demand, measured } = await fixture();
  const low = {
    ...demand,
    entities: [],
    constraints: [author.require("equip", p.seatedWork)],
    scope: { ...demand.scope, max: [4, 1, 4] },
  };
  const before = journal.read();
  const reports: GenerationEvidence[] = [];
  const inspect = (report: GenerationEvidence) => {
    reports.push(report);
  };
  const bounded = await furnishingGeneration(journal, operations, {
    edition,
    maxBranches: 1,
    inspect,
  });
  expect(await bounded.handle(low, stop)).toEqual({ kind: "Unresolved", reason: "BudgetExceeded" });
  expect(journal.read()).toBe(before);
  expect(journal.batches(undefined, 2)).toEqual([]);
  expect(journal.commandReceipts(undefined, 2)).toEqual([]);
  expect(measured.some((row) => row.type === type && row.height > 1)).toBe(true);
  expect(measured.some((row) => row.type === p.member)).toBe(false);
  expect(reports).toEqual([]);
  const retry = await furnishingGeneration(journal, operations, {
    edition,
    maxBranches: 2,
    inspect,
  });
  expect(await retry.handle(low, stop)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  const station = journal.read().byType(p.station, undefined, 2);
  expect(station).toHaveLength(1);
  if (!station[0]) throw Error("Missing derived surface");
  const seat = journal.read().relations(station[0].id, p.assigned, "out", undefined, 3)[0]?.to;
  if (!seat) throw Error("Missing retained substitute");
  expect(journal.read().entity(seat)?.types).toEqual([p.member]);
  expect(reports).toHaveLength(1);
  expect(reports[0]?.entities.find((entity) => entity.owner === seat)).toMatchObject({
    type: p.member,
    provider: journal.read().asset(seat)?.recipe.provider,
  });
  expect(reports[0]?.entities.some((entity) => entity.type === type)).toBe(false);
  expect(
    new Set(reports[0]?.expanded?.provenance.flatMap((node) => node.supports.map((s) => s.rule))),
  ).toEqual(new Set([p.provideSurface, p.equip]));
  expect(measured.some((row) => row.type === p.member && row.height < 1)).toBe(true);
  expect(journal.read().byType(type, undefined, 3)).toEqual([]);
  expect(journal.batches(undefined, 2)).toHaveLength(1);
  expect(journal.commandReceipts(undefined, 2)).toHaveLength(1);
});

it("honors an explicitly pinned settle even when a sibling would fit the requested height", async () => {
  const { edition, journal, operations, demand, measured } = await fixture();
  const pinned = {
    ...demand,
    scope: { ...demand.scope, max: [4, 1, 4] },
    entities: [...demand.entities, { id: "chosen", type, reuse: "new" }],
    constraints: [
      ...demand.constraints,
      author.require("given", p.assigned, author.ref("desk"), author.ref("chosen")),
    ],
  };
  const host = await furnishingGeneration(journal, operations, { edition });
  expect(await host.handle(pinned, stop)).toEqual({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(measured.some((row) => row.type === type && row.height > 1)).toBe(true);
  expect(measured.some((row) => row.type === p.member)).toBe(false);
  expect(journal.batches(undefined, 2)).toEqual([]);
  expect(journal.commandReceipts(undefined, 2)).toEqual([]);
});

/** Register the *same* Chair output with an incompatible input and recipe format. The
 * fixed-stock provider retains its own cutting pattern and reuses the real meshing algorithm.
 * @param pin - Exact metadata for this provider. @param dependency - Pinned shared geometry code.
 * @returns Normal installation link and counts of actual preparations and builds. */
function fixedSeat(pin: PackPin, dependency: PackPin) {
  const id = parseSymbol("guild:fixedSeat", "");
  const counts = { preparations: 0, builds: 0 };
  const link = linkAssetProvider({
    id,
    pin,
    params(raw: ProviderData) {
      // This schema intentionally rejects every material/shape parameter, including defaults.
      if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).length)
        throw Error("Fixed stock accepts an empty parameter record only");
      return null;
    },
    prepared: (recipe: PreparedAsset) => recipe,
    create: () => {
      const stock = new JoineryChairProvider(pin.digest);
      const geometry = linkInteriorChair(dependency).open();
      return {
        async prepare(input: ProviderInput<null>, control: ProviderControl) {
          counts.preparations++;
          const actual = await stock.prepare(
            { ...input, params: decodeChairParameters({ width: 0.63, backHeight: 0.51 }) },
            control,
          );
          if (actual.kind !== "Witness") return actual;
          const {
            catalog,
            packageDigest,
            dependencyFingerprint,
            recipeVersion,
            construction,
            parameters,
            trim,
          } = actual.value;
          return {
            kind: "Witness" as const,
            value: await sealAssetRecipe({
              provider: id,
              catalog,
              packageDigest,
              dependencyFingerprint,
              recipeVersion,
              construction,
              cut: parameters,
              trim,
            }),
          };
        },
        build(job: BuildRequest<PreparedAsset>, control: ProviderControl) {
          counts.builds++;
          if (!("cut" in job.prepared)) throw Error("Missing fixed cutting pattern");
          const prepared = { ...job.prepared, parameters: decodeChairParameters(job.prepared.cut) };
          return geometry.build({ ...job, prepared }, control);
        },
      };
    },
  });
  return { link, counts };
}

it("restores a same-output provider from its opaque recipe and filters its empty parameter codec only when the caller requires a finish", async () => {
  const stock = await installedFurnishing();
  const id = parseSymbol("guild:fixedSeat", "");
  const edition = await extendFurnishing([
    {
      namespace: "guild",
      version: "1.0.0",
      schemaVersion: 1,
      dependencies: [stock.pin],
      symbols: [{ kind: "provider", id, label: "Fixed stock seating", outputs: [p.member] }],
    },
  ]);
  const pin = edition.metadata.packPin("guild");
  if (!pin) throw Error("Missing fixed-stock pin");
  const { link, counts } = fixedSeat(pin, stock.pin);
  const { base, journal, operations, genesis } = await floorFixture(edition, [link]);
  const intent = { ...base, entities: [{ id: "visitor", type: p.member, reuse: "new" }] };
  const host = await furnishingGeneration(journal, operations, { edition });
  expect(await host.handle(intent, stop)).toMatchObject({ kind: "Committed" });
  const owner = parseDurableId("layout:visitor", "");
  const saved = journal.read().asset(owner)?.recipe;
  expect(saved).toMatchObject({ provider: id, packageDigest: pin.digest, cut: { width: 0.63 } });
  expect(saved).not.toHaveProperty("parameters");
  const prepared = counts.preparations,
    built = counts.builds;
  const cold = WorldJournal.recover(genesis, {
    head: journal.head(),
    batches: journal.batches(undefined, 4),
    receipts: journal.commandReceipts(undefined, 4),
  });
  const restored = await restoreFurnishing(cold, operations, stop, edition);
  expect(restored).toMatchObject([{ owner, type: p.member, provider: id }]);
  expect(counts.preparations).toBe(prepared);
  expect(counts.builds).toBeGreaterThan(built);

  const second = await floorFixture(edition, [link]);
  const narrowed = await furnishingGeneration(second.journal, second.operations, {
    edition,
    maxBranches: 1,
  });
  const hard = {
    ...intent,
    constraints: [author.require("finish", p.wood, author.ref("visitor"), "walnut")],
  };
  expect(await narrowed.handle(hard, stop)).toMatchObject({ kind: "Committed" });
  expect(second.journal.read().asset(owner)?.recipe).toMatchObject({
    provider: "interior:joineryChair",
    parameters: { wood: "walnut" },
  });
  expect(counts.preparations).toBe(prepared);
});
