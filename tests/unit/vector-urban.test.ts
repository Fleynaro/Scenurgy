import { describe, expect, it } from "vitest";
import { projectStreet, raisedCrossing, type RouteSpec } from "@scenurgy/generation-pack/urban";
import type { GalleryMesh } from "@scenurgy/asset-sdk";

/**
 * @param meshes - Actual indexed optical batches, not contact metadata.
 * @param x - Local cross-section station. @param z - Local depth.
 * @returns Every triangle height at that XZ. A ray through a nominal
 * clearance volume must not hit a shaft, paint, girder or hidden roadway.
 */
function sample(meshes: readonly GalleryMesh[], x: number, z: number) {
  const hits: number[] = [];
  for (const { positions: p, indices: t } of meshes) {
    const at = (index: number, k: number) => p[(t[index] ?? -1) * 3 + k] ?? NaN;
    for (let i = 0; i < t.length; i += 3) {
      const ax = at(i, 0),
        az = at(i, 2);
      const bx = at(i + 1, 0) - ax,
        bz = at(i + 1, 2) - az;
      const cx = at(i + 2, 0) - ax,
        cz = at(i + 2, 2) - az;
      const d = bx * cz - bz * cx;
      if (Math.abs(d) < 1e-10) continue;
      const u = ((x - ax) * cz - (z - az) * cx) / d;
      const v = ((z - az) * bx - (x - ax) * bz) / d;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001)
        hits.push(at(i, 1) * (1 - u - v) + at(i + 1, 1) * u + at(i + 2, 1) * v);
    }
  }
  return hits;
}

/** @param route - Actual directed junction graph. @returns Reachable terminal
 * count when ramps are omitted or restored. No central transfer is invented. */
function through(route: RouteSpec, ramps: boolean) {
  const seen = new Set<number>([0]);
  for (const i of seen)
    for (const link of route.links) {
      if (!ramps && link.use === "ramp") continue;
      if (link.from === i) seen.add(link.to);
      if (link.to === i) seen.add(link.from);
    }
  return seen.size;
}

describe("native street graph", () => {
  it.each([0, 1, 2] as const)(
    "joins all arms but separates the crossing vertically at LOD %i",
    (lod) => {
      const rise = 6.41 + lod * 0.03;
      const layout = raisedCrossing({
        across: 79.2 + lod,
        along: 111 + lod,
        turn: 9 + lod * 2,
        rise,
      });
      expect(through(layout, true)).toBe(layout.nodes.length);
      expect(through(layout, false)).toBeLessThan(layout.nodes.length);
      const m = projectStreet(layout, { cost: 0.9, scifi: 0.3 }, lod);
      expect(m.grade).toBeLessThanOrEqual(0.1);
      expect(m.ports.filter((p) => p.surface === "road")).toHaveLength(8);
      expect(m.gaps).toHaveLength(1);
      expect(m.gaps[0]?.metres).toBeGreaterThanOrEqual(4.5);
      for (const x of [-2.81, -0.84, 0.75, 2.63]) {
        const hits = sample(m.meshes, x, 1.65);
        expect(hits.some((y) => Math.abs(y) < 1e-4)).toBe(true);
        expect(hits.some((y) => Math.abs(y - rise) < 1e-4)).toBe(true);
        expect(hits.some((y) => y > 0.2 && y < 4.7)).toBe(false);
      }
      // Probe both sides of each trimmed junction, including the two slopes.
      for (let x = -188; x < 188; x += 7.83)
        expect(sample(m.meshes, x, 1.1).some((y) => y >= -0.001 && y <= rise + 0.001)).toBe(true);
    },
  );
  it("allocates narrow, arterial and broad sections without widening any authored envelope", () => {
    for (let i = 0; i <= 100; i++) {
      const width = 2 + (28 * i) / 100;
      const model = projectStreet(
        {
          nodes: [
            { x: 0, y: 0, z: 0 },
            { x: 0, y: 0, z: 12 },
          ],
          links: [{ from: 0, to: 1, width }],
        },
        {},
        2,
      );
      const total = model.ports.reduce((sum, p) => sum + p.width, 0);
      expect(total / 2).toBeCloseTo(width, 6);
    }
  });
  it("refuses an implausible grade before display", () => {
    const route = raisedCrossing({ across: 82, along: 111, turn: 12, rise: 18 });
    expect(() => projectStreet(route, {}, 2)).toThrow(/grade/u);
  });
});

import { streets } from "@scenurgy/generation-pack/urban";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import type { VectorMap, XZ } from "@scenurgy/generation-pack/authoring";

/** @param map - Active source. @param page - Signed request.
 * @returns Same bounded graph used by the actual page owner. */
function survey(map: VectorMap, page: XZ) {
  const min = { x: page.x * 128, z: page.z * 128 };
  const bounds = { min, max: { x: min.x + 128, z: min.z + 128 } };
  return streets({ map, bounds, reservations: [] }, surfaceFor(map));
}

