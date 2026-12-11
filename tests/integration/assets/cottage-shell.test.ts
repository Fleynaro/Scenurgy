import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import {
  buildCottageShell,
  cottageShellProfile,
  verifyCottageShell,
} from "@scenurgy/settlement-pack";
import type {
  CottageShell,
  CottageShellOptions,
  CottageShellRequest,
} from "@scenurgy/settlement-pack";
import { describe, expect, it } from "vitest";

const anchor = {
  frame: parseDurableId("test:cottage", ""),
  westMm: 37_000,
  floorMm: 8000,
  centerZmm: 32_000,
};
const proof = {
  kind: "Verified",
  clearHeightMm: 2250,
  clearWidthMm: 1500,
  interiorReachMm: 1000,
} as const;
type Mesh = Pick<CottageShell["collision"], "positions" | "indices">;

/** @param mesh - Actual SDK or collider triangle soup. @param origin - Ray start in frame metres.
 * @param axis - Frame axis to intersect. @param sign - Positive or negative direction.
 * @returns The first hit distance computed by a two-sided projected barycentric ray.
 * The probe knows nothing about construction-part IDs, facet order, or the provider's verifier. */
function firstHit(mesh: Mesh, origin: Vec3, axis: 0 | 1 | 2, sign: 1 | -1): number {
  const u = axis === 0 ? 1 : axis === 1 ? 2 : 0,
    v = axis === 0 ? 2 : axis === 1 ? 0 : 1;
  let nearest = Infinity;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const point = (j: number, d: number) =>
      Number(mesh.positions[3 * Number(mesh.indices[i + j]) + d]);
    const au = point(0, u),
      av = point(0, v),
      bu = point(1, u) - au,
      bv = point(1, v) - av,
      cu = point(2, u) - au,
      cv = point(2, v) - av,
      det = bu * cv - bv * cu;
    if (!det) continue; // The ray is parallel to that projected edge/face, not a wall contact.
    const p = ((origin[u] - au) * cv - (origin[v] - av) * cu) / det,
      q = (bu * (origin[v] - av) - bv * (origin[u] - au)) / det;
    if (p < 0 || q < 0 || p + q > 1) continue;
    const t =
      sign *
      (point(0, axis) +
        p * (point(1, axis) - point(0, axis)) +
        q * (point(2, axis) - point(0, axis)) -
        origin[axis]);
    if (t >= 0) nearest = Math.min(nearest, t);
  }
  return nearest;
}

/** This independent oracle probes the front opening, both real windows and the pitched, supported room.
 * The angularly small near-jamb cases catch a painted doorway or convex-hull collision that a screenshot misses. */
