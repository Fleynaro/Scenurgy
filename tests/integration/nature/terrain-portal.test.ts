import type { Vec3 } from "@scenurgy/contracts";
import { verifyTerrainPortal } from "@scenurgy/nature-pack";
import type { VolumeSurface, VoxelBox } from "@scenurgy/nature-pack";
import { describe, expect, it } from "vitest";
import { withNativeContacts } from "../physics/native-contact-chamber";

import { fixture, build, rock, frame, builder } from "./volume-fixture";

describe("actual terrain opening and underground support", () => {
  it.each([
    ["x", 1],
    ["x", -1],
    ["z", 1],
    ["z", -1],
  ] as const)("reads a joined open portal facing %s in direction %i", (a, d) => {
    const { q, p } = fixture(a, d),
      mesh = build(q);
    expect(verifyTerrainPortal(q, p, mesh)).toMatchObject({
      kind: "Verified",
      floorMm: 0,
      lengthMm: 7000,
      clearWidthMm: 3000,
      headroomMm: 3000,
      minCoverMm: 3000,
      portalPlaneMm: Number(q.originMm[a === "x" ? 0 : 2]) + p.gate * 1000,
    });
    // Contact is independently welded, and quads use the opposite diagonal. A byte-for-byte
    // heap comparison in lieu of actual geometry could not even accept this valid pair.
    expect(mesh.collision.positions.length).toBeLessThan(mesh.geometry.positions.length);
    expect(mesh.collision.indices.buffer).not.toBe(mesh.geometry.indices.buffer);
  });

  it("refuses a watertight, completely sealed mouth and a collider-only cap under an authentic visual aperture", () => {
    const { q, p, cut } = fixture(),
      open = build(q);
    const sealed = { ...q, voids: [{ ...cut, min: [6, 2, 4] as Vec3 }] },
      blocked = build(sealed);
    expect(verifyTerrainPortal(sealed, p, blocked)).toEqual({
      kind: "Rejected",
      reason: "Blocked",
    });
    expect(verifyTerrainPortal(q, p, { ...open, collision: blocked.collision })).toEqual({
      kind: "Rejected",
      reason: "ContactBoundary",
    });
    expect(verifyTerrainPortal(q, p, { ...open, geometry: blocked.geometry })).toEqual({
      kind: "Rejected",
      reason: "RenderBoundary",
    });
    const damaged = { ...open.collision, indices: open.collision.indices.slice() };
    damaged.indices.set(damaged.indices.subarray(0, 3), 3);
    expect(verifyTerrainPortal(q, p, { ...open, collision: damaged })).toEqual({
      kind: "Rejected",
      reason: "ContactBoundary",
    });
  });

  it("does not promote a missing floor, open trench, missing jamb or stale pin into a supported underground connection", () => {
    const { q, p } = fixture();
    const fault = (extra: VoxelBox, reason: string) => {
      const changed = { ...q, voids: [...q.voids, extra] };
      expect(verifyTerrainPortal(changed, p, build(changed))).toEqual({ kind: "Rejected", reason });
    };
    // Each defect is strictly away from the centreline or at a single profile cell, not a
    // malformed mesh. Both outputs remain closed surfaces representing the authorized cut.
    fault({ min: [8, 1, 6], max: [9, 2, 7] }, "Floor");
    fault({ min: [8, 5, 4], max: [9, 8, 5] }, "Cover");
    fault({ min: [5, 2, 3], max: [6, 4, 4] }, "Rim");
    const out = build(q);
    expect(verifyTerrainPortal({ ...q, sourcePin: "b".repeat(64) }, p, out)).toEqual({
      kind: "Rejected",
      reason: "Provenance",
    });
    const wrong = {
      ...out.geometry,
      surfaces: out.geometry.surfaces.map((s) => ({ ...s, firstIndex: s.firstIndex + 3 })),
    };
    expect(verifyTerrainPortal(q, p, { ...out, geometry: wrong })).toEqual({
      kind: "Rejected",
      reason: "RenderBoundary",
    });
  });

  it("keeps a protected plugged opening closed while a different opening into the same solid remains usable", () => {
    const { q, p, cut } = fixture();
    // Both alternatives are declarations against the SAME land/protection snapshot. A stale
    // copy from the open first route cannot be presented as the second terrain materialization.
    const plug: VoxelBox = { min: [5, 2, 4], max: [6, 5, 7] };
    const alternate: VoxelBox = { min: [5, 2, 8], max: [10, 5, 10] };
    const revised = {
      ...q,
      voids: [{ ...cut, min: [6, 2, 4] as Vec3 }, alternate],
      protected: [plug],
    };
    const mesh = build(revised);
    expect(verifyTerrainPortal(revised, p, mesh)).toEqual({ kind: "Rejected", reason: "Blocked" });
    expect(verifyTerrainPortal(revised, { ...p, acrossMin: 8, widthCells: 2 }, mesh)).toMatchObject(
      { kind: "Verified", clearWidthMm: 2000 },
    );
    expect(verifyTerrainPortal(revised, { ...p, acrossMin: 8, widthCells: 2 }, build(q))).toEqual({
      kind: "Rejected",
      reason: "RenderBoundary",
    });
  });

  it("preserves a full metre of rock between *overlapping* stacked voids, independently read by native rays", async () => {
    const { q, p } = fixture();
    // The upper pocket is not a second floor promised reachable by this entrance. It proves only
    // volumetric separation: a height-only carve would conflate two distinct empty Y intervals.
    const section = { ...q, voids: [...q.voids, { min: [7, 6, 4], max: [10, 7, 7] } as VoxelBox] };
    const mesh = build(section);
    expect(verifyTerrainPortal(section, p, mesh)).toMatchObject({
      kind: "Verified",
      minCoverMm: 1000,
    });
    await withNativeContacts(
      {
        frame,
        covered: { min: [-3, -2, 5], max: [9, 7, 17] },
        bodies: [{ owner: rock, contact: mesh.collision }],
        profile: { radius: 0.35, height: 1.8, maxDistance: 10, endpointError: 1e-5 },
      },
      (q) => {
        const x = 5.5,
          z = 10.75;
        const bottom = q.ray([x, 2.75, z], [x, 3.25, z]),
          top = q.ray([x, 4.25, z], [x, 3.75, z]);
        expect(bottom.kind).toBe("Hit");
        expect(top.kind).toBe("Hit");
        if (bottom.kind === "Hit" && top.kind === "Hit") {
          expect(bottom.position[1]).toBeCloseTo(3, 4);
          expect(top.position[1] - bottom.position[1]).toBeCloseTo(1, 4);
        }
      },
    );
  });

  it("is invariant under union order but never carves into a protected or partially surveyed site", () => {
    const { q, p, cut } = fixture();
    // One lateral extension shares cells with the primary void. The union is the same regardless
    // of declaration order; no provider receives permission to supersede a protected reservation.
    const chamber: VoxelBox = { min: [7, 2, 6], max: [9, 6, 9] };
    const a = { ...q, voids: [cut, chamber] },
      b = { ...q, voids: [chamber, cut] };
    expect(build(a).collision).toEqual(build(b).collision);
    expect(verifyTerrainPortal(a, p, build(a)).kind).toBe("Verified");
    expect(builder.build({ ...q, protected: [chamber] })).toEqual({
      kind: "Rejected",
      reason: "Protection",
    });
    expect(builder.build({ ...q, protectedComplete: false })).toEqual({
      kind: "Unknown",
      reason: "Protection",
    });
    expect(builder.build({ ...q, columns: q.columns.map((h, i) => (i === 0 ? null : h)) })).toEqual(
      { kind: "Unknown", reason: "UnknownColumns" },
    );
    expect(builder.build(q, { maxFaces: 2 })).toEqual({ kind: "BudgetExceeded", reason: "Budget" });
    expect(verifyTerrainPortal(q, p, build(q), { maxFaces: 2 })).toEqual({
      kind: "BudgetExceeded",
      reason: "Budget",
    });
    const c = new AbortController();
    c.abort(Error("Cancelled"));
    expect(() => builder.build(q, { signal: c.signal })).toThrow("Cancelled");
    expect(
      verifyTerrainPortal(q, p, build(q), {
        observe: () => {
          throw Error("Exporter offline");
        },
      }).kind,
    ).toBe("Verified");
  });

  it("walks one real Havok capsule continuously from daylight under the roof and back; the sealed solid stops the same sweep", async () => {
    const { q, p } = fixture(),
      open = build(q),
      sealed = build({ ...q, voids: [] });
    expect(verifyTerrainPortal(q, p, open).kind).toBe("Verified");
    const inspect = async (mesh: VolumeSurface, blocked: boolean) =>
      withNativeContacts(
        {
          frame,
          covered: { min: [-3, -2, 5], max: [9, 7, 17] },
          bodies: [{ owner: rock, contact: mesh.collision }],
          profile: { radius: 0.35, height: 1.8, maxDistance: 10, endpointError: 1e-5 },
        },
        (queries) => {
          const from: Vec3 = [0.1, 0.91, 10.25],
            to: Vec3 = [5.7, 0.91, 10.25];
          if (blocked) {
            expect(queries.sweep(from, to)).toMatchObject({
              kind: "Blocked",
              initial: false,
              owner: rock,
            });
            return;
          }
          expect(queries.sweep(from, to).kind).toBe("Clear");
          expect(queries.sweep(to, from).kind).toBe("Clear");
          // Independent support probes straddle the shared X=2 m seam on both shoulders; a
          // horizontal capsule alone could glide across a floor gap without reporting that defect.
          for (const x of [0.1, 1.99, 2.01, 5.7])
            for (const z of [9.1, 11.9]) {
              const floor = queries.ray([x, 0.25, z], [x, -0.25, z]);
              expect(floor.kind).toBe("Hit");
              if (floor.kind === "Hit") expect(floor.position[1]).toBeCloseTo(0, 4);
            }
          expect(queries.ray([0.1, 1.0, 10.25], [0.1, 6.5, 10.25]).kind).toBe("Miss");
          const roof = queries.ray([5.7, 1, 10.25], [5.7, 4, 10.25]);
          expect(roof.kind).toBe("Hit");
          if (roof.kind === "Hit") expect(roof.position[1]).toBeCloseTo(3, 4);
        },
      );
    await inspect(open, false);
    await inspect(sealed, true);
  });
});
