import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Surface, VectorMap, XZ } from "../contracts";
import type { RoadPiece } from "./types";

// Match the maximum Routes station pitch. Survey an absolute lattice, not
// a grid anchored at some page's centre or along a particular street. Two
// independently requested kerbs then agree at both edges of a skew mouth.
const pitch = 2;

/** @param map - Local vector window before street projection.
 * @param surface - The same additive field used for the residential terrain.
 * @returns A job-local evaluator. No field, mesh copies or extra terrain
 * probes are allocated on the standard level-city path. */
export function streetGrade(map: VectorMap, surface: Surface) {
  const lift = surface.urbanLiftAt;
  if (!lift || (!map.context?.urbanRelief && !map.features.some((f) => f.context?.urbanRelief)))
    return;
  const columns = new Map<number, Map<number, number>>();
  const height = (x: number, z: number) => {
    let col = columns.get(x);
    if (!col) {
      col = new Map();
      columns.set(x, col);
    }
    let y = col.get(z);
    if (y === undefined) {
      y = lift({ x: x * pitch, z: z * pitch });
      col.set(z, y);
    }
    return y;
  };
  function sample(x: number, z: number) {
    const i = Math.floor(x / pitch),
      j = Math.floor(z / pitch);
    const u = x / pitch - i,
      v = z / pitch - j;
    const a = height(i, j),
      b = height(i + 1, j),
      c = height(i, j + 1),
      d = height(i + 1, j + 1);
    const e = a + (b - a) * u,
      f = c + (d - c) * u;
    return {
      y: e + (f - e) * v,
      dx: ((1 - v) * (b - a) + v * (d - c)) / pitch,
      dz: (f - e) / pitch,
    };
  }
  const at = (p: XZ) => sample(p.x, p.z).y;
  /** @param piece - One trimmed owner before its additive terrain fit.
   * @returns Eligibility to inspect (not grant) native standing water.
   * Keep the major-corridor, tram, junction and deck exclusions. A circle
   * around the full local section plus the longest 32 m bank approach
   * conservatively protects both signed ends, even on an oblique reach. */
  function localBed(piece: RoadPiece) {
    const { route, classId, at } = piece;
    const link = route.links[0];
    if (classId !== "road" || route.links.length !== 1 || !link || link.width >= 17 ||
        link.use || link.bend || link.crossing || link.deck || link.transitOnly ||
        route.tram?.length || route.turnHeads?.length) return false;
    const a = route.nodes[link.from], b = route.nodes[link.to];
    if (!a || !b || a.y !== b.y) return false;
    const reach = Math.max(Math.hypot(a.x, a.z), Math.hypot(b.x, b.z)) + link.width / 2;
    return surface.wetDistance(at) > reach + 32;
  }

  // The entire section, stripes, posts and walkway have to observe the
  // same frame. Moving only the centreline would leave a gap across its
  // width. Never edit the provider's prototype buffers or surface ranges.
  function fit(piece: RoadPiece, meshes: readonly GalleryMesh[]) {
    const center = piece.at,
      dy = at(center);
    const c = Math.cos(piece.yaw),
      s = Math.sin(piece.yaw);
    let peak = 0;
    // Hold water out of lifting and the slope statistic entirely. The native
    // road draw includes each rut's rim, skirt and floor at every LOD. Unlike
    // a centre or endpoint check, the existing fit sees both edges and all
    // intervening stations. Any change drains this entire owner, never one
    // triangle of a pool. No extra lift samples or contact edits.
    let water = false, bed = false, shifted = false;
    const fitted = meshes.map((mesh) => {
      if (mesh.material === "routes:puddle") {
        water = true;
        return mesh;
      }
      let positions: Float32Array | undefined, normals: Float32Array | undefined;
      const p = mesh.positions;
      for (let i = 0; i < p.length; i += 3) {
        const x = Number(p[i]),
          z = Number(p[i + 2]);
        const h = sample(center.x + c * x + s * z, center.z - s * x + c * z);
        if (h.y === dy && !h.dx && !h.dz) continue;
        positions ??= p.slice();
        positions[i + 1] = Number(p[i + 1]) + h.y - dy;
        peak = Math.max(peak, h.dx * h.dx + h.dz * h.dz);
        if (!mesh.normals) continue;
        // Inverse transpose of the vertical displacement, expressed
        // in the occurrence frame: vertical faces stay vertical.
        normals ??= mesh.normals.slice();
        const ny = Number(normals[i + 1]);
        const nx = Number(normals[i]) - ny * (c * h.dx - s * h.dz);
        const nz = Number(normals[i + 2]) - ny * (s * h.dx + c * h.dz);
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        normals[i] = nx / len;
        normals[i + 1] = ny / len;
        normals[i + 2] = nz / len;
      }
      if (mesh.material === "routes:road") {
        bed = true;
        if (positions) shifted = true;
      }
      return positions ? { ...mesh, positions, ...(normals && { normals }) } : mesh;
    });
    const output = water && (!bed || shifted || dy !== 0)
      ? fitted.filter((mesh) => mesh.material !== "routes:puddle")
      : fitted;
    return { meshes: output, at: { ...center, y: center.y + dy }, grade: Math.sqrt(peak) };
  }
  return { at, fit, localBed };
}
export type StreetGrade = ReturnType<typeof streetGrade>;
