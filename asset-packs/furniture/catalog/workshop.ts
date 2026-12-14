import type {
  GalleryGeometryQuality as Tier,
  GalleryMotionParent,
  AssetConstruction,
  AssetPart,
  ColliderRecipe,
  LocalPose,
} from "@scenurgy/asset-sdk";
import type {
  MechanismControl,
  MechanismManifest,
  MechanismOutput,
} from "@scenurgy/asset-sdk/mechanisms";
import { add, along, axes, Batch, euler, mix, scale, type Basis } from "./mesh";
import { key, local, substrates, type V, type Lod, type Stock, type Studio } from "./stock";

/** The two signs denote left/right or rear/front; IDs never use float positions. */
export const sides = [-1, 1] as const;
/** @param sign - Symmetry sign. @returns A valid name even for negative offsets. */
export const side = (sign: number) => (sign < 0 ? "left" : "right");
/** @param count - Number of occurrences. @param halfSpan - Symmetric extent.
 * @param emit - Centre and occurrence index. Supports a single centre feature. */
export function row(count: number, halfSpan: number, emit: (x: number, index: number) => void) {
  for (let i = 0; i < count; i++) emit(count === 1 ? 0 : halfSpan * ((2 * i) / (count - 1) - 1), i);
}
/** @param position - Part-local position. Mesh batches already use asset space;
 * part frames remain parallel for indexing ports and axis-aligned proxies. */
const pose = (position: V): LocalPose => ({ position, rotation: [0, 0, 0, 1] });
/** Native boards use the same Rz Ry Rx basis as the mesh's euler() function.
 * Never rotate an already expanded asset-space AABB around a door hinge: that
 * leaves a phantom wedge across the opening as the door swings back. */
function boardRotation([pitch, yaw, roll]: V): LocalPose {
  const sx = Math.sin(pitch / 2),
    cx = Math.cos(pitch / 2);
  const sy = Math.sin(yaw / 2),
    cy = Math.cos(yaw / 2);
  const sz = Math.sin(roll / 2),
    cz = Math.cos(roll / 2);
  return {
    position: [0, 0, 0],
    rotation: [
      sx * cy * cz - cx * sy * sz,
      cx * sy * cz + sx * cy * sz,
      cx * cy * sz - sx * sy * cz,
      cx * cy * cz + sx * sy * sz,
    ],
  };
}
/** Logical leaf, represented by an analytic envelope and a deferred emitter.
 * Structural stock survives every LOD; omitted details have no render hits. */
interface Leaf {
  readonly id: string;
  readonly stock: Stock;
  readonly at: V;
  readonly size: V;
  /** A moving angled board needs its own tight oriented contact. The enclosing
   * asset-space AABB above is only the union bound of the resting workshop. */
  readonly panel?: { readonly size: V; readonly angles: V };
  readonly last: Lod;
  readonly draw: (batch: Batch) => void;
}
/** @param basis - Panel axes. @param d - Three dimensions. @returns Conservative
 * axis-aligned extents of the transformed member using absolute basis columns. */
function envelope(basis: Basis, d: V): V {
  const project = (i: 0 | 1 | 2) =>
    Math.abs(basis[0][i]) * d[0] + Math.abs(basis[1][i]) * d[1] + Math.abs(basis[2][i]) * d[2];
  return [project(0), project(1), project(2)];
}
/** Builders supply either one common operation or a short ordered stroke
 * per emitted owner, e.g. successive slats turning a corner at different
 * fractions of a shared actuator. Maps remain private to the workshop. */
export type JointOperation =
  | Omit<Extract<MechanismOutput, { kind: "translate" }>, "part">
  | Omit<Extract<MechanismOutput, { kind: "hinge" }>, "part">;
interface JointMotion extends Omit<MechanismControl, "outputs"> {
  readonly motion:
    | JointOperation
    | { readonly steps: readonly JointOperation[] }
    | ReadonlyMap<string, readonly JointOperation[]>;
  readonly fixed?: readonly string[];
  /** Optional physical carrier, never a material or a guessed prefix. */
  readonly carrier?: string;
}
interface JointBinding {
  readonly descriptor: Omit<JointMotion, "fixed" | "carrier">;
  readonly carrier?: string;
  readonly leaves: readonly Leaf[];
}

/** A recipe is planned once as variably sized joinery, not as high-poly mesh.
 * Only materialisation allocates vertex/index arrays for the requested LOD. */
