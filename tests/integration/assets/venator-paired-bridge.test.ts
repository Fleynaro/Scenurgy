import { expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { buildVenatorInspection } from "@scenurgy/star-wars-pack/levels/venator/installation";
import { blocked } from "./triangle-contact-fixture";

const bridgeIds = ["bridgeDeck", "portBridgeDeck"] as const;

/** @param geometry - Actual indexed draw that owns the transparent panes.
 * @param owner - Exact part range inside that draw.
 * @returns Centroid of the vertices of this convex aperture, in ship metres. */
function paneCenter(
  geometry: GalleryMesh,
  owner: NonNullable<GalleryMesh["surfaces"]>[number],
): Vec3 {
  const centre: [number, number, number] = [0, 0, 0];
  for (let i = owner.firstIndex; i < owner.firstIndex + owner.indexCount; i++) {
    const j = 3 * Number(geometry.indices[i]);
    for (const axis of [0, 1, 2] as const)
      centre[axis] += Number(geometry.positions[j + axis]) / owner.indexCount;
  }
  return centre;
}

/** @returns Both sides of the short interval from the pane to outside its own pod.
 * Horizontal normals are scaled as directions before measuring physical length. */
function rayDirection(owner: string, beam: number): Vec3 {
  const facet = /visor\.(port|starboard)([1-4])\.glass$/u.exec(owner);
  if (!facet) {
    if (owner.includes(".wing.")) return owner.includes(".wing.port.") ? [1, 0, 0] : [-1, 0, 0];
    return [0, 0, 1];
  }
  const theta = (Number(facet[2]) * Math.PI) / 9;
  const x = ((facet[1] === "port" ? 1 : -1) * Math.sin(theta) * beam) / 100,
    z = Math.cos(theta);
  const inverse = 1 / Math.hypot(x, z);
  return [x * inverse, 0, z * inverse];
}

const moved = ([x, y, z]: Vec3, [u, v, w]: Vec3, length: number): Vec3 => [
  x + length * u,
  y + length * v,
  z + length * w,
];

/** @param glass - Draw containing the actual placed front/back skins.
 * @param owner - One pane's own surface range.
 * @param centre - Measured convex pane centre (includes both skins).
 * @param normal - Horizontal outward sight direction.
 * @returns Eight near-edge probes. The transverse/up support points select
 * the top, lower, sides and corners of each actual trapezoid. Blend 82%
 * toward those points to check both glass and metal tolerances without
 * sampling the intentional 22 mm perimeter/seal itself. */
function paneEdges(
  glass: GalleryMesh,
  owner: NonNullable<GalleryMesh["surfaces"]>[number],
  centre: Vec3,
  normal: Vec3,
): Vec3[] {
  const vertices: Vec3[] = [];
  for (let k = owner.firstIndex; k < owner.firstIndex + owner.indexCount; k++) {
    const i = 3 * Number(glass.indices[k]);
    vertices.push([
      Number(glass.positions[i]),
      Number(glass.positions[i + 1]),
      Number(glass.positions[i + 2]),
    ]);
  }
  return [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ].map(([u, v]) => {
    const score = ([x, y, z]: Vec3) => Number(u) * (-x * normal[2] + z * normal[0]) + Number(v) * y;
    const support = vertices.reduce((a, b) => (score(a) > score(b) ? a : b));
    return moved(
      centre,
      [support[0] - centre[0], support[1] - centre[1], support[2] - centre[2]],
      0.82,
    );
  });
}

/** Sample a real mesh section, not the analytic design curve.
 * @param hull - Current ship's exterior draws.
 * @param part - Exact owner for one upper capsule.
 * @param y - Requested structural station height in physical metres.
 * @param sx - Whole-ship transverse scale, before room-specific stretch.
 * @param sz - Whole-ship longitudinal scale.
 * @returns Measured points on the front course in nominal pod coordinates. */
function podCourse(hull: readonly GalleryMesh[], part: string, y: number, sx: number, sz: number) {
  const centre = part === "starboardPod" ? 24 : -24;
  const profile: { r: number; z: number }[] = [];
  for (const mesh of hull)
    for (const r of mesh.surfaces ?? []) {
      if (r.part !== part) continue;
      for (let k = r.firstIndex; k < r.firstIndex + r.indexCount; k++) {
        const i = 3 * Number(mesh.indices[k]);
        if (Math.abs(Number(mesh.positions[i + 1]) - y) > 0.003) continue;
        const z = Number(mesh.positions[i + 2]) / sz;
        if (z > -153) profile.push({ r: Math.abs(Number(mesh.positions[i]) / sx - centre), z });
      }
    }
  return profile;
}

type RoomEnvelope = readonly [label: string, lower: Vec3, upper: Vec3];

// Independent clear volumes in the surveyed metre frame. The floor and
// pressure walls are intentionally excluded; these are places where a crew
// member can stand or look, not bounds of the opaque fittings or wall stud.
const pressureVolumes: readonly RoomEnvelope[] = [
  ["forward viewport aisle", [-0.66, 0.07, -3.88], [0.66, 2.25, 0.65]],
  ["watch walk", [-0.93, 0.08, -2.05], [0.93, 2.55, 6.56]],
  ["port command well", [1.15, -1.61, -0.75], [3.02, 2.55, 5.19]],
  ["starboard command well", [-3.02, -1.61, -0.75], [-1.15, 2.55, 5.19]],
  ["port shoulder passage", [3.43, 0.09, 1.27], [6.6, 2.52, 5.66]],
  ["starboard shoulder passage", [-6.6, 0.09, 1.27], [-3.43, 2.52, 5.66]],
  ["forward watch floor", [-3.59, 0.08, -1.35], [3.59, 2.26, 6.56]],
  ["outboard window wing", [3.42, 0.09, 2.23], [7.54, 2.53, 4.93]],
  ["inboard window wing", [-7.54, 0.09, 2.23], [-3.42, 2.53, 4.93]],
  ["aft briefing room", [-4.47, 0.08, 6.64], [4.47, 2.63, 13.14]],
  ["briefing room outboard", [-5.73, 0.08, 7.98], [5.73, 2.63, 11.84]],
  ["rear vestibule", [-2.13, 0.08, 13.23], [2.13, 2.12, 18.21]],
  ["access throat", [-1.01, 0.08, 18.35], [1.01, 1.94, 18.76]],
];

/** Exact triangle/air-volume contact, including faces with no vertices
 * inside the room. Clip against the six slab planes; checking vertices or
 * a field of view alone misses a large hull face cutting across a well. */
function intersectsVolume(triangle: readonly Vec3[], lo: Vec3, hi: Vec3): boolean {
  let poly = [...triangle];
  for (const axis of [0, 1, 2] as const) {
    for (const [cut, sign] of [
      [lo[axis], 1],
      [hi[axis], -1],
    ] as const) {
      const w: Vec3[] = [];
      for (let j = 0; j < poly.length; j++) {
        const a = poly[j]!,
          b = poly[(j + 1) % poly.length]!;
        const da = sign * (a[axis] - cut),
          db = sign * (b[axis] - cut);
        if (da >= 0) w.push(a);
        if (da >= 0 !== db >= 0)
          w.push(moved(a, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], da / (da - db)));
      }
      poly = w;
      if (!poly.length) return false;
    }
  }
  return true;
}

