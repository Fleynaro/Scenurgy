import {
  applyPose,
  composePoses,
  type AssetConstruction,
  type AssetPart,
  type AttachmentPort,
  type ColliderRecipe,
  type LocalPose,
  type SupportPort,
  type SurfaceSlot,
} from "@scenurgy/asset-sdk";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import { key, local, substances, type Finish } from "./controls";
import { measure, batch, type Shape, type Detail } from "./profile";

/** Closed functional vocabulary. Each occurrence also keeps its own durable
 * group and suffix: the two sliding panels are never a single shared pane. */
export const roles = [
  "assembly",
  "post",
  "rail",
  "sill",
  "pane",
  "vault",
  "rib",
  "lamp",
  "fascia",
  "glyph",
  "handle",
  "plate",
  "bolt",
  "foot",
  "slab",
  "paver",
  "nosing",
  "stripe",
  "stud",
  "drain",
  "bar",
  "reader",
  "hinge",
  "paddle",
  "shroud",
  "console",
  "screen",
  "key",
  "slot",
  "tray",
  "vent",
  "seal",
  "stop",
  "reflector",
  "barrel",
  "band",
  "washer",
  "horn",
  "neck",
  "cap",
  "collar",
  "guide",
  "housing",
  "hinge-pin",
] as const;
type Role = (typeof roles)[number];
/** Stable feature paths are independent of material, visibility and triangle order. */
type Label = `${string}.${Role}.${string | number}`;
interface Sample extends Shape {
  /** Owner above the individual member. */ readonly assembly: LocalId;
  /** Functional role in that assembly. */ readonly role: string;
  /** Appearance batch and physical substance. */ readonly stock: Finish;
  /** Last LOD in which the sample can be picked. */ readonly last: Detail;
  /** Only declared obstacles receive proxies. */ readonly solid: boolean;
}
interface Options {
  /** Optional rounded edge radius in metres, limited by stock thickness. */ readonly bevel?: number;
  /** Bore radius divided by outer radius for round stock. */ readonly bore?: number;
  /** Top width divided by bottom width of inclined stock. */ readonly crown?: number;
  /** Sibling normals follow the same rigid axis rotation as vertices. */ readonly rotation?: LocalPose["rotation"];
  /** Visible up to and including this detail level. */ readonly last?: Detail;
  /** Defaults to solid for principal stock, decoration otherwise. */ readonly solid?: boolean;
}
/** @param axis - 0,1,2 for X,Y,Z. @param radians - Positive right-handed turn.
 * @returns Unit rotation. Half angles encode both sign and axis in xyzw form. */
export function turn(axis: 0 | 1 | 2, radians: number): LocalPose["rotation"] {
  const s = Math.sin(radians / 2);
  return [axis === 0 ? s : 0, axis === 1 ? s : 0, axis === 2 ? s : 0, Math.cos(radians / 2)];
}
/** Local +Z pin stock rotated upright, or horizontal across +X. */
export const up = turn(0, -Math.PI / 2),
  across = turn(1, Math.PI / 2);
const identity: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
export const ports = [
  "bearing",
  "backplate",
  "threshold",
  "splice",
  "touchpoint",
  "berth",
  "fairlead",
  "bumper",
  "axle",
] as const;
type Interface = (typeof ports)[number];
const root = local("fixture");

/** Short-lived analytical drawing. Stations, interfaces, contacts and semantic
 * poses are fixed before the host asks for a resident mesh. */
