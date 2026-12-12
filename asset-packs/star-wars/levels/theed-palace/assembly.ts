import {
  GallerySurfaceMapBudget,
  composePoses,
  type AssetBounds,
  type AssetConstruction,
  type AssetPart,
  type AttachmentPort,
  type ColliderRecipe,
  type GalleryMesh,
  type LocalPose,
  type SurfaceSlot,
  type SupportPort,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type LocalId } from "@scenurgy/contracts";
import { terminalKey } from "./terminal-identity";
import type { PalaceLod } from "./controls";

/** Model-wide caps include the *intact* geometry, never just the inspection
 * subset. The presentation cap is separate from any individual room budget. */
export const palaceBudget = {
  maxTriangles: 850000,
  maxBytes: 64 * 1024 * 1024,
  maxRecords: 131072,
  maxDraws: 4096,
};

export const fixed: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
/** The original triangle soup must remain in its original coordinate frame:
 * the SDK collider digest pins exactly those bytes. The contiguous world
 * soup is a convenience for local inspection and queries, not a replacement
 * for the independent primitive colliders of furniture and parked craft. */
interface Occurrence {
  readonly id: string;
  readonly pose: LocalPose;
  readonly localContact: Float32Array;
  readonly firstDraw: number;
  readonly draws: number;
  readonly firstContact: number;
  readonly contactLength: number;
}
interface Module {
  readonly meshes: readonly GalleryMesh[];
  readonly construction: AssetConstruction;
  readonly contact: Float32Array;
}
type XYZ = [number, number, number];
const lo = (): XYZ => [Infinity, Infinity, Infinity];
const hi = (): XYZ => [-Infinity, -Infinity, -Infinity];
const axes = [0, 1, 2] as const;
/** @param id - Occurrence namespace. @param local - Stable original ID.
 * @returns Bounded composite identity. Never truncate long IDs into aliases. */
export const scoped = (id: string, local: string) =>
  parseLocalId(id + "." + local, "/theed-palace");

/** @param xyz - Independent provider stream. @param pose - Upright rotation.
 * @param position - Only positions carry translation.
 * @param out - Optional destination soup. @param start - XYZ scalar offset.
 * @returns Rigid XZ rotation specialized from the unit quaternion. Avoid
 * allocating a Vector3 for each of several hundred thousand vertices. */
function move(
  xyz: Float32Array,
  pose: LocalPose,
  position: boolean,
  out = new Float32Array(xyz.length),
  start = 0,
) {
  const [, v, , w] = pose.rotation,
    cosine = 1 - 2 * v * v,
    sine = 2 * v * w;
  const [a, b, c] = position ? pose.position : fixed.position;
  for (let i = 0; i < xyz.length; i += 3) {
    const x = xyz[i] ?? NaN,
      y = xyz[i + 1] ?? NaN,
      z = xyz[i + 2] ?? NaN;
    out[start + i] = cosine * x + sine * z + a;
    out[start + i + 1] = y + b;
    out[start + i + 2] = -sine * x + cosine * z + c;
  }
  return out;
}
/** @param draw - One complete batch. @returns The unchanged batch, no batch,
 * or a clipped index partition. A Levels draw may contain both the ceiling
 * AND the window wall; hiding a material wholesale would erase both. */
function survey(draw: GalleryMesh): GalleryMesh | undefined {
  if (
    draw.part === "hangar.hangar.roof" ||
    draw.part === "core.hall.roof" ||
    draw.part.endsWith(".palace.roof")
  )
    return;
  if (!draw.part.startsWith("walk.") || !draw.surfaces) return draw;
  const keep = draw.surfaces.filter((s) => !/[.](ceiling|grid|lamp)(?:[.]|$)/u.test(s.part));
  if (keep.length === draw.surfaces.length) return draw;
  if (!keep.length) return;
  const indices = draw.indices.slice(
    0,
    keep.reduce((n, r) => n + r.indexCount, 0),
  );
  let offset = 0;
  const surfaces = keep.map((r) => {
    indices.set(draw.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount), offset);
    const firstIndex = offset;
    offset += r.indexCount;
    return { ...r, firstIndex };
  });
  return { ...draw, indices, surfaces };
}

/** Per-call writer. Reuse source UVs, pixel identities and index arrays;
 * assign only names and rigid frames. Never mutate an input module. */
export class PalaceAssembly {
  private readonly occurrences: Occurrence[] = [];
  private readonly complete: GalleryMesh[] = [];
  private readonly parts: AssetPart[] = [];
  private readonly slots: SurfaceSlot[] = [];
  private readonly attachments: AttachmentPort[] = [];
  private readonly supports: SupportPort[] = [];
  private readonly colliders: ColliderRecipe[] = [];
  private readonly atlas = new GallerySurfaceMapBudget();
  private readonly exact = new Set<LocalId>();
  private readonly lower = lo();
  private readonly upper = hi();
  private readonly deviations = [0, 0, 0];
  private contactLength = 0;
  private triangles = 0;
  private bytes = 0;

