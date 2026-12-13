import { createHash } from "node:crypto";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import {
  sitePose,
  sitePedestrian,
  type SitePlacement,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";

/** @param mesh - Actual cold transferred geometry, after world rotation.
 * @param role - Parcel pose. @param axes - X coordinates from real blind caps.
 * @returns Independent half-stride grade and overhead samples on all axes.
 * No sampled data, height functions or local builder from the new provider.
 * Collect physical witnesses from the existing buffers, not route metadata. */
export function traceIncision(mesh: SiteGeometry, role: SitePlacement, axes: readonly number[]) {
  const { size, cellSize } = mesh.coverage;
  const pose = sitePose(role, cellSize);
  const cx = pose.x - (size * cellSize) / 2,
    cz = pose.z - (size * cellSize) / 2;
  const a = (Math.PI * pose.turn) / 2,
    sin = Math.round(Math.sin(a)),
    cos = Math.round(Math.cos(a));
  const hash = createHash("sha256");
  const faces: { p: Vector3; q: Vector3; r: Vector3 }[] = [];
  let neck = Infinity,
    cap = Infinity;
  for (const b of mesh.batches) {
    const point = (i: number) => {
      const id = Number(b.indices[i]) * 3;
      const dx = Number(b.positions[id]) - cx,
        dz = Number(b.positions[id + 2]) - cz;
      return new Vector3(
        dx * cos - dz * sin,
        Number(b.positions[id + 1]) - role.y,
        -sin * dx - cos * dz,
      );
    };
    for (const slot of b.parts) {
      const from = 3 * slot.firstFace,
        to = from + 3 * slot.faceCount;
      if (slot.owner !== role.id || !slot.part.startsWith("passage:")) {
        // Hash dereferenced triangles. A new branch can change old offsets
        // in a batch without moving a single external vertex or material.
        hash
          .update(b.material)
          .update(slot.owner ?? "")
          .update(slot.part);
        for (let i = from; i < to; i++) {
          const k = Number(b.indices[i]);
          hash
            .update(b.positions.subarray(k * 3, k * 3 + 3))
            .update(b.normals.subarray(k * 3, k * 3 + 3))
            .update(b.colors.subarray(k * 4, k * 4 + 4));
        }
        continue;
      }
      for (let i = from; i < to; i += 3) {
        const p = point(i),
          q = point(i + 1),
          r = point(i + 2);
        neck = Math.min(neck, p.z, q.z, r.z);
        if (slot.part.endsWith(":endwall")) cap = Math.min(cap, p.z, q.z, r.z);
        faces.push({ p, q, r });
      }
    }
  }
  const up = Vector3.Up(),
    down = up.negate();
  let head = Infinity,
    rise = 0;
  const all = axes.map((x) => {
    const hits = faces.filter(
      ({ p, q, r }) => Math.max(p.x, q.x, r.x) >= x && Math.min(p.x, q.x, r.x) <= x,
    );
    function reach(z: number, dir: Vector3) {
      const ray = new Ray(new Vector3(x, -3.05, z), dir, 12, 1e-6);
      for (const { p, q, r } of hits) {
        if (z < Math.min(p.z, q.z, r.z) || z > Math.max(p.z, q.z, r.z)) continue;
        const hit = ray.intersectsTriangle(p, q, r);
        if (hit && hit.distance > 0 && hit.distance < ray.length) ray.length = hit.distance;
      }
      if (ray.length >= 12) throw Error("Open or unsupported track");
      return ray.length;
    }
    const line: number[] = [];
    // Start on the transverse landing. The signed frame is in metres;
    // stop just short of the first cap to avoid a tangent edge ray.
    const run = ((role.depth - 1) * cellSize) / 2;
    for (
      let z = neck + (2 * (run - neck - 0.65)) / 13;
      z < cap - 0.35;
      z += sitePedestrian.stepMetres / 2
    ) {
      const lower = reach(z, down),
        prior = line.at(-1);
      head = Math.min(head, lower + reach(z, up));
      if (prior !== undefined) rise = Math.max(rise, Math.abs(lower - prior));
      line.push(lower);
    }
    if (line.length < 100) throw Error("Cut too short for a complete walk");
    return line;
  });
  return { all, head, rise, exterior: hash.digest("hex") };
}