export class Survey {
  private readonly frame: LocalPose;
  private readonly samples: Sample[] = [];
  private readonly feet: AttachmentPort[] = [];
  private readonly markers: AttachmentPort[] = [];
  /** @param heading - Positive rotation about Y in degrees.
   * @param transmission - Optical fraction of glass, independent of opaque enamel. */
  constructor(
    heading: number,
    private readonly transmission: number,
    readonly tier: Shape["tier"] = "standard",
  ) {
    this.frame = { position: [0, 0, 0], rotation: turn(1, (heading * Math.PI) / 180) };
  }
  /** Optical trims never become load-bearing just because the observer
   * can now resolve them. Author them with last: 0 (no solid proxy). */
  get close() {
    return this.tier === "high" || this.tier === "ultra";
  }
  get ultra() {
    return this.tier === "ultra";
  }
  /** @param id - Stable interface name. @param point - In unrotated local metres.
   * @param mode - Support type or optional alignment/interaction marker.
   * @param rotation - Relative frame (e.g. opposite panel ends face outward).
   * This is survey information only, not a claim of a neighbouring object. */
  port(id: string, point: Vec3, mode: Interface, rotation = identity.rotation) {
    const required = mode === "bearing" || mode === "backplate";
    const target = required ? this.feet : this.markers;
    target.push({
      id: local("port." + id),
      contract: key("port." + mode),
      part: root,
      version: 1,
      required,
      tolerance: 0.002,
      pose: composePoses(this.frame, { position: point, rotation }),
    });
  }
  /** @param label - Group.role.occurrence. @param stock - Named finish.
   * @param point - Local centre (springline for vaults). @param size - Full
   * section width, height and extrusion depth, before local rotation.
   * @param o - Physical and geometric details. @param section - Section in XY.
   * All pieces are right-handed. Bad thickness cannot become a flipped mesh. */
  piece(
    label: Label,
    stock: Finish,
    point: Vec3,
    size: Vec3,
    o: Options = {},
    section: Shape["section"] = "plate",
  ) {
    const [group, role] = label.split(".");
    if (!group || !role || !size.every((n) => Number.isFinite(n) && n > 0))
      throw RangeError("Invalid transit member " + label);
    const profile =
      section === "plate"
        ? Math.min(o.bevel ?? 0, 0.45 * Math.min(...size))
        : section === "kerb"
          ? (o.crown ?? 0)
          : (o.bore ?? 0);
    if (
      profile < 0 ||
      ((section === "vault" || section === "sleeve" || section === "kerb") &&
        !(profile > 0 && profile < 1))
    )
      throw RangeError("Invalid transit profile");
    const last = o.last ?? 2;
    this.samples.push({
      id: local(label),
      tier: this.tier,
      role,
      assembly: local("assembly." + group),
      stock,
      size,
      profile,
      section,
      last,
      solid: o.solid ?? last === 2,
      pose: composePoses(this.frame, {
        position: point,
        rotation: o.rotation ?? identity.rotation,
      }),
    });
  }
  /** @param kind - Single output class. @param kg - Nominal dead load, kg.
   * @returns LOD-invariant semantic/physical evidence, including per-piece
   * oriented boxes. A missing anchor is a provider defect, not an empty success. */
  describe(kind: string, kg: number): AssetConstruction {
    if (!this.samples.length || !this.feet.length || !this.markers.length)
      throw Error("Incomplete transit survey");
    const parts: AssetPart[] = [{ id: root, type: key("kind." + kind), pose: identity }],
      slots: SurfaceSlot[] = [],
      colliders: ColliderRecipe[] = [],
      groups = new Set<LocalId>();
    const min: [number, number, number] = [Infinity, Infinity, Infinity],
      max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const s of this.samples) {
      if (!groups.has(s.assembly)) {
        groups.add(s.assembly);
        parts.push({ id: s.assembly, type: key("part.assembly"), pose: identity, parent: root });
      }
      parts.push({ id: s.id, type: key("part." + s.role), parent: s.assembly, pose: s.pose });
      slots.push({
        id: s.id,
        part: s.id,
        appearance: key("finish." + s.stock),
        substance: key("substance." + substances[s.stock]),
        optical:
          s.stock === "glass"
            ? { kind: "transmissive", transmittance: this.transmission }
            : { kind: "opaque" },
      });
      // A vault's springline is the bottom, not the middle. Move its proxy
      // upwards by half the crown so no box reaches into the clear entrance.
      const [x, y, z] = s.size,
        shift = s.section === "vault" ? y / 2 : 0;
      if (s.solid)
        colliders.push({
          id: s.id,
          part: s.id,
          response: "solid",
          shape: { kind: "box", size: s.size },
          pose: { ...identity, position: [0, shift, 0] },
        });
      // Transform all eight corners: a yawed or inclined piece cannot be
      // bounded by adding its local dimensions to its transformed centre.
      for (let mask = 0; mask < 8; mask++) {
        const p = applyPose(
          [(mask & 1 ? x : -x) / 2, (mask & 2 ? y : -y) / 2 + shift, (mask & 4 ? z : -z) / 2],
          s.pose,
        );
        for (const i of [0, 1, 2] as const) {
          min[i] = Math.min(min[i], p[i]);
          max[i] = Math.max(max[i], p[i]);
        }
      }
    }
    const supports: SupportPort[] = this.feet.map((p) => ({
      ...p,
      mode: "requiresSupport",
      loadNewtons: (kg * 9.81) / this.feet.length,
    }));
    const interfaces = [...supports, ...this.markers].map((p) => p.id);
    const diagonal = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
    const lods = ([0, 1, 2] as const).map((level) => {
      let maxTriangles = 0,
        maxBytes = 0,
        staging = 0;
      const exactParts: LocalId[] = [];
      for (const s of this.samples)
        if (s.last >= level) {
          const c = measure(s, level),
            bytes = 24 * c.vertices + 12 * c.triangles;
          // Reserve 32-bit indices even for smaller draws. One transient piece
          // coexists with the final arrays until its indices have been rebased.
          maxTriangles += c.triangles;
          maxBytes += bytes;
          staging = Math.max(staging, bytes);
          exactParts.push(s.id);
        }
      return {
        level,
        ports: interfaces,
        exactParts,
        maxTriangles,
        maxBytes: maxBytes + staging,
        deviation: level === 0 ? 0 : diagonal,
      };
    });
    return {
      schemaVersion: 1,
      parts,
      slots,
      bounds: { min, max },
      accuracy: "conservative",
      attachments: this.markers,
      supports,
      colliders,
      lods,
      body: { kind: "static" },
      fracture: { kind: "none", reason: key("static-stock") },
    };
  }
  /** @param l - Requested LOD, never an editor string. @param signal - Job lease.
   * @returns One draw per used finish and no buffers for hidden geometry. */
  meshes(l: Detail, signal: AbortSignal) {
    const groups = new Map<Finish, Sample[]>();
    for (const s of this.samples)
      if (s.last >= l) {
        const list = groups.get(s.stock) ?? [];
        list.push(s);
        groups.set(s.stock, list);
      }
    return [...groups].map(([stock, list]) => batch(stock, list, l, signal));
  }
}
