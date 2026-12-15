import { describe, expect, it } from "vitest";
import { openVectorGeneration, type Instance, type VectorMap } from "@scenurgy/generation-pack";
import { examples } from "../../../apps/client/generation/examples";
import { directTraffic } from "@scenurgy/generation-pack/urban";
import { relative } from "@scenurgy/generation-pack/urban";
import { projectStreet } from "@scenurgy/generation-pack/urban";
import { createResolver } from "@scenurgy/generation-pack/providers";
import { frontages } from "@scenurgy/generation-pack/urban";
import { pockets, clearWalk, doorHalfWidth } from "@scenurgy/generation-pack/urban";
import { streets } from "@scenurgy/generation-pack/urban";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { pageBounds } from "@scenurgy/generation-pack/authoring";
import type { RoadPiece } from "@scenurgy/generation-pack/urban";
const base = examples[0]?.map;
if (!base) throw Error("No populated city drawing");
const district: VectorMap = {
  ...base,
  context: { ...base.context, gothic: 0.7, cost: 0.84, royal: 0.5 },
  seed: 99,
};
const page = { x: 1, z: 1 };

describe("Function, not loose props on the walking line", () => {
  it("keeps the inner route, entrance and lateral pockets distinct even on skewed streets", () => {
    const input = {
      page,
      map: district,
      contextAt: () => district.context ?? {},
      bounds: pageBounds(page),
      resolve: createResolver(),
      reservations: [],
      lod: 1 as const,
    };
    const ground = surfaceFor(district);
    const lots = frontages(streets(input, ground), input, ground);
    expect(lots.length).toBeGreaterThan(5);
    for (const lot of lots)
      for (const use of ["commercial", "industrial", "apartment", "park"]) {
        const bays = pockets(lot, district.seed, use, 0.23);
        const footprints = bays
          .filter((s) => !s.id.endsWith(":waiting") && !s.id.endsWith(":tree"))
          .map((bay) => {
            const p = relative(lot.at, lot.yaw, bay.at);
            expect(p.z - bay.depth / 2).toBeGreaterThanOrEqual(lot.depth / 2 + clearWalk - 1e-6);
            expect(p.z + bay.depth / 2).toBeLessThanOrEqual(lot.depth / 2 + lot.verge);
            expect(Math.abs(p.x) - bay.width / 2).toBeGreaterThanOrEqual(doorHalfWidth - 1e-6);
            expect(Math.abs(p.x) + bay.width / 2).toBeLessThanOrEqual(lot.width / 2);
            return { x: p.x, w: bay.width };
          })
          .sort((a, b) => a.x - b.x);
        for (const [i, f] of footprints.entries()) {
          const previous = footprints[i - 1];
          if (previous)
            expect(f.x - previous.x).toBeGreaterThanOrEqual((f.w + previous.w) / 2 - 1e-6);
        }
      }
  });
  it("keeps seating, shelters, planted sockets and controls in context across an actual page seam", async () => {
    async function demand(reverse: boolean) {
      // The retained -1,2 east collector now passes z=225.05 at
      // seed 946. Move the whole town, not one prop or the page seam:
      // the shelter and sign must still split across z=256 by design.
      const g = openVectorGeneration({
        ...district,
        seed: 946,
        features: district.features.map((f) =>
          f.kind === "area"
            ? { ...f, points: f.points.map(({ x, z }) => ({ x, z: z + 30 })) }
            : f,
        ),
      });
      const all: Instance[] = [];
      for (const z of reverse ? [2, 1] : [1, 2]) {
        const result = await g.page({ page: { x: 1, z }, lod: reverse ? 2 : 1 });
        expect(result.issues).toEqual([]);
        all.push(...result.instances);
      }
      return new Map(all.map((i) => [i.id, i]));
    }
    const a = await demand(false),
      b = await demand(true);
    let trees = 0;
    const platform = [...a.values()].find(
      (i) =>
        i.classId === "shelter" &&
        i.at.z < 256 &&
        (a.get(i.id.slice(0, -":platform".length) + ":stop")?.at.z ?? 0) > 256,
    );
    if (!platform) throw Error("No collector platform");
    const group = platform.id.slice(0, -":platform".length);
    const marker = a.get(group + ":stop"),
      waiting = a.get(group + ":waiting");
    expect(group).toBe(JSON.stringify(["streets", "Core", "parcel", -1, 2, "e", 0]));
    expect(platform.at.z).toBeCloseTo(255.052, 2);
    expect(marker?.at.z).toBeCloseTo(257.551, 2);
    expect(marker?.params?.symbol).toBe("bus-stop");
    expect(marker?.at.z).toBeGreaterThan(256);
    expect(platform.at.z).toBeLessThan(256);
    expect(waiting?.at).toEqual(platform.at);
    expect(waiting?.yaw).toBe(platform.yaw);
    expect(marker?.yaw).toBeCloseTo(platform.yaw - Math.PI / 2, 8);
    for (const [key, item] of a) {
      if (item.classId === "bench") {
        expect(item.params).toMatchObject({ shell: "wood", gap: 0 });
      }
      if (item.classId === "street-light")
        expect(item.params).toMatchObject({ arms: 0, central: true });
      if (key.endsWith(":bed")) {
        const tree = a.get(key.slice(0, -4) + ":tree");
        expect(tree?.at.y).toBeCloseTo(item.at.y + 0.2, 5);
        expect(tree?.at.x).toBe(item.at.x);
        expect(tree?.at.z).toBe(item.at.z);
        trees++;
      }
      if (
        [
          "street-light",
          "bench",
          "planter",
          "cycle-rack",
          "tree",
          "traffic-sign",
          "traffic-signal",
          "shelter",
        ].includes(item.classId)
      ) {
        const other = b.get(key);
        expect(other?.at).toEqual(item.at);
        expect(other?.yaw).toBe(item.yaw);
      }
    }
    expect(trees).toBeGreaterThan(3);
  }, 40000);
  it("keeps manual gallery control requests separate from the inferred street supplier", async () => {
    const resolve = createResolver();
    const request = { classId: "bench", lod: 1 as const, seed: 12, id: "row" };
    const simple = await resolve({ ...request, streetside: "avenue" });
    expect(simple.asset?.params).toMatchObject({ shell: "wood", gap: 0, armEnds: false });
    const custom = await resolve({ ...request, params: { shell: "paint", gap: 0.11, places: 5 } });
    expect(custom.asset?.params).toMatchObject({ shell: "paint", gap: 0.11, places: 5 });
    const old = await resolve({ ...request, streetside: "local", context: { gothic: 0.82 } });
    expect(old.asset?.params).toMatchObject({ shell: "wood", armEnds: true });
  });
});
describe("Approach plans", () => {
  const junction: RoadPiece = {
    id: "crossing",
    classId: "junction",
    source: "test",
    at: { x: -126, y: 5.08, z: 7 },
    yaw: 0.57,
    route: {
      nodes: [
        [0, 0],
        [0, 9.52],
        [9.52, 0],
        [0, -9.52],
        [-9.52, 0],
      ].map(([x = 0, z = 0]) => ({ x, z, y: 0 })),
      links: [10.6, 8.8, 10.6, 8.8].map((width, i) => ({ from: 0, to: i + 1, width })),
    },
  };
  it("paints matching zebra triangles and agrees on green across opposite arms only", () => {
    const flow = directTraffic(junction, { density: 0.92 });
    if (!flow) throw Error("Missing high-volume controls");
    expect(flow.posts.map((p) => p.params.phase)).toEqual(["green", "red", "green", "red"]);
    for (const post of flow.posts) {
      const p = relative(junction.at, post.yaw, post.at);
      expect(p.x).toBeLessThan(-4);
      expect(p.z).toBeCloseTo(9.18);
      expect(post.at.y).toBeCloseTo(5.23);
    }
    const route = projectStreet(flow.route, {}, 1);
    expect(route.meshes.some((m) => m.surfaces?.some((s) => s.part.includes("crossing.")))).toBe(
      true,
    );
  });
  it("uses priority and give-way for a lower-volume crossing; excludes historical, ramp and elevated roads", () => {
    expect(directTraffic(junction, { density: 0.3 })?.posts.map((p) => p.params.symbol)).toEqual([
      "priority",
      "yield",
      "priority",
      "yield",
    ]);
    expect(directTraffic(junction, { era: "medieval" })).toBeUndefined();
    expect(directTraffic({ ...junction, classId: "interchange" }, {})).toBeUndefined();
    const ramp = {
      ...junction,
      route: {
        ...junction.route,
        links: junction.route.links.map((l) => ({ ...l, use: "ramp" as const })),
      },
    };
    expect(directTraffic(ramp, {})).toBeUndefined();
  });
});
