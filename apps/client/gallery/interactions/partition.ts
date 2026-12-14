import {
  galleryLensOwners,
  prepareGalleryLightRig,
  validateGalleryLightControls,
  type GalleryMesh,
  type GalleryModel,
} from "@scenurgy/asset-sdk";
import {
  validateMechanismManifest,
  type MechanismManifest,
  type MechanismOutput,
} from "@scenurgy/asset-sdk/mechanisms";

import { admittedStage } from "../rendering/quality";

type Range = NonNullable<GalleryMesh["surfaces"]>[number];

/** @param source - One immutable paint batch.
 * @param ranges - Complete triangles belonging to one movement domain.
 * @param part - Owner of a moving draw, or the inspector group of the fixed remainder.
 * @returns Compact streams. Two triangles sharing a vertex across a hinge get
 * independent coordinates, but still refer to the same texture atlas. */
function subset(source: GalleryMesh, ranges: readonly Range[], part: string): GalleryMesh {
  const lookup = new Map<number, number>();
  const indices = new Uint32Array(ranges.reduce((total, r) => total + r.indexCount, 0));
  let offset = 0;
  const surfaces = ranges.map((range) => {
    const firstIndex = offset;
    for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; ++i) {
      const vertex = source.indices[i];
      if (vertex === undefined || vertex >= source.positions.length / 3)
        throw Error("Invalid control triangle.");
      let local = lookup.get(vertex);
      if (local === undefined) {
        local = lookup.size;
        lookup.set(vertex, local);
      }
      indices[offset++] = local;
    }
    return { ...range, firstIndex };
  });
  /** @param stream - Per-vertex source. @param stride - Components per vertex.
   * @returns Dense values in the new index order, never the unreferenced parts. */
  function copy(stream: Float32Array, stride: number) {
    const data = new Float32Array(lookup.size * stride);
    for (const [old, local] of lookup)
      for (let j = 0; j < stride; ++j) data[stride * local + j] = Number(stream[stride * old + j]);
    return data;
  }
  return {
    ...source,
    part,
    surfaces,
    positions: copy(source.positions, 3),
    indices: lookup.size <= 65536 ? Uint16Array.from(indices) : indices,
    ...(source.normals && { normals: copy(source.normals, 3) }),
    ...(source.colors && { colors: copy(source.colors, 4) }),
    ...(source.flow && { flow: copy(source.flow, 2) }),
    ...(source.surfaceMap && {
      surfaceMap: { ...source.surfaceMap, uv: copy(source.surfaceMap.uv, 2) },
    }),
  };
}

/** @param operation - One admitted operation, independent of source key order.
 * @returns Only coefficients that affect the model-space transform. */
function coefficients(operation: MechanismOutput) {
  // Full-range and implicit phases are identical; partial phases are not.
  // If only their endpoints matched, the second draw would incorrectly
  // inherit the first draw's timing during a compound actuator stroke.
  const phase = operation.phase ?? [0, 1];
  switch (operation.kind) {
    case "translate":
      return [operation.kind, phase, operation.delta];
    case "axialScale":
      return [
        operation.kind,
        phase,
        operation.anchor,
        operation.axis,
        operation.initialScale,
        operation.finalScale,
      ];
    case "hinge":
      return [operation.kind, phase, operation.pivot, operation.axis, operation.radians];
  }
}

/** @param manifest - Validated controls. @returns A representative owner
 * for every moving part. Reuse a batch only when the entire ordered transform
 * is identical throughout the stroke. Never merge different controller
 * occurrences, even when their present fractions and coefficients coincide. */
function domains(manifest: MechanismManifest) {
  const result = new Map<string, string>();
  for (const control of manifest.controls) {
    const chains = new Map<string, MechanismOutput[]>();
    for (const output of control.outputs) {
      const chain = chains.get(output.part);
      if (chain) chain.push(output);
      else chains.set(output.part, [output]);
    }
    const representatives = new Map<string, string>();
    for (const [part, chain] of chains) {
      const key = JSON.stringify(chain.map(coefficients));
      const first = representatives.get(key) ?? part;
      representatives.set(key, first);
      result.set(part, first);
    }
  }
  return result;
}

/** @param model - Admitted build or matching damage projection.
 * @returns A worker-side draw plan. Only material batches spanning different
 * transforms are split. Static neighbours remain batched and every semantic
 * range keeps its slot identity. Neither a material nor a shared inspector
 * group is evidence that two parts belong to the same mechanism. */
export function bindMechanisms(model: GalleryModel): GalleryModel {
  if (!model.mechanisms && !model.lightControls) return model;
  model = prepareGalleryLightRig(model);
  const owners = new Set<string>();
  for (const mesh of model.meshes) {
    if (mesh.surfaces?.length) {
      let offset = 0;
      for (const s of mesh.surfaces) {
        if (
          offset !== s.firstIndex ||
          !Number.isSafeInteger(s.indexCount) ||
          s.indexCount <= 0 ||
          s.indexCount % 3
        )
          throw Error("Invalid mechanism surface partition.");
        owners.add(s.part);
        offset += s.indexCount;
      }
      if (offset !== mesh.indices.length) throw Error("Incomplete mechanism surface partition.");
    } else owners.add(mesh.part);
  }
  if (model.mechanisms) {
    validateMechanismManifest(model.mechanisms, owners);
    // Extra provider fields are legal in a portable mechanical manifest,
    // but must not route a rigid control into the Gallery-only light path.
    if (model.mechanisms.controls.some((c) => "kind" in c && c.kind === "light"))
      throw Error("Ambiguous mechanical and practical control.");
  }
  // Optional stage hints normally fall back silently. A declared practical
  // depends on that stage: accepting a fallback would leave a glowing lens
  // with no installed light. Use the exact viewer admission rule here too.
  if (model.lightControls?.length && !admittedStage(model.stage))
    throw Error("The practical light control requires an admitted Gallery stage.");
  validateGalleryLightControls(model, owners);
  const moving = model.mechanisms ? domains(model.mechanisms) : new Map<string, string>();
  // Emission ranges get their own material owner, not a fictitious transform.
  for (const control of model.lightControls ?? [])
    for (const lens of galleryLensOwners(control)) moving.set(lens, control.lens);
  const meshes: GalleryMesh[] = [];
  for (const mesh of model.meshes) {
    const groups = new Map<string | undefined, Range[]>();
    for (const range of mesh.surfaces ?? []) {
      const part = moving.get(range.part);
      const group = groups.get(part);
      if (group) group.push(range);
      else groups.set(part, [range]);
    }
    const controlled = groups.size
      ? groups.size > 1 || !groups.has(undefined)
      : moving.has(mesh.part);
    if (controlled && (mesh.skin || mesh.background))
      throw Error("A mechanism must target rigid, foreground geometry.");
    if (meshes.length + Math.max(1, groups.size) > 4096)
      throw Error("Too many independently moving draws.");
    // A stationary batch may have the same coarse display label as a
    // mechanism; the renderer still consults the exact range owners first.
    if (!controlled || !groups.size) meshes.push(mesh);
    else
      for (const [owner, ranges] of groups) {
        const part = owner ? (ranges[0]?.part ?? mesh.part) : mesh.part;
        meshes.push(groups.size === 1 ? { ...mesh, part } : subset(mesh, ranges, part));
      }
  }
  return { ...model, meshes };
}
