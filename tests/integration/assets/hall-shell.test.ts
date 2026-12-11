import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { describe, expect, it } from "vitest";
import {
  buildHallShell,
  verifyHallShell,
  type HallShell,
  type HallShellOptions,
  type HallShellRequest,
} from "@scenurgy/settlement-pack";

const frame = parseDurableId("tests:hall-frame", "");
const origin: HallShellRequest = { frame, westMm: 0, floorMm: 0, centerZmm: 0 };
type Mesh = Pick<HallShell["collision"], "positions" | "indices">;
const proof = {
  kind: "Verified",
  levels: 2,
  storeyRiseMm: 3000,
  doorWidthMm: 1500,
  doorHeightMm: 2250,
  opening: { minXmm: 2000, maxXmm: 8937.5, minZmm: -4500, maxZmm: -2500 },
};

/** @param mesh - Actual indexed triangle buffer, without a single provider part ID.
 * @param p - Frame-space point on the tested wall/slab plane. @param axis - Its normal axis.
 * @returns Whether a coplanar, nondegenerate face covers this point. This oracle intersects raw
 * triangles, not catalog claims or collision broad-phase bounds. Shared diagonals are closed. */
function covers(mesh: Mesh, p: Vec3, axis: 0 | 1 | 2): boolean {
  const u = (axis + 1) % 3,
    v = (axis + 2) % 3;
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const w = (j: number, d: number) => Number(mesh.positions[3 * Number(mesh.indices[t + j]) + d]);
    if (w(0, axis) !== p[axis] || w(1, axis) !== p[axis] || w(2, axis) !== p[axis]) continue;
    const au = w(0, u),
      av = w(0, v),
      bu = w(1, u) - au,
      bv = w(1, v) - av,
      cu = w(2, u) - au,
      cv = w(2, v) - av,
      pu = Number(p[u]) - au,
      pv = Number(p[v]) - av;
    const det = bu * cv - bv * cu;
    if (!det) continue;
    const s = (pu * cv - pv * cu) / det,
      r = (bu * pv - bv * pu) / det;
    if (s >= 0 && r >= 0 && s + r <= 1) return true;
  }
  return false;
}
/** @param shell - Fresh mutable copy, like untrusted worker-returned transferable data.
 * @param layer - Only one independent stream is changed. Keep metadata, lengths and flat normals
 * intact to challenge a verifier that only checks the count or samples one layer. */
