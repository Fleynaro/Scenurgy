import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

type Source = Pick<GalleryMesh, "positions"> & Partial<Pick<GalleryMesh, "indices">>;
/** @param meshes - Either actual optical draws or an unindexed contact soup.
 * @param at - Probe centre in the assembled building frame. @param dir -
 * Unit vector, tested symmetrically in both directions. @param radius - Half
 * span in metres. @returns A two-sided segment–triangle hit, without relying
 * on a portal flag, authored heading convention or local mesh transform. */
export function blocked(meshes: readonly Source[], at: Vec3, dir: Vec3, radius: number) {
  const [x, y, z] = at,
    [dx, dy, dz] = dir;
  for (const { positions: p, indices } of meshes) {
    const count = indices?.length ?? p.length / 3;
    for (let i = 0; i < count; i += 3) {
      const a = 3 * (indices?.[i] ?? i),
        b = 3 * (indices?.[i + 1] ?? i + 1),
        c = 3 * (indices?.[i + 2] ?? i + 2);
      const ax = p[a] ?? NaN,
        ay = p[a + 1] ?? NaN,
        az = p[a + 2] ?? NaN;
      const ux = (p[b] ?? NaN) - ax,
        uy = (p[b + 1] ?? NaN) - ay,
        uz = (p[b + 2] ?? NaN) - az;
      const vx = (p[c] ?? NaN) - ax,
        vy = (p[c + 1] ?? NaN) - ay,
        vz = (p[c + 2] ?? NaN) - az;
      const hx = dy * vz - dz * vy,
        hy = dz * vx - dx * vz,
        hz = dx * vy - dy * vx;
      const determinant = ux * hx + uy * hy + uz * hz;
      if (Math.abs(determinant) < 1e-11) continue;
      const sx = x - ax,
        sy = y - ay,
        sz = z - az;
      const u = (sx * hx + sy * hy + sz * hz) / determinant;
      if (u < -1e-6 || u > 1.000001) continue;
      const qx = sy * uz - sz * uy,
        qy = sz * ux - sx * uz,
        qz = sx * uy - sy * ux;
      const v = (dx * qx + dy * qy + dz * qz) / determinant;
      if (v < -1e-6 || u + v > 1.000001) continue;
      const t = (vx * qx + vy * qy + vz * qz) / determinant;
      if (Math.abs(t) <= radius) return true;
    }
  }
  return false;
}
