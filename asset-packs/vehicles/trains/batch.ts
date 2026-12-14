import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { ContractFault, parseLocalId } from "@scenurgy/contracts";

/** One MiB is 2^20 bytes. The gallery lease covers the newly transferred
 * CPU streams across the entire train. Cached input and GPU copies have
 * separate lifetimes and are outside this particular allocation bound. */
const MiB = 1024 * 1024;
const maxBytes = 64 * MiB;
const finishPrefix = "trains:finish-";

/** An allocation plan for one exact material and vertex layout. */
interface Draw {
  /** First mesh supplies the shared PBR values and optional stream layout. */
  readonly first: GalleryMesh;
  /** Source slices in stable car and local draw order, still cache-owned. */
  readonly sources: GalleryMesh[];
  /** Sum of XYZ tuples, never the number of Float32 coordinates. */
  vertices: number;
  /** Sum of scalar triangle indices. */
  indices: number;
}

/** @param mesh - One validated rigid stock draw.
 * @returns An unambiguous key for the complete gallery appearance and vertex
 * layout. Colour alone would conflate metal with rubber, opacity with optical
 * transmission, or two different levels of wear on otherwise identical cars.
 * An omitted optional value stays distinct from a present numeric zero. */
function signature(mesh: GalleryMesh) {
  return JSON.stringify([
    mesh.material,
    mesh.color,
    mesh.roughness,
    mesh.metallic,
    mesh.clearFinish,
    mesh.weathering,
    mesh.weatheringScale,
    // Never let the first vehicle donate its coating to a different
    // construction which happens to share the same painted colour.
    mesh.stock,
    mesh.stockStrength,
    mesh.detail?.kind,
    mesh.detail?.strength,
    mesh.emission,
    mesh.opacity,
    mesh.normals !== undefined,
    mesh.colors !== undefined,
  ]);
}

/** @param draw - Measured draw. @returns An index constructor after rebasing.
 * Reserve 0xffff for primitive restart on backends that recognise that marker,
 * matching the pack panel writer's 65,535-vertex limit for 16-bit streams. */
function indexType(draw: Draw) {
  return draw.vertices > 65535 ? Uint32Array : Uint16Array;
}

/** @param draw - Group of inputs with a common layout.
 * @returns Exact number of bytes of fresh transferable buffers for this group.
 * Positions and optional normals are XYZ. Per-vertex colours are linear RGBA. */
function size(draw: Draw) {
  const floats = 3 + (draw.first.normals ? 3 : 0) + (draw.first.colors ? 4 : 0);
  return (
    draw.vertices * floats * Float32Array.BYTES_PER_ELEMENT +
    draw.indices * indexType(draw).BYTES_PER_ELEMENT
  );
}

/** @param draw - Rigid group preflighted against the shared memory ceiling.
 * @returns Fresh arrays, suitable for transfer without detaching cached inputs.
 * Surface offsets live in index space. Vertex offsets apply only to values in
 * the index buffer. Reusing one offset for both corrupts picking on quads. */
function merge(draw: Draw): GalleryMesh {
  const { first, vertices } = draw;
  const positions = new Float32Array(3 * vertices),
    normals = first.normals ? new Float32Array(3 * vertices) : undefined,
    colors = first.colors ? new Float32Array(4 * vertices) : undefined,
    Index = indexType(draw),
    indices = new Index(draw.indices);
  const surfaces: Array<NonNullable<GalleryMesh["surfaces"]>[number]> = [];
  let vertex = 0,
    index = 0;
  for (const mesh of draw.sources) {
    positions.set(mesh.positions, 3 * vertex);
    if (mesh.normals) normals?.set(mesh.normals, 3 * vertex);
    if (mesh.colors) colors?.set(mesh.colors, 4 * vertex);
    // TypedArray.set cannot rebase. A forward scalar write avoids a temporary
    // array for each wagon, including when the destination widens to 32 bits.
    let cursor = index;
    for (const source of mesh.indices) indices[cursor++] = vertex + source;
    if (mesh.surfaces) {
      for (const range of mesh.surfaces)
        surfaces.push({ ...range, firstIndex: index + range.firstIndex });
    } else {
      // The SDK adapter elides its single-slot partition. Restore the exact
      // pack slot convention, including the already qualified car identity.
      const role = mesh.material.slice(finishPrefix.length);
      surfaces.push({
        slot: parseLocalId(mesh.part + "." + role, "/trains/batch/slot"),
        part: mesh.part,
        // The only lamp on a short wagon may not have a second range.
        // Keep its exact semantics when later wagons share this material.
        ...(mesh.partType && { partType: mesh.partType }),
        ...(mesh.substance && { substance: mesh.substance }),
        firstIndex: index,
        indexCount: mesh.indices.length,
      });
    }
    vertex += mesh.positions.length / 3;
    index = cursor;
  }
  return {
    ...first,
    // A shared train draw can span distinct car roots. Exact ancestry remains
    // in the ranges. A single original mesh keeps its SDK inspector grouping.
    part: draw.sources.length === 1 ? first.part : "train",
    positions,
    indices,
    surfaces,
    ...(normals ? { normals } : {}),
    ...(colors ? { colors } : {}),
  };
}

/** Combine car-local provider results already placed in train coordinates.
 * @param models - One validated rigid gallery model per car. All construction
 * owners and slots are namespaced by occurrence before entering this function.
 * @returns A bounded transferable model and measured aggregate inspector facts.
 * @throws On a non-train, skinned or over-budget draw. No level substitution,
 * coordinate transform or deformation is allowed during batching. */
export function batch(models: readonly GalleryModel[]): GalleryModel {
  const groups = new Map<string, Draw>();
  const counts = { Parts: 0, Attachments: 0, Supports: 0, Colliders: 0, Near: 0, Mid: 0, Far: 0 };
  for (const model of models) {
    const f = model.facts;
    for (const name of ["Parts", "Attachments", "Supports", "Colliders"] as const)
      counts[name] += Number(f?.[name] ?? 0);
    const level = f?.LOD;
    if (level === 0) counts.Near++;
    if (level === 1) counts.Mid++;
    if (level === 2) counts.Far++;
    for (const mesh of model.meshes) {
      if (model.rig || mesh.skin || !mesh.material.startsWith(finishPrefix))
        throw new ContractFault(
          "InvalidRequirement",
          "/trains/batch",
          "Expected rigid train materials",
        );
      const key = signature(mesh);
      let draw = groups.get(key);
      if (!draw) {
        draw = { first: mesh, sources: [], vertices: 0, indices: 0 };
        groups.set(key, draw);
      }
      draw.sources.push(mesh);
      draw.vertices += mesh.positions.length / 3;
      draw.indices += mesh.indices.length;
    }
  }
  // Decide every destination's index width before allocating even the first
  // buffer. The last added car can double the entire group's index storage.
  let bytes = 0,
    triangles = 0;
  for (const draw of groups.values()) {
    bytes += size(draw);
    triangles += draw.indices / 3;
  }
  if (bytes > maxBytes)
    throw new ContractFault("BudgetExceeded", "/trains/batch", "Train preview exceeds 64 MiB");
  return {
    meshes: Array.from(groups.values(), merge),
    facts: {
      Cars: models.length,
      Draws: groups.size,
      Triangles: triangles,
      MiB: Number((bytes / MiB).toFixed(2)),
      ...counts,
    },
  };
}
