import type {
  AssetConstruction,
  GalleryGeometryQuality as Tier,
  AssetPart,
  ColliderRecipe,
  SurfaceSlot,
  LocalPose,
} from "@scenurgy/asset-sdk";
import type { LocalId } from "@scenurgy/contracts";
import { add, cross, key, local, mul, pose, unit, type V, type Level } from "./frame";
import { glassTransmission, currentStock as stock, type Stock } from "./surface";
import { cost, SweepBatch, type Sweep } from "./sweep";

/** Semantic vocabulary, not occurrence IDs. A role may appear in several
 * assemblies or substrates without losing either identity or finish. */
export const street11Roles = [
  "assembly",
  "post",
  "base",
  "cap",
  "collar",
  "rail",
  "picket",
  "finial",
  "brace",
  "mortar",
  "block",
  "coping",
  "hinge",
  "handle",
  "stile",
  "fastener",
  "medallion",
  "band",
  "arm",
  "diffuser",
  "rib",
  "hood",
  "rim",
  "soil",
  "blade",
  "blossom",
  "anther",
  "stem",
  "petal",
  "cable",
  "roof",
  "pane",
  "mullion",
] as const;
/** Additive vocabulary only. A retained manifest uses the earlier array. */
export const roles = [
  ...street11Roles,
  "seat",
  "back",
  "saddle",
  "armrest",
  "loop",
  "sleeve",
  "stave",
  "floor",
  "liner",
  "shield",
  "pointer",
  "glyph",
] as const;
/** New concrete casting semantics; keep retained editions' symbol digests. */
export const currentRoles = [...roles, "panel", "relief"] as const;
type Role = (typeof currentRoles)[number];
/** Each part is an addressable member of one physical assembly. */
interface Member extends Sweep {
  /** Local assembly address. */ readonly group: string;
  /** Logical component; may be repeated. */ readonly role: Role;
  /** Batch and optical lookup. */ readonly material: Stock;
  /** Radians from X toward Z, for the static broad-phase box. */ readonly angle: number;
  /** Visible decoration does not obstruct a path. */ readonly solid: boolean;
}
/** Optional section changes. No special object types in the mesh kernel. */
interface Shape {
  /** Explicit four-sided flat casting blank: never a bevelled milled or round sweep. */ square?: boolean;
  /** Small floral profiles use sparse rings. */ fine?: boolean;
  /** Keep rooted clusters on the soil even when the round bed is distant. */ broad?: boolean;
  /** Last represented level; omitted details keep their prepared identities. */ last?: Level;
  /** Top diameter divided by base diameter. */ taper?: number;
  /** Positive right-end rise per metre of width. */ grade?: number;
  /** Horizontal spin in radians from X toward Z, for upright pieces. */ angle?: number;
  /** Defaults to true for members present through far. */ solid?: boolean;
}
/** @param s - Construction member. @param theta - Bounding frame yaw.
 * @param tilt - Counterclockwise box roll within the member plane.
 * @returns Conservative full dimensions. Project each half-section and
 * combine its wider end with the axial span. Taking absolute values *after*
 * projection gives a narrow rotated opening proxy, not a world AABB bridging
 * both sides of an angled gate. */
function envelope(s: Member, theta: number, tilt = 0): V {
  const c = Math.cos(theta),
    z = Math.sin(theta);
  const size = (f: (v: V) => number) =>
    Math.abs(f(s.b) - f(s.a)) + 2 * Math.max(1, s.taper) * (Math.abs(f(s.x)) + Math.abs(f(s.z)));
  const horizontal = (v: V) => v[0] * c + v[2] * z;
  const depth = size((v) => v[2] * c - v[0] * z);
  if (!tilt) return [size(horizontal), size((v) => v[1]), depth];
  const u = Math.cos(tilt),
    v = Math.sin(tilt);
  return [
    size((p) => horizontal(p) * u + p[1] * v),
    size((p) => p[1] * u - horizontal(p) * v),
    depth,
  ];
}
const zero = pose([0, 0, 0]);
// Exact clockwise blank about the member's axial station. Because its
// corner planes are cast, not milled, higher sampling would add no shape.
const squareBlank = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const;
/** A yaw-only box around a diagonal brace can fill an otherwise open leaf.
 * The member's two section axes belong to its actual sweep, not the mesh
 * order. Fit a second analytical candidate along the in-plane section axis.
 * For rods this is exactly perpendicular to the shaft; for sheared rails
 * it follows the survey grade. Prefer an upright box on ties (e.g. posts)
 * and only opt in when a new edition requests articulated contact frames. */
