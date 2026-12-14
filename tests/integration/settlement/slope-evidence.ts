import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Ray } from "@babylonjs/core/Culling/ray";

/** @param pages - Local-translated, real received packets.
 * @param pitch - Station distance in metres.
 * @returns A sparse, test-only physical/optical cut index; no calls to the
 * procedural elevation model, shape lookup or on-the-fly scene generation. */
export function projection(pages: readonly { mesh: SiteGeometry; offset: Cell }[], pitch: number) {
  const solids = new Map<string, [Vector3, Vector3, Vector3, string][]>();
  const bin = (v: number) => Math.floor(v / pitch);
  const down = new Vector3(0, -1, 0);
  for (const {
    mesh,
    offset: [x, z],
  } of pages)
    for (const b of mesh.batches) {
      const vertex = (i: number) => {
        const p = Vector3.FromArray(b.positions, Number(b.indices[i]) * 3);
        p.x += x;
        p.z += z;
        return p;
      };
      for (const p of b.parts) {
        if (p.owner || !["ground", "bank", "water", "shallows", "cascade"].includes(p.part))
          continue;
        for (let i = p.firstFace * 3; i < (p.firstFace + p.faceCount) * 3; i += 3) {
          const triangle: [Vector3, Vector3, Vector3, string] = [
            vertex(i),
            vertex(i + 1),
            vertex(i + 2),
            p.part,
          ];
          const [a, b, c] = triangle;
          for (let row = bin(Math.min(a.z, b.z, c.z)); row <= bin(Math.max(a.z, b.z, c.z)); row++)
            for (
              let col = bin(Math.min(a.x, b.x, c.x));
              col <= bin(Math.max(a.x, b.x, c.x));
              col++
            ) {
              const key = [col, row].join(":");
              let bucket = solids.get(key);
              if (!bucket) {
                bucket = [];
                solids.set(key, bucket);
              }
              bucket.push(triangle);
            }
        }
      }
    }
  return (x: number, z: number) => {
    const ray = new Ray(new Vector3(x, 90, z), down, 120, 1e-8);
    for (const [a, b, c, part] of solids.get([bin(x), bin(z)].join(":")) ?? []) {
      const hit = ray.intersectsTriangle(a, b, c);
      if (hit) return { y: 90 - hit.distance, part };
    }
    return;
  };
}

/** @param pages - Active windows. @param pitch - Station scale.
 * @param observed - Interior stations whose crowns must all see complete terrain.
 * @returns Independent crown census per signed station at this LOD. */
export function surveyFoliage(
  pages: readonly { mesh: SiteGeometry; offset: Cell }[],
  pitch: number,
  observed = pages,
) {
  const ground = projection(pages, pitch);
  const census = new Map<
    string,
    { low: number; high: number; buried: number; seen: number; wet: number; form: string }
  >();
  for (const {
    mesh,
    offset: [dx, dz],
  } of observed)
    for (const b of mesh.batches) {
      if (b.material !== "leaf") continue;
      const tested = new Set<number>();
      for (const p of b.parts) {
        const [prefix, x, z, form] = p.part.split(":");
        if (prefix !== "plant" || !form || form === "shrub" || form === "tuft") continue;
        if (!x || !z) throw Error("Unaddressed leaf");
        const key = x + ":" + z;
        let row = census.get(key);
        if (!row) {
          row = { low: Infinity, high: -Infinity, buried: 0, seen: 0, wet: 0, form };
          census.set(key, row);
        }
        for (let i = p.firstFace * 3; i < (p.firstFace + p.faceCount) * 3; i++) {
          const ix = Number(b.indices[i]);
          if (tested.has(ix)) continue;
          tested.add(ix);
          const v = Vector3.FromArray(b.positions, ix * 3);
          const hit = ground(v.x + dx, v.z + dz);
          if (!hit) throw Error("Uncovered leaf: " + key);
          const clearance = v.y - hit.y;
          row.low = Math.min(row.low, clearance);
          row.high = Math.max(row.high, clearance);
          if (clearance < -0.001) row.buried++;
          if (hit.part === "water" || hit.part === "shallows" || hit.part === "cascade") row.wet++;
          row.seen++;
        }
      }
    }
  return census;
}
