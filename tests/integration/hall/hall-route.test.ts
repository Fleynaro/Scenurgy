import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { describe, expect, it } from "vitest";
import { hallRouteProfile, verifyHallRoute } from "../../../apps/client/hall/route";
import type { HallRouteInput, HallRouteLayer } from "../../../apps/client/hall/route";
import type { RouteMesh } from "../../../apps/client/spatial/route-mesh";

const frame = parseDurableId("hall-test:surface", "");
type Face = readonly [Vec3, Vec3, Vec3];
type Region = "shell" | "stair" | "exterior";
type Stream = "geometry" | "collision";

/** Make independently indexed geometry with no semantic labels, collision ranges, or provider
 * recipes to consult. The route may only infer support from actual upward-wound triangles. */
function soup(faces: readonly Face[], origin: Vec3 = [0, 0, 0]): RouteMesh {
  const data = faces.flatMap((t) =>
    t.flatMap((v) => [v[0] + origin[0], v[1] + origin[1], v[2] + origin[2]]),
  );
  return {
    positions: new Float32Array(data),
    indices: Uint16Array.from({ length: data.length / 3 }, (_, i) => i),
  };
}

/** The test's alternate diagonal cuts across the same landings; certified coverage must not
 * depend on a builder's choice of indices. Reversed winding is not an upward support. */
function top(x0: number, x1: number, z0: number, z1: number, y: number): Face[] {
  const a = [x0, y, z0] as const,
    b = [x0, y, z1] as const,
    c = [x1, y, z1] as const,
    d = [x1, y, z0] as const;
  return [
    [a, b, d],
    [b, c, d],
  ];
}
function west(x: number, y0: number, y1: number, z0: number, z1: number): Face[] {
  const a = [x, y0, z0] as const,
    b = [x, y0, z1] as const,
    c = [x, y1, z1] as const,
    d = [x, y1, z0] as const;
  return [
    [a, b, d],
    [b, c, d],
  ];
}
const ground = top(0, 16, -7, 7, 0);
const upper = top(8.9375, 16, -7, 7, 3);
const outdoor = top(-2, 0, -1.5, 1.5, 0);

/** Distinct from the staircase builder: enumerate exposed faces only. The joined checker proves
 * the relevant path, not that such a deliberately incomplete test model is a valid house. */
function flight(): Face[] {
  const faces: Face[] = [];
  for (let i = 0; i < 16; i++) {
    const x = 3 + i * 0.3125,
      y = i * 0.1875;
    faces.push(
      ...west(x, y, y + 0.1875, -4.25, -2.75),
      ...top(x, i === 15 ? 8.9375 : x + 0.3125, -4.25, -2.75, y + 0.1875),
    );
  }
  return faces;
}

function chamber(origin: Vec3 = [0, 0, 0]): HallRouteInput {
  const layer = (faces: Face[]): HallRouteLayer => ({
    frame,
    geometry: soup(faces, origin),
    collision: soup(faces, origin),
  });
  return {
    anchor: {
      frame,
      westMm: origin[0] * 1000,
      floorMm: origin[1] * 1000,
      centerZmm: origin[2] * 1000,
    },
    exterior: layer(outdoor),
    shell: layer([...ground, ...upper]),
    stair: layer(flight()),
  };
}
const swap = (
  base: HallRouteInput,
  role: Region,
  stream: Stream,
  b: RouteMesh,
): HallRouteInput => ({ ...base, [role]: { ...base[role], [stream]: b } });

