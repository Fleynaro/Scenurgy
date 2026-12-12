import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect } from "vitest";
import type { SiteGeometry, SitePlacement, SitePlan } from "@scenurgy/settlement-pack";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";

type Triangle = readonly [Vector3, Vector3, Vector3];
function* faces(mesh: SiteGeometry, owner: string | null, part?: string) {
  for (const b of mesh.batches)
    for (const r of b.parts) {
      if (r.owner !== owner || (part !== undefined && r.part !== part)) continue;
      const at = (i: number) => {
        const v = b.indices[i];
        if (v === undefined) throw Error("Invalid index");
        return Vector3.FromArray(b.positions, 3 * v);
      };
      for (let i = 3 * r.firstFace; i < 3 * (r.firstFace + r.faceCount); i += 3) {
        const vertices: Triangle = [at(i), at(i + 1), at(i + 2)];
        yield { vertices, material: b.material, part: r.part };
      }
    }
}

/** Compare oriented triangles, not global offsets: an extension is allowed to
 * append branch arms and therefore shift all subsequent draw ranges. */
function signatures(mesh: SiteGeometry, owner: string | null) {
  return [...faces(mesh, owner, owner === null ? "path" : undefined)].map((t) =>
    [t.part, t.material, ...t.vertices.flatMap((v) => v.asArray())].join(","),
  );
}

/** @param prior - Original indexed geometry. @param next - Reopened expansion.
 * @param bodies - Every retained owner; transfer cannot replace its mesh. */
export function retained(
  prior: SiteGeometry,
  next: SiteGeometry,
  bodies: readonly SitePlacement[],
) {
  for (const p of bodies) {
    const was = signatures(prior, p.id);
    expect(was.length).toBeGreaterThan(0);
    expect(signatures(next, p.id)).toEqual(was);
  }
  const paving = signatures(prior, null),
    now = signatures(next, null);
  expect(paving.length).toBeGreaterThan(0);
  expect(now.length).toBeGreaterThan(paving.length);
  for (const triangle of paving) {
    const i = now.indexOf(triangle);
    if (i < 0) throw Error("A prior path face was displaced");
    now.splice(i, 1);
  }
}

/** @param mesh - Actual material and attribution streams, not stock bounds.
 * @param plan - Placement and survey origin. @param host - Accepted under this lock.
 * @returns Measured drop at the parcel and maximum grade-induced capsule lift. */
export function examine(mesh: SiteGeometry, plan: SitePlan, host: SitePlacement) {
  const step = plan.cellSize,
    centre = (i: number) => (i + 0.5 - plan.size / 2) * step,
    x = centre(host.at[0]),
    z = centre(host.at[1]);
  const [dx, dz] = (
    [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ] as const
  )[host.turn];
  const threshold = [...faces(mesh, host.id, "threshold")],
    path = [...faces(mesh, null, "path")],
    floor = [...faces(mesh, host.id, "floor")];
  const height = (rows: typeof floor, x: number, z: number) => {
    const ray = new Ray(new Vector3(x, host.y + 0.6, z), Vector3.Down(), 0.9);
    let distance = Infinity;
    for (const { vertices } of rows) {
      const hit = ray.intersectsTriangle(...vertices);
      if (hit && hit.distance >= 0) distance = Math.min(distance, hit.distance);
    }
    if (!Number.isFinite(distance)) throw Error("Missing intended support");
    return ray.origin.y - distance;
  };
  for (const child of plan.placed.filter((p) => p.bay?.owner === host.id)) {
    const vertices = [...faces(mesh, child.id)].flatMap((t) => t.vertices);
    const foot = vertices.reduce((a, b) => (a.y < b.y ? a : b));
    expect(height(floor, foot.x, foot.z)).toBeCloseTo(foot.y, 5);
    const sides = vertices.map((v) => dz * (v.x - x) - dx * (v.z - z));
    expect(Math.max(...sides) <= -0.55 || Math.min(...sides) >= 0.55).toBe(true);
  }
  // Sample both flanks of the actual joined opening. Extrapolate from real
  // intersections on either side instead of testing a shared triangle edge,
  // whose winding can make exact boundary hits backend dependent.
  const rim = (host.depth * step) / 2;
  let lift = 0,
    gap = 0,
    kink = 0;
  for (const offset of [-0.24, 0.24]) {
    const sample = (rows: typeof floor, d: number) =>
      height(rows, x + dx * (rim + d) + dz * offset, z + dz * (rim + d) - dx * offset);
    const a = sample(threshold, -0.02),
      b = sample(threshold, -0.16),
      c = sample(path, 0.02),
      d = sample(path, 0.16);
    const inner = (b - a) / 0.14,
      outer = (c - d) / 0.14;
    gap = Math.max(gap, Math.abs(a - 0.02 * inner - (c + 0.02 * outer)));
    kink = Math.max(kink, Math.abs(inner - outer));
    lift = Math.max(lift, siteWalker.radius * (Math.hypot(1, inner) - 1));
    if (host.pavedEntry) {
      const stride = siteWalker.stepMetres / 2;
      expect(inner).toBeGreaterThan(0);
      expect(lift + stride * inner).toBeLessThan(stride * siteWalker.maxGrade);
    }
  }
  return { lift, gap, kink };
}
