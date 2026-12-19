import { expect, it } from "vitest";
import { controlContacts } from "./republic-control-contact";
import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector";
import {
  eta2Gallery,
  eta2FlightGallery,
} from "../../../asset-packs/star-wars/spacecraft/ships/eta-2-jedi-starfighter/gallery";
import { nimbusGallery } from "../../../asset-packs/star-wars/spacecraft/ships/alpha3-vwing/gallery";
import { delta7Gallery } from "../../../asset-packs/star-wars/spacecraft/ships/delta-7/gallery";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
type Tri = readonly [Vec3, Vec3, Vec3];
type Surface = { name: string; tris: Tri[] };
function surfaces(m: GalleryModel, includeGlass = false): Surface[] {
  const result: Surface[] = [];
  for (const z of m.meshes) {
    if ((!includeGlass && (z.opacity ?? 1) < 0.9) || z.background) continue;
    const point = (n: number): Vec3 => [
      z.positions[n * 3]!,
      z.positions[n * 3 + 1]!,
      z.positions[n * 3 + 2]!,
    ];
    for (const s of z.surfaces ?? [{ part: z.part, firstIndex: 0, indexCount: z.indices.length }]) {
      const rec: Surface = { name: s.part, tris: [] };
      for (let j = s.firstIndex; j < s.firstIndex + s.indexCount; j += 3)
        rec.tris.push([point(z.indices[j]!), point(z.indices[j + 1]!), point(z.indices[j + 2]!)]);
      result.push(rec);
    }
  }
  return result;
}
// Intersect an entire opaque triangle with the open pyramid between the
// pilot eye and all four corners of the visible glass. A sliver that crosses
// the display between sample rays is an occlusion too; trim touching edges
// and coplanar seams by 0.02 mm, not by the width of a physical bezel.
function aperture(rows: Surface[], eye: Vec3) {
  const raw = rows.flatMap((r) => r.tris.flat()),
    points = Array.from(new Map(raw.map((p) => [p.join(","), p])).values());
  expect(points).toHaveLength(4);
  const mid = mix(
    points[0]!,
    points.reduce(
      (best, p) =>
        dot(sub(p, points[0]!), sub(p, points[0]!)) >
        dot(sub(best, points[0]!), sub(best, points[0]!))
          ? p
          : best,
      points[0]!,
    ),
    0.5,
  );
  const ux = sub(points[0]!, mid),
    normal = cross(sub(raw[1]!, raw[0]!), sub(raw[2]!, raw[0]!)),
    v = cross(normal, ux),
    angle = (p: Vec3) =>
      Math.atan2(dot(sub(p, mid), v) / (Math.hypot(...normal) || 1), dot(sub(p, mid), ux));
  points.sort((a, b) => angle(a) - angle(b));
  const depth = dot(normal, sub(mid, eye));
  const planes = points.map((a, i) => {
    const n = cross(sub(a, eye), sub(points[(i + 1) % 4]!, eye)),
      scale = Math.sign(dot(n, sub(mid, eye))) / Math.hypot(...n);
    return (p: Vec3) => dot(n, sub(p, eye)) * scale - 0.00002;
  });
  planes.push(
    (p) => dot(normal, sub(p, eye)) / depth - 0.00002,
    (p) => 1 - dot(normal, sub(p, eye)) / depth - 0.00002,
  );
  return (tri: Tri) => {
    let polygon: readonly Vec3[] = tri;
    for (const distance of planes) {
      const d = polygon.map(distance);
      if (d.every((x) => x <= 0)) return false;
      if (d.every((x) => x >= 0)) continue;
      const out: Vec3[] = [];
      for (let i = 0; i < polygon.length; i++) {
        const j = (i + 1) % polygon.length,
          a = polygon[i]!,
          b = polygon[j]!,
          da = d[i]!,
          db = d[j]!;
        if (da >= 0) out.push(a);
        if (da >= 0 !== db >= 0) out.push(mix(a, b, da / (da - db)));
      }
      polygon = out;
      if (polygon.length < 3) return false;
    }
    return polygon.some(
      (p, i) =>
        i > 1 &&
        Math.hypot(...cross(sub(p, polygon[0]!), sub(polygon[i - 1]!, polygon[0]!))) > 1e-10,
    );
  };
}
function glass(all: Surface[]) {
  const result = new Map<string, Surface[]>();
  for (const r of all.filter((s) => s.name.includes(".live.screen.")))
    result.set(r.name, [...(result.get(r.name) ?? []), r]);
  return result;
}
function articulated(moving: Surface[], angles: readonly number[]): Surface[] {
  const vertices = moving.flatMap((r) => r.tris.flat()),
    field = (n: number) => vertices.map((p) => p[n]!),
    pivot = new Vector3(
      (Math.min(...field(0)) + Math.max(...field(0))) / 2,
      Math.min(...field(1)),
      (Math.min(...field(2)) + Math.max(...field(2))) / 2,
    );
  const q = Quaternion.RotationYawPitchRoll(angles[1]!, angles[0]!, angles[2]!);
  const rotate = (p: Vec3): Vec3 => {
    const x = new Vector3(...p).subtract(pivot);
    x.rotateByQuaternionToRef(q, x);
    x.addInPlace(pivot);
    return [x.x, x.y, x.z];
  };
  return moving.map((r) => ({
    name: r.name,
    tris: r.tris.map((t) => [rotate(t[0]), rotate(t[1]), rotate(t[2])] as const),
  }));
}
// The four installation cards expose different seat scales. Keep the actual eye
// and articulated controls aligned at both rail end stops as well as at centre.
for (const [name, card, count, seatParameter, positions] of [
  ["actis-source", eta2Gallery, 2, "seatSlide", [-35, 0, 55]],
  ["actis-flight", eta2FlightGallery, 2, "seatSlide", [-35, 0, 55]],
  ["aethersprite", delta7Gallery, 3, "slide", [-0.09, 0, 0.1]],
  ["nimbus", nimbusGallery, 3, "slide", [-55, 0, 55]],
] as const)
  for (const travel of positions)
    it(
      "keeps all complete illuminated faces and moving controls clear for " +
        name +
        " at seat " +
        travel,
      async () => {
        const m = await card.buildGeometry!(
            {
              ...card.presets[0]!.values,
              detailedCockpit: true,
              lod: "near",
              [seatParameter]: travel,
            },
            { geometryQuality: "ultra" },
          ),
          eye = m.cameraLocations!.find((c) => c.id.endsWith("-instruments"))!.eye,
          all = surfaces(m),
          faces = glass(all);
        expect(faces.size).toBe(count);
        const optics = [...faces].map(([label, rows]) => ({ label, blocks: aperture(rows, eye) }));
        for (const { label, blocks } of optics) {
          const hits = all
            .filter((r) => r.name !== label && r.tris.some(blocks))
            .map((r) => r.name);
          expect([...new Set(hits)], label).toEqual([]);
        }
        // Looking about changes the projection, not the eye. Test the swept handle
        // envelope at neutral and opposing, simultaneous full input combinations.
        const reports = new Set<string>();
        for (const kind of ["stick", "throttle"] as const) {
          const moving = all.filter((r) => r.name.includes(".live." + kind));
          expect(moving.length).toBeGreaterThan(0);
          const collisions = controlContacts(
            surfaces(m, true).filter((r) => !r.name.includes(".live." + kind)),
            moving,
          );
          const angles: number[][] = [];
          if (kind === "stick")
            for (const pitch of [-1, 0, 1])
              for (const yaw of [-1, 0, 1])
                for (const roll of [-1, 0, 1])
                  angles.push([pitch * 0.3, roll * 0.15, yaw * 0.28 + roll * 0.18]);
          else for (const throttle of [-0.12, 0, 0.53]) angles.push([throttle, 0, 0]);
          for (const a of angles) {
            const moved = articulated(moving, a);
            for (const problem of collisions(moved)) reports.add(problem);
            for (const { label, blocks } of optics) {
              const hits = moved.filter((r) => r.tris.some(blocks)).map((r) => r.name);
              expect(hits, label + " obscured at " + a.join(",")).toEqual([]);
            }
          }
        }
        expect([...reports].sort(), name).toEqual([]);
      },
      60000,
    );