describe("exact route readback across the hall shell, individual steps and exterior", () => {
  it("proves a complete translated route; measured yield is independent of triangle order", () => {
    const data = chamber([64, 4, -16]);
    expect(verifyHallRoute(data)).toEqual({
      kind: "Verified",
      rises: 16,
      riseM: 0.1875,
      goingM: 0.3125,
      levelRiseM: 3,
      clearWidthM: 0.7,
      headroomM: 1.8,
      routeLengthM: 18,
    });
    expect(
      verifyHallRoute(swap(chamber(), "stair", "geometry", soup(flight().reverse()))).kind,
    ).toBe("Verified");
  });

  it.each(["geometry", "collision"] as const)(
    "rejects a closed door and off-centre ceiling intrusions in %s alone",
    (stream) => {
      const world = chamber();
      const wall = west(0, 0, 2.25, -1, 1);
      expect(
        verifyHallRoute(swap(world, "shell", stream, soup([...ground, ...upper, ...wall]))),
      ).toMatchObject({ kind: "Rejected", reason: "Obstruction", stream });
      // A centerline ray at Z=-3.5 misses the narrow slab at Z=-3.25. Part of the walker's crown
      // (while stepping up) still strikes it, even though all support faces remain unchanged.
      const slab = top(5.875, 6.1875, -3.25, -3, 3);
      expect(
        verifyHallRoute(swap(world, "shell", stream, soup([...ground, ...upper, ...slab]))),
      ).toMatchObject({ kind: "Rejected", reason: "Obstruction", stream });
    },
  );

  it("does not bridge an isolated upper seam or a gap on the outside by extrapolation", () => {
    const world = chamber();
    expect(
      verifyHallRoute(
        swap(world, "shell", "collision", soup([...ground, ...top(9, 16, -7, 7, 3)])),
      ),
    ).toMatchObject({ kind: "Rejected", reason: "MissingSupport", stream: "collision" });
    expect(
      verifyHallRoute(swap(world, "exterior", "geometry", soup(top(-2, -0.0625, -1.5, 1.5, 0)))),
    ).toMatchObject({ kind: "Rejected", reason: "MissingSupport", stream: "geometry" });
    // Real pavement in the wrong owner cannot authorize outside support. Otherwise another
    // overlapping asset could mask a detached or entirely absent lower landing after eviction.
    const other = swap(world, "shell", "geometry", soup([...ground, ...upper, ...outdoor]));
    expect(
      verifyHallRoute(swap(other, "exterior", "geometry", soup(top(-2, -0.0625, -1.5, 1.5, 0)))),
    ).toMatchObject({ kind: "Rejected", reason: "MissingSupport" });
  });

  it("rejects duplicate area concealing a missing tread triangle and a missing riser face", () => {
    const faces = flight();
    // The third and fourth triangles are the first tread's upper rectangle. Copying one over
    // the other leaves aggregate area and bounds unchanged, but the second half is unsupported.
    const duplicate = faces[2];
    if (!duplicate) throw Error("Missing test tread");
    const altered = [...faces];
    altered[3] = duplicate;
    expect(verifyHallRoute(swap(chamber(), "stair", "geometry", soup(altered)))).toMatchObject({
      kind: "Rejected",
      reason: "MissingSupport",
      stream: "geometry",
    });
    const wrongRise = faces.filter((_, i) => i !== 24 && i !== 25);
    expect(verifyHallRoute(swap(chamber(), "stair", "collision", soup(wrongRise)))).toMatchObject({
      kind: "Rejected",
      reason: "MissingRiser",
      stream: "collision",
    });
    const displaced = faces.map(
      (f, i): Face =>
        i === 2 || i === 3
          ? [
              [f[0][0], f[0][1] + 0.0625, f[0][2]],
              [f[1][0], f[1][1] + 0.0625, f[1][2]],
              [f[2][0], f[2][1] + 0.0625, f[2][2]],
            ]
          : f,
    );
    expect(verifyHallRoute(swap(chamber(), "stair", "collision", soup(displaced)))).toMatchObject({
      kind: "Rejected",
      stream: "collision",
    });
  });

  it("accepts the permitted riser itself but not an extra sheet exactly on its seam", () => {
    const faces = flight(),
      world = chamber();
    // At the tread's leading edge the valid riser ends at 0.1875m; a sheet above that plane
    // is an obstruction even if it occupies neither neighbouring open X interval.
    const cap = west(3, 0.1875, 0.25, -3.75, -3.25);
    expect(
      verifyHallRoute(swap(world, "stair", "collision", soup([...faces, ...cap]))),
    ).toMatchObject({ kind: "Rejected", reason: "Obstruction", stream: "collision" });
  });

  it("clips oblique triangles rather than interpreting an overlapping bounding box as a block", () => {
    const world = chamber();
    // At doorway height the triangle is outside the walking strip. Its AABB alone spans
    // through it. On this layout its higher portion never enters the reserved air volume.
    const clear: Face = [
      [0, 1, 1.25],
      [0, 3, 0.25],
      [0, 3, 2],
    ];
    expect(
      verifyHallRoute(swap(world, "shell", "geometry", soup([...ground, ...upper, clear]))).kind,
    ).toBe("Verified");
    const touches: Face = [
      [0, 1, 1.25],
      [0, 1.5, 0.25],
      [0, 1.5, 2],
    ];
    expect(
      verifyHallRoute(swap(world, "shell", "geometry", soup([...ground, ...upper, touches]))),
    ).toMatchObject({ kind: "Rejected", reason: "Obstruction" });
  });

  it("refuses missing frames, malformed buffers, off-grid points, and excessive work", () => {
    const world = chamber(),
      base = soup(outdoor);
    expect(verifyHallRoute(undefined)).toMatchObject({ kind: "Rejected", reason: "InvalidFrame" });
    expect(
      verifyHallRoute({
        ...world,
        shell: { ...world.shell, frame: parseDurableId("hall-test:other", "") },
      }),
    ).toMatchObject({ kind: "Rejected", reason: "InvalidFrame" });
    const positions = base.positions.slice();
    positions[0] = -1.001;
    expect(
      verifyHallRoute(swap(world, "exterior", "geometry", { ...base, positions })),
    ).toMatchObject({ kind: "Rejected", reason: "InvalidMesh" });
    const indices = base.indices.slice();
    indices[0] = 1000;
    expect(
      verifyHallRoute(swap(world, "exterior", "collision", { ...base, indices })),
    ).toMatchObject({ kind: "Rejected", reason: "InvalidMesh" });
    const tooMany = new Uint16Array((hallRouteProfile.mesh.faces + 1) * 3);
    expect(
      verifyHallRoute(swap(world, "exterior", "collision", { ...base, indices: tooMany })),
    ).toMatchObject({ kind: "Rejected", reason: "BudgetExceeded" });
    // Many on-plane duplicates are still bounded even if each individual buffer is small.
    const dense = Array.from({ length: hallRouteProfile.maxCoverFaces }, () => outdoor).flat();
    expect(verifyHallRoute(swap(world, "exterior", "geometry", soup(dense)))).toMatchObject({
      kind: "Rejected",
      reason: "BudgetExceeded",
    });
  });

  it("honours cancellation and isolates exporter start/finish failures", () => {
    const world = chamber(),
      controller = new AbortController();
    controller.abort();
    expect(() => verifyHallRoute(world, controller.signal)).toThrow();
    expect(
      verifyHallRoute(world, undefined, () => {
        throw Error("collector unavailable");
      }).kind,
    ).toBe("Verified");
    expect(
      verifyHallRoute(world, undefined, () => ({
        finish: () => {
          throw Error("collector timeout");
        },
      })).kind,
    ).toBe("Verified");
  });
});
