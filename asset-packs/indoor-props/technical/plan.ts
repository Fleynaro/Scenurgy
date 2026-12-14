import { tooling } from "../detailing";
import { galleryArticulation, type GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { galleryLightRig } from "@scenurgy/asset-sdk";
import type { LocalId } from "@scenurgy/contracts";
import type {
  AssetConstruction,
  AssetPart,
  GalleryMesh,
  GalleryEmissionControl,
  GalleryGeometryQuality,
  GalleryStock,
  GalleryPracticalHead,
  GalleryModel,
  GeometryBatch,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { Batch, add, delta, mul, turn } from "./mesh";
import type { Point, Level, Finish } from "./mesh";

/** Editable film properties are separate from the stock and from the silhouette. */
export interface FinishSpec {
  /** Optional emitter pigment in packed sRGB8; never a global scene-light setting. */ readonly lightColor?: number;
  /** Linear self-emission, independent of the polished housing. */ readonly brightness?: number;
  /** sRGB8 coating on the principal paint channel. */ readonly paint: number;
  /** sRGB8 trim on independent inserts. */ readonly trim: number;
  /** Fraction of exposed metal on the principal channel. */ readonly metallic: number;
  /** Additional polishing on both user finish channels. */ readonly polish: number;
  /** Optical abrasion of the two exposed coatings. */ readonly wear: number;
}
/** Immutable per-component plan. It contains no vertex data, and therefore no expensive
 * far-view dependence on near-view buffers. Bounds are in authoring millimetres. */
interface Piece {
  /** A path of stable family/row/column identities. */ readonly id: LocalId;
  /** Batching key for the physical finish. */ readonly stock: Finish;
  /** Last visible LOD, inclusive. */ readonly through: Level;
  /** Axis-aligned stock extrema. */ readonly min: Point;
  readonly max: Point;
  /** Triangle ceiling for all three possible requests. */ readonly costs: Point;
  /** Emit just this piece at the requested detail. */ readonly emit: (
    target: Batch,
    lod: Level,
  ) => void;
}
/** Native construction plus two memory-sharing views of the selected level. */
export interface ArticleModel extends GalleryModel {
  /** Static proxy, stock, optical slots, exact part coverage and budgets. */ readonly construction: AssetConstruction;
  /** Indexed geometry for SDK verification or a separately installed adapter. */ readonly geometry: readonly GeometryBatch[];
}
/** Unstyled laboratory stocks: substance, sRGB8, metal fraction, roughness, opacity, emission.
 * The final, optional process describes an exposed finish. An emissive
 * display is not a second pane. Paper and ink are not casing material.
 * Opaque smoked optics have a dark tint; only genuine transparent panes transmit. */
function finishTable(
  p: FinishSpec,
): Record<Finish, readonly [string, number, number, number, number, number, GalleryStock?]> {
  const shell = p.metallic >= 0.5 ? "metal" : "polymer";
  return {
    shell: [shell, p.paint, p.metallic, 0.74 - 0.58 * p.polish, 1, 0, shell],
    accent: ["polymer", p.trim, 0.1, 0.75 - 0.58 * p.polish, 1, 0, "polymer"],
    rubber: ["rubber", 0x242930, 0, 0.82, 1, 0, "rubber"],
    steel: ["steel", 0xb9c8d2, 0.83, 0.29, 1, 0, "metal"],
    brass: ["brass", 0xe2b25e, 0.84, 0.24, 1, 0, "metal"],
    copper: ["copper", 0xcd7c55, 0.8, 0.34, 1, 0, "metal"],
    glass: ["glass", 0xb2e7ee, 0.04, 0.12, 0.27, 0, "glass"],
    dial: ["ceramic", 0xeee7d4, 0, 0.4, 1, 0, "ceramic"],
    paper: ["paper", 0xffefd3, 0, 0.87, 1, 0],
    wood: ["wood", 0xb47641, 0, 0.61, 1, 0, "timber"],
    glow: ["glass", p.lightColor ?? 0xffd691, 0.01, 0.32, 1, p.brightness ?? 0.58],
    ceramic: ["ceramic", 0xf6f4ed, 0, 0.23, 1, 0, "ceramic"],
    ink: ["pigment", 0x131922, 0.04, 0.64, 1, 0],
    screen: ["glass", 0x16334a, 0.16, 0.16, 1, 0.08],
    fabric: ["fabric", 0x48515b, 0.01, 0.96, 1, 0],
  };
}
const axis = [0, 1, 2] as const;
const id = (value: string) => parseLocalId(value, "article");
const symbol = (name: string) => parseSymbol("indoor-props:" + name, "article");
const impose = (f: (axis: Level) => number): Point => [f(0), f(1), f(2)];
const rotation = [0, 0, 0, 1] as const;
/** All dimensions and positions are authoring millimetres. This class records manufacturing
 * primitives, not a pre-baked collection of per-object templates. Every recipe controls
 * its own hierarchy and topology. The same plan then backs three budgeted representations. */
export class Workshop {
  private readonly pieces: Piece[] = [];
  private readonly joints: (GalleryJoint & { readonly through?: Level })[] = [];
  private readonly circuits: GalleryEmissionControl[] = [];

  /** A moving display or an indicator is not an extra scene light. Scope the
   * rating to its exact leaf: the same glass batch can also contain a lens
   * or a door which must remain dark when a screen is switched on. */
  display(
    owner: string,
    label = "Display brightness",
    stock: Finish = "screen",
    initial = 0.38,
    emission = 1.2,
    rgb?: number,
  ) {
    if (!this.interactive) return;
    this.circuits.push({
      kind: "emission",
      path: [owner],
      id: "brightness",
      label,
      initial,
      durationTicks: 10,
      parts: [owner],
      ratings: [{ material: stock, emission, ...(rgb !== undefined && { rgb }) }],
      coldReflectance: stock === "screen" ? 0.43 : 1,
    });
  }
  private readonly practicals: GalleryPracticalHead[] = [];
  /** Register a fixture's actual optical centre in authored millimetres. */
  practical(
    id: string,
    lens: string,
    at: Point,
    color: number,
    reach: number,
    candela: number,
    emission: number,
    on: boolean,
    label = "Lamp power",
    effect: Pick<GalleryPracticalHead, "linkedLenses" | "hideWhenOff"> = {},
  ) {
    if (!this.interactive || !color) return;
    this.practicals.push({
      id,
      lens,
      label,
      at,
      color,
      range: reach,
      intensity: candela,
      emission,
      on,
      // A visible filament can dim. A mesh representing an extinguished
      // flame instead disappears; its linked effect is intentionally binary.
      ...(!effect.hideWhenOff && { continuous: true }),
      ...effect,
    });
  }
  private readonly ring: Point;
  private readonly thread: Point;
  private readonly fillet: number;
  /** Native providers retain their authored variants and never acquire live state. */
  constructor(
    readonly interactive = false,
    private readonly inspectionMount?: "ceiling" | "wall",
    quality: GalleryGeometryQuality = "standard",
  ) {
    const tool = tooling[quality];
    this.ring = [tool.bore, 12, 8];
    this.thread = [tool.wire, 8, 4];
    this.fillet = tool.fillet;
  }
  /** Costs are exact before allocating a single mesh. Refuse a dense batch
   * of tiny rounded keys here rather than allocating disposable geometry. */
  fitsBudget(lod: Level): boolean {
    return (
      this.fillet <= 1 || this.pieces.reduce((sum, piece) => sum + piece.costs[lod], 0) <= 24000
    );
  }

  /** @param joint - Authored motion in the same millimetre frame as its
   * actual stock. @param through - Last LOD with visible proof of travel:
   * a perfectly symmetric knob with a missing index mark is not an action.
   * A signed native provider never acquires a mutable control from this. */
  joint(joint: GalleryJoint, through: Level = 2): void {
    if (this.interactive) this.joints.push({ ...joint, through });
  }

  /** Emit one real rigid hinge. The occurrence and its roots match the
   * declared construction hierarchy. The hinge datum is in authoring mm. */
  hinge(
    path: string,
    label: string,
    pivot: Point,
    axis: Point,
    radians: number,
    roots: readonly string[],
    initial = 0,
  ): void {
    if (!this.interactive) return;
    this.joints.push({
      path: [path],
      id: "open",
      label,
      initial,
      durationTicks: 48,
      motions: roots.map((root) => ({ root, kind: "hinge", pivot, axis, radians })),
    });
  }
  /** Translate real drawer stock in millimetres with the same ownership. */
  slide(path: string, label: string, delta: Point, roots: readonly string[]): void {
    this.trajectory(path, label, [{ delta }], roots);
  }
  /** Translate dismantled stock along the whole clearance path. No owner
   * position is teleported, and every stage reverses in opposite order. */
  trajectory(
    path: string,
    label: string,
    moves: readonly {
      readonly delta: Point;
      readonly phase?: readonly [number, number];
    }[],
    roots: readonly string[],
  ): void {
    if (!this.interactive) return;
    this.joints.push({
      path: [path],
      id: "open",
      label,
      initial: 0,
      durationTicks: 48,
      motions: roots.flatMap((root) => moves.map((move) => ({ root, kind: "translate", ...move }))),
    });
  }
  /** Hollow profile with geometric walls, rim and no cap over the mouth. */
  vessel(
    name: string,
    stock: Finish,
    low: number,
    high: number,
    a: number,
    b: number,
    thickness: number,
  ) {
    const r = Math.max(a, b);
    if (thickness <= 0 || thickness >= Math.min(a, b)) throw Error("Inverted vessel wall");
    this.record(
      name,
      stock,
      [-r, low, -r],
      [r, high, r],
      2,
      (lod) => 8 * this.ring[lod],
      (batch, lod) => {
        batch.annularWall(low, high, a, b, thickness, this.ring[lod], this.fillet > 1 && lod === 0);
      },
    );
  }
  /** Closed stock with an open, front-facing hole. A square flange uses the
   * same aperture as the round gasket. Bounds remain identical at all LODs. */
  frontBore(
    name: string,
    stock: Finish,
    centre: Point,
    depth: number,
    inner: number,
    outer: number,
    square = false,
  ) {
    if (!(inner > 0 && outer > inner)) throw Error("Inverted bored stock");
    const extents: Point = [outer, outer, depth / 2];
    const sides = [this.ring[0], 16, 8] as const;
    this.record(
      name,
      stock,
      delta(centre, extents),
      add(centre, extents),
      2,
      (lod) => 8 * sides[lod],
      (batch, lod) => {
        batch.frontBore(
          centre,
          depth,
          inner,
          outer,
          sides[lod],
          square,
          this.fillet > 1 && lod === 0,
        );
      },
    );
  }

  /** Register one solid with its metric envelope, not a mesh-derived bound that might
   * shrink when a coarser tessellation misses a curved extremum. */
  private record(
    name: string,
    stock: Finish,
    min: Point,
    max: Point,
    through: Level,
    cost: (level: Level) => number,
    emit: Piece["emit"],
  ): void {
    if (axis.some((k) => !(max[k] > min[k]))) throw Error("Collapsed component " + name);
    this.pieces.push({
      id: id(name),
      stock,
      min,
      max,
      through,
      costs: impose((k) => (k <= through ? cost(k) : 0)),
      emit,
    });
  }
  /** Flat panel or edge-broken casting, optionally turned in the XZ plane. Half extent of a
   * rotated box is abs(R) times its unrotated half extent; that also bounds its bevels. */
  box(
    name: string,
    stock: Finish,
    c: Point,
    size: Point,
    bevel = 0,
    through: Level = 2,
    angle = 0,
  ): void {
    // Thin keycaps need a real highlight roll, but four strips on a
    // sub-2 mm edge spend more geometry than the visible housing.
    const fillet = bevel < 2 ? Math.min(this.fillet, 3) : this.fillet;
    const a = Math.abs(Math.cos(angle)),
      b = Math.abs(Math.sin(angle));
    const d: Point = [
      (a * size[0] + b * size[2]) / 2,
      size[1] / 2,
      (b * size[0] + a * size[2]) / 2,
    ];
    this.record(
      name,
      stock,
      delta(c, d),
      add(c, d),
      through,
      // Six faces, twelve edge ribbons and eight triangular corner grids.
      (l) => 12 + (bevel > 0 && l === 0 ? 24 * fillet + 8 * fillet ** 2 : 0),
      (batch, l) => {
        batch.box(c, size, l === 0 && fillet ? bevel : 0, angle, fillet);
      },
    );
  }
  /** A tapered rectangular section, measured at its back and front lower
   * centreline in increasing Z. End heights and widths are independent. */
  wedge(
    name: string,
    stock: Finish,
    back: Point,
    front: Point,
    width: number,
    tip: number,
    height: number,
    endHeight: number,
    through: Level = 2,
  ): void {
    if (front[2] <= back[2] || Math.min(width, tip, height, endHeight) <= 0)
      throw Error("Invalid pressed section " + name);
    this.record(
      name,
      stock,
      [Math.min(back[0] - width / 2, front[0] - tip / 2), Math.min(back[1], front[1]), back[2]],
      [
        Math.max(back[0] + width / 2, front[0] + tip / 2),
        Math.max(back[1] + height, front[1] + endHeight),
        front[2],
      ],
      through,
      () => 12,
      (target) => {
        target.wedge(back, front, width, tip, height, endHeight);
      },
    );
  }
  /** A strip lying in XZ, trimmed between two points without two independent pose controls. */
  strip(
    name: string,
    stock: Finish,
    a: Point,
    b: Point,
    width: number,
    height: number,
    bevel = 0,
    through: Level = 2,
  ): void {
    const [x, y, z] = delta(b, a);
    if (y !== 0) throw Error("Horizontal strip endpoints differ in height");
    this.box(
      name,
      stock,
      mul(add(a, b), 0.5),
      [Math.hypot(x, z), height, width],
      bevel,
      through,
      Math.atan2(z, x),
    );
  }
  /** Round shafts, seals, tapered handles. Each end disc projects on an axis k with radius
   * r*sqrt(1−w[k]²) by Pythagoras, where w is the unit direction of the centreline. */
  rod(
    name: string,
    stock: Finish,
    a: Point,
    b: Point,
    r: number,
    endRadius = r,
    through: Level = 2,
    small = false,
  ): void {
    const d = delta(a, b),
      len = Math.hypot(...d);
    if (!(r > 0 && endRadius > 0 && len > 0)) throw Error("Invalid shaft " + name);
    const disc = impose((k) => Math.sqrt(Math.max(0, 1 - (d[k] / len) ** 2)));
    const n = small ? this.thread : this.ring;
    this.record(
      name,
      stock,
      impose((k) => Math.min(a[k] - r * disc[k], b[k] - endRadius * disc[k])),
      impose((k) => Math.max(a[k] + r * disc[k], b[k] + endRadius * disc[k])),
      through,
      (l) => 4 * n[l] - 4,
      (batch, l) => {
        batch.rod(a, b, r, endRadius, n[l]);
      },
    );
  }
  /** Radius along each axis, not diameter. Reserve the two pole fans exactly once. */
  oval(name: string, stock: Finish, c: Point, r: Point, through: Level = 2): void {
    // A doubly curved cap has quadratic cost. Keep sub-centimetre
    // studs smooth without giving each stud the whole jug's budget.
    const near = Math.min(this.ring[0], Math.max(...r) < 10 ? (this.fillet === 2 ? 28 : 32) : 56);
    const sides: Point = [near, this.ring[1], this.ring[2]];
    this.record(
      name,
      stock,
      delta(c, r),
      add(c, r),
      through,
      (l) => sides[l] * (sides[l] - 2),
      (batch, l) => {
        batch.oval(c, r, sides[l]);
      },
    );
  }
  /** Parameterized cord or handle. Reducing both centreline and cross-section samples
   * avoids retaining an expensive near curve on a distant power cord. */
  path(
    name: string,
    stock: Finish,
    fn: (t: number) => Point,
    r: number,
    segments = 24,
    through: Level = 2,
    closed = false,
  ): void {
    // Build the one-dimensional design curve once. All requested chord sets are
    // subsets of this grid, so even narrow endpoint bends are enclosed at every tier.
    const count = Math.max(8, Math.ceil(segments / 4) * 4);
    const samples = Array.from({ length: count + (closed ? 0 : 1) }, (_, i) => fn(i / count));
    const steps = impose((l) => Math.max(closed ? 8 : 4, count >> l));
    this.record(
      name,
      stock,
      impose((k) => Math.min(...samples.map((p) => p[k])) - r),
      impose((k) => Math.max(...samples.map((p) => p[k])) + r),
      through,
      (l) => 2 * this.thread[l] * steps[l] + (closed ? 0 : 2 * (this.thread[l] - 2)),
      (target, l) => {
        const stride = count / steps[l];
        target.path(
          samples.filter((_, i) => i % stride === 0),
          r,
          this.thread[l],
          closed,
        );
      },
    );
  }
  /** Round tube surrounding an open centre. The plane names specify the two radius axes. */
  loop(
    name: string,
    stock: Finish,
    c: Point,
    plane: "xy" | "xz" | "yz",
    a: number,
    b: number,
    r: number,
    through: Level = 2,
  ): void {
    this.path(
      name,
      stock,
      (t) => {
        const x = Math.cos(turn * t) * a,
          y = Math.sin(turn * t) * b;
        return add(c, plane === "xy" ? [x, y, 0] : plane === "xz" ? [x, 0, y] : [0, x, y]);
      },
      r,
      32,
      through,
      true,
    );
  }
  /** Convert the accepted structural plan into SDK records and requested buffers only.
   * Prefixes of part names are static joint frames at the article origin. Each leaf
   * pivot sits at its own design centre. Live actuators are bound only to surviving leaves. */
  realize(article: string, lod: Level, ratio: number, p: FinishSpec): ArticleModel {
    const scale = ratio / 1000;
    const low = impose((k) => Math.min(...this.pieces.map((v) => v.min[k])));
    const high = impose((k) => Math.max(...this.pieces.map((v) => v.max[k])));
    const local = (v: Point): Point => mul(delta(v, [0, low[1], 0]), scale);
    const extents = mul(delta(high, low), scale);
    const origin: Point = [0, 0, 0];
    const root = id("article");
    const parts: AssetPart[] = [
      { id: root, type: symbol(article), pose: { position: origin, rotation } },
    ];
    const slots: SurfaceSlot[] = [];
    const seen = new Set<string>([root]);
    const finish = finishTable(p);
    const batches = new Map<Finish, Batch>();
    for (const piece of this.pieces) {
      const [substance, , , , opacity] = finish[piece.stock];
      let parent = root,
        group = "";
      const keys = piece.id.split(".");
      for (const key of keys.slice(0, -1)) {
        group = group ? group + "." + key : key;
        const node = id(group);
        if (!seen.has(node)) {
          seen.add(node);
          parts.push({
            id: node,
            parent,
            type: symbol("assembly." + key),
            pose: { position: origin, rotation },
          });
        }
        parent = node;
      }
      if (seen.has(piece.id)) throw Error("Duplicate or ambiguous stock id " + piece.id);
      seen.add(piece.id);
      parts.push({
        id: piece.id,
        parent,
        type: symbol("component." + piece.id.replace(/\d+/g, "")),
        pose: { position: local(mul(add(piece.min, piece.max), 0.5)), rotation },
      });
      slots.push({
        id: piece.id,
        part: piece.id,
        substance: symbol("substance." + substance),
        appearance: symbol("finish." + piece.stock),
        optical:
          opacity === 1 ? { kind: "opaque" } : { kind: "transmissive", transmittance: 1 - opacity },
      });
      if (piece.through < lod) continue;
      const batch = batches.get(piece.stock) ?? new Batch(scale, low[1]);
      batches.set(piece.stock, batch);
      batch.draw(piece.id, (b) => {
        piece.emit(b, lod);
      });
    }
    // Only a conservative static occupancy proxy is promised: never use this box for
    // aperture visibility, load certification, grasping or fine contact decisions.
    const construction: AssetConstruction = {
      schemaVersion: 1,
      bounds: { min: local(low), max: local(high) },
      accuracy: "conservative",
      parts,
      slots,
      attachments: [],
      supports: [],
      colliders: [
        {
          id: id("envelope"),
          part: root,
          response: "solid",
          pose: { position: local(mul(add(low, high), 0.5)), rotation },
          shape: { kind: "box", size: extents },
        },
      ],
      body: { kind: "static" },
      fracture: { kind: "none", reason: symbol("static-display") },
      lods: axis.map((level) => {
        const triangles = this.pieces.reduce((n, piece) => n + piece.costs[level], 0);
        // Any point from either LOD lies within the common box. Its diagonal is an
        // intentionally conservative error ceiling for omitted protrusions. A triangle
        // can allocate at most three distinct XYZ position/normal tuples + 32-bit indices.
        return {
          level,
          maxTriangles: triangles,
          maxBytes: triangles * 84,
          deviation: level ? Math.hypot(...extents) : 0,
          exactParts: this.pieces
            .filter((piece) => piece.through >= level)
            .map((piece) => piece.id),
          ports: [],
        };
      }),
    };
    const geometry: GeometryBatch[] = [];
    const meshes: GalleryMesh[] = [];
    let triangles = 0,
      bytes = 0;
    for (const [stock, batch] of batches) {
      const [, color, metallic, roughness, opacity, emission, process] = finish[stock];
      const result = batch.finish(stock);
      geometry.push(result);
      const { positions, normals, indices, surfaces } = result;
      triangles += indices.length / 3;
      bytes += positions.byteLength + normals.byteLength + indices.byteLength;
      meshes.push({
        part: root,
        material: stock,
        // The signed buildNative path returns the original geometry, slot
        // table and swatches. Only the interactive projection advertises PBR.
        ...(this.interactive && process ? { stock: process } : {}),
        ...(this.interactive && lod === 0 && stock === "fabric"
          ? { detail: { kind: "weave", strength: 0.61 } as const }
          : {}),
        color: [(color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255],
        roughness,
        metallic,
        opacity,
        emission,
        weathering: stock === "shell" || stock === "accent" ? p.wear : 0,
        positions,
        normals,
        indices,
        surfaces,
      });
    }
    const practicals = this.practicals.filter(({ lens }) =>
      construction.lods[lod]?.exactParts.includes(id(lens)),
    );
    // Author in millimetres, then survey at the final size and floor datum.
    // A dark lamp keeps only a rating; it is not an active static light.
    const rig = practicals.length
      ? galleryLightRig(
          practicals.map((q) => ({
            ...q,
            at: local(q.at),
            range: q.range * ratio,
            intensity: q.intensity * ratio * ratio,
          })),
        )
      : undefined;
    const emissionControls = this.circuits.filter(({ parts }) =>
      parts.every((part) => construction.lods[lod]?.exactParts.includes(id(part))),
    );
    const model: ArticleModel = {
      ...(emissionControls.length && { emissionControls }),
      ...(rig
        ? ({
            lightControls: rig.lightControls,
            stage: {
              profile: "deck",
              ...(this.inspectionMount
                ? { floor: "none", elevation: this.inspectionMount === "ceiling" ? -0.34 : 0.06 }
                : { floor: "matte" }),
              lights: rig.lights,
            },
          } as const)
        : {}),
      meshes,
      geometry,
      construction,
      facts: {
        LOD: lod,
        triangles,
        bytes,
        draws: meshes.length,
        components: slots.length,
        "Envelope (mm)": extents.map((x) => (x * 1000).toFixed(1)).join(" × "),
      },
    };
    if (!this.joints.length) return model;
    const motion = galleryArticulation(
      this.joints
        .filter((joint) => lod <= (joint.through ?? 2))
        .map((joint) => ({
          ...joint,
          motions: joint.motions.map((v) =>
            v.kind === "hinge"
              ? { ...v, pivot: local(v.pivot) }
              : v.kind === "translate"
                ? { ...v, delta: mul(v.delta, scale) }
                : { ...v, anchor: local(v.anchor) },
          ),
        })),
    );
    motion.capture(construction);
    return { ...model, ...motion.publish(model) };
  }
}
