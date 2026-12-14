import type { AssetRig, MotionVec, GalleryMesh } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import {
  characterEyes,
  charactersManifest,
  linkHuman,
  palette,
  parameters,
} from "@scenurgy/characters-pack";

/** One palette per body; structured clone retains repeated passenger references. */
export interface Performer {
  readonly rig: AssetRig;
  readonly crown: number;
  readonly mesh: GalleryMesh;
  /** A cockpit uses the same retained skin draw, less its final head indices. */
  readonly firstPerson?: { readonly eye: MotionVec; readonly bodyIndices: number };
}

/** @param driver - Whether the occupant is the operator. @param level - Human LOD.
 * @returns Native character mesh with one skin draw instead of a material draw
 * per garment. Preserve pigment in linear space; do not bake illumination or
 * upload the gallery's expressions / motion clip library into every passenger. */
export async function performer(driver: boolean, level: number): Promise<Performer> {
  const p = parameters({
    height: driver ? 1.74 : 1.64,
    legLength: 0.58,
    armLength: 0.68,
    top: driver ? "longSleeve" : "tee",
    topColor: driver ? 0x497fba : 0xd78c45,
    hair: driver ? "swept" : "fringe",
    hairColor: driver ? 0x30251e : 0x80583e,
    femininity: driver ? 0.25 : 0.75,
    bottom: "jeans",
  });
  // Follow the actual semantic hierarchy, not a vertex-height clip: a
  // raised wrist may pass the chin. Teeth, hair and both eyeballs all
  // belong to the same hidden subtree even if they share body materials.
  const parents = new Map<string, string | undefined>();
  const { meshes, rig } = await buildGalleryProvider(
    charactersManifest,
    linkHuman,
    p,
    level,
    1,
    palette(p, level),
    undefined,
    "standard",
    driver
      ? ({ parts }) => {
          for (const { id, parent } of parts) parents.set(id, parent);
        }
      : undefined,
  );
  if (!rig) throw Error("Character cannot be posed");
  const count = meshes.reduce((n, m) => n + m.positions.length / 3, 0);
  const positions = new Float32Array(3 * count),
    normals = new Float32Array(3 * count);
  const colors = new Float32Array(4 * count),
    bones = new Float32Array(4 * count),
    weights = new Float32Array(4 * count);
  const size = meshes.reduce((n, m) => n + m.indices.length, 0);
  const indices = count > 65535 ? new Uint32Array(size) : new Uint16Array(size);
  let start = 0,
    cursor = 0,
    tail = size,
    crown = 0;
  for (const m of meshes) {
    if (!m.normals || !m.skin || (m.opacity ?? 1) !== 1)
      throw Error("Expected opaque skinned character");
    positions.set(m.positions, 3 * start);
    normals.set(m.normals, 3 * start);
    bones.set(m.skin.indices, 4 * start);
    weights.set(m.skin.weights, 4 * start);
    // Stable whole triangles: compact head ranges into the suffix, leaving
    // every motion update and first-person switch free of buffer uploads.
    for (const range of m.surfaces ?? [
      { part: m.part, firstIndex: 0, indexCount: m.indices.length },
    ]) {
      let id: string | undefined = range.part;
      while (id && id !== "head" && id !== "neck") id = parents.get(id);
      const hidden = driver && !!id;
      if (hidden) tail -= range.indexCount;
      let to = hidden ? tail : cursor;
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++)
        indices[to++] = start + (m.indices[i] ?? 0);
      if (!hidden) cursor = to;
    }
    const rgb = m.color.map((c) => Math.pow(c, 2.2));
    for (let i = 0; i < m.positions.length / 3; i++) {
      crown = Math.max(crown, m.positions[i * 3 + 1] ?? 0);
      for (let c = 0; c < 3; c++)
        colors[4 * (start + i) + c] = (rgb[c] ?? 1) * (m.colors?.[4 * i + c] ?? 1);
      colors[4 * (start + i) + 3] = 1;
    }
    start += m.positions.length / 3;
  }
  if (cursor !== tail || (driver && (tail === size || tail === 0)))
    throw Error("Missing driver face partition");
  const eyes = driver && characterEyes(p);
  const eye: MotionVec | undefined = eyes
    ? [
        (eyes.left[0] + eyes.right[0]) / 2,
        (eyes.left[1] + eyes.right[1]) / 2,
        (eyes.left[2] + eyes.right[2]) / 2,
      ]
    : undefined;
  return {
    ...(eye && { firstPerson: { eye, bodyIndices: cursor } }),
    rig: { ...rig, clips: [], expressions: [] },
    crown,
    mesh: {
      part: "occupant",
      material: "fabric",
      color: [1, 1, 1],
      positions,
      normals,
      colors,
      indices,
      skin: { indices: bones, weights, morphs: [] },
    },
  };
}
