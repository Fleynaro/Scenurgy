import { describe, expect, it } from "vitest";
import {
  buildStructure,
  type Layout,
} from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/layout";
import type { DeckSupport } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/supports";

type Point = readonly [x: number, y: number, z: number];
type Face = readonly [Point, Point, Point];
type Built = ReturnType<typeof buildStructure>;

const eps = 2e-6; // Float32 noise, well below a millimetre at these metre coordinates.
const top = 1.2;
const depth = 0.24;
const ids = {
  lower: "structure.deck.reuse.lower",
  foundation: "structure.deck.reuse.foundation",
  landing: "structure.deck.reuse.landing",
  side: "structure.deck.reuse.side",
  east: "structure.deck.reuse.east",
  ramp: "structure.ramp.reuse.cross",
};

/**
 * Independently authored T junction, not a second map or a rotated source
 * survey. Travel is +X up the ramp, then +X or +Z on elevated stock.
 * @returns Test-only metres, wall frames and three finished gate mouths.
 */
function inspectionBay(): Layout {
  const post = (id: string, x: number, z: number, yaw: number): DeckSupport => ({
    id: "structure.support.reuse." + id,
    at: [x, 0, z],
    yaw,
    footBase: 0.66,
    footTop: 0.4,
    footRise: 0.14,
    deckUnderside: top - depth,
    capThickness: 0.08,
    postWidth: 0.09,
    postDepth: 0.22,
    postSeparation: 0.25,
    ties: [{ y: 0.46, height: 0.08, depth: 0.12 }],
  });
  return {
    floors: [
      { id: ids.lower, p: [-12, -8, -2, 2, -2, 2], y: 0, paint: "plate", depth },
      { id: ids.foundation, p: [0, 8, -2, 7, -2, 7], y: 0, paint: "plate", depth },
      { id: ids.landing, p: [0, 4, -2, 2, -2, 2], y: top, paint: "grate", depth },
      { id: ids.side, p: [0, 4, 2, 7, 2, 7], y: top, paint: "apron", depth },
      { id: ids.east, p: [4, 8, -2, 2, -2, 2], y: top, paint: "grate", depth },
    ],
    walls: [
      {
        id: "structure.wall.reuse.side-west",
        p: [2, 7, top, 4, top, 4],
        plane: { axis: 0, at: 0, sign: 1 },
        paint: "bulkhead",
        depth,
      },
      {
        id: "structure.wall.reuse.side-east",
        p: [2, 7, top, 4, top, 4],
        plane: { axis: 0, at: 4, sign: -1 },
        paint: "bulkhead",
        depth,
      },
    ],
    ramps: [
      { id: ids.ramp, at: [-8, 0, 0], heading: Math.PI / 2, width: 4, run: 8, rise: top, depth },
    ],
    cowls: [],
    posts: [post("landing", 2, 0, 0), post("side", 2, 4.5, Math.PI / 2), post("east", 6, 0, 0)],
    gates: [
      {
        id: "structure.gate.reuse.low",
        at: [-11.75, 0, 0],
        axis: 0,
        width: 3.6,
        height: 2.5,
        depth: 0.28,
      },
      {
        id: "structure.gate.reuse.east",
        at: [7.75, top, 0],
        axis: 0,
        width: 3.2,
        height: 2.4,
        depth: 0.26,
      },
      {
        id: "structure.gate.reuse.side",
        at: [2, top, 6.75],
        axis: 2,
        width: 3.3,
        height: 2.6,
        depth: 0.3,
      },
    ],
  };
}

/**
 * Recover exact indexed faces for every emitted semantic part. Spans are
 * owned by the renderer's material batches, not simulated from the input.
 * @param built Built render meshes and actual contact soup.
 * @returns Map of immutable part IDs to their drawn, oriented triangles.
 */
function indexedFaces(built: Built): Map<string, Face[]> {
  const byPart = new Map<string, Face[]>();
  for (const mesh of built.meshes) {
    const point = (index: number): Point => {
      const o = 3 * mesh.indices[index]!;
      return [mesh.positions[o]!, mesh.positions[o + 1]!, mesh.positions[o + 2]!];
    };
    for (const range of mesh.surfaces ?? []) {
      const fs = byPart.get(range.part) ?? [];
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3)
        fs.push([point(i), point(i + 1), point(i + 2)]);
      byPart.set(range.part, fs);
    }
  }
  return byPart;
}