export class Workshop {
  private readonly leaves: Leaf[] = [];
  private readonly mounts = new Map<string, V>();
  private readonly feet = new Map<string, V>();
  private readonly edge: number;
  private readonly joints: JointBinding[] = [];
  /** @param params - Controls that affect all joints in this piece.
   * @param interactive - True only for an independently versioned transient
   * Gallery request or an independently installed, versioned World recipe. */
  constructor(
    params: Studio,
    readonly interactive = false,
    /** Layered hosts can compose child rotations on lifted assemblies.
     * The flat v1 fixture adapter has no motionParent channel. */
    readonly layered = false,
  ) {
    this.edge = 0.012 + 0.15 * params.rounding;
  }
  /** Emit the joint geometry once and retain exact produced leaf ownership.
   * Addresses come from the machining joint, not a label search on rendered
   * data. Fixed hardware still belongs to the original material/semantic batches. */
  moving(joint: JointMotion, emit: () => void): void {
    const start = this.leaves.length;
    emit();
    if (!this.interactive) return;
    const { fixed, carrier, ...descriptor } = joint;
    const anchored = new Set(fixed);
    this.joints.push({
      descriptor,
      ...(carrier && { carrier }),
      leaves: this.leaves.slice(start).filter((leaf) => !anchored.has(leaf.id)),
    });
  }
  /** The caster or piston belongs to a different actuator. Bind only the
   * retained leaves to this physical carrier at the requested tier. */
  parents(level: Lod): GalleryMotionParent[] {
    return this.joints.flatMap(({ carrier, leaves }) =>
      carrier
        ? leaves
            .filter((leaf) => leaf.last >= level)
            .map(({ id: part }) => ({ part, parent: carrier }))
        : [],
    );
  }

