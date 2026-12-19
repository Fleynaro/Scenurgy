import { expect, it, vi } from "vitest";
import { openVectorGeneration, type VectorMap } from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
/* eslint-disable no-restricted-imports -- Check the native meshes and compare the prior plan without this option. */
import * as estate from "../../../asset-packs/generation/urban/private-sector";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
/* eslint-enable no-restricted-imports */
import { strict as check } from "node:assert";

const p = (x: number, z: number) => ({ x, z });
const points = [p(-462, -440), p(470, -440), p(470, 455), p(-462, 455)];
const specs = [
  { seed: 138, page: p(1, -2), id: '["streets","Signed-city","parcel",3,-2,"w",1]' },
  { seed: 573, page: p(-1, 2), id: '["streets","Signed-city","parcel",-2,2,"n",1]' },
];
function mapFor(seed: number): VectorMap {
  return {
    version: 1,
    mode: "exterior",
    seed,
    context: { era: "modern", region: "russia", density: 0.73, urbanRelief: 0, cost: 0.45 },
    features: [{ kind: "area", role: "city", id: "Signed-city", points }],
  };
}

it.each(specs)(
  "fits a real gate and planted private edge while preserving streets and motor access: $seed",
  async ({ seed, page, id }) => {
    const map = mapFor(seed);
    const generate = () => openVectorGeneration(map).page({ page, lod: 1 });
    const world = openVectorGeneration(map);
    const now = await world.page({ page, lod: 1 });
    expect(now.issues).toEqual([]);
    const house = now.instances.find((i) => i.id === id);
    const pad = now.instances.find((i) => i.id === id + ":paving");
    const fences = now.instances.filter((i) => i.id.startsWith(id + ":estate-edge:fence:"));
    check(house?.classId === "house" && pad?.params?.layout === "garden-home");
    expect(pad.params?.isolatedWalk).toBe(true);
    expect(pad.params?.drive).toBe(0);
    expect(fences.length).toBeGreaterThanOrEqual(5);
    expect(now.instances.some((i) => i.id.startsWith(id + ":yard-enclosure:"))).toBe(false);
    expect(house.meshes.length).toBeGreaterThan(0);
    expect(
      now.instances.some((i) => i.id.startsWith(id + ":") && ["tree", "shrub"].includes(i.classId)),
    ).toBe(true);

    const extent = {
      min: p(page.x * 128, page.z * 128),
      max: p((page.x + 1) * 128, (page.z + 1) * 128),
    };
    const grid = new SurfaceGrid(extent);
    const joins = await Promise.all(
      [
        p(page.x + 1, page.z),
        p(page.x - 1, page.z),
        p(page.x, page.z - 1),
        p(page.x, page.z + 1),
      ].map((n) => world.page({ page: n, lod: 1, crop: extent })),
    );
    const neighbours = [...now.instances, ...joins.flatMap((n) => n.instances)];
    const roads = new Map(
      neighbours
        .filter((i) => i.classId === "road" || i.classId === "junction")
        .map((i) => [i.id, i]),
    );
    for (const instance of [pad, ...roads.values()])
      for (const mesh of instance.meshes) Array.from(grid.add(instance, mesh));
    const top = pad.at.y + Number(pad.params.rise);
    const front = Number(pad.params.depth) / 2;
    for (const x of [-0.65, 0, 0.65])
      for (
        let z = front - Number(pad.params.apron) - Number(pad.params.garden) + 0.08;
        z < front + 0.31;
        z += 0.075
      ) {
        const world = offset(pad.at, pad.yaw, x, z);
        const surface = grid.sample(world.x, world.z, top);
        check(
          surface && surface.kind === "walk" && Math.abs(surface.y - top) < 0.065,
          "expected the road bank and path to meet: " + JSON.stringify({ x, z, world, surface }),
        );
      }
    for (const f of fences)
      for (const m of f.meshes)
        for (let k = 0; k < m.positions.length; k += 3) {
          const local = relative(
            pad.at,
            pad.yaw,
            offset(f.at, f.yaw, m.positions[k]!, m.positions[k + 2]!),
          );
          if (local.z > front - Number(pad.params.apron) - Number(pad.params.garden))
            expect(Math.abs(local.x)).toBeGreaterThan(1.13);
        }
    const old = vi.spyOn(estate, "privateEstateEdge").mockReturnValue(undefined);
    try {
      const before = await generate();
      expect(before.instances.some((i) => i.id.startsWith(id + ":estate-edge:"))).toBe(false);
      const keep = (data: typeof now) =>
        data.instances.filter(
          (i) =>
            i.classId === "road" ||
            i.classId === "junction" ||
            i.id.includes("parking") ||
            i.id.includes("service-drive"),
        );
      expect(keep(now)).toEqual(keep(before));
    } finally {
      old.mockRestore();
    }
  },
  90000,
);

it("does not paint an inferred private yard into a manually painted district", async () => {
  const map = mapFor(138),
    q = p(242.57, -187.71);
  const drawn: VectorMap = {
    ...map,
    features: [
      ...map.features,
      {
        kind: "area",
        role: "city",
        id: "painted-room",
        points: [
          p(q.x - 9, q.z - 9),
          p(q.x + 9, q.z - 9),
          p(q.x + 9, q.z + 9),
          p(q.x - 9, q.z + 9),
        ],
        context: { landUse: "residential" },
      },
    ],
  };
  const data = await openVectorGeneration(drawn).page({ page: specs[0]!.page, lod: 1 });
  expect(data.issues).toEqual([]);
  expect(data.instances.some((i) => i.id.startsWith(specs[0]!.id + ":estate-edge:"))).toBe(false);
}, 60000);
