import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
type Face = { a: Vec3; b: Vec3; c: Vec3; id: string };
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Double-sided pilot-to-phosphor segment; skin thickness at a mount is not
 * a reason to dismiss a real occluder. Both triangle halves must be visible. */
export function occludedInstruments(meshes: readonly GalleryMesh[], origin: Vec3) {
  const fs: Face[] = [];
  for (const m of meshes) {
    if (m.opacity !== undefined && m.opacity < 0.65) continue;
    const pt = (i: number): Vec3 => [
      m.positions[3 * i]!,
      m.positions[3 * i + 1]!,
      m.positions[3 * i + 2]!,
    ];
    for (const r of m.surfaces ?? [])
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i += 3)
        fs.push({
          a: pt(m.indices[i]!),
          b: pt(m.indices[i + 1]!),
          c: pt(m.indices[i + 2]!),
          id: r.part,
        });
  }
  const hits = new Set<string>();
  for (const tri of fs.filter((t) => t.id.startsWith("live.screen."))) {
    const at: Vec3 = [
      (tri.a[0] + tri.b[0] + tri.c[0]) / 3,
      (tri.a[1] + tri.b[1] + tri.c[1]) / 3,
      (tri.a[2] + tri.b[2] + tri.c[2]) / 3,
    ];
    const dir = sub(at, origin);
    for (const f of fs) {
      if (f.id === tri.id) continue;
      const e1 = sub(f.b, f.a),
        e2 = sub(f.c, f.a),
        h = cross(dir, e2),
        det = dot(e1, h);
      if (Math.abs(det) < 1e-10) continue;
      const s = sub(origin, f.a),
        u = dot(s, h) / det;
      if (u < 0 || u > 1) continue;
      const q = cross(s, e1),
        v = dot(dir, q) / det;
      if (v < 0 || u + v > 1) continue;
      const t = dot(e2, q) / det;
      if (t > 1e-5 && t < 0.9999) hits.add(tri.id + " behind " + f.id);
    }
  }
  return [...hits];
}
