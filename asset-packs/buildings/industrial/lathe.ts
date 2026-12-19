import type { GalleryModel } from "@scenurgy/asset-sdk";
import type { Draft, V } from "../houses/draft";

/** @param model - Just-built, worker-owned buffers, before returning to the host.
 * @param d - The exact survey that produced those buffers.
 * @param types - Only shell types revolved about the owning group's Y axis.
 *
 * On each sloping face preserve the profile elevation of the existing unit
 * normal, but put its horizontal component on the actual meridian. Adjacent
 * panels then agree at a seam. The radial dot retains inward-facing linings.
 * Caps remain hard and different courses can still meet at a crisp shoulder.
 * Does not weld vertices, change ownership or touch topology and UVs. */
export function smoothDrums(model: GalleryModel, d: Draft, types: ReadonlySet<string>): void {
  const centers = new Map<string, V>();
  for (const s of d.shapes) {
    if (!s.points || !types.has(s.type) || !s.options.parent || centers.has(s.id)) continue;
    const group = d.groups.get(s.options.parent);
    if (group) centers.set(s.id, group.position);
  }
  for (const { positions, normals, indices, surfaces } of model.meshes) {
    if (!normals || !surfaces) continue;
    for (const range of surfaces) {
      const center = centers.get(range.sourcePart ?? range.part);
      if (!center) continue;
      // One index range can include a complete fan and a set of quads.
      // The survey writer uses per-patch vertices. Iterate the referenced
      // indices rather than inferring valence from a particular Drum LOD.
      for (let k = range.firstIndex; k < range.firstIndex + range.indexCount; k++) {
        const index = indices[k];
        if (index === undefined) throw Error("Missing drum vertex");
        const i = 3 * index;
        const nx = Number(normals[i]),
          nz = Number(normals[i + 2]);
        const x = Number(positions[i]) - center[0],
          z = Number(positions[i + 2]) - center[2];
        const radius2 = x * x + z * z,
          radial2 = nx * nx + nz * nz;
        if (radius2 < 1e-12 || radial2 < 1e-12) continue;
        const scale = (x * nx + z * nz < 0 ? -1 : 1) * Math.sqrt(radial2 / radius2);
        normals[i] = x * scale;
        normals[i + 2] = z * scale;
      }
    }
  }
}
