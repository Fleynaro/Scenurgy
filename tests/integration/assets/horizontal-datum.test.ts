import { createHash } from "node:crypto";
import { assert, expect, it } from "vitest";
import type { BuiltAsset, GalleryValues } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { furniture, furnitureManifest } from "@scenurgy/furniture-pack";
import homewares, { buildHomeware, buildSeatedKettle } from "@scenurgy/indoor-props-pack/home";
import { readHorizontalDatum, type HorizontalDatumDemand } from "@scenurgy/generation";

const id = (v: string) => parseLocalId(v, "");
const key = (v: string) => parseSymbol(v, "");
const frame = parseDurableId("inspection:bench", "");
const token = {
  world: frame,
  timeline: frame,
  session: frame,
  branch: id("native"),
  job: id("datums"),
  revision: 0,
  writerEpoch: 1,
};
const budget = { bytes: 2_500_000, triangles: 20_000, work: 8 };
const control = { signal: new AbortController().signal };

const supplier = (async () => {
  const digest = await canonicalHash(furnitureManifest);
  const owners = furniture.current.link({
    namespace: furnitureManifest.namespace,
    version: furnitureManifest.version,
    digest,
  });
  const catalog = await canonicalHash([digest]);
  return { owners, catalog };
})();

/** Materialize two real SDK deliveries; a conservative Furniture collider
 * is not a contact/occlusion surrogate for the indexed tabletop. */
async function article(name: string, params: GalleryValues) {
  const { owners, catalog } = await supplier;
  const operation = owners.find(({ id }) => id === "furniture:make." + name)?.open();
  assert(operation);
  const result = await operation.prepare(
    {
      params,
      frame,
      token,
      budget,
      seed: parseWorldSeed(197769),
      scope: { min: [-4, 0, -4], max: [4, 4, 4] },
      reads: [],
      dependencyFingerprint: await canonicalHash([]),
      catalog,
      feature: "tabletop inspection",
    },
    control,
  );
  assert(result.kind === "Witness");
  const out = async (level: 1 | 2) => {
    const output = await operation.build({ prepared: result.value, level, token, budget }, control);
    assert(output.kind === "Witness");
    return output.value;
  };
  const tiers: readonly [BuiltAsset, BuiltAsset] = await Promise.all([out(1), out(2)]);
  return { recipe: result.value, tiers };
}

const request: HorizontalDatumDemand = {
  datum: id("datum.work"),
  contract: key("furniture:datum"),
  version: 1,
  surfaces: [id("top.block")],
  min: [-0.19, -0.27],
  max: [0.17, 0.14],
  clearance: 0.34,
};

it("certifies one actual unoccupied worktop window at the stable mount in both Furniture tiers", async () => {
  const { recipe, tiers } = await article("workbench", {
    width: 1.51,
    height: 0.87,
    depth: 0.82,
    pegs: 0,
    rounding: 0.28,
  });
  expect(tiers[0].geometry).not.toEqual(tiers[1].geometry);
  const inspected = await readHorizontalDatum(recipe, tiers, request);
  assert(inspected.kind === "Witness", JSON.stringify(inspected));
  expect(inspected.datum).toBe("datum.work");
  expect(inspected.recipe).toBe(recipe.digest);
  expect(inspected.prism.min[1]).toBe(Math.fround(0.87));
  expect(inspected.prism.max[1] - inspected.prism.min[1]).toBeCloseTo(0.34, 8);
  expect(await readHorizontalDatum(recipe, tiers, { ...request, min: [-0.19, -0.51] })).toEqual({
    kind: "Refused",
    reason: "MissingSurface",
  });
  expect(await readHorizontalDatum(recipe, [tiers[0], tiers[0]], request)).toEqual({
    kind: "Refused",
    reason: "ForeignRecipe",
  });
});

it("does not seat an object at a seam, floating visual mount, or occupied low-detail-hidden volume", async () => {
  const leaves = await article("leaf-table", { extension: 0, width: 1.63, depth: 0.86 });
  expect(
    await readHorizontalDatum(leaves.recipe, leaves.tiers, {
      ...request,
      datum: id("datum.table"),
      surfaces: [id("leaf.left"), id("leaf.right")],
    }),
  ).toEqual({ kind: "Refused", reason: "MissingSurface" });
  const desk = await article("writing-desk", { height: 0.78, width: 1.49 });
  expect(
    await readHorizontalDatum(desk.recipe, desk.tiers, {
      ...request,
      surfaces: [id("top.surface")],
    }),
  ).toEqual({ kind: "Refused", reason: "MissingSurface" });
  const blocked = await article("workbench", {
    width: 1.51,
    height: 0.87,
    depth: 0.82,
    pegs: 5,
    rounding: 0.28,
  });
  // Bench pegs are actual emitted geometry in LOD 1, not a synthesized
  // obstruction. They are deliberately absent in LOD 2.
  const seesPeg = (tier: BuiltAsset) =>
    tier.geometry.some((draw) => draw.surfaces.some(({ slot }) => slot.startsWith("dog.")));
  expect(blocked.tiers.map(seesPeg)).toEqual([true, false]);
  expect(await readHorizontalDatum(blocked.recipe, blocked.tiers, request)).toEqual({
    kind: "Refused",
    reason: "Obstructed",
  });
});

/** Inspect the actual native kettle contact and the conservative whole body
 * in local metres. An elevated decoration never substitutes for a sole. */