/** Return the real asset owner of the first structural intrusion. */
function exteriorIntrusion(hull: readonly GalleryMesh[], volumes: readonly RoomEnvelope[]) {
  const overlap = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) =>
    a.every((value, i) => value <= d[i]! && b[i]! >= c[i]!);
  const limit = (end: 1 | 2): Vec3 => {
    const f = end === 1 ? Math.min : Math.max;
    const points = volumes.map((v) => v[end]);
    return [
      f(...points.map((p) => p[0])),
      f(...points.map((p) => p[1])),
      f(...points.map((p) => p[2])),
    ];
  };
  const lower = limit(1),
    upper = limit(2);
  for (const m of hull) {
    for (let j = 0; j < m.indices.length; j += 3) {
      const i = Number(m.indices[j]) * 3,
        k = Number(m.indices[j + 1]) * 3,
        q = Number(m.indices[j + 2]) * 3;
      const limitOn = (f: (...xs: number[]) => number): Vec3 => {
        const axis = (a: number) =>
          f(Number(m.positions[i + a]), Number(m.positions[k + a]), Number(m.positions[q + a]));
        return [axis(0), axis(1), axis(2)];
      };
      const lo = limitOn(Math.min),
        hi = limitOn(Math.max);
      if (!overlap(lo, hi, lower, upper)) continue;
      for (const [label, min, max] of volumes) {
        if (!overlap(lo, hi, min, max)) continue;
        const triangle = [i, k, q].map(
          (a): Vec3 => [
            Number(m.positions[a]),
            Number(m.positions[a + 1]),
            Number(m.positions[a + 2]),
          ],
        );
        if (!intersectsVolume(triangle, min, max)) continue;
        const part = m.surfaces?.find(
          (r) => j >= r.firstIndex && j < r.firstIndex + r.indexCount,
        )?.part;
        return { label, part: part ?? m.part, material: m.material };
      }
    }
  }
  return null;
}