describe("pinned exterior cottage", () => {
  it("builds a usable west-facing opening, two windows, a sloping roof and a real interior floor in BOTH streams", () => {
    const shell = buildCottageShell(anchor);
    for (const mesh of [shell.geometry, shell.collision]) {
      const x = 37,
        y = 8,
        z = 32;
      for (const dz of [-0.749, -0.17, 0.28, 0.749])
        for (const dy of [0.001, 0.92, 2.249]) {
          // An eye-height ray passes right through the front wall and meets the inner face of the back wall.
          expect(firstHit(mesh, [x - 1, y + dy, z + dz], 0, 1)).toBeCloseTo(1 + 5.75, 7);
        }
      for (const [dz, dy] of [
        [-0.751, 1.8],
        [0.751, 0.03],
        [0.42, 2.251],
      ] as const)
        expect(firstHit(mesh, [x - 1, y + dy, z + dz], 0, 1)).toBeCloseTo(1, 7);
      // A transverse ray meets air through both windows, but a displaced ray meets surrounding plaster.
      expect(firstHit(mesh, [x + 2.79, y + 1.55, z - 5], 2, 1)).toBe(Infinity);
      expect(firstHit(mesh, [x + 1.79, y + 1.55, z - 5], 2, 1)).toBeCloseTo(1, 7);
      expect(firstHit(mesh, [x + 0.73, y + 1.3, z + 0.42], 1, -1)).toBeCloseTo(1.3, 7);
      for (const dz of [-4.125, -1.75, 0.5, 3.125]) {
        // A flat horizontal lid could hide a missing gable in a top-down screenshot. The actual
        // top falls by 0.5m per horizontal metre, including beyond the support wall at the eaves.
        expect(firstHit(mesh, [x + 2.43, y + 7, z + dz], 1, -1)).toBeCloseTo(
          7 - (5.25 - 0.5 * Math.abs(dz)),
          7,
        );
      }
    }
    expect(verifyCottageShell(anchor, shell)).toEqual(proof);
    expect(new Set(shell.geometry.surfaces.map((r) => r.slot))).toEqual(
      new Set(["stone", "plaster", "timber", "slate"]),
    );
    expect(shell.collision.positions.length).toBeLessThan(shell.geometry.positions.length);
  });

  it("measures the requested translated frame, including the signed edge of the Float32-exact domain", () => {
    for (const x of [-65_536_000, -2000, 125, 65_536_000]) {
      const req: CottageShellRequest = { ...anchor, westMm: x, centerZmm: -x, floorMm: x };
      const built = buildCottageShell(req),
        copy = structuredClone(built, { transfer: [built.collision.indices.buffer] });
      expect(built.collision.indices.byteLength).toBe(0); // read-back cannot accidentally use the worker's old array
      expect(verifyCottageShell(req, copy)).toEqual(proof);
      expect(
        verifyCottageShell({ ...req, westMm: x === 65_536_000 ? x - 125 : x + 125 }, copy).kind,
      ).toBe("Rejected");
    }
    for (const x of [Number.NaN, Infinity, 37_001, 65_536_125])
      expect(() => buildCottageShell({ ...anchor, westMm: x })).toThrow();
  });

  it("has reproducible owned buffers and a separate cost ceiling for each stream", () => {
    const a = buildCottageShell(anchor),
      b = buildCottageShell(anchor);
    expect(a.geometry.positions.buffer).not.toBe(b.geometry.positions.buffer);
    expect(a.collision.positions.buffer).not.toBe(a.geometry.positions.buffer);
    expect(a).toEqual(b);
    // These are binary stream counts, not a heap or FPS claim. Verify the real arrays rather than a provider estimate.
    const payload = [
      a.geometry.positions,
      a.geometry.normals,
      a.geometry.indices,
      a.collision.positions,
      a.collision.indices,
    ].reduce((s, v) => s + v.byteLength, 0);
    expect(payload).toBeLessThan(24 * 1024);
    expect(a.geometry.indices.length / 3).toBeLessThan(350);
    expect(Object.isFrozen(cottageShellProfile.solids[0]?.section)).toBe(true);
    expect(verifyCottageShell({ ...anchor, frame: parseDurableId("test:other", "") }, a)).toEqual({
      kind: "Rejected",
      reason: "Provenance",
    });
  });

  it("accepts a different face diagonal but rejects equal-area overlap, missing contact or a reversed winding", () => {
    const shell = buildCottageShell(anchor);
    // The first two triangles cover a rectangular prism cap. A geometric checker should accept
    // the other legitimate triangulation: a byte-for-byte comparison with its own builder is not evidence.
    for (const mesh of [shell.geometry, shell.collision]) mesh.indices.set([0, 1, 3, 1, 2, 3], 0);
    expect(verifyCottageShell(anchor, shell)).toEqual(proof);
    shell.collision.indices.set([0, 1, 2, 0, 1, 3], 0);
    // Both counterfeits have positive area and their *sum* is the cap area; a hole still remains.
    expect(verifyCottageShell(anchor, shell)).toEqual({ kind: "Rejected", reason: "ContactShell" });
    shell.geometry.indices.set([0, 3, 1], 0);
    expect(verifyCottageShell(anchor, shell)).toEqual({ kind: "Rejected", reason: "RenderShell" });
  });

  it("refuses a single moved jamb corner, altered slot ranges, unowned labels or ill-formed buffers", () => {
    const a = buildCottageShell(anchor);
    const jamb = a.collision.solids.find((p) => p.id === "jamb-north");
    if (!jamb) throw Error("Missing independent corruption target");
    const ix = a.collision.indices[jamb.firstIndex];
    if (ix === undefined) throw Error("Fixture has no north jamb");
    a.collision.positions[ix * 3 + 2] = 32.1; // leave every render byte, claimed port and most collider corners intact
    expect(verifyCottageShell(anchor, a)).toEqual({ kind: "Rejected", reason: "ContactShell" });
    const b = buildCottageShell(anchor);
    const bogus: CottageShell = {
      ...b,
      geometry: { ...b.geometry, surfaces: b.geometry.surfaces.slice(1) },
    };
    expect(verifyCottageShell(anchor, bogus)).toEqual({ kind: "Rejected", reason: "RenderShell" });
    const missing = { ...b, collision: { ...b.collision, solids: b.collision.solids.slice(1) } };
    expect(verifyCottageShell(anchor, missing)).toEqual({
      kind: "Rejected",
      reason: "ContactShell",
    });
    b.geometry.normals[0] = NaN;
    expect(verifyCottageShell(anchor, b)).toEqual({ kind: "Rejected", reason: "RenderShell" });
    const c = buildCottageShell(anchor);
    c.geometry.indices[3] = 65535;
    expect(verifyCottageShell(anchor, c)).toEqual({ kind: "Rejected", reason: "RenderShell" });
  });

  it("rejects a geometric seam borrowing another solid's coincident corner and malformed wire prefixes", () => {
    const shell = buildCottageShell(anchor),
      mesh = shell.collision;
    const floor = mesh.solids[0],
      wall = mesh.solids[1];
    if (!floor || !wall) throw Error("Missing adjoining test solids");
    // Floor and wall legitimately touch. Replacing just one wall corner with the floor's
    // coincident index preserves every triangle POSITION but destroys the isolated welded body.
    const aliased = mesh.indices[wall.firstIndex];
    if (aliased === undefined) throw Error("No wall corner");
    const coord = (i: number) => mesh.positions.subarray(3 * i, 3 * i + 3).join(",");
    const same = Array.from(mesh.indices.subarray(0, floor.indexCount)).find(
      (i) => coord(i) === coord(aliased),
    );
    if (same === undefined || same === aliased) throw Error("Fixture lacks a distinct joint");
    mesh.indices[wall.firstIndex] = same;
    expect(verifyCottageShell(anchor, shell)).toEqual({ kind: "Rejected", reason: "ContactShell" });
    for (const absent of [null, undefined, {}, { version: "uninstalled" }])
      expect(verifyCottageShell(anchor, absent).kind).toBe("Rejected");
    expect(verifyCottageShell(anchor, { ...shell, geometry: {} })).toEqual({
      kind: "Rejected",
      reason: "RenderShell",
    });
  });

  it("emits bounded terminal observations, including errors, without making diagnostics authoritative", () => {
    const events: string[] = [];
    const opts: CottageShellOptions = {
      observe: (name) => ({
        finish: (status, reason) => {
          events.push([name, status, reason].join("/"));
          throw Error("Exporter offline");
        },
      }),
    };
    const a = buildCottageShell(anchor, opts);
    expect(verifyCottageShell(anchor, a, opts)).toEqual(proof);
    a.collision.indices.fill(0, 0, 3);
    expect(verifyCottageShell(anchor, a, opts).kind).toBe("Rejected");
    expect(() => buildCottageShell({ ...anchor, westMm: 0.5 }, opts)).toThrow();
    expect(events).toEqual([
      "settlement.cottage.build/ok/Built",
      "settlement.cottage.verify/ok/Verified",
      "settlement.cottage.verify/error/ContactShell",
      "settlement.cottage.build/error/InvalidShell",
    ]);
  });
});