function contact(
  m: Member,
  articulated: boolean,
): { pose: LocalPose; shape: { kind: "box"; size: V } } {
  const size = envelope(m, m.angle);
  if (articulated && m.x[1] !== 0) {
    const along = m.x[0] * Math.cos(m.angle) + m.x[2] * Math.sin(m.angle);
    const tilt = Math.atan2(m.x[1], along);
    const fitted = envelope(m, m.angle, tilt);
    if (fitted[0] * fitted[1] < size[0] * size[1] * (1 - 1e-8)) {
      return {
        pose: { position: [0, 0, 0], rotation: [0, 0, Math.sin(tilt / 2), Math.cos(tilt / 2)] },
        shape: { kind: "box", size: fitted },
      };
    }
  }
  return { pose: zero, shape: { kind: "box", size } };
}
/** Analytical assembly for one recipe. A build replays these modest member
 * records and only allocates final vertex arrays for the requested level. */
export class Assembly {
  private readonly members: Member[] = [];
  private readonly feet = new Map<string, V>();
  private readonly datums = new Map<string, LocalPose>();
  /** @param id - Required physical ground contact. @param point - Local metres. */
  foot(id: string, point: V) {
    if (this.feet.has(id)) throw Error("Duplicate contact");
    this.feet.set(id, point);
  }
  /** @param id - Optional joining or use datum. @param point - Position in metres.
   * @param angle - Radians from X toward Z, for the mounting frame. */
  datum(id: string, point: V, angle = 0) {
    if (this.datums.has(id)) throw Error("Duplicate datum");
    this.datums.set(id, pose(point, angle));
  }
  /** Oriented board or masonry block, with optional shear to match a grade.
   * @param group - Stable assembly. @param role - Physical function.
   * @param id - Occurrence within role. @param material - Substrate/finish.
   * @param centre - Asset position. @param size - Full local XYZ metres.
   * @param options - Section orientation and visibility. */
  box(
    group: string,
    role: Role,
    id: string,
    material: Stock,
    centre: V,
    size: V,
    options: Shape = {},
  ) {
    const angle = options.angle ?? 0,
      c = Math.cos(angle),
      s = Math.sin(angle);
    const half = mul(size, 0.5);
    this.push(
      group,
      role,
      id,
      material,
      add(centre, [0, -half[1], 0]),
      add(centre, [0, half[1], 0]),
      mul([c, options.grade ?? 0, s], half[0]),
      mul([-s, 0, c], half[2]),
      false,
      angle,
      options,
    );
  }
  /** @param group - Assembly. @param role - Physical function. @param id - Instance.
   * @param material - Surface stock. @param a - Start. @param b - End.
   * @param radius - Radius, or two orthogonal half-widths for an ellipse.
   * @param options - Taper and visibility. @param round - False for rectangular beams.
   * For upright rods use X,Z reference axes. Otherwise take the horizontal
   * normal to the vertical plane through both ends. This keeps the depth
   * of a diagonal brace normal to its fence even on an incline. */
  rod(
    group: string,
    role: Role,
    id: string,
    material: Stock,
    a: V,
    b: V,
    radius: number | readonly [number, number],
    options: Omit<Shape, "grade"> = {},
    round = true,
  ) {
    const axis = unit(add(b, a, -1));
    const theta =
      Math.hypot(axis[0], axis[2]) < 1e-9 ? (options.angle ?? 0) : Math.atan2(axis[2], axis[0]);
    const z: V = [-Math.sin(theta), 0, Math.cos(theta)],
      x = cross(axis, z);
    const [rx, rz] = typeof radius === "number" ? [radius, radius] : radius;
    this.push(group, role, id, material, a, b, mul(x, rx), mul(z, rz), round, theta, options);
  }
  /** A die-cut plate facing +Z. Its full XYZ size is conservative, so
   * contact stays simple while a ray can miss clipped corners. The fan
   * centre is strictly internal; every directed edge sees it on the right.
   * @param group - Local assembly. @param role - Member kind. @param id - Stable occurrence.
   * @param material - Finish. @param centre - Metres. @param size - Full extents.
   * @param outline - Clockwise normalized XY vertices. @param options - LOD and contact. */
  plate(
    group: string,
    role: Role,
    id: string,
    material: Stock,
    centre: V,
    size: V,
    outline: NonNullable<Sweep["outline"]>,
    options: Pick<Shape, "last" | "solid"> = {},
  ) {
    if (
      outline.length < 3 ||
      outline.length > 32 ||
      outline.some(([x, y], i) => {
        const v = outline[(i + 1) % outline.length];
        return !v || !(Math.max(Math.abs(x), Math.abs(y)) <= 1 && x * v[1] - y * v[0] < -1e-8);
      })
    )
      throw RangeError("Invalid plate profile");
    const [x, y, z] = mul(size, 0.5);
    this.push(
      group,
      role,
      id,
      material,
      add(centre, [0, 0, -z]),
      add(centre, [0, 0, z]),
      [x, 0, 0],
      [0, -y, 0],
      false,
      0,
      { ...options, outline },
    );
  }
  /** @param group - Parent. @param role - Member type. @param suffix - Feature
   * occurrence. @param material - Surface. @param a - Start. @param b - End.
   * @param x - First half-axis. @param z - Second half-axis. @param round -
   * Profile. @param angle - Spin for collision. @param o - Optional overrides.
   * Reject reflected and singular bases here, before allocating GPU buffers. */
  private push(
    group: string,
    role: Role,
    suffix: string,
    material: Stock,
    a: V,
    b: V,
    x: V,
    z: V,
    round: boolean,
    angle: number,
    o: Shape & Pick<Sweep, "outline">,
  ) {
    const id = local(group + "." + role + "." + suffix),
      taper = o.taper ?? 1,
      last = o.last ?? 2;
    const n = cross(z, x),
      d = add(b, a, -1);
    if (o.square && (round || o.outline)) throw RangeError("Conflicting section shape");
    const outline = o.outline ?? (o.square ? squareBlank : undefined);
    if (!(d[0] * n[0] + d[1] * n[1] + d[2] * n[2] > 1e-12 && taper > 0))
      throw RangeError("Collapsed member " + id);
    this.members.push({
      id,
      group,
      role,
      material,
      a,
      b,
      x,
      z,
      round,
      ...(outline && { outline }),
      broad: o.broad ?? false,
      fine: o.fine ?? false,
      angle,
      last,
      taper,
      solid: o.solid ?? last === 2,
    });
  }
  /** @param tier - Preferred close-up quality. Allow only a whole
   * profile: never cut the final gate, planter or lamp out of the batch.
   * Even a split wall costs at most two vertices per triangle here, plus
   * two centres per sweep. 50k faces therefore also fit the 8 MiB lease. */
  admit(tier: Tier): Tier {
    if (tier === "eco" || tier === "standard") return tier;
    for (const candidate of ["ultra", "high"] as const) {
      if (tier === "high" && candidate === "ultra") continue;
      let count = 0;
      for (const m of this.members) {
        count += cost(m, 0, candidate).triangles;
        if (count > 50000) break;
      }
      if (count <= 50000) return candidate;
    }
    return "standard";
  }