it.each([
  { lod: "near", length: 1000, beam: 100, bridgeHeight: 100 },
  { lod: "mid", length: 1351, beam: 90, bridgeHeight: 108 },
])(
  "retains all 30 clear windows and keeps two upper rooms under hull at $lod",
  async (p) => {
    const vessel = await buildVenatorInspection({ ...p, includeInteriors: true });
    const shell = vessel.meshes.filter((m) => !m.part.includes("."));
    const opaque = vessel.meshes.filter((m) => (m.opacity ?? 1) >= 0.93);
    const k = p.length / 1000,
      width = (k * p.beam) / 100,
      h = p.bridgeHeight / 100;
    const elevation = (y: number) => k * (44 + (y - 44) * h);

    for (const id of bridgeIds) {
      const side = id === "bridgeDeck" ? 1 : -1;
      const toShip = ([u, y, z]: Vec3): Vec3 => [
        (side * 24 - 1.5 * u) * width,
        elevation(159.88 + 1.45 * y),
        (-150.98 - z) * k,
      ];
      const envelopes = pressureVolumes.map(([label, a, b]): RoomEnvelope => {
        const lo = toShip(a),
          hi = toShip(b);
        return [label, [hi[0], lo[1], hi[2]], [lo[0], hi[1], lo[2]]];
      });
      // Negative and positive controls ensure a no-vertex crossing still
      // fails and only genuinely intersecting exterior faces are reported.
      const crossed: readonly Vec3[] = [
        [-4, 0, 0],
        [4, 0, 0],
        [0, 4, 0],
      ];
      expect(intersectsVolume(crossed, [-1, 0.1, -1], [1, 1, 1])).toBe(true);
      expect(intersectsVolume(crossed, [-1, 0.1, 0.01], [1, 1, 1])).toBe(false);
      expect(exteriorIntrusion(shell, envelopes), "Exterior hull enters " + id).toBeNull();

      const lens = vessel.meshes.find(
        (m) => m.part.startsWith(id + ".") && m.material.endsWith(".glass"),
      );
      if (!lens?.surfaces) throw Error("Missing actual mounted glazing");
      const groups = lens.surfaces.filter((r) => r.part.endsWith(".glass"));
      expect(groups).toHaveLength(15);
      expect(lens.opacity).toBeLessThan(0.5);
      expect(vessel.meshes.some((m) => "planarReflection" in m)).toBe(false);

      for (const owner of groups) {
        const centre = paneCenter(lens, owner);
        const dir = rayDirection(owner.part, p.beam);
        // Start just past the optical surface and continue beyond the old belt.
        // Checking shell alone keeps this independent of lens back-face rules.
        const probe = moved(centre, dir, 4.7 * k);
        expect(blocked(shell, probe, dir, 4.65 * k), "Exterior obscures " + owner.part).toBe(false);
        for (const [j, at] of paneEdges(lens, owner, centre, dir).entries()) {
          expect(
            blocked([lens], at, dir, 0.15 * k),
            "Missing glass edge " + owner.part + ":" + j,
          ).toBe(true);
          const outgoing = moved(at, dir, 4.7 * k);
          expect(
            blocked(opaque, outgoing, dir, 4.65 * k),
            "Obstructed edge " + owner.part + ":" + j,
          ).toBe(false);
        }
      }

      // Negative controls: both the undertray and the roof remain, centred over
      // this particular room. No original hull contact intrudes into the aisle
      // or the open aft pressurization throat behind the briefing table.
      const x = side * 24 * width;
      expect(blocked(shell, [x, elevation(159), -146 * k], [0, 0, 1], 1.1 * k)).toBe(true);
      expect(blocked(shell, [x, elevation(166.7), -151.5 * k], [0, 0, 1], 2.3 * k)).toBe(true);
      // The former upper rectangular brow did reach almost to the sill's
      // front. The shortened cap must not fill that space above the panes.
      expect(blocked(shell, [x, elevation(167.8), -146.3 * k], [0, 0, 1], 1.3 * k)).toBe(false);
      const interior = opaque.filter((m) => m.part.startsWith(id + "."));
      // Exact floor slivers at the two wing shoulders must hit the room's
      // own deck, never an exterior surface several decimetres below it.
      const deck = interior.filter((m) => m.material.endsWith(".deck"));
      for (const x of [-7.25, 7.25])
        for (const z of [1.99, 5.22])
          expect(
            blocked(deck, toShip([x, 0.6, z]), [0, 1, 0], 0.9 * k * h),
            "Open floor seam inside " + id + " at " + x + ":" + z,
          ).toBe(true);

      // A central ray through the glass did not catch the original defect:
      // the two ceiling ducts poked through the visor's upper return. Their
      // complete mounted bounds now lie behind the rolled crown beneath it.
      const overhead = id + ".bridge.decks.overhead.services.";
      const foreEnds: number[] = [];
      for (const m of interior)
        for (const r of m.surfaces ?? []) {
          if (!r.part.startsWith(overhead)) continue;
          for (let j = r.firstIndex; j < r.firstIndex + r.indexCount; j++)
            foreEnds.push(Number(m.positions[Number(m.indices[j]) * 3 + 2]));
        }
      expect(foreEnds.length).toBeGreaterThan(200);
      expect(Math.max(...foreEnds)).toBeLessThan(-148.2 * k);
      const aftMouth: Vec3 = [side * 24 * width + 0.31 * width, elevation(162.07), -164.42 * k];
      expect(blocked(shell, aftMouth, [0, 0, 1], 1.2 * k)).toBe(false);
      expect(blocked(interior, aftMouth, [0, 0, 1], 1.2 * k)).toBe(false);
      const cam = vessel.cameraLocations?.find((c) => c.id === id + "-bow");
      if (!cam) throw Error("Mounted bridge has no bow-view camera");
      const vec = [
        cam.target[0] - cam.eye[0],
        cam.target[1] - cam.eye[1],
        cam.target[2] - cam.eye[2],
      ] as const;
      const length = Math.hypot(...vec);
      const dir = [vec[0] / length, vec[1] / length, vec[2] / length] as const;
      const probe = moved(cam.eye, dir, 3.5 * k);
      expect(blocked([lens], probe, dir, 3.5 * k)).toBe(true);
      expect(blocked(opaque, probe, dir, 3.5 * k)).toBe(false);
    }
    const bounds = bridgeIds.map((id) => {
      const maps = vessel.meshes.filter((m) => m.part.startsWith(id + "."));
      let x = Infinity,
        z = -Infinity,
        y = -Infinity;
      for (const m of maps)
        for (let q = 0; q < m.positions.length; q += 3) {
          // More than 22 nominal metres separate the inboard sill of one room
          // and the other room, even before the connecting pylon gap is visible.
          const sign = id === "bridgeDeck" ? 1 : -1;
          x = Math.min(x, sign * Number(m.positions[q]));
          y = Math.max(y, Number(m.positions[q + 1]));
          z = Math.max(z, Number(m.positions[q + 2]));
        }
      return { x, y, z };
    });
    for (const b of bounds) {
      expect(b.x).toBeGreaterThan(11 * width);
      expect(b.y).toBeLessThan(elevation(165.0));
      expect(b.z).toBeLessThan(-146 * k);
    }
    // Catch a false triangular crease even where all window rays pass:
    // the external ledges were one height-varying indexed fan. Sample the
    // actual fore-only band vertices on both hulls, not the analytic arrays.
    // Mid can combine finish batches. Distinguish the ledge from its rim
    // geometrically: vertical lip panels have no projected XZ area.
    for (const id of ["starboardVisor", "portVisor"]) {
      for (const datum of [164.1, 161.2]) {
        const heights: number[] = [];
        for (const m of shell) {
          for (const r of m.surfaces ?? []) {
            if (r.part !== id) continue;
            for (let j = r.firstIndex; j < r.firstIndex + r.indexCount; j += 3) {
              const i = [j, j + 1, j + 2].map((n) => 3 * Number(m.indices[n]));
              if (!i.every((q) => Number(m.positions[q + 2]) >= -152.654 * k)) continue;
              const y = i.map((q) => Number(m.positions[q + 1]));
              if (!y.every((value) => Math.abs(value - elevation(datum)) < 0.9 * k)) continue;
              const [a, b, c] = i.map(
                (q) => [Number(m.positions[q]), Number(m.positions[q + 2])] as const,
              );
              const area = Math.abs(
                (b![0] - a![0]) * (c![1] - a![1]) - (c![0] - a![0]) * (b![1] - a![1]),
              );
              if (area > 0.003 * k * width) heights.push(...y);
            }
          }
        }
        expect(heights.length).toBeGreaterThan(75);
        expect(Math.max(...heights.map((y) => Math.abs(y - elevation(datum))))).toBeLessThan(0.001);
      }
    }
    // Independent Y stations on the metal below the visor. Before the
    // sculpted loft the fascia was flat across this entire interval: the
    // two transverse samples shared the exact same forward coordinate.
    const fronts = ["portPod", "starboardPod"].map((id) => {
      const belt = podCourse(shell, id, elevation(160), width, k);
      const apex = Math.max(...belt.filter((p) => p.r <= 0.5).map((p) => p.z));
      const shoulder = Math.max(...belt.filter((p) => p.r >= 6.8 && p.r <= 7.8).map((p) => p.z));
      const belly = Math.max(
        ...podCourse(shell, id, elevation(155.7), width, k)
          .filter((p) => p.r <= 0.5)
          .map((p) => p.z),
      );
      expect(Number.isFinite(apex) && Number.isFinite(shoulder) && Number.isFinite(belly)).toBe(
        true,
      );
      expect(apex - shoulder).toBeGreaterThan(3.2);
      const leading = Math.max(...belt.filter((p) => p.z > apex - 2).map((p) => p.r));
      expect(leading).toBeLessThan(6.4);
      expect(apex - belly).toBeGreaterThan(5.5);
      expect(
        new Set(belt.filter((p) => p.r < 10.1).map((p) => p.z.toFixed(2))).size,
      ).toBeGreaterThanOrEqual(7);
      return { apex, shoulder, belly };
    });
    expect(fronts[0]?.apex).toBeCloseTo(fronts[1]!.apex, 4);
    expect(fronts[0]?.shoulder).toBeCloseTo(fronts[1]!.shoulder, 4);
    expect(fronts[0]?.belly).toBeCloseTo(fronts[1]!.belly, 4);
    expect(Number(vessel.facts.Triangles)).toBeLessThan(p.lod === "near" ? 150000 : 85000);
  },
  30000,
);
