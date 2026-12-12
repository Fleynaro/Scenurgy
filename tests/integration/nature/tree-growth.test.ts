import { expect, it } from "vitest";
import { GallerySurfaceMapBudget, validateBuiltAsset } from "@scenurgy/asset-sdk";
import {
  buildTree,
  BranchingTreeBuilder,
  graft,
  growth,
  growthPresets,
  prepareTree,
  treeAtlas,
  treeLevels,
} from "@scenurgy/nature-pack/trees";
import type { Growth } from "@scenurgy/nature-pack/trees";

const catalog = "9".repeat(64);
const specimen = (n: number) => growthPresets[n]?.values ?? growth();

it("measures every preset at every tier, binding every real triangle to exactly one surviving part", async () => {
  for (const { values } of growthPresets) {
    const recipe = await prepareTree(values, catalog);
    const ids = new Set(recipe.construction.parts.map((p) => p.id));
    let last = Infinity;
    for (const level of treeLevels) {
      const { g, report } = buildTree(recipe, level);
      expect(report.triangles).toBeLessThan(last);
      last = report.triangles;
      expect(g.surfaces.map((s) => s.slot)).toEqual(recipe.construction.lods[level]?.exactParts);
      expect(g.surfaces.every((s) => ids.has(s.slot))).toBe(true);
      expect(g.mapping.kind === "uv0" && g.mapping.uv.every((v) => v >= 0 && v <= 1)).toBe(true);
      const bytes =
        g.positions.byteLength +
        g.normals.byteLength +
        g.indices.byteLength +
        (g.colors?.byteLength ?? 0) +
        (g.mapping.kind === "uv0" ? g.mapping.uv.byteLength : 0);
      expect(bytes).toBe(report.bytes);
    }
    expect(last).toBeLessThanOrEqual(152);
  }
}, 20000);

it("keeps a real bare crown at every tier, including a held-out sick hollow weeping conifer", async () => {
  const shape = graft(specimen(3), specimen(6), 0.34, {
    rootExposure: 1,
    rootReach: 5.8,
    hollow: 0.89,
    leafDensity: 0,
    blossom: 1,
    infection: 1,
    seed: 552,
  });
  const recipe = await prepareTree(shape, catalog);
  const parts = recipe.construction.parts;
  expect(parts.some((p) => p.type === "nature:ButtressRoot")).toBe(true);
  expect(parts.some((p) => p.type === "nature:Cavity")).toBe(true);
  expect(recipe.construction.slots.every((s) => s.substance === "nature:wood")).toBe(true);
  for (const level of treeLevels) {
    const { g } = buildTree(recipe, level);
    expect(g.surfaces.some((s) => s.slot.startsWith("limb-"))).toBe(true);
    expect(g.mapping.kind === "uv0" && g.mapping.uv.every((v) => v < 0.5)).toBe(true);
  }
  const stalk = await prepareTree(
    { ...shape, branchDensity: 0, rootExposure: 0, hollow: 0 },
    catalog,
  );
  expect(stalk.construction.parts.map((p) => p.id)).toEqual(["stem"]);
});

it("preserves the flowered hybrid across a cold reconstruction and rejects a shifted slot/budget", async () => {
  const shape = graft(specimen(12), specimen(5), 0.29, { blossom: 1, seed: 741 });
  const recipe = await prepareTree(shape, catalog);
  const cold = await prepareTree(structuredClone(recipe.shape), catalog);
  expect(cold.digest).toEqual(recipe.digest);
  const { g, output, report } = buildTree(recipe, 2);
  expect(buildTree(cold, 2).g).toEqual(g);
  expect(recipe.construction.slots.some((s) => s.appearance === "nature:blossom")).toBe(true);
  expect(() =>
    validateBuiltAsset(recipe, output, { maxTriangles: report.triangles - 1 }),
  ).toThrow();
  expect(() =>
    validateBuiltAsset(recipe, { ...output, geometry: [{ ...g, surfaces: g.surfaces.slice(1) }] }),
  ).toThrow();
  expect(() => buildTree(recipe, 0, { maxBytes: 1 })).toThrow();
});

it("covers adversarial mixed levels including both all-minimum and all-maximum parameter corners", async () => {
  const shape: Partial<Growth> = {
    tiers: 14,
    whorl: 5,
    branchDensity: 1,
    twigs: 1,
    forks: 7,
    leafDensity: 1,
    hollow: 1,
    rootExposure: 1,
    rootCount: 12,
  };
  const peak = await prepareTree(shape, catalog);
  for (const level of treeLevels) buildTree(peak, level);
  const builder = new BranchingTreeBuilder();
  for (const high of [false, true]) {
    const raw = Object.fromEntries(
      builder.fields.flatMap((f) =>
        f.kind === "range" ? [[f.key, high ? f.max : f.min] as const] : [],
      ),
    );
    const { detail, ...rest } = raw;
    expect(detail).toBe(high ? 4 : 0);
    const recipe = await prepareTree(rest, catalog);
    for (const level of treeLevels) buildTree(recipe, level);
  }
});

it("uses one mip-friendly spray and bark atlas, with actual gaps, valid coverage and a distinct shape response", () => {
  const a = specimen(0),
    builder = new BranchingTreeBuilder();
  const mesh = builder.build({ ...a, detail: 0 }).meshes[0];
  const map = mesh?.surfaceMap;
  if (!map) throw Error("Missing tree chart");
  const budget = new GallerySurfaceMapBudget();
  expect(budget.bytes(map, mesh.positions.length / 3)).toBe(512 * 512 * 4 + map.uv.byteLength);
  expect(budget.bytes(map, mesh.positions.length / 3)).toBe(0);
  expect(() => budget.bytes({ ...map, alpha: false }, mesh.positions.length / 3)).toThrow();
  expect(() => budget.bytes({ ...map, alphaCutoff: NaN }, mesh.positions.length / 3)).toThrow();
  const bare = treeAtlas({ ...a, leafDensity: 0 }, 256);
  const needle = treeAtlas({ ...a, needle: 1 }, 256);
  const broad = treeAtlas(a, 256);
  const count = (arr: Uint8Array) =>
    arr.reduce((n, v, i) => n + Number(i % 4 === 3 && v === 255), 0);
  expect(count(bare.pixels)).toBe(128 * 128);
  expect(count(broad.pixels)).toBeGreaterThan(count(bare.pixels));
  expect(count(broad.pixels)).toBeLessThan(256 * 256);
  expect(count(broad.pixels)).not.toBe(count(needle.pixels));
});
