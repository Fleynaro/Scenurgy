import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { describe, expect, it, vi } from "vitest";
import { verifyCrossingRoute } from "../../../apps/client/crossing/route";
import type { CrossingRouteInput } from "../../../apps/client/crossing/route";
import type { RouteMesh } from "../../../apps/client/spatial/route-mesh";

const frame = parseDurableId("route-test:physical", "");
type Tri = readonly [Vec3, Vec3, Vec3];
type Quad = readonly [Vec3, Vec3, Vec3, Vec3];
type Owner = "west" | "deck" | "east";
type Stream = "geometry" | "collision";
const pose: Vec3 = [2, 8.125, 32];

/** The independent fixture does not call the production slab/bridge builders. Its two streams
 * triangulate opposite diagonals; this catches a verifier that secretly expects provider indices.
 * @param lo - Min supported corner in metres. @param hi - Max supported corner in metres.
 * @param other - Switch which diagonal owns the two triangles. @returns Unlabelled outward faces. */
function box(lo: Vec3, hi: Vec3, other = false): Tri[] {
  const [x, y, z] = lo,
    [X, Y, Z] = hi;
  const a: Vec3 = [x, y, z],
    b: Vec3 = [x, y, Z],
    c: Vec3 = [X, y, Z],
    d: Vec3 = [X, y, z],
    e: Vec3 = [x, Y, z],
    f: Vec3 = [x, Y, Z],
    g: Vec3 = [X, Y, Z],
    h: Vec3 = [X, Y, z];
  const quads: readonly Quad[] = [
    [e, f, g, h],
    [a, d, c, b],
    [a, b, f, e],
    [d, h, g, c],
    [a, e, h, d],
    [b, c, g, f],
  ];
  return quads.flatMap(([i, j, k, l]): Tri[] =>
    other
      ? [
          [i, j, l],
          [j, k, l],
        ]
      : [
          [i, j, k],
          [i, k, l],
        ],
  );
}

/** @param tris - Only indexed faces count; no invented normals, part lists or semantic IDs.
 * @param offset - Translate local metre vertices to their actual frame origin. @returns A
 * deliberately unshared soup. Typed arrays are independently allocated on every invocation. */
function soup(tris: readonly Tri[], offset: Vec3): RouteMesh {
  const positions = Float32Array.from(
    tris.flatMap((t) => t.flatMap(([x, y, z]) => [x + offset[0], y + offset[1], z + offset[2]])),
  );
  return { positions, indices: Uint16Array.from({ length: positions.length / 3 }, (_, i) => i) };
}

/** @param owner - The three physical owners have unequal domains, no generic infinite floor.
 * @param other - Independently chosen stream diagonal. @returns A model in local route metres. */
function original(owner: Owner, other: boolean): Tri[] {
  if (owner === "west") return box([-1.5, -0.125, -1.5], [0, 0, 1.5], other);
  if (owner === "east") return box([28, -0.125, -1.5], [34, 0, 1.5], other);
  // The first twelve triangles are the timber slab. Each of the next two sets is a distinct
  // stone bearing. A handrail whose face merely touches z=1.5 m is deliberately legal.
  return [
    ...box([0, -0.25, -1.75], [28, 0, 1.75], other),
    ...box([0, -1.25, -1.75], [2, -0.25, 1.75], other),
    ...box([26, -1.25, -1.75], [28, -0.25, 1.75], other),
    ...box([0, 0.75, 1.5], [28, 1, 1.625], other),
  ];
}

/** @param lo - Left bank X in cell-local metres. @param hi - Right bank X in cell-local metres.
 * @param upstream - Surface height at Z=8 m; the downstream is 6 m lower. A tilted surface
 * makes a flattened-footprint-only water-clearance test visibly incorrect. @returns Water mesh. */
function water(lo = 12, hi = 20, upstream = 6): CrossingRouteInput["water"] {
  const a: Vec3 = [lo, upstream, 8],
    b: Vec3 = [lo, upstream - 6, 56],
    c: Vec3 = [hi, upstream - 6, 56],
    d: Vec3 = [hi, upstream, 8];
  const data = soup(
    [
      [a, b, c],
      [a, c, d],
    ],
    [0, 0, 0],
  );
  return {
    frame,
    cell: { x: 0, z: 0 },
    positions: data.positions,
    indices: Uint16Array.from(data.indices),
  };
}

