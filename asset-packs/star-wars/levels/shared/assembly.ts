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
export interface LevelOccurrence {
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
export const scopedLevelId = (id: string, local: string, path: string) =>
  parseLocalId(id + "." + local, path);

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
/** Limits are applied to every intact stream; a cutaway cannot hide an over-budget build. */
export interface LevelAssemblyBudget {
  readonly maxTriangles: number;
  readonly maxBytes: number;
  readonly maxRecords: number;
  readonly maxDraws: number;
}
type FixedFracture = Extract<AssetConstruction["fracture"], { kind: "none" }>;
export interface LevelAssemblyOptions {
  readonly label: string;
  readonly path: string;
  readonly budget: LevelAssemblyBudget;
  readonly fixedReason: FixedFracture["reason"];
  readonly accuracy?: AssetConstruction["accuracy"];
  /** Optional render-only projection. Contact, ports and IDs retain their source truth. */
  readonly survey?: (draw: GalleryMesh) => GalleryMesh | undefined;
}

/** Per-call writer. Reuse source UVs, pixel identities and index arrays;
 * assign only names and rigid frames. Never mutate an input module. */
export class LevelAssembly {
  constructor(private readonly options: LevelAssemblyOptions) {}
  private readonly occurrences: Occurrence[] = [];
  private readonly complete: GalleryMesh[] = [];
  private readonly parts: AssetPart[] = [];
  private readonly slots: SurfaceSlot[] = [];
  private readonly attachments: AttachmentPort[] = [];
  private readonly supports: SupportPort[] = [];
  private readonly colliders: ColliderRecipe[] = [];
  private readonly atlas = new GallerySurfaceMapBudget();
  private readonly exact = new Set<LocalId>();
  private readonly surveyExcluded = new Set<number>();
  private readonly lower = lo();
  private readonly upper = hi();
  private readonly deviations = [0, 0, 0];
  private contactLength = 0;
  private triangles = 0;
  private bytes = 0;

  /** @param id - Unique occurrence. @param pose - Absolute, rigid placement.
   * @param module - Uncut sibling result. @param envelope - Local reservation
   * for an actual room. A protruding mesh invalidates prior SAT proofs.
   * @param showInSurvey - Optional filter on the exact original draw object. Material
   * batches may share the same part ID, so never use that ID to exclude a batch. */
  append(
    id: string,
    pose: LocalPose,
    module: LevelOccurrence,
    envelope?: AssetBounds,
    showInSurvey?: (draw: GalleryMesh) => boolean,
  ) {
    const { construction: c, contact: localContact, meshes } = module;
    if (
      !meshes.length ||
      this.occurrences.some((o) => o.id === id) ||
      !localContact.length ||
      localContact.length % 9 !== 0 ||
      !localContact.every(Number.isFinite)
    )
      throw RangeError(
        "Invalid or repeated " + this.options.label.toLowerCase() + " occurrence: " + id,
      );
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
    const at = (key: string) => scopedLevelId(id, key, this.options.path);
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
        this.triangles > this.options.budget.maxTriangles ||
        this.bytes > this.options.budget.maxBytes ||
        this.complete.length >= this.options.budget.maxDraws ||
        this.slots.length + this.parts.length > this.options.budget.maxRecords
      )
        throw RangeError(
          this.options.label + " assembly budget exhausted at " + id + "; choose a coarser LOD",
        );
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
      if (showInSurvey && !showInSurvey(draw)) this.surveyExcluded.add(this.complete.length);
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
  finish(lod: 0 | 1 | 2, cutaway: boolean) {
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
      accuracy: this.options.accuracy ?? "exact",
      bounds: { min: this.lower, max: this.upper },
      parts,
      slots,
      attachments,
      supports,
      colliders,
      body: { kind: "static" },
      fracture: { kind: "none", reason: this.options.fixedReason },
      lods: this.deviations.map((deviation, level) => ({
        level,
        deviation,
        maxTriangles: this.options.budget.maxTriangles,
        maxBytes: this.options.budget.maxBytes,
        ports,
        exactParts: level === lod ? [...this.exact] : [],
      })),
    };
    const contact = new Float32Array(this.contactLength);
    for (const item of occurrences)
      move(item.localContact, item.pose, true, contact, item.firstContact);
    const survey = this.options.survey;
    const meshes =
      cutaway && (survey || this.surveyExcluded.size)
        ? complete.flatMap((m, i) =>
            this.surveyExcluded.has(i) ? [] : survey ? (survey(m) ?? []) : m,
          )
        : complete;
    return { meshes, complete, construction, contact, occurrences, triangles, bytes };
  }
}
