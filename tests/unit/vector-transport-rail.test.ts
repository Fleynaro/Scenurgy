import { describe, expect, it } from "vitest";
import {
  openVectorGeneration,
  pageBounds,
  type Instance,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets } from "@scenurgy/generation-pack/urban";

/** @param crossing - Station of a second, surface service. @param span - Half length of
 * the viaduct including the climb. @returns A pair of independently clipped lines. */
function grid(crossing = 20, span = 350): VectorMap {
  return {
    version: 1,
    mode: "exterior",
    seed: 260,
    features: [
      {
        kind: "line",
        role: "tram",
        id: "West",
        points: [
          { x: -350, z: crossing },
          { x: 350, z: crossing },
        ],
        width: 14,
      },
      {
        kind: "line",
        role: "tram",
        id: "North",
        points: [
          { x: 15, z: -span },
          { x: 15, z: span },
        ],
        height: 7,
      },
    ],
  };
}

/** @param map - Source geometry. @param z - Signed page coordinate. @returns
 * Local survey, with no dependency on packets from neighbouring workers. */
function survey(map: VectorMap, z: number) {
  return streets({ map, bounds: pageBounds({ x: 0, z }), reservations: [] }, surfaceFor(map));
}

/** @param instance - Actual render-ready occurrence. @param part - Last component name.
 * @returns X/Y coordinates across the lateral top edge of each indexed extrusion. */
function topFaces(instance: Instance, part: string) {
  return instance.meshes.flatMap((m) =>
    (m.surfaces ?? []).flatMap((s) => {
      if (!s.part.startsWith("tram.") || !s.part.endsWith("." + part)) return [];
      const point = (i: number) => {
        const at = 3 * (m.indices[s.firstIndex + i] ?? -1);
        return {
          x: m.positions[at] ?? NaN,
          y: m.positions[at + 1] ?? NaN,
          z: m.positions[at + 2] ?? NaN,
        };
      };
      const a = point(0),
        b = point(1),
        d = point(5);
      return [
        {
          x: (a.x + d.x) / 2,
          y: a.y,
          slope: Math.abs(b.y - a.y) / Math.hypot(b.x - a.x, b.z - a.z),
        },
      ];
    }),
  );
}

describe("urban tram corridors", () => {
  it("keeps whole-line chainage through splits and signed page requests", () => {
    const map = grid();
    const collect = (order: number[]) => {
      const byStation = new Map<number, number>();
      for (const z of order) {
        const plan = survey(map, z);
        expect(plan.issues).toEqual([]);
        for (const piece of plan.pieces)
          for (const t of piece.route.tram ?? []) {
            if (t.id !== "North") continue;
            expect(t.length).toBe(700);
            const key = Math.round(t.start * 1e6),
              end = Math.round(t.end * 1e6);
            if (byStation.has(key)) expect(byStation.get(key)).toBe(end);
            byStation.set(key, end);
          }
      }
      return [...byStation].sort(([a], [b]) => a - b);
    };
    const order = [-3, -2, -1, 0, 1, 2],
      all = collect(order);
    expect(all).toEqual(collect(order.reverse()));
    expect(all.length).toBeGreaterThan(6);
    expect(all[0]?.[0]).toBe(0);
    expect(all.at(-1)?.[1]).toBe(700e6);
    for (const [i, [start]] of all.entries()) if (i) expect(start).toBe(all[i - 1]?.[1]);
  });
  it.each([0, 1, 2] as const)(
    "renders both services and keeps the lower wire clear of the girder at LOD %i",
    async (lod) => {
      const world = openVectorGeneration(grid());
      const page = await world.page({ page: { x: 0, z: 0 }, lod });
      expect(page.issues).toEqual([]);
      const hub = page.instances.find((i) => i.classId === "junction" && i.params?.tram);
      if (!hub) throw Error("Missing tram hub");
      expect(hub.params?.tramHeight).toBe(7);
      expect(hub.params?.tramPiers).toBe(0);
      expect(hub.meshes.filter((m) => m.part.startsWith("tram."))).toHaveLength(2);
      const heads = topFaces(hub, "head").map((p) => p.y);
      expect(Math.min(...heads)).toBeCloseTo(0.033, 4);
      expect(Math.max(...heads)).toBeCloseTo(7.13, 4);
      expect(topFaces(hub, "shaft")).toEqual([]);
      if (lod !== 2) {
        const lower = topFaces(hub, "wire").filter((p) => p.y < 7);
        expect(lower.length).toBeGreaterThan(0);
        expect(Math.max(...lower.map((p) => p.y))).toBeLessThan(7 - 0.78);
      }
      const slope = await world.page({ page: { x: 0, z: -2 }, lod });
      expect(slope.issues).toEqual([]);
      const run = slope.instances.find((r) => r.params?.tramPiers && r.classId === "road");
      if (!run) throw Error("Missing elevated support");
      const rails = topFaces(run, "head");
      expect(Math.max(...rails.map((p) => p.slope))).toBeGreaterThan(0.01);
      expect(Math.max(...rails.map((p) => p.slope))).toBeLessThan(0.0751);
      const offsets = rails
        .slice(0, 4)
        .map((p) => p.x)
        .sort((a, b) => a - b);
      for (const [i, x] of [-2.2575, -0.8225, 0.8225, 2.2575].entries())
        expect(offsets[i]).toBeCloseTo(x, 4);
    },
  );
  it("refuses short viaducts and cross streets underneath a low approach", () => {
    expect(survey(grid(20, 100), 0).issues).toContainEqual(
      expect.objectContaining({ source: "North", code: "unsupported" }),
    );
    expect(survey(grid(-274), -3).issues).toContainEqual(
      expect.objectContaining({ source: "North", code: "conflict" }),
    );
  });
  it("limits automatic services to connected modern collectors", () => {
    const town: VectorMap = {
      version: 1,
      mode: "exterior",
      seed: 231,
      features: [
        {
          kind: "area",
          id: "Central",
          role: "city",
          points: [
            { x: -750, z: -750 },
            { x: 750, z: -750 },
            { x: 750, z: 750 },
            { x: -750, z: 750 },
          ],
        },
      ],
    };
    const tracks = (map: VectorMap) => {
      const surface = surfaceFor(map);
      return [
        { x: -3, z: 0 },
        { x: 0, z: -3 },
        { x: 2, z: -1 },
        { x: -1, z: 2 },
      ].flatMap((page) =>
        streets({ map, bounds: pageBounds(page), reservations: [] }, surface).pieces.flatMap(
          (p) => p.route.tram ?? [],
        ),
      );
    };
    const physical = tracks(town);
    expect(physical.some((t) => t.hub && t.bend)).toBe(true);
    expect(physical.every((t) => !t.height && t.width >= 10.6)).toBe(true);
    expect(tracks({ ...town, context: { era: "medieval" } })).toEqual([]);
    expect(tracks({ ...town, context: { density: 0.2 } })).toEqual([]);
  });
});
