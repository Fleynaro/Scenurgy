import { describe, expect, it } from "vitest";
import {
  buildInterchange,
  diamond,
  measuredWidth,
  readNetwork,
} from "@scenurgy/routes-pack/roadway";
import type { RoadNetwork } from "@scenurgy/routes-pack/roadway";
import { interchange } from "@scenurgy/routes-pack/roadway/gallery";
import { offset, routePort, shift } from "@scenurgy/routes-pack/core";
import type { Point } from "@scenurgy/routes-pack/core";
import type { GalleryMesh } from "@scenurgy/asset-sdk";

/** @param mesh - Actual optical triangle buffers. @param probe - Query near
 * the upper surface. @returns Addresses picked at this XZ and elevation.
 * Independent of declared contacts, frame normal or solver instrumentation. */
function hit(mesh: readonly GalleryMesh[], probe: Point) {
  const found = new Set<string>();
  for (const draw of mesh) {
    const vertex = (i: number): Point => {
      const j = (draw.indices[i] ?? -1) * 3;
      return [draw.positions[j] ?? NaN, draw.positions[j + 1] ?? NaN, draw.positions[j + 2] ?? NaN];
    };
    for (const r of draw.surfaces ?? []) {
      if (!/\.(lane\.\d+|apron|shoulder|walk|sidewalk)$/u.test(r.part)) continue;
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i += 3) {
        const a = vertex(i),
          b = vertex(i + 1),
          c = vertex(i + 2);
        const x = probe[0] - a[0],
          z = probe[2] - a[2],
          u = b[0] - a[0],
          v = b[2] - a[2],
          q = c[0] - a[0],
          w = c[2] - a[2];
        const det = u * w - q * v;
        if (Math.abs(det) < 1e-9) continue;
        const s = (x * w - z * q) / det,
          t = (u * z - v * x) / det;
        const y = a[1] + s * (b[1] - a[1]) + t * (c[1] - a[1]);
        if (s >= -1e-6 && t >= -1e-6 && s + t <= 1 + 1e-6 && Math.abs(probe[1] - y) < 0.005)
          found.add(r.part);
      }
    }
  }
  return [...found];
}
/** @param y - Height at crossing. @param piers - Optional structure.
 * No common node joins the two demands; only a true span may cross. */