/**
 * Intersect a vertical line with one triangle using barycentrics in XZ.
 * Degenerate projections are vertical faces, not proof of floor support.
 * @param face Oriented rendered triangle.
 * @param x X coordinate in metres.
 * @param z Z coordinate in metres.
 * @param sign Optional required normal direction (Y-up or Y-down).
 * @returns Interpolated height on the actual triangle, or undefined.
 */
function heightAt([a, b, c]: Face, x: number, z: number, sign?: 1 | -1) {
  const bx = b[0] - a[0],
    bz = b[2] - a[2],
    cx = c[0] - a[0],
    cz = c[2] - a[2];
  const det = bz * cx - bx * cz; // World normal Y is the negative of a plain XZ determinant.
  if (Math.abs(det) < eps || (sign !== undefined && det * sign <= 0)) return undefined;
  const dx = x - a[0],
    dz = z - a[2];
  const u = (dz * cx - dx * cz) / det;
  const v = (bz * dx - bx * dz) / det;
  if (u < -eps || v < -eps || u + v > 1 + eps) return undefined;
  return a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]);
}

/**
 * Probe physical (not render-only trim) directional support with semantic
 * ownership. Exact edge points require both sibling modules to support them.
 * @param built Built layout at any representation.
 * @returns Shared triangle and contact probes for this one build.
 */
function probe(built: Built) {
  const byPart = indexedFaces(built);
  const c = built.contact;
  const key = (face: Face) => face.flat().join(",");
  const solid = new Set<string>();
  for (let i = 0; i < c.length; i += 9) solid.add(c.subarray(i, i + 9).join(","));
  return {
    byPart,
    /** Whether named solid stock supports the signed height of this sample. */
    seats(part: string, [x, y, z]: Point, sign: 1 | -1 = 1) {
      return (byPart.get(part) ?? []).some(
        (f) => solid.has(key(f)) && Math.abs((heightAt(f, x, z, sign) ?? Infinity) - y) < eps,
      );
    },
    /** No collision facet crosses this sample's open clearance column. */
    clear([x, y, z]: Point, headroom = 2.3) {
      for (const fs of byPart.values())
        for (const f of fs) {
          if (!solid.has(key(f))) continue;
          const h = heightAt(f, x, z);
          if (h !== undefined && h > y + eps && h < y + headroom - eps) return false;
        }
      return true;
    },
  };
}

/**
 * A bearing seat requires signed contact on both faces at the same sample.
 * @param check Geometry probe at the selected tier.
 * @param post Installed support with deterministic test-only orientation.
 * @param floor Expected owner of the suspended plate above the cap.
 * @returns Whether foot and cap are backed across their usable footprint.
 */
function supported(check: ReturnType<typeof probe>, post: DeckSupport, floor: string) {
  const [x, , z] = post.at;
  return [-1, 0, 1].every((u) =>
    [-1, 0, 1].every((v) => {
      const foot: Point = [x + u * 0.31, 0, z + v * 0.31];
      const head: Point = [x + u * 0.19, top - depth, z + v * 0.19];
      return (
        check.seats(post.id + ".foot", foot, -1) &&
        check.seats(ids.foundation, foot) &&
        check.seats(post.id + ".bearing", head) &&
        check.seats(floor, head, -1)
      );
    }),
  );
}