describe("signed road demand", () => {
  it("inserts a native physical deck only where the continuous centreline crosses water", () => {
    const map: VectorMap = {
      version: 1,
      seed: 597,
      mode: "exterior",
      features: [
        {
          kind: "line",
          id: "arm",
          role: "road",
          width: 8,
          points: [
            { x: -118, z: -30 },
            { x: 119, z: 36 },
          ],
        },
        {
          kind: "line",
          id: "wet",
          role: "river",
          width: 16,
          points: [
            { x: -40, z: -240 },
            { x: 5, z: 5 },
            { x: 10, z: 175 },
          ],
        },
      ],
    };
    const road = survey(map, { x: 0, z: 0 });
    expect(road.issues).toEqual([]);
    const deck = road.pieces.find((p) => p.classId === "bridge");
    if (!deck) throw new Error("Missing deck");
    const model = projectStreet(deck.route, {}, 2);
    expect(model.meshes.some((m) => m.surfaces?.some((f) => f.part.includes("girder")))).toBe(true);
    expect(sample(model.meshes, 0.5, 0.3).some((y) => Math.abs(y) < 0.0001)).toBe(true);
    const approach = road.pieces.find((p) => p.classId === "road");
    expect(approach?.yaw).toBeCloseTo(deck.yaw, 8);
    const bank = survey(
      {
        ...map,
        features: [
          ...map.features.slice(1),
          {
            kind: "line",
            id: "along",
            role: "road",
            points: [
              { x: 48, z: -240 },
              { x: 48, z: 175 },
            ],
          },
        ],
      },
      { x: 0, z: 0 },
    );
    expect(bank.pieces.some((p) => p.classId === "bridge")).toBe(false);
  });
  it("uses a bounded set of true arclength stations, even at distant signed coordinates", () => {
    const map: VectorMap = {
      version: 1,
      seed: 389,
      mode: "exterior",
      features: [
        {
          kind: "line",
          id: "rail",
          role: "road",
          points: [
            { x: -1000000, z: 8 },
            { x: 1000000, z: 8 },
          ],
        },
      ],
    };
    const a = survey(map, { x: -1300, z: 0 }),
      b = survey(map, { x: -1301, z: 0 });
    expect(a.pieces.length).toBeLessThanOrEqual(5);
    const overlap = a.pieces.filter((p) => b.pieces.some((q) => q.id === p.id));
    expect(overlap.length).toBeGreaterThan(0);
    for (const part of overlap) expect(b.pieces.find((q) => q.id === part.id)).toEqual(part);
  });
});

describe("source-relative structural cuts", () => {
  it("does not re-phase stations when a distant road junction drops out of a neighbour's halo", () => {
    const map: VectorMap = {
      version: 1,
      mode: "exterior",
      seed: 11,
      features: [
        {
          kind: "line",
          id: "spine",
          role: "road",
          points: [
            { x: -2400, z: 46 },
            { x: 3011, z: 46 },
          ],
        },
        {
          kind: "line",
          id: "north",
          role: "road",
          points: [
            { x: -322, z: -150 },
            { x: -322, z: 292 },
          ],
        },
      ],
    };
    const a = survey(map, { x: 0, z: 0 }),
      b = survey(map, { x: 1, z: 0 });
    const shared = a.pieces.filter((p) => p.source === "spine" && p.at.x >= 40 && p.at.x <= 200);
    expect(shared.length).toBeGreaterThan(0);
    for (const piece of shared) expect(b.pieces.find((p) => p.id === piece.id)).toEqual(piece);
  });
  it("clips deck stock to both real banks, even at a wet coarse station", () => {
    for (const x of [-14, -3, 0, 5, 19]) {
      const map: VectorMap = {
        version: 1,
        mode: "exterior",
        seed: 42,
        features: [
          {
            kind: "line",
            id: "street",
            role: "road",
            points: [
              { x: -108, z: 0 },
              { x: 108, z: 0 },
            ],
          },
          {
            kind: "line",
            id: "stream",
            role: "river",
            width: 16,
            points: [
              { x, z: -205 },
              { x, z: 146 },
            ],
          },
        ],
      };
      const all = new Map(
        [...survey(map, { x: -1, z: 0 }).pieces, ...survey(map, { x: 0, z: 0 }).pieces].map((p) => [
          p.id,
          p,
        ]),
      );
      const list = [...all.values()].sort((a, b) => a.at.x - b.at.x);
      const left = (p: (typeof list)[number]) => p.at.x + (p.route.nodes[0]?.z ?? NaN);
      const right = (p: (typeof list)[number]) => p.at.x + (p.route.nodes[1]?.z ?? NaN);
      expect(list[0]?.classId).toBe("road");
      expect(list.at(-1)?.classId).toBe("road");
      let span = 0;
      for (const [i, p] of list.entries()) {
        if (p.classId === "bridge") span += right(p) - left(p);
        const q = list[i - 1];
        if (q) expect(left(p)).toBeCloseTo(right(q), 7);
      }
      expect(span).toBeGreaterThanOrEqual(43);
      expect(span).toBeLessThan(52);
    }
  });
});
