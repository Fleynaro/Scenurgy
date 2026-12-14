import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";

// Inspect the actual transferred skin. A picture or coincident bind boxes
// would miss a gap that appears only once the mouth starts to open.
export function surface(model: GalleryModel, id: string) {
  for (const mesh of model.meshes) {
    if (!mesh.surfaces?.length && mesh.part === id) return { mesh, indices: mesh.indices };
    const span = mesh.surfaces?.find((item) => item.part === id);
    if (span)
      return {
        mesh,
        indices: mesh.indices.subarray(span.firstIndex, span.firstIndex + span.indexCount),
      };
  }
  throw Error("Missing visible part " + id);
}

export function morph(mesh: GalleryMesh, jawOpen: number, tongueOut: number) {
  const target = mesh.positions.slice();
  const weights: Record<string, number> = { jawOpen, tongueOut };
  for (const { vertices, deltas, channel, modulator } of mesh.skin?.morphs ?? []) {
    const f = (weights[channel] ?? 0) * (modulator === undefined ? 1 : (weights[modulator] ?? 0));
    if (!f) continue;
    let j = 0;
    for (const index of vertices)
      for (let i = 0; i < 3; i++) {
        const k = 3 * index + i;
        target[k] = (target[k] ?? NaN) + f * (deltas[j++] ?? NaN);
      }
  }
  return target;
}

// A watertight oriented skin has zero net incidence at every geometric
// edge. Across a material boundary the two draws have distinct indices,
// so key by the actual uploaded positions, never by index or part name.
export function leaks(
  model: GalleryModel,
  jawOpen: number,
  parts: readonly string[] = ["head", "mandible", "palate", "lip"],
) {
  const edges = new Map<string, number>();
  for (const name of parts) {
    const { mesh, indices } = surface(model, name);
    const xyz = morph(mesh, jawOpen, 0);
    const address = new Map<number, string>();
    const vertex = (offset: number) => {
      const i = indices[offset];
      if (i === undefined) throw Error("Missing corner");
      let key = address.get(i);
      if (key === undefined) {
        key = xyz.subarray(i * 3, i * 3 + 3).join(",");
        // Coincident limbs with different bindings can tear as soon as a joint rotates.
        if (mesh.skin)
          key +=
            ":" +
            mesh.skin.indices.subarray(4 * i, 4 * i + 4).join(",") +
            ":" +
            mesh.skin.weights.subarray(4 * i, 4 * i + 4).join(",");
        address.set(i, key);
      }
      return key;
    };
    for (let tri = 0; tri < indices.length; tri += 3) {
      for (let i = 0; i < 3; i++) {
        const a = vertex(tri + i),
          b = vertex(tri + ((i + 1) % 3));
        const key = a < b ? a + "/" + b : b + "/" + a;
        edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
      }
    }
  }
  return [...edges.values()].filter((balance) => balance !== 0).length;
}

// Read all active joints used by a surface, not just the first weight.
export function palette(model: GalleryModel, id: string) {
  const { mesh, indices } = surface(model, id),
    skin = mesh.skin;
  if (!skin || !model.rig) throw Error("Missing rig");
  const active = new Set<string>();
  for (const vertex of new Set(indices))
    for (let w = 0; w < 4; w++) {
      const i = 4 * vertex + w;
      if ((skin.weights[i] ?? 0) > 0) {
        const joint = model.rig.joints[skin.indices[i] ?? -1];
        if (!joint) throw Error("Invalid skin index");
        active.add(joint.id);
      }
    }
  return [...active].sort();
}