  /** @param id - Unique occurrence. @param pose - Absolute, rigid placement.
   * @param module - Uncut sibling result. @param envelope - Local reservation
   * for an actual room. A protruding mesh invalidates prior SAT proofs. */
  append(id: string, pose: LocalPose, module: Module, envelope?: AssetBounds) {
    const { construction: c, contact: localContact, meshes } = module;
    if (
      !meshes.length ||
      this.occurrences.some((o) => o.id === id) ||
      !localContact.length ||
      localContact.length % 9 !== 0 ||
      !localContact.every(Number.isFinite)
    )
      throw RangeError("Invalid or repeated palace occurrence: " + id);
    this.occurrences.push({
      id,
      pose,
      localContact,
      firstDraw: this.complete.length,
      draws: meshes.length,
      firstContact: this.contactLength,
      contactLength: localContact.length,
    });
    this.contactLength += localContact.length;
    const at = (key: string) => scoped(id, key);
    // Children stay in their real parent frames. A second application of the
    // absolute translation to a child would displace every mounted fitting.
    for (const p of c.parts)
      this.parts.push(
        p.parent === undefined
          ? { ...p, id: at(p.id), pose: composePoses(pose, p.pose) }
          : { ...p, id: at(p.id), parent: at(p.parent) },
      );
    for (const p of c.slots) this.slots.push({ ...p, id: at(p.id), part: at(p.part) });
    for (const p of c.attachments) this.attachments.push({ ...p, id: at(p.id), part: at(p.part) });
    for (const p of c.supports) this.supports.push({ ...p, id: at(p.id), part: at(p.part) });
    for (const p of c.colliders) this.colliders.push({ ...p, id: at(p.id), part: at(p.part) });
    for (const r of c.lods)
      this.deviations[r.level] = Math.max(this.deviations[r.level] ?? 0, r.deviation);
    const min = lo(),
      max = hi();
    for (const draw of meshes) {
      if (!draw.surfaces?.length || !draw.normals)
        throw RangeError("Missing semantic coverage: " + id);
      this.triangles += draw.indices.length / 3;
      this.bytes +=
        draw.positions.byteLength +
        draw.normals.byteLength +
        draw.indices.byteLength +
        (draw.colors?.byteLength ?? 0) +
        (draw.flow?.byteLength ?? 0) +
        this.atlas.bytes(draw.surfaceMap, draw.positions.length / 3);
      if (
        this.triangles > palaceBudget.maxTriangles ||
        this.bytes > palaceBudget.maxBytes ||
        this.complete.length >= palaceBudget.maxDraws ||
        this.slots.length + this.parts.length > palaceBudget.maxRecords
      )
        throw RangeError("Palace assembly budget exhausted at " + id + "; choose a coarser LOD");
      const positions = pose === fixed ? draw.positions : move(draw.positions, pose, true);
      const normals = pose === fixed ? draw.normals : move(draw.normals, pose, false);
      for (let i = 0; i < positions.length; i += 3)
        for (const axis of axes) {
          const value = positions[i + axis] ?? NaN,
            local = draw.positions[i + axis] ?? NaN;
          this.lower[axis] = Math.min(this.lower[axis], value);
          this.upper[axis] = Math.max(this.upper[axis], value);
          min[axis] = Math.min(min[axis], local);
          max[axis] = Math.max(max[axis], local);
        }
      const surfaces = draw.surfaces.map((r) => {
        const part = at(r.part);
        this.exact.add(part);
        return { ...r, part, slot: at(r.slot) };
      });
      this.complete.push({ ...draw, part: at(draw.part), positions, normals, surfaces });
    }
    for (const k of axes)
      if (
        !Number.isFinite(min[k] + max[k]) ||
        (envelope && (min[k] < envelope.min[k] - 0.0001 || max[k] > envelope.max[k] + 0.0001))
      )
        throw RangeError(
          "Geometry exceeds reserved room " +
            id +
            " on axis " +
            String(k) +
            ": " +
            String(min[k]) +
            "…" +
            String(max[k]),
        );
  }
  /** @param lod - Common resident level. @param cutaway - Presentation only.
   * @returns Independent occurrence/contact data, plus one transformed SDK
   * construction and semantic triangle map for picking across the building. */
  finish(lod: PalaceLod, cutaway: boolean) {
    const {
      occurrences,
      complete,
      parts,
      slots,
      attachments,
      supports,
      colliders,
      triangles,
      bytes,
    } = this;
    const ports = [...attachments, ...supports].map((p) => p.id);
    const construction: AssetConstruction = {
      schemaVersion: 1,
      accuracy: "exact",
      bounds: { min: this.lower, max: this.upper },
      parts,
      slots,
      attachments,
      supports,
      colliders,
      body: { kind: "static" },
      fracture: { kind: "none", reason: terminalKey("fixed") },
      lods: this.deviations.map((deviation, level) => ({
        level,
        deviation,
        maxTriangles: palaceBudget.maxTriangles,
        maxBytes: palaceBudget.maxBytes,
        ports,
        exactParts: level === lod ? [...this.exact] : [],
      })),
    };
    const contact = new Float32Array(this.contactLength);
    for (const item of occurrences)
      move(item.localContact, item.pose, true, contact, item.firstContact);
    const meshes = cutaway ? complete.flatMap((m) => survey(m) ?? []) : complete;
    return { meshes, complete, construction, contact, occurrences, triangles, bytes };
  }
}
