import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { noise, sat } from "./arbor";
import type { Growth } from "./controls";
import { linear } from "./mesh";

/** Independent in-world controls, not permanent morphology or latitude. */
export type TreeSeason = Readonly<{ winter?: number; snow?: number }>;
export type TreeSeasonSample = Readonly<{ winter: number; snow: number }>;

/** One bounded template key, regardless of an area's smooth interpolation.
 * Explicit zero and omission never fork the existing stock path. Positive
 * values round to the nearest sixteenth; a very light dusting can round out. */
export function treeSeason(season?: TreeSeason): TreeSeasonSample | undefined {
  if (!season) return;
  const read = (n = 0) => {
    if (!Number.isFinite(n) || n < 0 || n > 1) throw RangeError("Invalid tree season fraction");
    return Math.round(16 * n) / 16;
  };
  const winter = read(season.winter),
    snow = read(season.snow);
  if (winter || snow) return { winter, snow };
  return undefined;
}

/** The stock has no evergreen taxonomy. For the temperate-world policy,
 * needle-bearing and pinnate habits retain foliage; warm/cold nursery
 * selection and stock seed never change with an episode of winter. */
export const winterBroadleaf = (p: Growth, s: TreeSeasonSample | undefined): boolean =>
  !!s?.winter && p.needle < 0.5 && p.pinnate <= 0.5;

export const needleSnow = (p: Growth, s: TreeSeasonSample | undefined): boolean =>
  !!s?.snow && p.needle >= 0.5 && p.pinnate <= 0.5;

/** Same wood address at native and survey detail. A larger winter value
 * can remove another occupied spray but cannot bring a fallen one back. */
export function remainsInWinter(p: Growth, i: number, s: TreeSeasonSample): boolean {
  return !winterBroadleaf(p, s) || (s.winter < 1 && noise(p.seed, i, 24681) >= s.winter);
}

function branchPart(part: string) {
  return Number(/^limb-(\d+)(?:-|$)/.exec(part)?.[1] ?? 0);
}

function clipped(mesh: GalleryMesh, p: Growth, s: TreeSeasonSample): GalleryMesh {
  const source = mesh.surfaces;
  if (!source?.length) return mesh;
  const kept = source.filter(
    (r) => !r.part.endsWith("-fan") || remainsInWinter(p, branchPart(r.part), s),
  );
  if (kept.length === source.length) return mesh;
  const count = mesh.positions.length / 3,
    remap = new Int32Array(count).fill(-1);
  let indices = 0;
  for (const r of kept) {
    indices += r.indexCount;
    for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++)
      remap[Number(mesh.indices[i])] = 0;
  }
  let vertices = 0;
  for (let i = 0; i < count; i++) if (remap[i] === 0) remap[i] = vertices++;
  const positions = new Float32Array(vertices * 3);
  const normals = mesh.normals ? new Float32Array(vertices * 3) : undefined;
  const colors = mesh.colors ? new Float32Array(vertices * 4) : undefined;
  const uv = mesh.surfaceMap ? new Float32Array(vertices * 2) : undefined;
  for (let i = 0; i < count; i++) {
    const j = Number(remap[i]);
    if (j < 0) continue;
    positions.set(mesh.positions.subarray(i * 3, i * 3 + 3), j * 3);
    if (normals && mesh.normals) normals.set(mesh.normals.subarray(i * 3, i * 3 + 3), j * 3);
    if (colors && mesh.colors) colors.set(mesh.colors.subarray(i * 4, i * 4 + 4), j * 4);
    if (uv && mesh.surfaceMap) uv.set(mesh.surfaceMap.uv.subarray(i * 2, i * 2 + 2), j * 2);
  }
  // Never submit unused card vertices: a missing leaf cannot be picked or
  // leave a hidden shadow. The resolver retains the original lease bounds.
  const compact = vertices <= 65535 ? new Uint16Array(indices) : new Uint32Array(indices);
  let cursor = 0;
  const surfaces = kept.map((r) => {
    const firstIndex = cursor;
    for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++)
      compact[cursor++] = Number(remap[Number(mesh.indices[i])]);
    return { ...r, firstIndex };
  });
  return {
    ...mesh,
    positions,
    ...(normals && { normals }),
    ...(colors && { colors }),
    ...(uv && mesh.surfaceMap && { surfaceMap: { ...mesh.surfaceMap, uv } }),
    indices: compact,
    surfaces,
  };
}

