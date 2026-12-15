import {
  createResolver,
  type Context,
  type Instance,
  type Lod,
  owner,
  pageBounds,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { expect, it } from "vitest";
/* eslint-disable no-restricted-imports -- Exercise the private terrain and survey seam without widening package exports. */
import {
  groveBounds,
  planting,
  populate,
} from "../../../asset-packs/generation/terrain/vegetation";
import { portraits } from "../../../asset-packs/generation/resolver/vegetation";
import { treeSeasonContext } from "../../../asset-packs/generation/core/season";
import { touches } from "../../../asset-packs/generation/core/spatial";
/* eslint-enable no-restricted-imports */

const page = { x: -1, z: 0 };
const bounds = pageBounds(page);
const reservations = [
  { id: "promenade", bounds: { min: { x: -130, z: 37 }, max: { x: 0, z: 47 } } },
  { id: "square", bounds: { min: { x: -86, z: 56 }, max: { x: -62, z: 84 } } },
  { id: "building", bounds: { min: { x: -63, z: 84 }, max: { x: -38, z: 124 } } },
  { id: "path", bounds: { min: { x: -53, z: 47 }, max: { x: -50, z: 84 } } },
  { id: "neighbour", bounds: { min: { x: 0.02, z: 2 }, max: { x: 20, z: 90 } } },
];

function parcel(seed: number, context: Context, lod: Lod) {
  const map: VectorMap = {
    version: 1,
    mode: "exterior",
    seed,
    context,
    features: [
      {
        kind: "area",
        role: "city",
        id: "inland",
        points: [
          { x: -400, z: -300 },
          { x: 250, z: -300 },
          { x: 250, z: 400 },
          { x: -400, z: 400 },
        ],
      },
      {
        kind: "line",
        role: "road",
        id: "collector",
        width: 14,
        points: [
          { x: -107, z: -220 },
          { x: -107, z: 284 },
        ],
      },
    ],
  };
  return {
    surface: surfaceFor(map),
    input: {
      page,
      bounds,
      lod,
      map,
      reservations,
      contextAt: () => context,
      resolve: createResolver(),
    },
  };
}

const estate: Context = {
  region: "russia",
  era: "modern",
  density: 0.71,
  urbanDetail: 0.91,
  warmth: 0.44,
};
const trees = (rows: readonly Instance[]) => rows.filter((i) => i.classId === "tree");
const layer = (rows: readonly Instance[]) => rows.filter((i) => i.params?.habitat === "grove");
const signature = (rows: readonly Instance[]) => rows.map((i) => [i.id, i.at, i.yaw]);

function inspect(row: Instance) {
  expect(owner(row.at)).toEqual(page);
  const c = Math.cos(row.yaw),
    s = Math.sin(row.yaw);
  for (const m of row.meshes) {
    const p = m.positions;
    for (let i = 0; i < p.length; i += 3) {
      const x = row.at.x + c * Number(p[i]) + s * Number(p[i + 2]);
      const z = row.at.z - s * Number(p[i]) + c * Number(p[i + 2]);
      if (
        Math.abs(x + 107) < 7 ||
        reservations.some(
          ({ bounds: { min, max } }) =>
            x >= min.x - 0.19 && x <= max.x + 0.19 && z >= min.z - 0.19 && z <= max.z + 0.19,
        )
      )
        throw Error("Growth in protected footprint: " + row.id);
    }
  }
}
it("keeps the same actual mature trees clear of streets, paths, plots and signed page seams at all three tiers", async () => {
  const seed = 421;
  const { input, surface } = parcel(seed, estate, 1);
  const shapes = portraits();
  const skyline = [];
  for (const { id, p, site, context } of planting(input, surface, true)) {
    const t = shapes(site.seed, context.warmth, site.params, treeSeasonContext(context));
    const box = groveBounds(p, site.yaw, t.width, t.depth);
    if (!reservations.some((r) => touches(r.bounds, box))) skyline.push(id);
  }
  expect(skyline.length).toBeGreaterThan(15);
  const summer = await populate(input, surface);
  expect(summer.issues).toEqual([]);
  const stands = trees(summer.instances),
    grass = layer(summer.instances);
  expect(stands.map((i) => i.id)).toEqual(skyline);
  expect(new Set(stands.map((i) => i.meshes[0])).size).toBe(2);
  expect(grass.length).toBeGreaterThan(20);
  expect(grass.some((i) => i.params?.brush)).toBe(true);
  expect(grass.some((i) => !i.params?.brush)).toBe(true);
  expect(new Set(grass.map((i) => i.meshes[0]?.surfaceMap?.rgba)).size).toBe(1);
  [...stands, ...grass].forEach(inspect);
  for (const lod of [0, 2] as const) {
    const next = await populate({ ...input, lod }, surface);
    expect(next.issues).toEqual([]);
    expect(signature(trees(next.instances))).toEqual(signature(stands));
    expect(signature(layer(next.instances))).toEqual(lod === 2 ? [] : signature(grass));
    [...trees(next.instances), ...layer(next.instances)].forEach(inspect);
  }
  const winter = parcel(seed, { ...estate, winter: 1, snow: 0.83 }, 1);
  const bare = await populate(winter.input, winter.surface);
  expect(bare.issues).toEqual([]);
  expect(signature(trees(bare.instances))).toEqual(signature(stands));
  expect(layer(bare.instances)).toHaveLength(0);
  const triangles = (rows: readonly Instance[]) =>
    rows.reduce((n, i) => n + i.meshes.reduce((k, m) => k + m.indices.length / 3, 0), 0);
  expect(triangles(trees(bare.instances))).toBeLessThan(triangles(stands));
}, 30000);

it("selects a different stand by seed and obeys local regional, industry and detail overrides", () => {
  function get(seed: number, changes: Context = {}) {
    const { input, surface } = parcel(seed, { ...estate, ...changes }, 1);
    return Array.from(planting(input, surface, true), (i) => i.id);
  }
  const ids = get(421);
  expect(ids).toEqual(get(421));
  expect(ids).not.toEqual(get(478));
  const central = get(421, { centrality: 1, cost: 1 });
  expect(central.length).toBeLessThan(ids.length);
  for (const changes of [
    { era: "medieval" },
    { region: "american" },
    { urbanDetail: 0 },
    { density: 0 },
    { industry: 0.92 },
  ] as const)
    expect(get(421, changes)).toEqual([]);
});