function seat(geometry: BuiltAsset["geometry"], names: readonly string[]) {
  const base = new Map<string, number>();
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const { indices, positions, surfaces } of geometry) {
    for (const { slot, firstIndex, indexCount } of surfaces) {
      if (names.includes(slot)) base.set(slot, 0);
      for (let i = firstIndex; i < firstIndex + indexCount; i += 3) {
        const point = (offset: number, axis: number) =>
          Number(positions[Number(indices[i + offset]) * 3 + axis]);
        for (const axis of [0, 1, 2] as const) {
          min[axis] = Math.min(min[axis], point(0, axis), point(1, axis), point(2, axis));
          max[axis] = Math.max(max[axis], point(0, axis), point(1, axis), point(2, axis));
        }
        const area =
          (point(1, 0) - point(0, 0)) * (point(2, 2) - point(0, 2)) -
          (point(1, 2) - point(0, 2)) * (point(2, 0) - point(0, 0));
        const prior = base.get(slot);
        if (
          prior !== undefined &&
          area > 0 &&
          point(0, 1) === 0 &&
          point(1, 1) === 0 &&
          point(2, 1) === 0
        )
          base.set(slot, prior + area / 2);
      }
    }
  }
  return { base, min, max };
}

function legacyHash(geometry: BuiltAsset["geometry"]) {
  const hash = createHash("sha256");
  for (const { positions, normals, indices } of geometry)
    hash.update(positions).update(normals).update(indices);
  return hash.digest("hex");
}

it("measures native grounded hearth feet and the electric dock over the same tabletop without changing old Kettle data", async () => {
  const kettle = homewares.find(({ id }) => id === "kettle");
  assert(kettle?.presets[0]);
  const example = kettle.presets[0].values;
  const feet = ["support.0", "support.1", "support.2"];
  const legacy = [
    [
      "9c542e6a6d3c7f55b26807448af89d72953a39a7a84a69f096fc55cd55d5ca5b",
      "8d95873cfa55245c66967c19d5b633e5dd79d79fe4c9777e5ae117dbf5e5d4e1",
    ],
    [
      "75c7d68356e4a54cf9f5585e4f2a9817c2f7d81f42511c8504d713a508c26af1",
      "89587b39d8df32bf071d59b0a813d015af0b0b19b75daf3bcdc06938c550ce15",
    ],
    [
      "5d22d9cc725f5eeb8b849c7989fe2e82157d328d67e637ff1a3a46d931a0baf6",
      "c09e3c58c640af9de5cd8ffd100fba6fe7e3c7cb398d6015e23c44640ec34760",
    ],
    [
      "6a1bd1ed6cb0290a4c38024b3589435f3aa2951ccc97f9741bf5df128e84b102",
      "8ca534f54ad73703144ee483a61e9cdc5241e51c358a59bf9f8340459e8da639",
    ],
    [
      "b77e6d8c74e90eb8d2245467f79501670fda90f2eff5dc5080ebac5d5a3abd7f",
      "3d63b4f2d6cf7c68660f89d9cafdbb6c1e3e3197218c205fe838a7e245273709",
    ],
    [
      "08b8a7c6f4ecb4fbe362ee551e26d5d0d2fba44c449366c09015c5e91e9e83c2",
      "cdf2afe48270827e97ce905bb512f478f67e9c4de676291819b460c98017929c",
    ],
  ];
  expect(kettle.presets).toHaveLength(legacy.length);
  expect(kettle.fields.some(({ key }) => key === "soleRadius")).toBe(false);
  const bench = await article("workbench", {
    width: 1.57,
    height: 0.89,
    depth: 0.85,
    pegs: 0,
    rounding: 0.34,
  });
  for (const lod of [1, 2] as const) {
    expect(
      kettle.presets.map(({ values }) => legacyHash(buildHomeware("kettle", values, lod).geometry)),
    ).toEqual(legacy.map((entry) => entry[lod - 1]));
    const old = kettle.presets[1];
    assert(old);
    const slanted = seat(buildHomeware("kettle", old.values, lod).geometry, feet);
    expect(slanted.min[1]).toBeLessThan(-0.0018);
    expect([...slanted.base.values()]).toEqual([0, 0, 0]);

    // Hold body, colour and finish constant so the two physical interfaces
    // are not just a period, cost or colour substitution.
    const form = { ...example, radius: 105, height: 139, body: 0x9d4833, wear: 13 };
    const fire = buildSeatedKettle({ ...form, footHeight: 24, dock: 0 }, lod, 7).geometry;
    const power = buildHomeware("kettle", { ...form, footHeight: 0, dock: 19 }, lod).geometry;
    expect(
      fire.some(({ surfaces }) => surfaces.some(({ slot }) => slot.startsWith("electric."))),
    ).toBe(false);
    expect(
      power.some(({ surfaces }) => surfaces.some(({ slot }) => slot.startsWith("support."))),
    ).toBe(false);
    for (const [body, contact] of [
      [fire, feet],
      [power, ["electric.base"]],
    ] as const) {
      const measured = seat(body, contact);
      expect(measured.min[1]).toBe(0);
      expect([...measured.base.keys()].sort()).toEqual([...contact].sort());
      expect(
        [...measured.base.values()].every((area) => area > (contact.length === 3 ? 0.00009 : 0.02)),
      ).toBe(true);
      const actual = await readHorizontalDatum(bench.recipe, bench.tiers, {
        ...request,
        min: [measured.min[0], measured.min[2]],
        max: [measured.max[0], measured.max[2]],
        clearance: measured.max[1],
      });
      expect(actual, JSON.stringify(actual)).toMatchObject({
        kind: "Witness",
        datum: "datum.work",
      });
    }
  }
});