describe("private MB2 stock in an independent alternate inspection bay", () => {
  it.each([0, 1, 2] as const)(
    "joins deck, rotated ramp and supported T landing at detail %i",
    (tier) => {
      const scene = inspectionBay(),
        built = buildStructure(scene, tier),
        check = probe(built);
      const seams: readonly [name: string, peer: string, land: (t: number) => Point][] = [
        [ids.lower, ids.ramp, (z) => [-8, 0, z]],
        [ids.ramp, ids.landing, (z) => [0, top, z]],
        [ids.landing, ids.east, (z) => [4, top, z]],
        [ids.landing, ids.side, (x) => [x + 2, top, 2]],
      ];
      for (const [part, peer, land] of seams)
        for (const t of [-2, -1, 0, 1, 2]) {
          const p = land(t);
          expect(check.seats(part, p), part + " seam " + p).toBe(true);
          expect(check.seats(peer, p), peer + " seam " + p).toBe(true);
        }
      for (const x of [-7.95, -6, -4, -2, -0.05])
        for (const z of [-1.6, 0, 1.6]) {
          const p: Point = [x, top * ((x + 8) / 8), z];
          expect(check.seats(ids.ramp, p)).toBe(true);
          expect(check.clear(p)).toBe(true);
        }
      for (const [i, id] of [ids.landing, ids.side, ids.east].entries())
        expect(supported(check, scene.posts![i]!, id), id + " bearing").toBe(true);

      // Check both native mouths and the real jamb/lintel mesh. The occupied
      // floor extends past both mouths, not just to the frame's centre plane.
      expect(built.ports).toHaveLength(6);
      for (const [i, gate] of scene.gates.entries()) {
        const floor = [ids.lower, ids.east, ids.side][i]!;
        for (const end of [-1, 1] as const) {
          const port = built.ports.find((item) => item.id === gate.id + (end < 0 ? ".in" : ".out"));
          expect(port?.part).toBe(gate.id + ".left");
          const p = port!.pose.position;
          expect(p[gate.axis] - gate.at[gate.axis]).toBeCloseTo((end * gate.depth) / 2, 6);
          expect(p[1]).toBe(gate.at[1]);
          for (const u of [-0.4, 0, 0.4]) {
            const s: Point =
              gate.axis === 0
                ? [p[0], p[1], p[2] + u * gate.width]
                : [p[0] + u * gate.width, p[1], p[2]];
            expect(check.seats(floor, s)).toBe(true);
            expect(check.clear(s)).toBe(true);
          }
        }
        expect(check.byPart.get(gate.id + ".left")).toHaveLength(12);
        expect(check.byPart.get(gate.id + ".right")).toHaveLength(12);
        expect(check.byPart.get(gate.id + ".header")).toHaveLength(12);
      }
      // The branch walls rise directly from the deck boundary and extrude
      // outwards; neither normal orientation may steal the clear width.
      for (const [part, lo, hi] of [
        ["structure.wall.reuse.side-west", -depth, 0],
        ["structure.wall.reuse.side-east", 4, 4 + depth],
      ] as const) {
        const wall = check.byPart.get(part)?.flat() ?? [];
        expect(wall).toHaveLength(36);
        expect(Math.min(...wall.map((p) => p[0]))).toBeCloseTo(lo, 6);
        expect(Math.max(...wall.map((p) => p[0]))).toBeCloseTo(hi, 6);
        expect(Math.min(...wall.map((p) => p[1]))).toBeCloseTo(top, 6);
        expect(Math.min(...wall.map((p) => p[2]))).toBe(2);
        expect(Math.max(...wall.map((p) => p[2]))).toBe(7);
      }
      expect(built.contact).toEqual(buildStructure(scene, 2).contact);
    },
  );

  it("detects otherwise plausible stock with gaps, misplaced yaw or an unseated landing", () => {
    const scene = inspectionBay(),
      r = scene.ramps[0]!;
    const wrongBinder = (ramp: typeof r) => probe(buildStructure({ ...scene, ramps: [ramp] }, 2));
    expect(wrongBinder({ ...r, at: [-7.85, 0, 0] }).seats(ids.ramp, [-8, 0, 0])).toBe(false);
    expect(wrongBinder({ ...r, rise: 1.12 }).seats(ids.ramp, [0, top, 0])).toBe(false);
    expect(wrongBinder({ ...r, heading: 0 }).seats(ids.ramp, [0, top, 0])).toBe(false);
    const post = scene.posts![0]!;
    const floated = { ...post, deckUnderside: post.deckUnderside - 0.08 };
    const otherwiseSeated = probe(buildStructure({ ...scene, posts: [floated] }, 2));
    expect(otherwiseSeated.seats(ids.landing, [2, top, 0])).toBe(true);
    expect(supported(otherwiseSeated, floated, ids.landing)).toBe(false);
    const blocked = {
      id: "structure.deck.reuse.blocked",
      p: [0, 4, 6.4, 7, 6.4, 7] as const,
      y: top + 1.9,
      paint: "plate" as const,
      depth,
    };
    expect(
      probe(buildStructure({ ...scene, floors: [...scene.floors, blocked] }, 2)).clear([
        2,
        top,
        6.6,
      ]),
    ).toBe(false);
  });
});
