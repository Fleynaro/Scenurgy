import { createHash } from "node:crypto";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Ray } from "@babylonjs/core/Culling/ray";
import type { SiteGeometry } from "@scenurgy/settlement-pack";

const down = new Vector3(0, -1, 0);

/** @param mesh - Unmodified transferred buffers.
 * @param dx - Offset relative to the test window, never a distant Float32.
 * @param dz - Measured local offset of the first block centre.
 * @returns Physical faces and uncovered edges. No calls to the provider's
 * sampler, choice of diagonal, interpolation or tree-generation code. */
export function substrate(mesh: SiteGeometry, dx = 0, dz = 0) {
  const residual = new Map<string, number>(),
    feet = new Map<string, Vector3>();
  const ground = createHash("sha256"),
    fixed = createHash("sha256");
  const facets: { a: Vector3; b: Vector3; c: Vector3 }[] = [];
  function edge(a: string, b: string) {
    const key = a < b ? a + "|" + b : b + "|" + a;
    const n = (residual.get(key) ?? 0) + (a < b ? 1 : -1);
    if (n) residual.set(key, n);
    else residual.delete(key);
  }
  let area = 0;
  for (const batch of mesh.batches) {
    const pos = (i: number) => {
      const p = Vector3.FromArray(batch.positions, 3 * Number(batch.indices[i]));
      p.x += dx;
      p.z += dz;
      return p;
    };
    const axis = (i: number) => Vector3.FromArray(batch.normals, 3 * Number(batch.indices[i]));
    for (const part of batch.parts) {
      const start = part.firstFace * 3,
        end = start + 3 * part.faceCount;
      if (!part.owner && part.part.startsWith("plant:") && part.part.endsWith(":stem")) {
        // The visible collar is the first ring above the below-grade cap.
        // Intersect its radial normals, not the centroid: fluting deforms
        // the radii unequally, and both LODs use their own radial scale.
        const levels = new Set<number>();
        for (let i = start; i < end; ++i) levels.add(pos(i).y);
        const y = Array.from(levels).sort((a, b) => a - b)[1];
        let a: Vector3 | undefined, u: Vector3 | undefined;
        for (let i = start; i < end; ++i) {
          const b = pos(i),
            v = axis(i);
          if (b.y !== y) continue;
          if (!a || !u) {
            a = b;
            u = v;
            continue;
          }
          const det = u.x * v.z - u.z * v.x;
          if (Math.abs(det) < 0.2) continue;
          const s = ((b.x - a.x) * v.z - (b.z - a.z) * v.x) / det;
          feet.set(part.part, a.add(u.scale(s)));
          break;
        }
        if (!feet.has(part.part)) throw Error("Missing trunk collar");
      }
      if (!part.owner && (part.part.startsWith("plant:") || part.part.startsWith("outcrop:")))
        continue;
      const land = !part.owner && (part.part === "ground" || part.part === "bank");
      const hash = land && part.part === "ground" ? ground : fixed;
      hash
        .update(batch.material)
        .update(part.owner ?? "")
        .update(part.part);
      for (let i = start; i < end; ++i) {
        const offset = Number(batch.indices[i]);
        hash.update(batch.positions.subarray(offset * 3, offset * 3 + 3));
        hash.update(batch.normals.subarray(offset * 3, offset * 3 + 3));
        hash.update(batch.colors.subarray(offset * 4, offset * 4 + 4));
        if (!land || i % 3 !== 0) continue;
        const a = pos(i),
          b = pos(i + 1),
          c = pos(i + 2);
        const projected = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
        if (!(projected > 0)) throw Error("Inverted grade");
        area += projected * 0.5;
        const pa = a.asArray().join(","),
          pb = b.asArray().join(","),
          pc = c.asArray().join(",");
        edge(pa, pb);
        edge(pb, pc);
        edge(pc, pa);
        facets.push({ a, b, c });
      }
    }
  }
  const at = (x: number, z: number) => {
    // Never extrapolate the first triangle beyond its own diagonal; the
    // Babylon picking default tolerates 0.001 barycentric overshoot.
    const probe = new Ray(new Vector3(x, 80, z), down, 100, 1e-10);
    for (const { a, b, c } of facets) {
      if (
        x < Math.min(a.x, b.x, c.x) ||
        z < Math.min(a.z, b.z, c.z) ||
        x > Math.max(a.x, b.x, c.x) ||
        z > Math.max(a.z, b.z, c.z)
      )
        continue;
      const hit = probe.intersectsTriangle(a, b, c);
      if (hit) return 80 - hit.distance;
    }
    return undefined;
  };
  return {
    residual,
    area,
    feet,
    at,
    facets,
    ground: ground.digest("hex"),
    fixed: fixed.digest("hex"),
  };
}

/** @param land - Ordered ground and bank faces dereferenced from the render lease.
 * @param contacts - Actual unowned contact input; includes independent rigid
 * objects such as stems and boulders. @returns Number of consecutive land
 * triangles recovered as a subsequence, with bit-identical winding and coordinates. */
export function matchingFaces(
  land: Pick<ReturnType<typeof substrate>, "facets">,
  contacts: {
    readonly positions: Float32Array;
    readonly indices: Uint16Array | Uint32Array;
  },
) {
  const { positions, indices } = contacts;
  function equal(k: number, p: Vector3) {
    const i = Number(indices[k]) * 3;
    return positions[i] === p.x && positions[i + 1] === p.y && positions[i + 2] === p.z;
  }
  let matched = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const f = land.facets[matched];
    if (!f) break;
    if (equal(i, f.a) && equal(i + 1, f.b) && equal(i + 2, f.c)) matched++;
  }
  return matched;
}