  /** One phase can move many spatially separate, already-cut bearings.
   * Use the explicit production list and refuse a dangling owner. */
  drive(
    joint: Omit<JointMotion, "motion" | "fixed" | "carrier">,
    motion: ReadonlyMap<string, readonly JointOperation[]>,
  ) {
    if (!this.interactive) return;
    const leaves = this.leaves.filter((leaf) => motion.has(leaf.id));
    if (leaves.length !== motion.size) throw Error("Missing driven stock");
    this.joints.push({ descriptor: { ...joint, motion }, leaves });
  }
  /** Resolve outputs for only the actual resident LOD. A distant missing
   * moulding has no optical geometry and therefore no phantom moving output. */
  mechanisms(level: Lod): MechanismManifest | undefined {
    const controls = this.joints.flatMap(({ descriptor: { motion, ...descriptor }, leaves }) => {
      const outputs = leaves
        .filter((leaf) => leaf.last >= level)
        .flatMap(({ id: part }) => {
          const operations =
            "kind" in motion ? [motion] : "steps" in motion ? motion.steps : motion.get(part);
          if (!operations?.length) throw Error("Missing stroke for moving stock: " + part);
          return operations.map((operation) => ({ ...operation, part }));
        });
      return outputs.length ? [{ ...descriptor, outputs }] : [];
    });
    return controls.length ? { schemaVersion: 1, controls } : undefined;
  }
  /** @param id - Semantic role and occurrence. @param stock - Surface role.
   * @param at - Centre. @param size - Width, height and depth. @param angles -
   * Local XYZ radians. @param last - Last retained LOD. @param soft - Override
   * edge easing for upholstered forms. @param roundDepth - Vertical edge shaping, independent of the corner plan.
   * @param tailored - A padded boxing seam, never on hard sheet stock. */
  board(
    id: string,
    stock: Stock,
    at: V,
    size: V,
    angles: V = [0, 0, 0],
    last: Lod = 2,
    soft = this.edge,
    roundDepth = 1,
    tailored = false,
  ) {
    const frame = euler(angles);
    this.leaves.push({
      id,
      stock,
      at,
      size: envelope(frame, size),
      ...(this.interactive && angles.some((v) => v !== 0) && { panel: { size, angles } }),
      last,
      draw: (batch) => {
        batch.panel(at, frame, size, soft, roundDepth, tailored);
      },
    });
  }
  /** @param id - Stable ownership path. @param stock - Finish. @param at - Centre.
   * @param size - Physical cushion size. @param angles - Pitch, yaw and roll.
   * @param loft - Roll-off fraction, independent of thickness. */
  pad(id: string, stock: Stock, at: V, size: V, angles: V = [0, 0, 0], loft = 0.46) {
    this.board(id, stock, at, size, angles, 2, loft, 1, true);
  }
  /** @param id - Role and instance. @param stock - Timber, upholstery or fitting.
   * @param a - Base. @param b - Tip. @param radius - Base radius in metres.
   * @param ratio - Tip/base radius. @param turn - Relief depth. @param last -
   * Coarsest LOD. @param upright - Horizontal cuts for contacting splayed legs.
   * @param depth - Independent transverse radius. @param wide - Broad lathe. */
  rod(
    id: string,
    stock: Stock,
    a: V,
    b: V,
    radius: number,
    ratio = 1,
    turn = 0,
    last: Lod = 2,
    upright = false,
    depth = radius,
    wide = false,
  ) {
    const frame = upright ? axes : along(a, b);
    const extent = envelope(frame, [2 * radius, 0, 2 * depth]);
    const s = Math.max(1, ratio) + turn * 0.32;
    const length: V = [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])];
    this.leaves.push({
      id,
      stock,
      at: mix(a, b, 0.5),
      size: add(length, scale(extent, s)),
      last,
      draw: (batch) => {
        batch.lathe(a, b, frame, [radius, depth], ratio, turn, wide);
      },
    });
  }
  /** @param id - Part. @param stock - Finish. @param at - Midplane centre.
   * @param size - Full diameters X/Z with thickness Y. @param last - Final LOD. */
  disc(id: string, stock: Stock, at: V, size: V, last: Lod = 2) {
    this.rod(
      id,
      stock,
      add(at, [0, -size[1] / 2, 0]),
      add(at, [0, size[1] / 2, 0]),
      size[0] / 2,
      1,
      0,
      last,
      true,
      size[2] / 2,
      true,
    );
  }
  /** @param id - Member. @param stock - Finish. @param a - First end. @param b -
   * Second end. @param gauge - Cross section in X. @param broad - Local Z.
   * @param last - Retained LOD. @param flat - Disable tiny end chamfers on textile strips.
   * A beam in a single vertical plane can use a single inverse tangent. */
  rail(
    id: string,
    stock: Stock,
    a: V,
    b: V,
    gauge: number,
    broad: number,
    last: Lod = 2,
    flat = false,
  ) {
    const [dx, dy, dz] = add(b, scale(a, -1));
    const pitch = Math.atan2(dz, Math.hypot(dx, dy)),
      roll = -Math.atan2(dx, dy);
    this.board(
      id,
      stock,
      mix(a, b, 0.5),
      [gauge, Math.hypot(dx, dy, dz), broad],
      [pitch, 0, roll],
      last,
      flat ? 0 : this.edge,
    );
  }
  /** @param id - Role prefix. @param stock - Surface. @param points - Polygonal
   * bend centreline. @param radius - Round rod radius. @param last - Retained LOD.
   * A small overlap on interior stations prevents pinholes between facets. */
  bend(id: string, stock: Stock, points: readonly V[], radius: number, last: Lod = 2) {
    points.forEach((p, i) => {
      const q = points[i + 1];
      if (!q) return;
      const w = Math.min(0.15, (0.48 * radius) / Math.hypot(...add(p, scale(q, -1))));
      this.rod(
        id + "." + String(i),
        stock,
        mix(p, q, i === 0 ? 0 : -w),
        mix(p, q, i === points.length - 2 ? 1 : 1 + w),
        radius,
        1,
        0,
        last,
      );
    });
  }
  /** @param id - Exact occurrence address. @param point - Structural contact,
   * independent of rendering. Wall brackets may use a back-plane point. */
  foot(id: string, point: V) {
    this.feet.set(id, point);
  }
  /** @param id - Host interaction datum. @param point - Metres, not a promise
   * of clearance, load certification, animation or world placement. */
  mount(id: string, point: V) {
    this.mounts.set(id, point);
  }
  /** Dry-run only the two opt-in close-up profiles against the actual
   * prepared triangle lease. Never shed a drawer, spindle or contact to
   * make an edit fit. A complete downgrade is visible to the inspector.
   * No preflight or additional arrays in ordinary World and distant builds. */
  inspectionTier(requested: Tier, maxTriangles: number): Tier {
    let tier = requested;
    while (tier === "high" || tier === "ultra") {
      let total = 0;
      const meter = new Batch(0, tier, (n) => {
        total += n;
      });
      for (const leaf of this.leaves) {
        leaf.draw(meter);
        if (total > maxTriangles) break;
      }
      if (total <= maxTriangles) break;
      tier = tier === "ultra" ? "high" : "standard";
    }
    return tier;
  }
  /** @param level - Only requested level. @param signal - Host cancellation.
   * @param tier - Near inspection tooling only.
   * @returns Material batches with exact optical addresses. */
  render(level: Lod, signal: AbortSignal, tier: Tier = "standard") {
    const batches = new Map<Stock, Batch>();
    for (const leaf of this.leaves) {
      if (leaf.last < level) continue;
      signal.throwIfAborted();
      const draw = batches.get(leaf.stock) ?? new Batch(level, tier);
      draw.part(leaf.id, leaf.draw);
      batches.set(leaf.stock, draw);
    }
    return Array.from(batches, ([stock, draw]) => draw.seal(stock));
  }
  /** @param wall - Use wall rather than floor support. @param mass - Nominal kg.
   * @returns Stable component tree and conservative per-member broad-phase
   * proxies. A contact box is not the surface used by Semantic Vision. */
  declare(wall: boolean, mass: number, leaseMovingContacts = false): AssetConstruction {
    const root = local("frame"),
      zero = pose([0, 0, 0]);
    const parts: AssetPart[] = [{ id: root, type: key("part.frame"), pose: zero }];
    const groups = new Set<string>(),
      ids = new Set<string>();
    const colliders: ColliderRecipe[] = [];
    // Gallery preview never certifies stock as a frozen moving-body proxy.
    // Only a separate native runtime edition may lease its analytic boxes.
    // Signed v1 recipes have no recorded joints and retain original colliders.
    const moving =
      this.interactive && !leaseMovingContacts
        ? new Set(this.joints.flatMap(({ leaves }) => leaves.map((leaf) => leaf.id)))
        : undefined;
    const min: [number, number, number] = [Infinity, Infinity, Infinity],
      max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    const slots = this.leaves.map(({ id, stock, at, size, last, panel }) => {
      if (ids.has(id) || size.some((d) => !Number.isFinite(d) || d <= 0))
        throw Error("Invalid joinery: " + id);
      ids.add(id);
      for (const i of [0, 1, 2] as const) {
        min[i] = Math.min(min[i], at[i] - size[i] / 2);
        max[i] = Math.max(max[i], at[i] + size[i] / 2);
      }
      const part = local(id),
        role = id.split(".")[0] ?? id;
      const parent = local("group." + role);
      if (!groups.has(role)) {
        groups.add(role);
        parts.push({ id: parent, parent: root, type: key("part.assembly"), pose: zero });
      }
      parts.push({ id: part, parent, type: key("part." + role), pose: pose(at) });
      if (last === 2 && !moving?.has(id))
        colliders.push({
          id: part,
          part,
          response: "solid",
          pose: leaseMovingContacts && panel ? boardRotation(panel.angles) : zero,
          shape: { kind: "box", size: leaseMovingContacts && panel ? panel.size : size },
        });
      return {
        id: part,
        part,
        substance: key("stock." + substrates[stock]),
        appearance: key("finish." + stock),
        optical:
          stock === "glass"
            ? { kind: "transmissive" as const, transmittance: 0.78 }
            : { kind: "opaque" as const },
      };
    });
    if (!this.feet.size || !this.mounts.size) throw Error("No contact or use datum");
    const port = (name: string, point: V, contract: string, required: boolean) => ({
      id: local(name),
      part: root,
      pose: pose(point),
      contract: key(contract),
      version: 1,
      tolerance: 0.002,
      required,
    });
    const supports = Array.from(this.feet, ([id, point]) => ({
      ...port("support." + id, point, wall ? "wall" : "floor", true),
      mode: "requiresSupport" as const,
      loadNewtons: (9.81 * mass) / this.feet.size,
    }));
    const attachments = Array.from(this.mounts, ([id, point]) =>
      port("datum." + id, point, "datum", false),
    );
    const ports = [...supports, ...attachments].map((p) => p.id);
    const span = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
    return {
      schemaVersion: 1,
      bounds: { min, max },
      accuracy: "conservative",
      parts,
      slots,
      colliders,
      supports,
      attachments,
      body: { kind: "static" },
      fracture: { kind: "none", reason: key("static.display") },
      lods: ([0, 1, 2] as const).map((level) => ({
        level,
        deviation: span * ([0, 0.08, 0.24] as const)[level],
        maxTriangles: ([48000, 20000, 9000] as const)[level],
        maxBytes: ([6000000, 2500000, 1200000] as const)[level],
        exactParts: this.leaves.filter((l) => l.last >= level).map((l) => local(l.id)),
        ports,
      })),
    };
  }
}