function crossing(y: number, piers?: number): RoadNetwork {
  return {
    nodes: [
      { id: "a", at: [-35, y, 0] },
      { id: "b", at: [35, y, 0] },
      { id: "c", at: [0, 0, -40] },
      { id: "d", at: [0, 0, 40] },
    ],
    edges: [
      { id: "upper", from: "a", to: "b", ...(piers === undefined ? {} : { bridge: { piers } }) },
      { id: "lower", from: "c", to: "d" },
    ],
  };
}
describe("surveyed road networks", () => {
  it("connects four elevated ramps but leaves the crossing unconnected; independent hub and edge probes", async () => {
    const model = await buildInterchange(diamond, {
      laneWidth: 3.2,
      reflectorPitch: 8,
      crackDensity: 0,
    });
    expect(model.gaps).toHaveLength(1);
    expect(model.gaps[0]?.pair).toBe("link.express above link.lowerB");
    expect(model.gaps[0]?.metres).toBeGreaterThan(5.9);
    expect(model.ports).toHaveLength(8);
    expect(model.joins).toBe(24);
    const high = hit(model.meshes, [0.84, 8, 0.75]),
      low = hit(model.meshes, [0.84, 0, 0.75]);
    expect(high).toEqual(["network.link.express.lane.1"]);
    expect(low).toEqual(["network.link.lowerB.lane.1"]);
    expect(hit(model.meshes, [0.84, 4, 0.75])).toHaveLength(0);
    // Sweep both sides of a real approach mouth. The gate strip must be
    // owned by the hub, not merely an overlay above the incoming road.
    for (const key of ["rampNW", "lowerB"]) {
      const link = model.plan.spans.find((s) => s.edge.id === key);
      if (!link) throw new Error("Missing approach");
      for (const port of link.ports.filter((p) => p.id.startsWith("start"))) {
        for (const fraction of [-0.42, 0.11, 0.38]) {
          const point = offset(port, fraction * port.width);
          const inside = hit(model.meshes, shift(point, port.forward, -0.025));
          const outside = hit(model.meshes, shift(point, port.forward, 0.025));
          expect(inside.some((id) => id.startsWith("network.link." + key + "."))).toBe(true);
          expect(outside.some((id) => id.startsWith("network.hub." + link.from.id + "."))).toBe(
            true,
          );
          expect(outside.some((id) => id.startsWith("network.link."))).toBe(false);
        }
      }
    }
  });
  it("detects broken boundaries, including a gap away from the centre", () => {
    const port = routePort({ length: 7 }, "start", 4, "walk");
    const data = [-2, 0, 0, -2, 0, 2, 0.4, 0, 0, 0.6, 0, 0, 0.6, 0, 2, 2, 0, 0];
    const span = { first: 0, last: data.length };
    expect(() => measuredWidth(data, span, port)).toThrow(/continuous/u);
    expect(() => measuredWidth(data, { first: -Infinity, last: 9 }, port)).toThrow(/interval/u);
    expect(() => measuredWidth(data, { first: 0, last: 27 }, port)).toThrow(/interval/u);
    expect(() => measuredWidth(data, span, { ...port, width: NaN })).toThrow(/port/u);
    data[9] = 0.4;
    expect(measuredWidth(data, span, port)).toBeCloseTo(4);
    expect(() => measuredWidth(data, span, { ...port, center: [0, 0.01, 0] })).toThrow(
      /continuous/u,
    );
  });
  it("fails uncomposed crossings, low headroom, missing structure, or a support in a live lane", async () => {
    await expect(buildInterchange(crossing(0))).rejects.toThrow(/clearance/u);
    await expect(buildInterchange(crossing(3, 0))).rejects.toThrow(/clearance/u);
    await expect(buildInterchange(crossing(9))).rejects.toThrow(/explicit bridge/u);
    await expect(buildInterchange(crossing(9, 1))).rejects.toThrow(/support|clearance/u);
    const admitted = await buildInterchange(crossing(9, 2));
    expect(admitted.gaps).toHaveLength(1);
    expect(admitted.joins).toBe(0);
  });
  it("surveys polygon footprints, not just intersecting centre-lines", async () => {
    const network: RoadNetwork = {
      nodes: [
        { id: "a", at: [-30, 0, 0] },
        { id: "b", at: [30, 0, 0] },
        { id: "c", at: [-14, 0, 9] },
        { id: "d", at: [29, 0, 9] },
      ],
      edges: [
        { id: "one", from: "a", to: "b" },
        { id: "two", from: "c", to: "d" },
      ],
    };
    await expect(buildInterchange(network)).rejects.toThrow(/clearance/u);
    const separated = await buildInterchange(network, { walkLeft: 0, walkRight: 0 });
    expect(separated.gaps).toHaveLength(0);
  });
  it("retains a held-out three-armed graph's contact and socket geometry across LOD", async () => {
    const g: RoadNetwork = {
      nodes: [
        { id: "a", at: [-40, 0, -2] },
        { id: "b", at: [0, 0, 0] },
        { id: "c", at: [45, 3, 12] },
        { id: "d", at: [11, 2, -41] },
      ],
      edges: [
        { id: "left", from: "a", to: "b", bend: -12 },
        { id: "right", from: "b", to: "c", bend: 25, section: { lanes: 3 } },
        { id: "tail", from: "b", to: "d", section: { walkLeft: 0, lanes: 1 } },
      ],
    };
    const builds = await Promise.all(
      ([0, 1, 2] as const).map((lod) => buildInterchange(g, { seed: 862 }, lod)),
    );
    expect(new Set(builds.map((b) => b.digest)).size).toBe(1);
    expect(builds.every((b) => b.joins === 8)).toBe(true);
    expect(builds.every((b) => JSON.stringify(b.ports) === JSON.stringify(builds[0]?.ports))).toBe(
      true,
    );
    await expect(
      buildInterchange({
        ...g,
        nodes: g.nodes.map((n) => (n.id === "b" ? { ...n, setback: 0.5 } : n)),
      }),
    ).rejects.toThrow(/mouths|sector|clearance/u);
    expect(() => readNetwork({ ...g, style: "highway" })).toThrow(/Unsupported/u);
    expect(() => readNetwork({ ...g, edges: [{ id: "one", from: "a", to: "missing" }] })).toThrow(
      /missing/u,
    );
  });
  it("marks only explicit one-way traffic, never guessing from a narrow profile", async () => {
    const nodes = [
      { id: "from", at: [5, 4, 6] as const },
      { id: "to", at: [39, 0, 59] as const },
    ];
    const link = { id: "link", from: "from", to: "to", bend: -24 };
    const network = { nodes, edges: [{ ...link, oneWay: true }] };
    const marked = await buildInterchange(network);
    const marks = (model: typeof marked) =>
      model.meshes.flatMap((m) => m.surfaces?.filter((s) => s.part.includes(".forward.")) ?? []);
    expect(marks(marked).some(({ part }) => part.includes(".forward.1."))).toBe(true);
    expect(marks(await buildInterchange(network, { stripe: 0 }))).toEqual([]);
    expect(
      marks(await buildInterchange({ nodes, edges: [link] }, { lanes: 1, opposing: 0 })),
    ).toEqual([]);
    expect(() => readNetwork({ nodes, edges: [{ ...link, oneWay: "maybe" }] })).toThrow(/one-way/u);
    await expect(
      buildInterchange({ nodes, edges: [{ ...link, oneWay: true, section: { opposing: 0.5 } }] }),
    ).rejects.toThrow(/opposing/u);
  });
  it("runs all complete gallery graphs through the public entry at each measured level", async () => {
    for (const preset of interchange.presets) {
      const counts: number[] = [];
      for (const lod of [0, 1, 2]) {
        const built = await interchange.build({ ...preset.values, lod });
        const triangles = built.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
        expect(built.facts?.Triangles).toBe(triangles);
        expect(built.meshes.length).toBeLessThan(16);
        expect(triangles).toBeLessThan(50000);
        counts.push(triangles);
      }
      expect(counts[0] ?? 0).toBeGreaterThan(counts[1] ?? Infinity);
      expect(counts[1] ?? 0).toBeGreaterThan(counts[2] ?? Infinity);
    }
  });
});
