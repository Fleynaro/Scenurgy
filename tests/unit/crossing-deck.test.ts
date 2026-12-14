import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import {
  buildCrossingDeck,
  verifyCrossingDeck,
  type CrossingDeck,
  type CrossingDeckRequest,
  type CrossingDeckOptions,
} from "@scenurgy/settlement-pack";
import { describe, expect, it } from "vitest";

const frame = parseDurableId("tests:crossing-deck", "");
const origin: CrossingDeckRequest = { frame, westMm: 0, floorMm: 0, centerZmm: 0 };
const proof = {
  kind: "Verified",
  lengthMm: 28000,
  clearWidthMm: 3000,
  thicknessMm: 250,
  railHeightMm: 1125,
  bearingLengthMm: 2000,
  suspendedDepthMm: 750,
};
type Layer = "geometry" | "collision";
type Soup = Pick<CrossingDeck["collision"], "positions" | "indices">;

/** @param mesh - Raw triangle soup; the oracle deliberately knows no recipe or part labels.
 * @param axis - 0 ray along X, 1 along Y, 2 along Z. @param at - Other two coordinates in frame
 * metres. @returns Sorted, unique coordinates of all ray/triangle crossings on the entire line.
 * Barycentric edge inclusion counts diagonals once and observes either orientation. For these
 * axis-aligned boxes only faces transverse to the line can give a nonzero determinant. */
function intersections(mesh: Soup, axis: 0 | 1 | 2, at: Vec3): number[] {
  const u = (axis + 1) % 3,
    v = (axis + 2) % 3,
    found = new Set<number>();
  for (let k = 0; k < mesh.indices.length; k += 3) {
    const point = (j: number, d: number) =>
      Number(mesh.positions[3 * Number(mesh.indices[k + j]) + d]);
    const aU = point(0, u),
      aV = point(0, v),
      bU = point(1, u) - aU,
      bV = point(1, v) - aV,
      cU = point(2, u) - aU,
      cV = point(2, v) - aV,
      pU = Number(at[u]) - aU,
      pV = Number(at[v]) - aV,
      det = bU * cV - bV * cU;
    if (!det) continue; // Parallel or edge-on triangles cannot establish a transverse hit.
    const s = (pU * cV - pV * cU) / det,
      t = (bU * pV - bV * pU) / det;
    if (s >= 0 && t >= 0 && s + t <= 1)
      found.add(
        point(0, axis) +
          s * (point(1, axis) - point(0, axis)) +
          t * (point(2, axis) - point(0, axis)),
      );
  }
  return [...found].sort((a, b) => a - b);
}
/** @param product - One private mutable build representing an untrusted returned candidate.
 * @param layer - Corrupt one independent stream only. @param id - Exact installed part key.
 * @returns Indices of all actual data vertices owned by that indexed piece, not an AABB. */
function verticesOf(product: CrossingDeck, layer: Layer, id: string): ReadonlySet<number> {
  const ranges = layer === "geometry" ? product.parts : product.collision.solids;
  const range = ranges.find((part) => part.id === id);
  if (!range) throw new Error("Missing fixture part " + id);
  return new Set(
    product[layer].indices.subarray(range.firstIndex, range.firstIndex + range.indexCount),
  );
}