/** @param cell - Place the same measured crossing into a signed 64 m surface cell.
 * @returns A complete fixture. Relative river X/Z must be converted independently from
 * world-space street/bridge coordinates: translating the water's Y as well would be a bug. */
function fixture(cell = 0): CrossingRouteInput {
  const shift = cell * 64,
    origin: Vec3 = [pose[0] + shift, pose[1], pose[2] + shift];
  const layer = (owner: Owner) => ({
    frame,
    geometry: soup(original(owner, false), origin),
    collision: soup(original(owner, true), origin),
  });
  return {
    anchor: {
      frame,
      westMm: origin[0] * 1000,
      floorMm: origin[1] * 1000,
      centerZmm: origin[2] * 1000,
    },
    west: layer("west"),
    deck: layer("deck"),
    east: layer("east"),
    water: { ...water(), cell: { x: cell, z: cell } },
    wet: {
      minXmm: (12 + shift) * 1000,
      maxXmm: (20 + shift) * 1000,
      minZmm: (8 + shift) * 1000,
      maxZmm: (56 + shift) * 1000,
    },
  };
}

/** @param owner - Feature to corrupt. @param stream - Leave the other stream untouched.
 * @param tris - Counterfactual physical geometry. @returns An independent malformed fixture. */
function change(owner: Owner, stream: Stream, tris: readonly Tri[]): CrossingRouteInput {
  const f = fixture();
  return { ...f, [owner]: { ...f[owner], [stream]: soup(tris, pose) } };
}

