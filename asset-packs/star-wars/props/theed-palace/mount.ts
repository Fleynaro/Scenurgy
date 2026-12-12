import {
  type GalleryMesh,
  type GalleryModel,
  type AssetBounds,
  type AssetConstruction,
  type AttachmentPort,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { parseLocalId } from "@scenurgy/contracts";
import type { Controls } from "./model";
import type { PalaceProp } from "./identity";
import { models } from "./models";
import { palaceMount, type Detail } from "./stock";

/** Owns the rigid transform for a single instance. */
export interface PalacePlacement {
  /** Bounded local feature prefix, distinct for each copy. */ readonly id: string;
  /** Floor datum or wall point, Y up in metres. */ readonly at: Vec3;
  /** Radians about +Y; zero faces the operator at +Z. */ readonly yaw: number;
}
/** @param kind - Requested prop. @param lod - Physical display representation. @param overrides - Sparse low-level controls.
 * @returns Owned, local visual buffers plus stable reserved envelope. This
 * synchronous path is for trusted in-pack composition. The installed Models
 * operation uses the same design through the pinned SDK provider. */
export function buildPalaceProp(
  kind: PalaceProp,
  lod: Detail = 0,
  overrides: Controls = {},
): GalleryModel & { bounds: AssetBounds; mount: AttachmentPort; construction: AssetConstruction } {
  const model = models[kind],
    controls = model.settings(overrides, true),
    stock = model.design(controls),
    palette = model.finishes(controls);
  const construction = stock.describe();
  const slots = new Map(construction.slots.map((row) => [row.id, row]));
  const meshes = stock.build(lod).map((batch): GalleryMesh => {
    const surfaces = batch.surfaces.map((r) => {
      const slot = slots.get(r.slot);
      if (!slot) throw RangeError("Unbound palace prop slot");
      return { ...r, part: slot.part };
    });
    const first = batch.surfaces.at(0);
    const material = first && slots.get(first.slot)?.appearance;
    if (!material) throw RangeError("Missing palace prop finish");
    const swatch = palette[material];
    if (!swatch) throw RangeError("Unpainted palace prop surface");
    const { rgb, ...finish } = swatch;
    return {
      part: kind,
      surfaces,
      material,
      color: [(rgb >>> 16) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255],
      ...finish,
      positions: batch.positions,
      normals: batch.normals,
      indices: batch.indices,
    };
  });
  return {
    meshes,
    construction,
    bounds: construction.bounds,
    mount: palaceMount(kind),
    facts: {
      LOD: lod,
      Parts: construction.parts.length,
      Attachments: construction.attachments.length,
      Supports: construction.supports.length,
      Colliders: construction.colliders.length,
    },
  };
}
/** @param box - Reserved local envelope. @returns CCW triangle soup in metres
 * for conservative hall clearance. It is not the click surface or SDK compound.
 * Corner bits 0,1,2 select the upper X,Y,Z endpoints respectively. */
function reservation(box: AssetBounds) {
  const out = new Float32Array(12 * 9);
  let k = 0;
  for (const [a, b, c, d] of [
    [0, 2, 3, 1],
    [4, 5, 7, 6],
    [0, 4, 6, 2],
    [1, 3, 7, 5],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
  ] as const)
    for (const v of [a, b, c, a, c, d])
      for (const axis of [0, 1, 2] as const) out[k++] = (v & (1 << axis) ? box.max : box.min)[axis];
  return out;
}
/** @param meshes - Caller-owned assembly, appended only after successful validation.
 * @param lod - One requested geometry level. @param placement - Occurrence-addressed transform.
 * @param kind - Requested prop, not a style. @param overrides - Optional edits without any hall-specific policy.
 * @returns Identical clearance envelope at every render detail, in assembly metres. */
export function placePalaceProp(
  meshes: GalleryMesh[],
  lod: Detail,
  kind: PalaceProp,
  placement: PalacePlacement,
  overrides: Controls = {},
) {
  const { yaw, at, id } = placement;
  if (
    ![at[0], at[1], at[2]].every((n) => Number.isFinite(n) && Math.abs(n) <= 1e4) ||
    !Number.isFinite(yaw)
  )
    throw RangeError("Invalid palace prop transform");
  const prefix = parseLocalId(id, "/palace/placement") + ".";
  const part = (name: string) => parseLocalId(prefix + name, "/palace/placement");
  const { meshes: local, bounds, mount, construction } = buildPalaceProp(kind, lod, overrides);
  const s = Math.sin(yaw),
    c = Math.cos(yaw);
  // These buffers are private to this instance. Never transform a borrowed
  // archive or a cached template in place. Directions intentionally omit translation.
  const transform = (v: Float32Array, normal = false) => {
    for (let i = 0; i < v.length; i += 3) {
      const x = v[i] ?? 0,
        y = v[i + 1] ?? 0,
        z = v[i + 2] ?? 0;
      v[i] = x * c + z * s + (normal ? 0 : at[0]);
      v[i + 1] = y + (normal ? 0 : at[1]);
      v[i + 2] = z * c - x * s + (normal ? 0 : at[2]);
    }
  };
  const staged = local.map((m) => {
    transform(m.positions);
    if (m.normals) transform(m.normals, true);
    return {
      ...m,
      part: part(m.part),
      surfaces: m.surfaces?.map((r) => ({ ...r, part: part(r.part), slot: part(r.slot) })) ?? [],
    };
  });
  const contact = reservation(bounds);
  transform(contact);
  // Keep a port part-local when nesting it; the caller receives the resolved
  // assembly pose separately, so it cannot accidentally apply translation twice.
  const placedMount = { ...mount, id: part(mount.id), part: part(mount.part) };
  meshes.push(...staged);
  return {
    contact,
    construction,
    mount: placedMount,
    deckPose: {
      position: [...at],
      rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
    } satisfies LocalPose,
  };
}
