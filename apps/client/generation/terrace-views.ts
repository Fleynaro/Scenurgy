import type { Instance, ProjectedMesh } from "@scenurgy/generation-pack";
import { hasVertexAlpha } from "./channels";

type Parts = Instance["meshes"];
export type TerraceViews = Map<Parts, Parts>;
type Lawn = ProjectedMesh & Required<Pick<ProjectedMesh, "surfaceMap" | "colors" | "normals" | "surfaces">>;

// Constrain this fast path to known, rigid, opaque, surveyed soil. An
// unfamiliar stream (stock, motion, wear, highlight, emissive, etc.) must
// not inherit its neighbour's shader or be dropped by concatenation.
const fields = new Set([
  "part", "material", "groundProfile", "roughness", "metallic", "color", "colors",
  "vertexAlpha", "indices", "positions", "normals", "surfaceMap", "surfaces",
]);

function lawn(m: ProjectedMesh): m is Lawn {
  if (m.groundProfile !== "sod" || m.material !== "garden-soil" || !m.part.startsWith("grass") ||
      !m.surfaceMap?.repeatV || m.surfaceMap.alpha || m.surfaceMap.emissionMask ||
      !m.normals || !m.colors || !m.surfaces?.length || !m.indices.length ||
      m.positions.length > 192 || m.indices.length > 288 || hasVertexAlpha(m) ||
      Object.keys(m).some(key => !fields.has(key))) return false;
  let next = 0;
  for (const s of m.surfaces) {
    if (s.firstIndex !== next || s.part !== m.part) return false;
    next += s.indexCount;
  }
  return next === m.indices.length;
}

function footprint(m: Lawn) {
  let l = Infinity, r = -Infinity, near = Infinity, far = -Infinity;
  const p = m.positions;
  for (let j = 0; j < p.length; j += 3) {
    const x = Number(p[j]), z = Number(p[j + 2]);
    l = Math.min(l, x);
    r = Math.max(r, x);
    near = Math.min(near, z);
    far = Math.max(far, z);
  }
  return { l, r, near, far };
}

function joined(a: Float32Array, b: Float32Array) {
  const result = new Float32Array(a.length + b.length);
  result.set(a);
  result.set(b, a.length);
  return result;
}

function pair(a: ProjectedMesh, b: ProjectedMesh): ProjectedMesh | undefined {
  if (!lawn(a) || !lawn(b) || a.part === b.part || a.roughness !== b.roughness ||
      a.metallic !== b.metallic || !a.color.every((c, i) => c === b.color[i])) return;
  const left = a.surfaceMap, right = b.surfaceMap;
  if (left.rgba !== right.rgba || left.width !== right.width || left.height !== right.height ||
      left.grain !== right.grain || left.alphaCutoff !== right.alphaCutoff) return;

  // Do not span the walk between bays, the trimmed end of a corner,
  // or a missing crop. The two strips also share a full X extent, so
  // their union has the same yawed XZ box for the native shadow fit.
  const p = footprint(a), q = footprint(b);
  if (p.l !== q.l || p.r !== q.r || Math.abs(p.far - q.near) > 0.00001) return;
  const indices = new Uint16Array(a.indices.length + b.indices.length);
  indices.set(a.indices);
  for (let k = 0; k < b.indices.length; k++)
    indices[a.indices.length + k] = Number(b.indices[k]) + a.positions.length / 3;
  return {
    ...a,
    part: "terrace-sod-pair",
    positions: joined(a.positions, b.positions),
    normals: joined(a.normals, b.normals),
    colors: joined(a.colors, b.colors),
    surfaceMap: { ...left, uv: joined(left.uv, right.uv) },
    indices,
    // Preserve every original face, order, pick, slot and material label.
    surfaces: [...a.surfaces, ...b.surfaces.map(s => ({ ...s, firstIndex: a.indices.length + s.firstIndex }))],
  };
}

/** @param owner - One immutable occurrence, never its neighbours.
 * @param active - Views owned by this window; released with its lease.
 * @param previous - Retain only the very same native tuple across a rebase.
 * @returns Renderer-only draws. Collision, grass roots, authoring, packet
 * accounting and narrow crops still consume the unmodified native strips. */
export function terraceViews(owner: Instance, active: TerraceViews, previous?: ReadonlyMap<Parts, Parts>): Parts {
  const src = owner.meshes;
  if (owner.providerId !== "base.public-paving" || owner.classId !== "public-paving" ||
      !owner.id.endsWith(":terrace") || owner.params?.layout !== "slab-court" ||
      typeof owner.params.frontWalk !== "number" || owner.context?.region !== "russia" ||
      owner.contact || owner.outlets) return src;
  const found = active.get(src) ?? previous?.get(src);
  if (found) {
    active.set(src, found);
    return found;
  }
  let out: ProjectedMesh[] | undefined;
  for (let j = 0; j < src.length; j++) {
    const a = src[j], b = src[j + 1];
    if (!a) return src;
    const batch = b && pair(a, b);
    if (batch) {
      out ??= src.slice(0, j);
      out.push(batch);
      j++;
    } else out?.push(a);
  }
  if (out) active.set(src, out);
  return out ?? src;
}
