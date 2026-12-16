import { describe, expect, it } from "vitest";
import {
  MonCalMetal,
  cruises,
  monCalBay,
  monCalHull,
  type CruiseProfile,
  type Detail,
  type Surface,
} from "@scenurgy/star-wars-pack/spacecraft/mc80";

function required<T>(value: T | undefined): T {
  if (value === undefined) throw Error("MC80 test fixture is missing a required value");
  return value;
}
import type { Vec3 } from "@scenurgy/contracts";

const depthLevels: readonly Detail[] = [0, 1, 2];

/** Intersect a real partition: cast the outboard/inboard X axis and test the
 * projected [y,z] barycentrics, not whether metadata says "unobstructed". */
function hits(mesh: Surface, y: number, z: number): number[] {
  const det = (a: Vec3, b: Vec3) => a[1] * b[2] - a[2] * b[1];
  return mesh.triangles.flatMap(([ia, ib, ic]) => {
    const a = required(mesh.vertices[ia]),
      b = required(mesh.vertices[ib]),
      c = required(mesh.vertices[ic]);
    const u: Vec3 = [0, b[1] - a[1], b[2] - a[2]];
    const v: Vec3 = [0, c[1] - a[1], c[2] - a[2]];
    const p: Vec3 = [0, y - a[1], z - a[2]];
    const area = det(u, v);
    if (Math.abs(area) < 1e-9) return [];
    const beta = det(p, v) / area,
      gamma = det(u, p) / area;
    if (beta < -1e-7 || gamma < -1e-7 || beta + gamma > 1 + 1e-7) return [];
    return [a[0] + (b[0] - a[0]) * beta + (c[0] - a[0]) * gamma];
  });
}

for (const [key, profile] of Object.entries(cruises)) {
  describe(key, () => {
    it("opens the outboard path all the way to the separately authored bulkhead at every LOD", () => {
      const { field, chamber, mouth } = monCalBay(profile);
      for (const off of [0.1, 0.3, 0.6, 0.9]) {
        const z = profile.opening.aft + off * mouth.width;
        const fieldHit = Math.max(...hits(field, 0, z));
        const chamberHit = Math.max(...hits(chamber, 0, z));
        expect(chamberHit).toBeGreaterThan(0);
        expect(fieldHit).toBeGreaterThan(chamberHit + 0.25);
        for (const lod of depthLevels) {
          const mesh = monCalHull(profile, lod);
          expect(Math.max(...hits(mesh, 0, z))).toBeLessThan(-1);
          expect(Math.max(...hits(mesh, 0, profile.opening.aft - 1))).toBeGreaterThan(1);
        }
      }
    });

    it("preserves a mirrored aperture and triangle budget", () => {
      const port: CruiseProfile = {
        ...profile,
        opening: { ...profile.opening, side: "port" },
      };
      const bay = monCalBay(port);
      expect(bay.mouth.outward).toEqual([-1, 0, 0]);
      const z = bay.mouth.position[2] + 0.03;
      expect(Math.min(...hits(monCalHull(port, 0), 0, z))).toBeGreaterThan(1);
      const [near, mid, far] = depthLevels.map((level) => monCalHull(port, level).triangles.length);
      expect(required(near)).toBeGreaterThan(required(mid));
      expect(required(mid)).toBeGreaterThan(required(far));
      expect(required(far)).toBeLessThan(600);
    });
  });
}

it("constructs actual SDK render buffers with an independent field and Liberty wings", () => {
  const common = { lengthMetres: 1000, width: 1, field: false };
  const off = new MonCalMetal({ ...common, style: "mc80-liberty" }, 0).skin();
  const on = new MonCalMetal({ ...common, field: true, style: "mc80-liberty" }, 0).skin();
  expect(off.map((x) => x.id)).not.toContain("main.hangar-field");
  expect(on.map((x) => x.id)).toContain("main.hangar-field");
  const slots = (draws: typeof off) => draws.flatMap((draw) => draw.surfaces).map((s) => s.slot);
  expect(slots(off)).toContain("port-wing.paint");
  expect(slots(off)).toContain("starboard-wing.paint");
  for (const draw of on) expect(draw.normals.every(Number.isFinite)).toBe(true);
});

