import type { GalleryMesh } from "@scenurgy/asset-sdk";
/** Source-authored normal transport for independent per-triangle UV charts.
 * A vanilla ComputeNormals on split charts necessarily returns flat normals.
 * Reconstruct smoothing groups only where both the position AND the original
 * normal match, retaining real creases and UV/material seams. Other topologies
 * keep their existing renderer path. No position or mesh index is touched. */
export function chartNormalTransport(mesh: GalleryMesh) {
  const p = mesh.positions,
    n = mesh.normals,
    indices = mesh.indices,
    count = p.length / 3;
  if (!n || indices.length !== count || !indices.every((v, i) => v === i)) return undefined;
  const map = new Map<string, number>(),
    ids = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    const k = i * 3,
      key = [p[k], p[k + 1], p[k + 2], n[k], n[k + 1], n[k + 2]].join("/");
    let id = map.get(key);
    if (id === undefined) {
      id = map.size;
      map.set(key, id);
    }
    ids[i] = id;
  }
  // Rest area vectors (twice triangle area, in square metres) are also the
  // weights by which a large face influences a shared vertex more than a sliver.
  const normal = (a: Float32Array, k: number) => {
    const x1 = a[k + 3]! - a[k]!,
      y1 = a[k + 4]! - a[k + 1]!,
      z1 = a[k + 5]! - a[k + 2]!;
    const x2 = a[k + 6]! - a[k]!,
      y2 = a[k + 7]! - a[k + 1]!,
      z2 = a[k + 8]! - a[k + 2]!;
    return [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2] as const;
  };
  const field = new Float64Array((count / 3) * 4),
    sum = new Float64Array(map.size * 4);
  for (let tri = 0; tri < count / 3; tri++) {
    const [x, y, z] = normal(p, tri * 9),
      m = Math.hypot(x, y, z);
    if (m > 1e-14) field.set([x / m, y / m, z / m, m], tri * 4);
  }
  return (q: Float32Array, out: Float32Array) => {
    sum.fill(0);
    out.set(n);
    for (let tri = 0; tri < count / 3; tri++) {
      const k = 4 * tri,
        w = field[k + 3]!;
      if (w < 1e-14) continue;
      const [x, y, z] = normal(q, tri * 9),
        s = Math.hypot(x, y, z);
      if (s < 1e-14) continue;
      const fx = field[k]!,
        fy = field[k + 1]!,
        fz = field[k + 2]!,
        tx = x / s,
        ty = y / s,
        tz = z / s;
      const vx = fy * tz - fz * ty,
        vy = fz * tx - fx * tz,
        vz = fx * ty - fy * tx;
      const den = 1 + fx * tx + fy * ty + fz * tz;
      if (den < 1e-6) continue;
      for (let j = 0; j < 3; j++) {
        const v = tri * 3 + j,
          base = v * 3,
          g = ids[v]! * 4;
        const nx = n[base]!,
          ny = n[base + 1]!,
          nz = n[base + 2]!;
        const ax = vy * nz - vz * ny,
          ay = vz * nx - vx * nz,
          az = vx * ny - vy * nx;
        // Rodrigues in the cross-product form: v' = v + [K]v + [K]^2v/(1+c).
        sum[g] = sum[g]! + w * (ax + (vy * az - vz * ay) / den);
        sum[g + 1] = sum[g + 1]! + w * (ay + (vz * ax - vx * az) / den);
        sum[g + 2] = sum[g + 2]! + w * (az + (vx * ay - vy * ax) / den);
        sum[g + 3] = sum[g + 3]! + w;
      }
    }
    for (let v = 0; v < count; v++) {
      const g = ids[v]! * 4,
        k = v * 3,
        w = sum[g + 3]!;
      if (w <= 1e-14) continue;
      const x = n[k]! + sum[g]! / w,
        y = n[k + 1]! + sum[g + 1]! / w,
        z = n[k + 2]! + sum[g + 2]! / w;
      const m = Math.hypot(x, y, z);
      if (m > 1e-8) {
        out[k] = x / m;
        out[k + 1] = y / m;
        out[k + 2] = z / m;
      }
    }
  };
}
