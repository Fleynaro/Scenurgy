import type { Context, Instance } from "@scenurgy/generation-pack";
import { projectStreet, type RouteSpec } from "@scenurgy/generation-pack/urban";
import { projectInterchange } from "@scenurgy/routes-pack/roadway";
import { expect, it } from "vitest";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";

const modern = { region: "russia", era: "modern", cost: 0.52, density: 0.75 } as const;
const arm = (width: number): RouteSpec => ({
  nodes: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 48 }],
  links: [{ from: 0, to: 1, width }],
});
type Native = ReturnType<typeof projectStreet>;
const bytes = (r: Native) => r.meshes.reduce((n, m) =>
  n + m.positions.byteLength + m.indices.byteLength + (m.normals?.byteLength ?? 0), 0);

/** @param run - Native result at the requested distance.
 * @param suffix - Stable semantic label of the projected strip.
 * @returns True indexed witnesses; the underlying survey is not enough. */
function points(run: Native, suffix: string) {
  return run.meshes.flatMap(({ surfaces, positions, indices }) =>
    (surfaces ?? []).filter(s => s.part.endsWith(suffix)).flatMap(s =>
      Array.from(indices.subarray(s.firstIndex, s.firstIndex + s.indexCount), i => ({
        x: Number(positions[3 * i]), y: Number(positions[3 * i + 1]), z: Number(positions[3 * i + 2]),
      }))));
}

/** @param run - Full road including either a landing, turn or crossing.
 * @returns The same height sampler used by wheels and pedestrians. */
function support(run: Native) {
  const grid = new SurfaceGrid({ min: { x: -64, z: -64 }, max: { x: 64, z: 64 } });
  const item: Instance = { id: "run", classId: "road", providerId: "routes:network",
    meshes: run.meshes, at: { x: 0, y: 5.08, z: 0 }, yaw: 0 };
  for (const mesh of run.meshes) Array.from(grid.add(item, mesh));
  return grid;
}

it.each([0, 1, 2] as const)("fits two inlaid edges into the actual authored corridor at LOD %i", lod => {
  const measures = [];
  for (const width of [7, 8.8, 10.6, 17]) {
    const street = projectStreet(arm(width), modern, lod);
    const before = projectStreet(arm(width), { ...modern, urbanDetail: 0 }, lod);
    expect(street.contact).toEqual(before.contact);
    expect(street.ports).toEqual(before.ports);
    expect(bytes(street)).toBeLessThanOrEqual(bytes(before));
    const extent = (part: string) => {
      const x = points(street, ".right.sidewalk" + part).map(p => p.x);
      return [Math.min(...x), Math.max(...x)] as const;
    };
    const [lo, a] = extent(".street-lip"), [b, hi] = extent(".garden-lip");
    const walk = (width - 3.2) / 4;
    expect(hi).toBeCloseTo(width / 2, 5);
    expect(hi - lo).toBeCloseTo(Math.min(2, walk), 5);
    expect(a - lo).toBeGreaterThan(hi - b);
    expect(hi - b).toBeGreaterThan(0.045);
    expect(extent("")).toEqual([a, b]);
    expect(street.meshes.find(m => m.material === "routes:walk")?.stock).toBe("rolled-asphalt");
    const grid = support(street);
    for (const sign of [-1, 1]) {
      for (let x = lo + 0.001; x < hi; x += 0.017) {
        const hit = grid.sample(sign * x, 17.2);
        expect(hit?.kind).toBe("walk");
        expect(hit?.y).toBeCloseTo(5.23, 4);
      }
      expect(grid.sample(sign * (lo - 0.01), 17.2)?.y).toBeCloseTo(5.08, 4);
      expect(grid.sample(sign * (hi + 0.01), 17.2)).toBeUndefined();
    }
    measures.push(b - a);
  }
  expect(measures[0]).toBeLessThan(Number(measures[1]));
  expect(measures[1]).toBeLessThan(Number(measures[2]));
  expect(measures[2]).toBeLessThan(Number(measures[3]));
});