it("checks the complete visible aperture, not just the shell, through all distance tiers", () => {
  const style = "mc80-liberty";
  for (const lod of depthLevels) {
    const mesh = new MonCalMetal(
      { style, lengthMetres: 100, width: 1, field: false, relief: 1.3, rake: 4 },
      lod,
    ).skin();
    const panels = mesh.map(
      ({ positions, indices }): Surface => ({
        vertices: Array.from({ length: positions.length / 3 }, (_, i) => [
          required(positions[3 * i]),
          required(positions[3 * i + 1]),
          required(positions[3 * i + 2]),
        ]),
        triangles: Array.from({ length: indices.length / 3 }, (_, i) => [
          required(indices[3 * i]),
          required(indices[3 * i + 1]),
          required(indices[3 * i + 2]),
        ]),
      }),
    );
    for (const z of [26.32, 29.8, 33.87])
      for (const y of [-0.65, 0.04, 0.72]) {
        // The far wall of the recess matches the local taper; no opaque
        // outboard fairing may occlude this interior rectangle.
        const x = Math.max(...panels.flatMap((p) => hits(p, y, z)));
        expect(x).toBeGreaterThan(3);
        expect(x).toBeLessThan(4.21);
      }
  }
});

it("keeps the nine drive mouths, keyed wing tips and exposed mantle visible across LODs", () => {
  const style = "mc80-liberty";
  const counts = depthLevels.map((level) => {
    const draws = new MonCalMetal(
      { style, lengthMetres: 1200, width: 1, field: true, geometryQuality: "high" },
      level,
    ).skin();
    const keys = new Set(draws.flatMap((d) => d.surfaces.map((p) => p.slot.split(".")[0])));
    for (const k of [
      "crown-mantle",
      "crown-reveal",
      "port-wing-tip",
      "starboard-wing-tip",
      "upper-cowl",
      "lower-jaw",
    ])
      expect(keys.has(k)).toBe(true);
    const bulbs = draws.find((d) => d.id === "main.engine-glow");
    expect(bulbs?.surfaces.length).toBe(9);
    for (const draw of draws) {
      expect(draw.positions.length / 3).toBeLessThan(65536);
      expect(draw.indices.every((i) => i < draw.positions.length / 3)).toBe(true);
      expect(draw.surfaces.reduce((n, section) => n + section.indexCount, 0)).toBe(
        draw.indices.length,
      );
    }
    return draws.reduce((n, d) => n + d.indices.length / 3, 0);
  });
  expect(required(counts[0])).toBeGreaterThan(required(counts[1]) * 2);
  expect(required(counts[1])).toBeGreaterThan(required(counts[2]) * 2);
  expect(required(counts[2])).toBeLessThan(9500);
});

it("keeps the new cheek plates outside all nine rings even at their shortest setting", () => {
  for (const level of depthLevels) {
    const draws = new MonCalMetal(
      { style: "mc80-liberty", lengthMetres: 100, width: 1, field: false, reach: 0 },
      level,
    ).skin();
    const hull = required(draws.find((d) => d.id === "main.paint"));
    for (const part of ["port-scallop", "starboard-scallop"]) {
      const plate = required(hull.surfaces.find((s) => s.slot === part + ".paint"));
      expect(plate.indexCount).toBeGreaterThan(40);
      const xs = Array.from(
        hull.indices.slice(plate.firstIndex, plate.firstIndex + plate.indexCount),
        (i) => Math.abs(required(hull.positions[3 * i])),
      );
      // Strict bound on all vertices also bounds their whole triangle fan
      // on one side. 10.27 is the outermost unscaled optical ring.
      expect(Math.min(...xs)).toBeGreaterThan(10.27);
    }
  }
});