describe("straight two-bank crossing deck", () => {
  it.each([
    origin,
    { frame, westMm: 2000, floorMm: 8125, centerZmm: 32000 },
    { frame, westMm: -32875, floorMm: -2375, centerZmm: 11125 },
  ])("measures both full-width openings and the unbroken walking surface at $westMm mm", (pose) => {
    const bridge = buildCrossingDeck(pose);
    expect(verifyCrossingDeck(pose, bridge)).toEqual(proof);
    const p = (x: number, y: number, z: number): Vec3 => [
      pose.westMm / 1000 + x,
      pose.floorMm / 1000 + y,
      pose.centerZmm / 1000 + z,
    ];
    for (const mesh of [bridge.geometry, bridge.collision]) {
      // Cast horizontally through BOTH openings at the edges as well as down the centre. A
      // hidden lip, rail across either end or a hull spanning the supports would return a hit.
      for (const z of [-1.499, 0, 1.499])
        for (const y of [0.001, 0.4, 1.0625, 1.8])
          expect(intersections(mesh, 0, p(0, y, z))).toEqual([]);
      for (const x of [0.001, 1.875, 8.875, 14, 26.125, 27.999])
        for (const z of [-1.499, 0, 1.499]) {
          // The topmost surface is the actual deck; the lower face is 250 mm below on every strip.
          const ys = intersections(mesh, 1, p(x, 0, z));
          expect(ys.at(-1)).toBe(p(0, 0, 0)[1]);
          expect(ys).toContain(p(0, -0.25, 0)[1]);
        }
      // Cross the actual WORLD rail planes, rather than subtracting a pair of claimed half-widths.
      for (const x of [0.001, 3.5, 14, 27.999]) {
        expect(intersections(mesh, 2, p(x, 1.0625, 0))).toEqual(
          [-1.75, -1.5, 1.5, 1.75].map((z) => p(0, 0, z)[2]),
        );
      }
      // Beneath a stringer lies water/air, not an invisible full-span hull. Dry foundations are
      // continuous for 2 m at each end, and their visible riverward faces agree with collision.
      for (const z of [-1.749, 0.125, 1.749])
        expect(intersections(mesh, 0, p(0, -0.875, z))).toEqual(
          [0, 2, 26, 28].map((x) => p(x, 0, 0)[0]),
        );
      expect(intersections(mesh, 1, p(13, 0, 1.51))[0]).toBe(p(0, -0.75, 0)[1]);
      expect(intersections(mesh, 1, p(13, 0, 0))).toEqual([-0.25, 0].map((y) => p(0, y, 0)[1]));
    }
  });

  it.each([
    ["geometry", "RenderDeck"],
    ["collision", "ContactDeck"],
  ] as const)(
    "rejects an actual transverse wall in the %s even though all part counts and width metadata survived",
    (layer, reason) => {
      const bridge = buildCrossingDeck(origin),
        other = layer === "geometry" ? "collision" : "geometry";
      // Stretch one 250 mm-wide entry pier across the entire west portal without changing the
      // material, part ranges, triangle count, normals or the unaffected layer.
      for (const ix of verticesOf(bridge, layer, "north-west-pier"))
        if (bridge[layer].positions[3 * ix + 2] === 1.5) bridge[layer].positions[3 * ix + 2] = -1.5;
      expect(intersections(bridge[layer], 0, [0, 0.5, 0])).toEqual([0, 0.375]);
      expect(intersections(bridge[other], 0, [0, 0.5, 0])).toEqual([]);
      expect(verifyCrossingDeck(origin, bridge)).toEqual({ kind: "Rejected", reason });
      expect(verifyCrossingDeck(origin, buildCrossingDeck(origin))).toEqual(proof);
    },
  );

  it.each([
    ["geometry", "RenderDeck"],
    ["collision", "ContactDeck"],
  ] as const)(
    "rejects a void under the west deck in %s despite a plausible footing AABB",
    (layer, reason) => {
      const bridge = buildCrossingDeck(origin);
      // Sink a footing by 125 mm as a whole. It remains a perfectly sound closed box with the same
      // horizontal footprint; a bounding-box-only or centreline proof would miss the top air gap.
      for (const i of verticesOf(bridge, layer, "west-abutment")) {
        const h = Number(bridge[layer].positions[3 * i + 1]);
        bridge[layer].positions[3 * i + 1] = h - 0.125;
      }
      expect(intersections(bridge[layer], 1, [1, 0, 0.25])).toEqual([-1.375, -0.375, -0.25, 0]);
      expect(verifyCrossingDeck(origin, bridge)).toEqual({ kind: "Rejected", reason });
    },
  );

  it("rejects torn faces and unsupported material/identity claims before they can witness a bridge", () => {
    const bridge = buildCrossingDeck(origin);
    expect(verifyCrossingDeck(origin, null)).toEqual({ kind: "Rejected", reason: "Provenance" });
    expect(
      verifyCrossingDeck(origin, { ...bridge, version: "settlement:replacement/v2" }).kind,
    ).toBe("Rejected");
    expect(
      verifyCrossingDeck({ ...origin, frame: parseDurableId("tests:elsewhere", "") }, bridge).kind,
    ).toBe("Rejected");
    expect(verifyCrossingDeck({ ...origin, westMm: 125 }, bridge)).toEqual({
      kind: "Rejected",
      reason: "RenderDeck",
    });
    const surfaces = bridge.geometry.surfaces.map((v, i) =>
      i === 0 ? { ...v, slot: "stone" } : v,
    );
    expect(
      verifyCrossingDeck(origin, { ...bridge, geometry: { ...bridge.geometry, surfaces } }),
    ).toEqual({ kind: "Rejected", reason: "RenderDeck" });
    const collision = {
      ...bridge.collision,
      indices: Uint16Array.from([...bridge.collision.indices, 0, 1, 2]),
    };
    expect(verifyCrossingDeck(origin, { ...bridge, collision })).toEqual({
      kind: "Rejected",
      reason: "ContactDeck",
    });
    bridge.collision.indices[1] = Number(bridge.collision.indices[0]);
    expect(verifyCrossingDeck(origin, bridge)).toEqual({ kind: "Rejected", reason: "ContactDeck" });
  });

  it("accepts an equivalent alternate diagonal in a real face, not just the original index bytes", () => {
    const bridge = buildCrossingDeck(origin);
    for (const layer of ["geometry", "collision"] as const) {
      // The first two triangles form a convex end quad [a,b,c] [a,c,d]. Change only its
      // triangulation; the oriented boundary remains a,b,c,d and no aperture has been covered.
      const ix = bridge[layer].indices;
      const [a, b, c, d] = [Number(ix[0]), Number(ix[1]), Number(ix[2]), Number(ix[5])];
      ix.set([a, b, d, b, c, d]);
    }
    expect(verifyCrossingDeck(origin, bridge)).toEqual(proof);
  });

  it("keeps a fixed buffer budget with independent allocations and no precision fallback", () => {
    const bridge = buildCrossingDeck(origin),
      again = buildCrossingDeck(origin);
    expect([
      bridge.parts.length,
      bridge.geometry.indices.length / 3,
      bridge.geometry.positions.length / 3,
      bridge.collision.positions.length / 3,
    ]).toEqual([34, 408, 816, 272]);
    const buffers = (b: CrossingDeck) => [
      b.geometry.positions,
      b.geometry.normals,
      b.geometry.indices,
      b.collision.positions,
      b.collision.indices,
    ];
    expect(buffers(bridge).reduce((n, b) => n + b.byteLength, 0)).toBe(27744);
    expect(new Set([...buffers(bridge), ...buffers(again)].map((b) => b.buffer)).size).toBe(10);
    expect(new Set(bridge.parts.map((part) => part.slot))).toEqual(new Set(["stone", "timber"]));
    for (const value of [-65_536_000, 65_536_000]) {
      const pose = { frame, westMm: value, centerZmm: value, floorMm: -value };
      expect(verifyCrossingDeck(pose, buildCrossingDeck(pose))).toEqual(proof);
    }
    for (const bad of [23, 0.5, NaN, Infinity, 65_536_125])
      expect(() => buildCrossingDeck({ ...origin, floorMm: bad })).toThrow();
  });

  it("ends each diagnostic operation once without feeding identifiers or exporter failures into geometry", () => {
    const operations: string[] = [];
    const metrics: unknown[] = [];
    const options: CrossingDeckOptions = {
      observe(name) {
        return {
          finish(status, reason, attrs) {
            operations.push(`${name}:${status}:${reason ?? "none"}`);
            // The observer deliberately throws; assertions belong outside its isolated callback.
            metrics.push(attrs);
            throw Error("offline at finish");
          },
        };
      },
    };
    const deck = buildCrossingDeck(origin, options);
    expect(verifyCrossingDeck(origin, deck, options)).toEqual(proof);
    expect(verifyCrossingDeck(origin, {}, options).kind).toBe("Rejected");
    expect(() => buildCrossingDeck({ ...origin, floorMm: 12 }, options)).toThrow();
    expect(operations).toEqual([
      "settlement.crossing_deck.build:ok:Built",
      "settlement.crossing_deck.verify:ok:Verified",
      "settlement.crossing_deck.verify:error:Provenance",
      "settlement.crossing_deck.build:error:InvalidDeck",
    ]);
    expect(metrics).toEqual([
      { "scenurgy.crossing_deck.parts": 34, "scenurgy.crossing_deck.triangles": 408 },
      { "scenurgy.crossing_deck.clear_width_mm": 3000, "scenurgy.crossing_deck.length_mm": 28000 },
      {},
      { "scenurgy.crossing_deck.parts": 0, "scenurgy.crossing_deck.triangles": 0 },
    ]);
    const noCollector: CrossingDeckOptions = {
      observe() {
        throw Error("offline at start");
      },
    };
    expect(verifyCrossingDeck(origin, buildCrossingDeck(origin, noCollector), noCollector)).toEqual(
      proof,
    );
  });
});
