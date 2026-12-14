import { assert, expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import { applyPose, sealAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  parseWorldSeed,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { placedFloorSource } from "@scenurgy/generation";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import {
  restoreSite,
  restoreTabletopAtBoundary,
  siteContext,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal, type WorldGenesis, type WorldReplayCheckpoint } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { restoreJoinedFloorRecipient } from "../../../apps/client/composition/site/floor-recipient";
import {
  joinedTabletopCatalog,
  loadJoinedTabletop,
} from "../../../apps/client/composition/site/tabletop-recipient.edition";

const id = (x: string) => parseDurableId(x, "");
const symbol = (x: string) => parseSymbol(x, "");
const signal = new AbortController().signal;
const host = installedWorldGeneration();
const base: WorldGenesis = {
  world: id("workshop:restored"),
  timeline: id("workshop:main"),
  seed: parseWorldSeed("813113"),
  catalog: joinedTabletopCatalog,
  revision: 0,
  writerEpoch: 1,
  nextSequence: 1,
};
const layout: SiteSketch = {
  size: 23,
  cellSize: 2.4,
  style: { period: 0.69, richness: 0.57, hue: 177 },
  relief: 0.06,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  samples: [],
  items: [
    {
      id: "fitted",
      form: "built:Housing",
      uses: ["built:use.Habitable"],
      pin: [8, 11],
      floors: 1,
    },
    { id: "bench", form: "furnish:Counter" },
  ],
  links: [{ from: "fitted", to: "bench", kind: "servedBy" }],
};

/** Keep equivalent physical geometry and local authored masks. Only the
 * signed local supply changes; the separate neighbour is always powered. */
async function survey(power: boolean | undefined) {
  const [registry, { kit, link }] = await Promise.all([host, loadJoinedTabletop()]);
  const world = new WorldJournal(base);
  const initial = siteDraft(base, layout);
  const authored: GenerationDraft = {
    ...initial,
    shapes: {
      ...initial.shapes,
      actual: {
        kind: "region",
        vertices: [
          [4.8, 7.2],
          [36, 7.2],
          [31.2, 36],
          [4.8, 40.8],
        ],
      },
      other: {
        kind: "region",
        vertices: [
          [38.4, 7.2],
          [50.4, 7.2],
          [50.4, 48],
          [40.8, 45.6],
        ],
      },
    },
    constraints: [
      ...initial.constraints,
      ...(power === undefined
        ? []
        : [
            author.require(
              "actual",
              "technology:availableIn",
              author.shape("actual"),
              "cookware:ElectricalHeat",
              power,
            ),
          ]),
      author.require(
        "other",
        "technology:availableIn",
        author.shape("other"),
        "cookware:ElectricalHeat",
        true,
      ),
    ],
  };
  const result = await registry.handle(world, canonicalJson(authored), signal);
  assert(result.kind === "Committed", canonicalJson(result));
  const before = world.captureRootCheckpoint();
  const bench = world.read().asset(id("site:bench"));
  const shell = world.read().asset(id("site:fitted"));
  const birth = world.birthBatch(id("site:bench"));
  assert(bench && shell && birth);
  expect(bench.recipe.outputType).toBe("furnish:Workbench");
  expect(shell.recipe.outputType).toBe("built:OpenHouse");
  expect((await restoreSite(world, undefined, kit)).edges).toContainEqual({
    from: shell.owner,
    to: bench.owner,
    relation: "site:servedBy",
  });
  const [x, y, z] = bench.pose.position;
  const footprint = {
    frame: bench.frame,
    min: [x - 0.32, y, z - 0.2],
    max: [x + 0.39, y + 2.5, z + 0.2],
  } as const;
  const bodyXZ = { min: [x - 0.205, z - 0.18], max: [x + 0.27, z + 0.18], height: 0.37 } as const;
  const workXZ = { min: [x + 0.29, z - 0.1], max: [x + 0.38, z + 0.1], height: 0.29 } as const;
  const retained = await restoreTabletopAtBoundary(world, kit, birth, "after", {
    source: placedFloorSource(bench, "top.block"),
    recipient: id("workshop:unplaced"),
    reader: { provider: symbol("cookware:hearth"), outputType: symbol("cookware:HearthKettle") },
    scope: footprint,
    body: bodyXZ,
    keepClear: [workXZ],
  });
  assert(retained.kind === "Witness", canonicalJson(retained));
  const { height } = retained;
  const body = {
    kind: "volume",
    min: [bodyXZ.min[0], height, bodyXZ.min[1]],
    max: [bodyXZ.max[0], height + bodyXZ.height, bodyXZ.max[1]],
  } as const;
  const work = {
    kind: "volume",
    min: [workXZ.min[0], height, workXZ.min[1]],
    max: [workXZ.max[0], height + workXZ.height, workXZ.max[1]],
  } as const;
  const request: GenerationDraft = {
    ...initial,
    commandId: "workshop:serve-tea",
    expectedRevision: 1,
    scope: { ...footprint, unit: "m" },
    entities: [
      { id: "boil-water", type: "cookware:Kettle", reuse: "new" },
      {
        id: "retained-table",
        type: "furnish:Counter",
        worldRef: bench.owner,
        reuse: "existing-only",
      },
    ],
    shapes: { envelope: body, workArea: work },
    constraints: [
      author.require(
        "free-use",
        link.clearance,
        author.ref("boil-water"),
        author.shape("workArea"),
      ),
      author.require(
        "bearer",
        "site:servedBy",
        author.ref("retained-table"),
        author.ref("boil-water"),
      ),
      author.require("bounds", "site:inside", author.ref("boil-water"), author.shape("envelope")),
    ],
  };
  return { world, before, registry, kit, link, bench, shell, request, body, height, authored };
}

it("publishes and independently reopens the same abstract kettle on powered and unpowered real worktops", async () => {
  const [modern, passive] = [await survey(true), await survey(false)];
  expect(await siteForLock(joinedTabletopCatalog)).toBe(modern.kit);
  expect(passive.request).toEqual(modern.request);
  expect(passive.bench.pose).toEqual(modern.bench.pose);
  const histories: WorldReplayCheckpoint[] = [];
  const widths: number[] = [];
  let recipient: ReturnType<typeof id> | undefined;
  for (const [scenario, electric] of [
    [modern, true],
    [passive, false],
  ] as const) {
    const { world, registry, kit, link, bench, shell, request, body, height } = scenario;
    const before = world.read();
    const submitted = await registry.handle(world, canonicalJson(request), signal);
    assert(submitted.kind === "Committed", canonicalJson(submitted));
    expect(submitted.outcome.revision).toBe(2);
    const kettle = submitted.outcome.bindings["boil-water"];
    assert(kettle);
    if (recipient) expect(kettle).toBe(recipient);
    recipient = kettle;
    expect(world.read().asset(bench.owner)).toBe(bench);
    expect(world.read().asset(shell.owner)).toBe(shell);
    expect(world.read().entity(bench.owner)).toBe(before.entity(bench.owner));
    const exact = world.read().asset(kettle);
    assert(exact);
    expect(exact.recipe.provider).toBe(electric ? "cookware:electric" : "cookware:hearth");
    expect(exact.recipe.outputType).toBe(
      electric ? "cookware:ElectricKettle" : "cookware:HearthKettle",
    );
    const saved = world.captureRootCheckpoint();
    histories.push(saved);
    const birth = saved.batches.at(-1);
    assert(birth);
    expect(birth.events.map(({ kind }) => kind)).toEqual([
      "Entity.Genesis",
      "Asset.Bind",
      "Relation.Add",
    ]);
    const cold = WorldJournal.recover(base, structuredClone(saved));
    const proven = await restoreJoinedFloorRecipient(cold, kit, link, kettle, signal);
    assert(proven);
    expect(proven.asset).toEqual(exact);
    expect(proven.edge).toEqual({ from: bench.owner, to: kettle, relation: "site:servedBy" });
    expect(proven.contacts).toHaveLength(electric ? 1 : 3);
    expect(proven.asset.pose.position[1]).toBe(height);
    const centred = exact.pose.position[2];
    widths.push(Math.max(centred - proven.bounds.min[2], proven.bounds.max[2] - centred));
    expect(cold.read().asset(bench.owner)).toEqual(bench);

    const supplier = link.receivers.find((r) => r.provider === exact.recipe.provider);
    assert(supplier);
    const runtime = new AssetRegistry(kit.metadata, [supplier.operation]).open(
      supplier.output,
      supplier.provider,
      siteContext,
    );
    const prepared = validatePreparedAsset(exact.recipe);
    for (const level of [1, 2]) {
      const coldMesh = await runtime.build(
        {
          level,
          prepared,
          token: {
            world: base.world,
            timeline: base.timeline,
            revision: cold.head().revision,
            writerEpoch: cold.head().writerEpoch,
            session: kettle,
            branch: parseLocalId("verified", ""),
            job: parseLocalId("far", ""),
          },
          budget: { work: 128, bytes: 1_048_576, triangles: 12_000 },
        },
        { signal },
      );
      assert(coldMesh.kind === "Witness", JSON.stringify(coldMesh.kind));
      const pieces = coldMesh.value.geometry.flatMap(({ surfaces }) =>
        surfaces.map(({ slot }) => slot),
      );
      expect(pieces.includes(parseLocalId("electric.base", ""))).toBe(electric);
      expect(pieces.includes(parseLocalId("support.0", ""))).toBe(!electric);
      for (const { positions } of coldMesh.value.geometry) {
        for (let j = 0; j < positions.length; j += 3) {
          const p = applyPose(
            [Number(positions[j]), Number(positions[j + 1]), Number(positions[j + 2])],
            exact.pose,
          );
          assert(
            p.every((v, i) => v >= (body.min[i] ?? Infinity) && v <= (body.max[i] ?? -Infinity)),
          );
        }
      }
    }
    expect(world.captureRootCheckpoint()).toEqual(saved);
  }
  // The dock switch housing is deeper than the passive native shell. Set a
  // slot between the actual independent extents, not a provider/preset flag.
  const [poweredDepth, hearthDepth] = widths;
  assert(poweredDepth !== undefined && hearthDepth !== undefined && poweredDepth > hearthDepth);
  const centre = (modern.body.min[2] + modern.body.max[2]) / 2;
  const half = (poweredDepth + hearthDepth) / 2;
  const restricted: GenerationDraft = {
    ...modern.request,
    commandId: "workshop:select-by-native-width",
    shapes: {
      ...modern.request.shapes,
      envelope: {
        ...modern.body,
        min: [modern.body.min[0], modern.body.min[1], centre - half],
        max: [modern.body.max[0], modern.body.max[1], centre + half],
      },
    },
  };
  const narrowed = WorldJournal.recover(base, modern.before);
  const selected = await modern.registry.handle(narrowed, canonicalJson(restricted), signal);
  assert(selected.kind === "Committed", canonicalJson(selected));
  const narrowedKettle = selected.outcome.bindings["boil-water"];
  assert(narrowedKettle);
  expect(narrowed.read().asset(narrowedKettle)?.recipe.provider).toBe("cookware:hearth");
  expect(narrowed.batches(undefined, 4).map((batch) => batch.outcome.commandId)).toEqual([
    modern.authored.commandId,
    restricted.commandId,
  ]);
  const narrowCold = WorldJournal.recover(base, narrowed.captureRootCheckpoint());
  expect(
    (await restoreJoinedFloorRecipient(narrowCold, modern.kit, modern.link, narrowedKettle, signal))
      ?.contacts,
  ).toHaveLength(3);

  const [powered, unpowered] = histories;
  const copiedBatch = powered?.batches[1];
  const copiedReceipt = powered?.receipts[1];
  assert(powered && unpowered && copiedBatch && copiedReceipt && recipient);
  const copied = WorldJournal.recover(base, {
    ...unpowered,
    batches: [...passive.before.batches, copiedBatch],
    receipts: [...passive.before.receipts, copiedReceipt],
  });
  // Valid event syntax, same World key and exactly the same table/command.
  // The retained before-snapshot still has no power here. Copying a recipe,
  // committed receipt, and relation does not authenticate local supply.
  expect(copied.read().asset(recipient)?.recipe.provider).toBe("cookware:electric");
  expect(
    await restoreJoinedFloorRecipient(copied, modern.kit, modern.link, recipient, signal),
  ).toBeUndefined();

  const coldRetained = WorldJournal.recover(base, powered);
  const retainedRecipe = coldRetained.read().asset(recipient)?.recipe;
  assert(retainedRecipe);
  const { digest: oldDigest, ...payload } = validatePreparedAsset(retainedRecipe);
  const altered = await sealAssetRecipe({
    ...payload,
    controls: { radius: 94, height: 134, colour: 0x705049 },
  });
  expect(altered.digest).not.toBe(oldDigest);
  const changed = WorldJournal.recover(base, {
    ...powered,
    batches: powered.batches.map((batch) =>
      batch.revision !== 2
        ? batch
        : {
            ...batch,
            events: batch.events.map((e) =>
              e.kind === "Asset.Bind"
                ? {
                    ...e,
                    binding: { ...e.binding, recipe: altered },
                  }
                : e,
            ),
          },
    ),
  });
  expect(
    await restoreJoinedFloorRecipient(changed, modern.kit, modern.link, recipient, signal),
  ).toBeUndefined();
}, 45_000);

it("refuses a pinned electric appliance in the wrong local region and makes no changes on unsupported footing", async () => {
  const { world, registry, request, before, body } = await survey(false);
  const originalView = world.read();
  const pinned: GenerationDraft = {
    ...request,
    commandId: "workshop:no-supply",
    entities: request.entities.map((r) =>
      r.id === "boil-water" ? { ...r, type: "cookware:ElectricKettle" } : r,
    ),
  };
  const result = await registry.handle(world, canonicalJson(pinned), signal);
  expect(result, canonicalJson(result)).toEqual({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  const tooSmall: GenerationDraft = {
    ...request,
    commandId: "workshop:too-small",
    shapes: {
      ...request.shapes,
      envelope: {
        ...body,
        max: [body.min[0] + 0.14, body.max[1], body.max[2]],
      },
    },
  };
  expect(await registry.handle(world, canonicalJson(tooSmall), signal)).toEqual({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(world.read()).toBe(originalView);
  expect(world.batches(undefined, 4)).toEqual(before.batches);
  expect(world.commandReceipts(undefined, 4)).toEqual(before.receipts);
  expect(world.receipt(id("workshop:no-supply"))).toBeUndefined();
  expect(world.receipt(id("workshop:too-small"))).toBeUndefined();
}, 45_000);
