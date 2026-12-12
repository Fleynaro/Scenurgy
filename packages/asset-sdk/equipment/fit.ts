import type { GalleryMesh } from "../gallery";
import type { AssetSkin } from "../rig";
import type { WearableFitContext } from "./contract";

/** Build a rigid attachment with the same GPU palette convention as skin.
 * @param vertexCount - Number of positions, not scalar components.
 * @param joint - Current palette index returned by context.joint().
 * @returns One independent skin. The three unused lanes address joint zero. */
export function rigidSkin(vertexCount: number, joint: number): AssetSkin {
  if (
    !Number.isSafeInteger(vertexCount) ||
    vertexCount < 1 ||
    vertexCount > 1_000_000 ||
    !Number.isSafeInteger(joint) ||
    joint < 0 ||
    joint >= 8192
  ) {
    throw Error("Invalid rigid attachment size or joint index");
  }
  const indices = new Float32Array(vertexCount * 4);
  const weights = new Float32Array(vertexCount * 4);
  for (let i = 0; i < indices.length; i += 4) {
    indices[i] = joint;
    weights[i] = 1;
  }
  return { indices, weights, morphs: [] };
}

/** Skin-conforming cut from measured, indexed surface owners. Each layer
 * starts at the original skin so changing an inner layer affects clearance
 * without compounding topology or losing sparse shape correctives.
 *
 * @param context - Current admitted provider invocation.
 * @param region - One region declared by the provider.
 * @returns One shell per source owner in the bind frame. Assign a garment
 * material and a semantic part in the provider. Does not infer a watertight
 * volume, simulate cloth or solve self-intersection of concave regions. */
export function fittedShell(context: WearableFitContext, region: string): readonly GalleryMesh[] {
  const offset = context.offset(region);
  if (!Number.isFinite(offset) || offset <= 0) throw Error("No surface separation for " + region);
  return context.meshes(region).map((mesh) => {
    const { part, positions, normals, indices, skin, material, color } = mesh;
    const scale = context.shellScale?.(mesh);
    if (!normals || !skin || normals.length !== positions.length)
      throw Error("Missing normals or skin for " + region);
    const shell = new Float32Array(positions.length);
    for (let i = 0; i < positions.length; i += 3) {
      const nx = normals[i] ?? NaN,
        ny = normals[i + 1] ?? NaN,
        nz = normals[i + 2] ?? NaN;
      const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (!Number.isFinite(length) || length < 1e-8)
        throw Error("Missing surface normal for " + region);
      const d = (offset * (scale?.[i / 3] ?? 1)) / length;
      shell[i] = (positions[i] ?? NaN) + nx * d;
      shell[i + 1] = (positions[i + 1] ?? NaN) + ny * d;
      shell[i + 2] = (positions[i + 2] ?? NaN) + nz * d;
    }
    for (let i = 0; i < indices.length; i += 3)
      if (!outwardTriangle(shell, normals, indices, i))
        throw Error("Folded fitted surface " + region + "/" + part);
    // Pigment, optical slots and fibre charts belong to the skin, not the
    // garment. Keep only the topology, bind attributes and source owner key.
    return { part, fitRegion: region, positions: shell, normals, indices, skin, material, color };
  });
}

/** @param p - Final Float32 bind positions. @param n - Matching outward normals.
 * @param t - Checked vertex index stream. @param i - Start of one triangle.
 * @returns Whether the oriented area agrees with the interpolated normal,
 * as in the asset geometry validator. No winding repair or face deletion. */
export function outwardTriangle(
  p: Float32Array,
  n: Float32Array,
  t: Uint16Array | Uint32Array,
  i: number,
): boolean {
  const a = 3 * (t[i] ?? NaN),
    b = 3 * (t[i + 1] ?? NaN),
    c = 3 * (t[i + 2] ?? NaN);
  const x = (p[b] ?? NaN) - (p[a] ?? NaN),
    y = (p[b + 1] ?? NaN) - (p[a + 1] ?? NaN),
    z = (p[b + 2] ?? NaN) - (p[a + 2] ?? NaN);
  const u = (p[c] ?? NaN) - (p[a] ?? NaN),
    v = (p[c + 1] ?? NaN) - (p[a + 1] ?? NaN),
    w = (p[c + 2] ?? NaN) - (p[a + 2] ?? NaN);
  return (
    (y * w - z * v) * ((n[a] ?? NaN) + (n[b] ?? NaN) + (n[c] ?? NaN)) +
      (z * u - x * w) * ((n[a + 1] ?? NaN) + (n[b + 1] ?? NaN) + (n[c + 1] ?? NaN)) +
      (x * v - y * u) * ((n[a + 2] ?? NaN) + (n[b + 2] ?? NaN) + (n[c + 2] ?? NaN)) >
    0
  );
}
