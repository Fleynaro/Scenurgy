import { assert, expect, it } from "vitest";
import {
  sealAssetRecipe,
  type PreparedAsset,
  type VerticalMountCandidate,
} from "@scenurgy/asset-sdk";
import { fitDwelling } from "@scenurgy/buildings-pack/fit-out";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { tabletopFurniture } from "@scenurgy/furniture-pack/site-tabletop";
import { InstalledLayoutRegistry, measureVerticalMount } from "@scenurgy/generation";
import {
  nativeSconceMountStock,
  prepareWallSconceMount,
} from "@scenurgy/indoor-props-pack/wall-sconce-mount";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import {
  inspectSiteWallMount,
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
  type SiteWallMountDemand,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal, type WorldGenesis } from "@scenurgy/world";

const key = (v: string) => parseDurableId(v, "");
const signal = new AbortController().signal;
const installed = installSiteProviders([
  fitDwelling(partitions),
  tabletopFurniture,
  nativeSconceMountStock,
]);
const short = {
  size: 0.86,
  plateWidth: 97,
  plateHeight: 203,
  reach: 113,
  branches: 1,
  shade: 37,
  rise: 143,
  brightness: 0,
  paint: 0x49453a,
};
const broad = {
  size: 1.18,
  plateWidth: 279,
  plateHeight: 305,
  reach: 219,
  branches: 4,
  spacing: 142,
  shade: 44,
  rise: 208,
  brightness: 1.17,
  lightColor: 0x86bbe5,
};

/** @returns The ordinary World at its exact first durable fitted interior,
 * before any unauthorised wall or lighting recipient could exist. */