it("links every corner to matching edge endpoints, and drops only the signed entrances", () => {
  const hub: RouteSpec = {
    nodes: [[0, 0], [0, 9.4], [9.4, 0], [0, -9.4], [-9.4, 0]]
      .map(([x, z]) => ({ x: Number(x), y: 0, z: Number(z) })),
    links: [10.6, 8.8, 10.6, 8.8].map((width, i) =>
      ({ from: 0, to: i + 1, width, crossing: true as const })),
  };
  const service = { ...arm(8.8), drives: [{ side: 1 as const, station: 18 }] };
  for (const lod of [0, 1, 2] as const) {
    const street = projectStreet(hub, modern, lod);
    for (const label of [".street-lip", ".garden-lip"]) {
      const walk = points(street, ".sidewalk" + label);
      const corners = points(street, ".walk" + label);
      expect(corners.length).toBe(4 * 6);
      for (const p of corners) expect(walk).toContainEqual(p);
    }
    const grid = support(street);
    for (const side of [-1, 1]) for (const direction of [-1, 1]) {
      for (const s of [7.11, 7.85, 8.59]) {
        expect(grid.sample(3.451 * side, s * direction)?.y).toBeCloseTo(5.08, 3);
        expect(grid.sample(s * direction, 3.001 * side)?.y).toBeCloseTo(5.08, 3);
        expect(grid.sample(s * direction, 4.4 * side)?.y).toBeCloseTo(5.23, 4);
      }
      expect(grid.sample(3.451 * side, 9.33 * direction)?.y).toBeCloseTo(5.23, 4);
    }
    const entrance = support(projectStreet(service, modern, lod));
    for (let t = 0.001; t < 1; t += 0.02) {
      const x = 3 + 1.4 * t;
      expect(entrance.sample(x, 18)?.y).toBeCloseTo(5.08 + t * 0.15, 4);
      expect(entrance.sample(-x, 18)?.y).toBeCloseTo(5.23, 4);
      expect(entrance.sample(x, 14.7)?.y).toBeCloseTo(5.23, 4);
    }
  }
});

it("matches each surveyed bend and hill sample, including post-fitted streets", () => {
  const climbing: RouteSpec = {
    nodes: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 1.1, z: 48 }],
    links: [{ from: 0, to: 1, width: 10.6, bend: 45 }],
  };
  for (const path of [arm(10.6), climbing]) {
    const run = projectStreet(path, modern, 1, undefined, {
      seed: 0, routeTransform: { x: 0, z: 0, yaw: 0, verticalPostfit: true },
    });
    const front = points(run, ".street-lip"), back = points(run, ".garden-lip");
    for (const sign of ["left", "right"]) {
      // Each roadward wall is an indexed A-B-C, A-C-D quad. Its two
      // top corners occupy opposite positions on the two banks.
      const wall = points(run, "." + sign + ".kerb");
      const crest = wall.filter((_, i) => i % 6 === 2 || i % 6 === (sign === "left" ? 1 : 5));
      expect(crest.length).toBeGreaterThanOrEqual(48);
      for (const edge of crest) expect(front).toContainEqual(edge);
    }
    expect(front.length).toBeGreaterThanOrEqual(24 * 6 * 2);
    expect(back.length).toEqual(front.length);
    expect(run.contact).toEqual(projectStreet(path, {}, 1).contact);
  }
});

it("does not infer inset kerbs from other regions, high-tech stock, old eras or an explicit veto", () => {
  const skips: Context[] = [{}, { region: "american" }, { ...modern, scifi: 1 },
    { ...modern, era: "medieval" }, { ...modern, urbanDetail: 0 }];
  for (const c of skips) expect(points(projectStreet(arm(8.8), c, 0), ".street-lip")).toEqual([]);
  const shape = (density: number) => points(projectStreet(arm(8.8),
    { ...modern, density }, 1), ".right.sidewalk.street-lip").map(p => p.x);
  expect(Math.max(...shape(0))).toBeLessThan(Math.max(...shape(1)));
  expect(() => projectInterchange({ nodes: [], edges: [] }, {}, 1, undefined,
    undefined, undefined, undefined, { road: NaN, garden: 0.08 })).toThrow(/Footway/);
});
