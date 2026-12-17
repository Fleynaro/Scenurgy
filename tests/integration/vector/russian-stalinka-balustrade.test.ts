import { expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { openVectorGeneration } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import cards from "../../../asset-packs/russia/stalinka/gallery";

type Bounds = {
  min: [number, number, number];
  max: [number, number, number];
  count: number;
  material?: string;
};
function geometry(draws: readonly GalleryMesh[], prefix: string) {
  const members = new Map<string, Bounds>();
  for (const m of draws)
    for (const r of m.surfaces ?? []) {
      if (!r.part.startsWith(prefix + ".")) continue;
      const b = members.get(r.part) ?? {
        min: [Infinity, Infinity, Infinity],
        max: [-Infinity, -Infinity, -Infinity],
        count: 0,
      };
      b.count += r.indexCount / 3;
      b.material = m.material;
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
        const v = 3 * Number(m.indices[i]);
        for (const a of [0, 1, 2] as const) {
          b.min[a] = Math.min(b.min[a], Number(m.positions[v + a]));
          b.max[a] = Math.max(b.max[a], Number(m.positions[v + a]));
        }
      }
      members.set(r.part, b);
    }
  return members;
}
const contacts = (a: Bounds, b: Bounds) =>
  ([0, 1, 2] as const).every((i) => a.min[i] <= b.max[i] + 1e-5 && a.max[i] >= b.min[i] - 1e-5);
const requirePart = (m: Map<string, Bounds>, key: string) => {
  const p = m.get(key);
  if (!p) throw Error("Missing geometry: " + key);
  return p;
};
const frontBars = (m: Map<string, Bounds>) =>
  [...m].filter(([key]) => /\.balcony\.bar\d+$/.test(key));
const guards = (m: readonly GalleryMesh[]) => [
  ...new Set(
    m
      .flatMap((x) => x.surfaces ?? [])
      .map((s) => s.part)
      .filter((p) => /\.balcony\.rail$/.test(p))
      .map((p) => p.slice(0, -5)),
  ),
];

function verify(draws: readonly GalleryMesh[], key: string) {
  const parts = geometry(draws, key),
    base = requirePart(parts, key + ".slab"),
    top = requirePart(parts, key + ".rail");
  const rods = frontBars(parts);
  expect(rods.length).toBeGreaterThanOrEqual(2);
  expect(rods.length).toBeLessThanOrEqual(4);
  expect(rods.reduce((n, [, r]) => n + r.count, 0)).toBeLessThanOrEqual(48);
  for (const [, r] of rods) {
    expect(contacts(r, base)).toBe(true);
    expect(contacts(r, top)).toBe(true);
    expect(r.material).toBe(top.material);
  }
  return { top, base, rods };
}

it("restores physically joined coarse spindles to every native World guard in the broken block", async () => {
  const map = russiaWorldExamples.find((x) => x.map.seed === 101)?.map;
  if (!map) throw Error("Missing Russian seeded city");
  const p = await openVectorGeneration(map).page({ page: { x: 0, z: 0 }, lod: 1 });
  expect(p.issues).toEqual([]);
  const key = JSON.stringify(["streets", "~auto:0:0:region", "parcel", 0, 0, "n", 1]);
  const home = p.instances.find((i) => i.id === key && i.providerId === "russia.stalinka");
  if (!home) throw Error("Original Stalinka witness was removed");
  const levels = guards(home.meshes);
  expect(levels).toHaveLength(18);
  let stone = 0,
    iron = 0;
  for (const id of levels) {
    const { top, rods } = verify(home.meshes, id);
    if (top.material?.endsWith(".stone")) stone++;
    else iron++;
    const spans = rods.map(([, r]) => r.max[0] - r.min[0]).sort((a, b) => a - b);
    const realWidth = Math.min(...spans);
    if (id.startsWith("street.front."))
      expect(realWidth).toBeCloseTo(top.material?.endsWith(".stone") ? 0.074 : 0.039 * 0.74, 4);
  }
  expect(stone).toBe(8);
  expect(iron).toBe(10);
  const a = verify(home.meshes, "street.front.b0.f2.balcony");
  const physicalClears = [
    a.top.min[0],
    ...a.rods.map(([, b]) => b.min[0] + (b.max[0] - b.min[0]) / 2).sort((a, b) => a - b),
    a.top.max[0],
  ];
  const opening = Math.max(...physicalClears.slice(1).map((c, k) => c - Number(physicalClears[k])));
  expect(opening).toBeLessThan(0.8);
  console.log(
    "NativeStalinkaGuard",
    JSON.stringify({
      seed: 101,
      page: { x: 0, z: 0 },
      key,
      levels: levels.length,
      stone,
      iron,
      oldSpan: 2.312,
      maxCentreGap: opening,
    }),
  );
}, 35000);

it("takes Far geometry from retained Mid stations for both stock types without moving slabs or gates", async () => {
  const card = cards[0];
  if (!card) throw Error("Missing Stalinka catalog entry");
  for (const stoneRails of [0, 1]) {
    const pins = { ...card.presets[0]?.values, sections: 1, seed: 402, stoneRails, portico: 0 };
    const near = await card.build({ ...pins, lod: "near" }),
      mid = await card.build({ ...pins, lod: "mid" }),
      far = await card.build({ ...pins, lod: "far" });
    const ids = guards(far.meshes);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      const { top, base, rods } = verify(far.meshes, id);
      const medium = geometry(mid.meshes, id),
        close = geometry(near.meshes, id);
      expect(top).toEqual(requirePart(medium, id + ".rail"));
      expect(base).toEqual(requirePart(close, id + ".slab"));
      for (const [part, bounds] of rods) expect(bounds).toEqual(requirePart(medium, part));
    }
    expect(far.mechanisms?.controls.length).toBe(near.mechanisms?.controls.length);
  }
});