/** Intrinsic reflectance only. Wet pockets cling to upward needle sprays,
 * not trunks, horizontal world elevation or screen-space crests.
 * Interpolate a coarse field so tessellation does not sprinkle white noise. */
export function snowNeedles(
  p: Growth,
  amount: number,
  positions: Float32Array,
  normals: Float32Array,
  colors: Float32Array,
  i: number,
) {
  const xyz = i * 3,
    rgba = i * 4;
  const x = Number(positions[xyz]) * 0.7;
  const z = Number(positions[xyz + 2]) * 0.7;
  const y = Number(positions[xyz + 1]);
  const a = Math.floor(x),
    b = Math.floor(z),
    f = x - a,
    g = z - b;
  const grain = (x: number, z: number) =>
    noise(p.seed, x + 257 * z, 8057 + Math.floor(y * 0.52));
  const d =
    (grain(a, b) * (1 - f) + grain(a + 1, b) * f) * (1 - g) +
    (grain(a, b + 1) * (1 - f) + grain(a + 1, b + 1) * f) * g;
  const upper = sat(Number(normals[xyz + 1]));
  const coat = amount * upper * sat(2.5 * (d - 1 + 0.75 * amount)) * 0.84;
  if (coat <= 0) return;
  for (let c = 0; c < 3; c++) {
    const value = Number(colors[rgba + c]);
    colors[rgba + c] = value + (0.81 + c * 0.031 - value) * coat;
  }
}

function dress(mesh: GalleryMesh, p: Growth, state: TreeSeasonSample): GalleryMesh {
  if (!mesh.normals || !mesh.colors || !mesh.surfaces?.some((r) => r.part.endsWith("-fan")))
    return mesh;
  const applied = new Uint8Array(mesh.positions.length / 3);
  const colors = mesh.colors.slice();
  const fall = needleSnow(p, state) ? undefined : linear(p.fall);
  for (const range of mesh.surfaces) {
    if (!range.part.endsWith("-fan")) continue;
    for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
      const vertex = Number(mesh.indices[i]);
      if (!applied[vertex]) {
        applied[vertex] = 1;
        if (!fall) snowNeedles(p, state.snow, mesh.positions, mesh.normals, colors, vertex);
        else
          for (let channel = 0; channel < 3; channel++) {
            const at = 4 * vertex + channel;
            const value = Number(colors[at]);
            colors[at] = value + (Number(fall[channel]) - value) * 0.72 * state.winter;
          }
      }
    }
  }
  return { ...mesh, colors };
}

/** Project a single existing build. No duplicate woody construction,
 * texture, collision claim, or provider-specific metadata is added. */
export function projectTreeSeason(
  base: GalleryModel,
  p: Growth,
  season?: TreeSeason,
): GalleryModel {
  const s = treeSeason(season);
  if (!s || (!winterBroadleaf(p, s) && !needleSnow(p, s))) return base;
  const meshes = base.meshes.map((m) =>
    dress(winterBroadleaf(p, s) ? clipped(m, p, s) : m, p, s),
  );
  if (meshes.every((m, i) => m === base.meshes[i])) return base;
  return {
    ...base,
    meshes,
    facts: {
      ...base.facts,
      "Visible parts": meshes.reduce((n, m) => n + (m.surfaces?.length ?? 0), 0),
      Triangles: meshes.reduce((n, m) => n + m.indices.length / 3, 0),
    },
  };
}
