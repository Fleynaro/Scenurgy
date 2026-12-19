import { expect, it } from "vitest";
import { createResolver } from "@scenurgy/generation-pack";
import type { TreeSeason } from "@scenurgy/nature-pack/trees";
import { treeSeasonContext } from "../../../asset-packs/generation/core/season";
import { portraits } from "../../../asset-packs/generation/resolver/vegetation";

it("keeps tree admission and its signed recipe identity while projecting leaf-off", async () => {
  const resolve = createResolver([], { domain: "exterior" });
  const need = {
    classId: "tree",
    seed: 9248,
    lod: 2 as const,
    id: '["plant",8,-1,-18]',
    params: { needle: 0, pinnate: 0, leafDensity: 0.96 },
    reserveLods: true as const,
  };
  const climate = { warmth: 0.24 };
  const winter: TreeSeason = { winter: 1, snow: 0.85 };
  const a = await resolve({ ...need, context: climate });
  const b = await resolve({ ...need, context: { ...climate, ...winter } });
  if (!a.asset || !b.asset) throw Error("Same tree lost an admitted lease");
  expect(b.asset.params).toEqual(a.asset.params);
  expect(b.asset.anchor).toEqual(a.asset.anchor);
  expect(b.asset.min).toEqual(a.asset.min);
  expect(b.asset.max).toEqual(a.asset.max);
  expect(b.asset.bearingRadius).toEqual(a.asset.bearingRadius);
  expect(a.asset.meshes[0]?.surfaces?.some((s) => s.part.endsWith("-fan"))).toBe(true);
  expect(b.asset.meshes[0]?.surfaces?.some((s) => s.part.endsWith("-fan"))).toBe(false);
  const portrait = portraits();
  const green = portrait(need.seed, climate.warmth, need.params);
  expect(portrait(need.seed, climate.warmth, need.params, { winter: 0 })).toBe(green);
  const bare = portrait(need.seed, climate.warmth, need.params, winter);
  expect(portrait(need.seed, climate.warmth, need.params, { ...winter, winter: 0.98 })).toBe(bare);
  expect(bare.width).toBe(green.width);
  expect(bare.depth).toBe(green.depth);
  expect(bare.indices.length).toBeLessThan(green.indices.length);
});

it("keeps old snow-only worlds exact until they explicitly opt into tree seasons", async () => {
  const resolve = createResolver([], { domain: "exterior" });
  const need = {
    classId: "tree",
    seed: 98187,
    lod: 2 as const,
    id: '["plant",8,-8,-18]',
    params: { needle: 1, pinnate: 0, leafDensity: 0.96 },
  };
  const old = { warmth: 0.23, snow: 1 };
  const winter: TreeSeason = { winter: 0, snow: 1 };
  const green = await resolve({ ...need, context: { warmth: old.warmth } });
  const legacy = await resolve({ ...need, context: old });
  const active = await resolve({ ...need, context: { ...old, ...winter } });
  if (!green.asset || !legacy.asset || !active.asset) throw Error("Missing evergreen stock");
  expect(legacy.asset).toEqual(green.asset);
  expect(active.asset.meshes[0]?.positions).toEqual(green.asset.meshes[0]?.positions);
  expect(active.asset.meshes[0]?.indices).toEqual(green.asset.meshes[0]?.indices);
  expect(active.asset.meshes[0]?.colors).not.toEqual(green.asset.meshes[0]?.colors);
  const portrait = portraits();
  const baseline = portrait(need.seed, old.warmth, need.params);
  expect(treeSeasonContext(old)).toBeUndefined();
  expect(portrait(need.seed, old.warmth, need.params, old)).toBe(baseline);
  const snowy = portrait(need.seed, old.warmth, need.params, winter);
  expect(snowy.positions).toEqual(baseline.positions);
  expect(snowy.colors).not.toEqual(baseline.colors);
});