async function fixture() {
  const kit = await installed;
  const pin = kit.metadata.packPin("wall-fixtures");
  assert(pin);
  const root: WorldGenesis = {
    world: key("workshop:retained-wall"),
    timeline: key("workshop:main"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed("813113"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const world = new WorldJournal(root);
  const native = await new InstalledLayoutRegistry([siteLayoutCapability(kit)]).handle(
    world,
    canonicalJson(
      siteDraft(root, {
        size: 23,
        cellSize: 2.4,
        relief: 0.06,
        vegetation: 0,
        rivers: 0,
        lakes: 0,
        style: { period: 0.69, richness: 0.57, hue: 177 },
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
      }),
    ),
    signal,
  );
  assert(native.kind === "Committed", canonicalJson(native));
  const home = world.read().asset(key("site:fitted"));
  assert(home);
  expect(home.recipe.outputType).toBe("built:OpenHouse");
  const demand: SiteWallMountDemand = {
    owner: home.owner,
    part: "front.f0.pier0.wall",
    // Explicit interior face of the left native pier, not an AABB or
    // receiver-derived guess. The original lot itself is turned south.
    origin: [-5.28, 1.67, 6.443999767303467],
    turn: 2,
    scope: { frame: home.frame, min: [0, 0, 0], max: [55, 8, 55] },
    keepClear: [{ min: [-0.24, -0.75, 0.55], max: [-0.06, 0.1, 0.9] }],
  };
  return { world, root, kit, pin, home, demand };
}

it("observes two real native sconce mounts on an authenticated wall without publishing an owner or a scene light", async () => {
  const { world, root, kit, pin, home, demand } = await fixture();
  const before = world.captureRootCheckpoint();
  const recovered = WorldJournal.recover(root, structuredClone(before));
  expect(
    (await restoreSite(recovered, undefined, kit)).plan.placed.find((p) => p.id === "fitted")?.turn,
  ).toBe(2);
  for (const [edits, request] of [
    [short, demand],
    [broad, { ...demand, part: "front.f0.pier2.wall", origin: [1.69, 1.72, demand.origin[2]] }],
  ] as const) {
    const plate = await prepareWallSconceMount(pin, kit.metadata.lock, edits);
    const native = await measureVerticalMount(plate, signal);
    assert(native.kind === "Witness", canonicalJson(native));
    expect(native.part).toBe("plate.back");
    expect(native.centre[2]).toBeCloseTo(edits.size * -0.0085, 8);
    expect(native.body.min[2]).toBe(0);
    const mounted = await inspectSiteWallMount(world, kit, request, plate, { signal });
    assert(mounted.kind === "Witness", canonicalJson(mounted));
    expect(mounted).toMatchObject({
      source: home.owner,
      sourceDigest: home.recipe.digest,
      revision: 1,
      part: request.part,
      recipe: plate.recipe.digest,
      turn: 0,
    });
    expect(mounted.thickness).toBeCloseTo(0.24, 5);
    expect(mounted.body.min[2]).toBe(mounted.plane[2]);
    expect(mounted.body.max[2]).toBeGreaterThan(mounted.plane[2]);
    expect(mounted.keepClear[0]?.min[2]).toBeGreaterThan(mounted.body.max[2]);
    expect(await inspectSiteWallMount(recovered, kit, request, plate, { signal })).toEqual(mounted);
    expect(await inspectSiteWallMount(world, kit, request, plate, { signal, maxWork: 1 })).toEqual({
      kind: "Unresolved",
      reason: "BudgetExceeded",
    });
  }
  expect(world.captureRootCheckpoint()).toEqual(before);
  expect(recovered.captureRootCheckpoint()).toEqual(before);
}, 45_000);

it("refuses actual glazing, a doorway, displaced backing, near-only plates and obstructed use volume", async () => {
  const { world, kit, pin, demand } = await fixture();
  const before = world.captureRootCheckpoint(),
    observer = world.read();
  const plate = await prepareWallSconceMount(pin, kit.metadata.lock, short);
  for (const query of [
    // Coincident with the *actual solid glass* plane, not a nearby blank wall.
    { ...demand, part: "front.f0.window0.pane0r0.glass", origin: [-4.24, 1.2, 6.578000068664551] },
    // Open central doorway below the real lintel.
    { ...demand, part: "front.f0.header1.wall", origin: [0, 1.43, demand.origin[2]] },
    { ...demand, origin: [demand.origin[0], demand.origin[1], demand.origin[2] - 0.002] },
    { ...demand, keepClear: [{ min: [0.38, -0.4, 0.21], max: [0.65, 0.6, 0.55] }] },
  ] as const) {
    const result = await inspectSiteWallMount(world, kit, query, plate, { signal });
    expect(result, canonicalJson(query)).toMatchObject({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
  }

  /** @param construction - A deliberately counterfeit same-namespace shape.
   * @returns Re-sealed data, still not an authentic geometric witness. */
  async function reseal(
    construction: PreparedAsset["construction"],
  ): Promise<VerticalMountCandidate> {
    const { digest: _old, ...kept } = plate.recipe;
    const recipe = await sealAssetRecipe({ ...kept, construction });
    expect(recipe.digest).not.toBe(_old);
    return {
      ...plate,
      recipe,
      near: { ...plate.near, recipe: recipe.digest },
      far: { ...plate.far, recipe: recipe.digest },
    };
  }
  const boxedOnly = await reseal({
    ...plate.recipe.construction,
    colliders: plate.recipe.construction.colliders.filter((r) => r.part !== "plate.back"),
  });
  expect(await measureVerticalMount(boxedOnly, signal)).toMatchObject({
    kind: "Refused",
    reason: "MissingContact",
  });

  const shifted = await reseal({
    ...plate.recipe.construction,
    attachments: plate.recipe.construction.attachments.map((r) => ({
      ...r,
      pose: {
        ...r.pose,
        position: [r.pose.position[0], r.pose.position[1], r.pose.position[2] + 0.003] as const,
      },
    })),
  });
  expect(await measureVerticalMount(shifted, signal)).toMatchObject({
    kind: "Refused",
    reason: "MissingContact",
  });

  const far = plate.far.geometry.map((batch) => {
    const plateSlots = batch.surfaces.filter((slot) => slot.slot === "plate.back");
    if (!plateSlots.length) return batch;
    const positions = batch.positions.slice();
    const vertices = new Set<number>();
    for (const { firstIndex, indexCount } of plateSlots)
      for (let i = firstIndex; i < firstIndex + indexCount; i++)
        vertices.add(Number(batch.indices[i]));
    for (const v of vertices) positions[v * 3 + 2] = Number(positions[v * 3 + 2]) + 0.004;
    return { ...batch, positions };
  });
  const nearOnly = { ...plate, far: { ...plate.far, geometry: far } };
  expect(await measureVerticalMount(nearOnly, signal)).toMatchObject({
    kind: "Refused",
    reason: "MissingContact",
  });
  for (const candidate of [boxedOnly, shifted, nearOnly]) {
    expect(await inspectSiteWallMount(world, kit, demand, candidate, { signal })).toMatchObject({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
  }
  expect(world.read()).toBe(observer);
  expect(world.captureRootCheckpoint()).toEqual(before);
}, 45_000);