describe("exact bank-to-bank route on two physical approaches, one deck and an independently surveyed reach", () => {
  it.each([0, -1, 2])(
    "proves the complete 35.5 m, 3 m wide route in signed water cell %i",
    (cell) => {
      // Measuring both seams in the submitted frame is more specific than reporting merely a
      // nominal 28 m bridge length or succeeding on a handful of centreline collision rays.
      expect(verifyCrossingRoute(fixture(cell))).toEqual({
        kind: "Verified",
        spanM: 28,
        routeLengthM: 35.5,
        supportWidthM: 3,
        clearWidthM: 3,
        headroomM: 1.8,
        wetWidthM: 8,
        westJoinMm: 2_000 + cell * 64_000,
        eastJoinMm: 30_000 + cell * 64_000,
      });
    },
  );

  it("refuses even one hidden shoulder triangle absent from either stream", () => {
    for (const stream of ["geometry", "collision"] as const) {
      const faces = original("deck", false).slice(1);
      // Duplicate the surviving half: total projected area alone would now match the deck.
      const remaining = faces[0];
      if (!remaining) throw Error("Missing control face");
      expect(verifyCrossingRoute(change("deck", stream, [...faces, remaining]))).toMatchObject({
        kind: "Rejected",
        reason: "MissingSupport",
        owner: "deck",
        stream,
      });
    }
  });

  it("requires both closed width-wide butt ends on the same physical grade and with the correct owner", () => {
    for (const [owner, start, end] of [
      ["west", -1.5, -0.0625],
      ["east", 28.0625, 34],
    ] as const) {
      // Only 62.5 mm of transverse seam is missing; ideal joints and interior ray hits survive.
      const shortened = box([start, -0.125, -1.5], [end, 0, 1.5]);
      expect(verifyCrossingRoute(change(owner, "collision", shortened))).toMatchObject({
        owner,
        reason: "MissingSupport",
      });
    }
    // Don't let a perfectly supported, coplanar overlap hide which owner actually ends at x=2 m.
    expect(
      verifyCrossingRoute(change("west", "geometry", box([-1.5, -0.125, -1.5], [0.125, 0, 1.5]))),
    ).toMatchObject({ reason: "WrongOwnerExtent" });
    // A parallel floor 125 mm above the actual joint never substitutes for level continuity.
    expect(
      verifyCrossingRoute(change("east", "geometry", box([28, 0, -1.5], [34, 0.125, 1.5]))),
    ).toMatchObject({ reason: "MissingSupport" });
  });

  it("detects a bridge shoulder barrier and even a zero-thickness cap at the exact west seam", () => {
    for (const x of [0, 14]) {
      const face: Tri = [
        [x, 0.125, 1],
        [x, 1.5, 1],
        [x, 1.5, 1.375],
      ];
      expect(
        verifyCrossingRoute(change("deck", "collision", [...original("deck", true), face])),
      ).toMatchObject({ reason: "Obstruction", owner: "deck", stream: "collision" });
    }
  });

  it("requires real dry footing faces in both streams and rejects a third submerged solid even with both legal footings", () => {
    // Remove a downward triangle of the far abutment only: the top route remains untouched.
    const damaged = original("deck", false).filter((_, i) => i !== 26);
    expect(verifyCrossingRoute(change("deck", "geometry", damaged))).toMatchObject({
      reason: "MissingStructure",
      owner: "deck",
    });
    const illegalPier = box([12, -3, -0.125], [13, -0.25, 0.125]);
    expect(
      verifyCrossingRoute(change("deck", "collision", [...original("deck", true), ...illegalPier])),
    ).toMatchObject({ reason: "WetBearing" });
  });

  it("checks the actual water geometry, not a disjoint rectangle label or a distant patch of water", () => {
    const f = fixture();
    // The reported river touches the western abutment at X=4 exactly: the entirety of either
    // closed footprint is protected, not just a pier centroid or a sampled shoreline point.
    expect(
      verifyCrossingRoute({ ...f, wet: { ...f.wet, minXmm: 4_000 }, water: water(4, 20) }),
    ).toMatchObject({ reason: "WetBearing", stream: "water" });
    expect(verifyCrossingRoute({ ...f, wet: { ...f.wet, maxXmm: 21_000 } })).toMatchObject({
      reason: "WetFootprint",
    });
    // Every footprint extremum remains, but the duplicate triangle cannot cover the other half.
    expect(
      verifyCrossingRoute({
        ...f,
        water: { ...f.water, indices: Uint16Array.of(0, 1, 2, 0, 1, 2) },
      }),
    ).toMatchObject({ reason: "WetFootprint" });
    expect(verifyCrossingRoute({ ...f, wet: { ...f.wet, maxZmm: 33_000 } })).toMatchObject({
      reason: "WetFootprint",
    });
    // Water cannot be higher than the permitted lowest wet-zone stringer, even with perfect XZ coverage.
    expect(verifyCrossingRoute({ ...f, water: water(12, 20, 12) })).toMatchObject({
      reason: "WaterClearance",
    });
    expect(
      verifyCrossingRoute({
        ...f,
        water: { ...f.water, frame: parseDurableId("test:elsewhere", "") },
      }),
    ).toMatchObject({ reason: "InvalidFrame", stream: "water" });
  });

  it("refuses frame/mesh alias errors, caps excessive work and never lets telemetry override the verdict", () => {
    const f = fixture();
    expect(
      verifyCrossingRoute({
        ...f,
        west: { ...f.west, frame: parseDurableId("test:elsewhere", "") },
      }),
    ).toMatchObject({ reason: "InvalidFrame", owner: "west" });
    expect(
      verifyCrossingRoute({
        ...f,
        east: {
          ...f.east,
          collision: { ...f.east.collision, indices: Uint16Array.of(6000, 1, 2) },
        },
      }),
    ).toMatchObject({ reason: "InvalidMesh", stream: "collision" });
    const top = original("deck", true)[0];
    if (!top) throw Error("Missing budget control");
    expect(
      verifyCrossingRoute(
        change("deck", "geometry", [...original("deck", true), ...Array<Tri>(50).fill(top)]),
      ),
    ).toMatchObject({ reason: "BudgetExceeded" });
    const finish = vi.fn(() => {
      throw Error("exporter offline");
    });
    expect(verifyCrossingRoute(f, undefined, () => ({ finish })).kind).toBe("Verified");
    expect(finish).toHaveBeenCalledWith("ok", "Verified");
    const c = new AbortController();
    const cancelled = vi.fn();
    expect(() =>
      verifyCrossingRoute(f, c.signal, () => {
        c.abort(new Error("stop"));
        return { finish: cancelled };
      }),
    ).toThrow("stop");
    expect(cancelled).toHaveBeenCalledWith("cancelled", undefined);
  });
});