function capWell(shell: HallShell, layer: "geometry" | "collision"): void {
  const parts = layer === "geometry" ? shell.parts : shell.collision.solids;
  const part = parts.find((r) => r.id === "upper-north");
  if (!part) throw new Error("Test fixture is missing its north deck");
  const mesh = shell[layer];
  const vertices = new Set(
    mesh.indices.subarray(part.firstIndex, part.firstIndex + part.indexCount),
  );
  for (const i of vertices)
    if (mesh.positions[3 * i + 2] === -2.5) mesh.positions[3 * i + 2] = -4.5;
}
describe("measured two-storey hall shell", () => {
  it("keeps both sides of the deck and doorway physically open, even after a translated frame", () => {
    for (const pose of [origin, { frame, westMm: -2125, floorMm: 875, centerZmm: 4125 }]) {
      const shell = buildHallShell(pose);
      expect(verifyHallShell(pose, shell)).toEqual(proof);
      const p = (x: number, y: number, z: number): Vec3 => [
        x + pose.westMm / 1000,
        y + pose.floorMm / 1000,
        z + pose.centerZmm / 1000,
      ];
      for (const mesh of [shell.geometry, shell.collision]) {
        // At both projected heights the roofed stair slot is void, not a painted marker or inset lid.
        for (const y of [2.75, 3]) {
          for (const x of [2.0625, 4.625, 7.8125, 8.875])
            for (const z of [-4.4375, -3.625, -2.5625])
              expect(covers(mesh, p(x, y, z), 1)).toBe(false);
          // Approach the cut edge from outside on every side, including the exact landing seam.
          for (const [x, z] of [
            [1.9375, -3.625],
            [8.9375, -3.5],
            [9, -3.625],
            [5, -4.5625],
            [5, -2.4375],
          ] as const)
            expect(covers(mesh, p(x, y, z), 1)).toBe(true);
        }
        // Both arrivals at ground level stand on real slabs, including underneath the stair.
        for (const [x, z] of [
          [0.125, 0],
          [2, -3.5],
          [4.625, -3.625],
          [10, -3.5],
        ] as const)
          expect(covers(mesh, p(x, 0, z), 1)).toBe(true);
        for (const x of [0, 0.25]) {
          for (const z of [-0.749, 0.125, 0.749])
            for (const y of [0.01, 1.125, 2.249]) expect(covers(mesh, p(x, y, z), 0)).toBe(false);
          for (const [y, z] of [
            [0.5, -0.751],
            [2.251, 0.35],
            [1.5, 0.751],
          ] as const)
            expect(covers(mesh, p(x, y, z), 0)).toBe(true);
        }
        // The storage portal belongs to its own NE bay. Do not count a single undivided floor
        // as both a hall and a room; the aperture must have supporting wall on either side.
        for (const z of [1.875, 2.125])
          for (const [x, y, hit] of [
            [13, 1, false],
            [12.49, 1, true],
            [13.76, 1, true],
            [13, 2.26, true],
          ] as const)
            expect(covers(mesh, p(x, y, z), 2)).toBe(hit);
      }
    }
  });
  it("has real window holes, sloped roof, and welded contact distinct from the visible skin", () => {
    const shell = buildHallShell(origin);
    for (const mesh of [shell.geometry, shell.collision]) {
      for (const z of [-7, 7])
        for (const y of [1.625, 4.625]) {
          expect(covers(mesh, [3.375, y, z], 2)).toBe(false);
          expect(covers(mesh, [4.0625, y, z], 2)).toBe(true);
        }
      // The face at X=-0.5 is the actual sloping roof end. A solid triangular attic would cover
      // the first sample, while a missing pitch or a flat cap would miss the second.
      expect(covers(mesh, [-0.5, 6.25, 5], 0)).toBe(false);
      expect(covers(mesh, [-0.5, 6.875, 5], 0)).toBe(true);
    }
    // This pinned edition describes its cost in packed bytes. Doubling the render skin for a
    // second floor without sharing the topology budget must not quietly grow the upload.
    expect(shell.parts).toHaveLength(154);
    expect(shell.geometry.indices).toHaveLength(3 * 1840);
    expect(shell.geometry.positions).toHaveLength(3 * 3684);
    expect(shell.collision.positions).toHaveLength(3 * 1228);
    const bytes = [
      shell.geometry.positions,
      shell.geometry.normals,
      shell.geometry.indices,
      shell.collision.positions,
      shell.collision.indices,
    ].reduce((n, b) => n + b.byteLength, 0);
    expect(bytes).toBe(125_232);
    expect(shell.collision.positions.buffer).not.toBe(shell.geometry.positions.buffer);
    expect(shell.collision.positions.length).toBeLessThan(shell.geometry.positions.length);
    expect(shell.collision.indices.length).toBe(shell.geometry.indices.length);
    expect(new Set(shell.geometry.surfaces.map((m) => m.slot))).toEqual(
      new Set(["stone", "timber", "plaster", "slate"]),
    );
  });
  it.each([
    ["geometry", "RenderShell"],
    ["collision", "ContactShell"],
  ] as const)(
    "rejects a sealed well in the %s alone, even with every range and vertex count unchanged",
    (layer, reason) => {
      const shell = buildHallShell(origin);
      capWell(shell, layer);
      // Check that the hostile change *really* sealed this layer, not merely its descriptor.
      expect(covers(shell[layer], [5, 3, -3.625], 1)).toBe(true);
      expect(
        covers(shell[layer === "geometry" ? "collision" : "geometry"], [5, 3, -3.625], 1),
      ).toBe(false);
      expect(verifyHallShell(origin, shell)).toEqual({ kind: "Rejected", reason });
      expect(verifyHallShell(origin, buildHallShell(origin))).toEqual(proof);
    },
  );
  it("rejects bad publication identity, equal-length degenerate contacts, and dishonest material ranges", () => {
    const shell = buildHallShell(origin);
    expect(verifyHallShell(origin, { ...shell, frame: "tests:other" })).toEqual({
      kind: "Rejected",
      reason: "Provenance",
    });
    expect(verifyHallShell(origin, { ...shell, version: "v2" })).toEqual({
      kind: "Rejected",
      reason: "Provenance",
    });
    // Keep the entire witness and physical stream; relabel one visible face to masquerade as stone.
    const surfaces = shell.geometry.surfaces.map((s, i) => (i === 0 ? { ...s, slot: "slate" } : s));
    expect(
      verifyHallShell(origin, { ...shell, geometry: { ...shell.geometry, surfaces } }),
    ).toEqual({ kind: "Rejected", reason: "RenderShell" });
    shell.collision.indices[0] = Number(shell.collision.indices[1]);
    expect(verifyHallShell(origin, shell)).toEqual({ kind: "Rejected", reason: "ContactShell" });
  });
  it("traces aggregate outcomes without letting a broken exporter authorize or mask geometry", () => {
    const events: string[] = [];
    const options: HallShellOptions = {
      observe(name) {
        return {
          finish(status, reason) {
            events.push(name + ":" + status + ":" + (reason ?? "unspecified"));
            throw new Error("offline");
          },
        };
      },
    };
    const shell = buildHallShell(origin, options);
    expect(verifyHallShell(origin, shell, options)).toEqual(proof);
    expect(verifyHallShell(origin, {}, options).kind).toBe("Rejected");
    expect(() => buildHallShell({ ...origin, westMm: 1 }, options)).toThrow();
    const offline: HallShellOptions = {
      observe() {
        throw new Error("no observer");
      },
    };
    expect(verifyHallShell(origin, buildHallShell(origin, offline), offline)).toEqual(proof);
    expect(events).toEqual([
      "settlement.hall_shell.build:ok:Built",
      "settlement.hall_shell.verify:ok:Verified",
      "settlement.hall_shell.verify:error:Provenance",
      "settlement.hall_shell.build:error:InvalidShell",
    ]);
  });
  it("accepts exact lattice extrema, but never rounds a threshold, identity or out-of-range point", () => {
    for (const sign of [-1, 1]) {
      const pose = {
        frame,
        westMm: sign * 65_536_000,
        floorMm: -sign * 65_536_000,
        centerZmm: sign * 65_536_000,
      };
      expect(verifyHallShell(pose, buildHallShell(pose))).toEqual(proof);
    }
    for (const westMm of [1, NaN, Infinity, 65_536_125])
      expect(() => buildHallShell({ ...origin, westMm })).toThrow();
  });
});
