import { parseLocalId } from "@scenurgy/contracts";
import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import { shootCount, peripheralCount, treeSpecies, stockRadius } from "./canopy-form";
import type { TreeSpecies, TreeDetail } from "./canopy-form";

/** @param species - Independently requested family. @param level - Actual representation.
 * @returns Index schedule, not computed from a worker's submitted annotations.
 * Every closed shell has 2 × rays × intermediate rings faces. Further notes,
 * including omitted shoot semantics, live beside the canonical construction. */
function ranges(species: TreeSpecies, level: TreeDetail) {
  const surfaces: SurfaceRange[] = [];
  let count = 0;
  const add = (part: string, faces: number) => {
    surfaces.push({
      slot: parseLocalId(part, "/canopy"),
      firstIndex: count,
      indexCount: 3 * faces,
    });
    count += 3 * faces;
  };
  add("stem", level === 0 ? 126 : level === 1 ? 48 : 16);
  for (let i = 0; i < shootCount(species); i++) {
    if (species === "oak" || (species === "spruce" && !level))
      add("limb-" + String(i), level === 0 ? 20 : level === 1 ? 12 : 6);
    const spray =
      species === "spruce"
        ? ([48, 16, 8] as const)
        : species === "oak"
          ? ([56, 20, 10] as const)
          : ([56, 24, 8] as const);
    add("spray-" + String(i), spray[level]);
    if (!level) {
      if (species === "oak") {
        add("left-" + String(i), 16);
        add("right-" + String(i), 16);
      }
      for (let j = 0; j < peripheralCount(species); j++) add(["tip", i, j].join("-"), 8);
    }
  }
  return surfaces;
}

/** @param species - Trusted demand. @param level - Trusted stock level.
 * @param payload - Four tight owning buffers; no worker-provided slot IDs.
 * @returns A materialized batch with host-derived slot/part ranges, ready
 * for independent SDK validation. A shifted index must not attribute a
 * neighbouring piece of bark to a leaf, even if all the arrays fit. */
export function bindCanopy(
  species: TreeSpecies,
  level: TreeDetail,
  payload: unknown,
): GeometryBatch {
  if (
    !treeSpecies.includes(species) ||
    ![0, 1, 2].includes(level) ||
    !Array.isArray(payload) ||
    payload.length !== 4
  )
    throw Error("Invalid tree stock reply");
  const [positions, normals, colors, indices] = payload as readonly unknown[];
  if (
    !(positions instanceof Float32Array) ||
    !(normals instanceof Float32Array) ||
    !(colors instanceof Float32Array) ||
    !(indices instanceof Uint16Array)
  )
    throw Error("Expected typed tree arrays");
  const buffers = [positions, normals, colors, indices];
  if (
    buffers.some(
      (v) => !(v.buffer instanceof ArrayBuffer) || v.byteLength !== v.buffer.byteLength,
    ) ||
    new Set(buffers.map((v) => v.buffer)).size !== 4
  )
    throw Error("Aliased tree storage");
  const surfaces = ranges(species, level);
  let cursor = 0;
  for (const s of surfaces) {
    // Euler's formula for a closed genus-zero triangle surface: V=F/2+2.
    const end = cursor + s.indexCount / 6 + 2;
    for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
      const k = indices[i];
      if (k === undefined || k < cursor || k >= end) throw Error("Tree range crossed a part");
    }
    cursor = end;
  }
  if (
    indices.length !== 6 * (cursor - 2 * surfaces.length) ||
    positions.length !== 3 * cursor ||
    normals.length !== positions.length ||
    colors.length !== 4 * cursor ||
    !colors.every((x, i) => (i % 4 === 3 ? x === 1 : x >= 0 && x <= 1))
  )
    throw Error("Unexpected tree shape");
  for (let i = 0; i < positions.length; i += 3) {
    const limit = Number(positions[i + 1]) <= 0 ? stockRadius : 4.4 * stockRadius;
    if (!(Math.hypot(Number(positions[i]), Number(positions[i + 2])) <= limit))
      throw Error("Tree escaped its dry radius");
  }
  return {
    id: parseLocalId("canopy", "/tree"),
    positions,
    normals,
    colors,
    indices,
    surfaces,
    mapping: { kind: "triplanar", metresPerUnit: 1 },
  };
}