  /** @param object - Catalog key. @param kg - Nominal supported mass.
   * @param articulated - Opt into tighter box axes on the interactive survey.
   * @param inspect - Reserve a shared Gallery-only lease for Near samples.
   * @returns Immutable-in-recipe member hierarchy, metre envelopes and one
   * conservative box per structural member. Contact proxies do not fill
   * passage openings and are not used for ray identification. */
  describe(object: string, kg: number, articulated = false, inspect = false): AssetConstruction {
    if (!this.feet.size || !this.datums.size || !this.members.length)
      throw Error("Unanchored street fixture");
    const root = local("fixture");
    const parts: AssetPart[] = [{ id: root, type: key("kind." + object), pose: zero }],
      groups = new Set<LocalId>(),
      slots: SurfaceSlot[] = [],
      colliders: ColliderRecipe[] = [];
    const min: [number, number, number] = [Infinity, Infinity, Infinity],
      max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const m of this.members) {
      const parent = local("assembly." + m.group);
      if (!groups.has(parent)) {
        parts.push({ id: parent, type: key("part.assembly"), parent: root, pose: zero });
        groups.add(parent);
      }
      const centre = mul(add(m.a, m.b), 0.5),
        extent = envelope(m, 0);
      for (const i of [0, 1, 2] as const) {
        min[i] = Math.min(min[i], centre[i] - extent[i] / 2);
        max[i] = Math.max(max[i], centre[i] + extent[i] / 2);
      }
      parts.push({ id: m.id, type: key("part." + m.role), parent, pose: pose(centre, m.angle) });
      slots.push({
        id: m.id,
        part: m.id,
        substance: key("substance." + stock[m.material]),
        appearance: key("finish." + m.material),
        optical:
          m.material === "glass"
            ? { kind: "transmissive", transmittance: glassTransmission }
            : { kind: "opaque" },
      });
      if (m.solid)
        colliders.push({
          id: m.id,
          part: m.id,
          response: "solid",
          ...contact(m, articulated),
        });
    }
    const supports = Array.from(this.feet, ([id, p]) => ({
      id: local("contact." + id),
      part: root,
      pose: pose(p),
      contract: key("ground"),
      version: 1,
      required: true,
      tolerance: 0.002,
      mode: "requiresSupport" as const,
      loadNewtons: (9.81 * kg) / this.feet.size,
    }));
    const attachments = Array.from(this.datums, ([id, p]) => ({
      id: local("mount." + id),
      part: root,
      pose: p,
      contract: key("datum"),
      version: 1,
      required: false,
      tolerance: 0.002,
    }));
    const ports = [...supports, ...attachments].map((p) => p.id);
    // An omitted ornament may have no direct coarse counterpart. The full
    // diagonal bounds its deviation without pretending that proxy is exact.
    const deviation = Math.hypot(...add(max, min, -1));
    const lods = ([0, 1, 2] as const).map((level) => {
      const tier = level === 0 && inspect ? this.admit("ultra") : "standard";
      const exactParts: LocalId[] = [];
      let maxTriangles = 0,
        vertices = 0;
      for (const m of this.members)
        if (m.last >= level) {
          const counts = cost(m, level, tier);
          maxTriangles += counts.triangles;
          // Smooth milled corners share vertices: High can use fewer
          // than Standard even while its silhouette has more segments.
          vertices +=
            tier === "high" ? Math.max(counts.vertices, cost(m, level).vertices) : counts.vertices;
          exactParts.push(m.id);
        }
      // 6 Float32 attributes plus, conservatively, three Uint32 indices per triangle.
      const maxBytes = 24 * vertices + 12 * maxTriangles;
      return {
        level,
        ports,
        exactParts,
        deviation: level === 0 ? 0 : deviation,
        maxTriangles,
        maxBytes,
      };
    });
    return {
      schemaVersion: 1,
      body: { kind: "static" },
      accuracy: "conservative",
      bounds: { min, max },
      parts,
      slots,
      supports,
      attachments,
      colliders,
      lods,
      fracture: { kind: "none", reason: key("static-survey") },
    };
  }
  /** @param level - Demand. @param signal - Worker lease. @returns Ownable
   * buffers, one draw per used finish even for repeated or damaged parts.
   * @param tier - Admitted sampling budget for isolated inspection. */
  emit(level: Level, signal: AbortSignal, tier: Tier = "standard") {
    const batches = new Map<Stock, SweepBatch>();
    for (const m of this.members)
      if (m.last >= level) {
        signal.throwIfAborted();
        const batch = batches.get(m.material) ?? new SweepBatch();
        batch.append(m, level, tier);
        batches.set(m.material, batch);
      }
    return Array.from(batches, ([name, batch]) => batch.seal(name));
  }
}
