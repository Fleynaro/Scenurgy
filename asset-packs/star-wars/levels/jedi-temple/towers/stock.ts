import type { AssetPart, GalleryMesh, SurfaceSlot } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../../shared/facets";
import { fixed } from "../../shared/assembly";
import { id, media, symbol, type Paint, type Role } from "./identity";
import type { TowerLod, TowerSettings } from "./controls";

export const tau = Math.PI * 2;
export const up: Vec3 = [0, 1, 0],
  down: Vec3 = [0, -1, 0];
export const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param v - Optional indexed corner or range. @returns An existing witness. */
export function at<T>(v: T | undefined): T {
  if (v === undefined) throw RangeError("Incomplete temple contour");
  return v;
}
/** A radial jig. Positive Z is away from the viewer at the centre of
 * the room. Positive X follows increasing azimuth. All distances in metres. */
export class Frame {
  private readonly s: number;
  private readonly c: number;
  constructor(
    readonly origin: Vec3,
    readonly angle = 0,
  ) {
    this.s = Math.sin(angle);
    this.c = Math.cos(angle);
  }
  /** @returns A direction in drum coordinates, never translated. */
  dir(x: number, y: number, z: number): Vec3 {
    return [this.c * x + this.s * z, y, this.c * z - this.s * x];
  }
  /** @returns The jig point in drum coordinates. */
  point(x: number, y: number, z: number): Vec3 {
    return [
      this.origin[0] + this.c * x + this.s * z,
      this.origin[1] + y,
      this.origin[2] + this.c * z - this.s * x,
    ];
  }
  /** @returns Another frame parallel to the source at the given offset. */
  shift(x: number, y: number, z: number) {
    return new Frame(this.point(x, y, z), this.angle);
  }
}

/** @param c - Finishes are shared by the two chambers and the loose chair.
 * @returns PBR inputs. Diffuse ambient lift helps an enclosed gallery without
 * implying a dynamic light or emission from the room's collision shell. */
function swatches(c: TowerSettings) {
  const paint = (
    value: number,
    gain = 1,
    metallic = 0.05,
    roughness = 0.77 - 0.53 * c.polish,
    emission = c.ambient,
  ) => {
    const v = (s: number) => Math.min(1, (((value >> s) & 255) * gain) / 255);
    return { color: [v(16), v(8), v(0)] as Vec3, metallic, roughness, emission };
  };
  return {
    stone: paint(c.stone),
    shade: paint(c.stone, 0.72),
    onyx: paint(c.stone, 0.42),
    steel: paint(c.metal, 0.96, 0.44, 0.37),
    rim: paint(c.metal, 0.52, 0.38, 0.46),
    tile: paint(c.paving),
    alternate: paint(c.paving, 0.92),
    ground: paint(c.field),
    ink: paint(c.motif),
    gold: paint(c.fillet, 1, 0.38, 0.39),
    rust: paint(c.centre),
    ivory: paint(c.petalColour),
    ceiling: paint(c.cap),
    door: paint(c.panel, 1, 0.24),
    light: paint(c.light, 1, 0, 0.3, c.glow),
    glass: { ...paint(c.tint, 1, 0, 0.21, 0), opacity: c.opacity },
    cloth: {
      ...paint(c.upholstery, 1, 0, 0.88),
      detail: { kind: "weave" as const, strength: 0.23 },
    },
    welt: paint(c.upholstery, 0.64, 0, 0.78),
    sparkle: paint(c.starlight, 1, 0, 0.6, 2.5),
    halo: { ...paint(c.starlight, 1, 0, 0.6, 1.3), opacity: 0.078 },
  } satisfies Record<Paint, unknown>;
}
export type Layer = "both" | "contact" | "visual";

/** One immutable build owns all part frames, collision and optical batches.
 * First pass resolves semantic ranges and contact, second pass fills buffers
 * exactly once. A survey cut is a set of material streams, never a physics edit. */
export class Stock extends Facets<TowerSettings, Paint | `peel.${Paint}`> {
  readonly parts: AssetPart[] = [];
  readonly slots: SurfaceSlot[] = [];
  readonly solid: number[] = [];
  readonly frames = new Map<string, Vec3>();
  private readonly owners = new Map<string, string>();
  private count = true;
  peel = false;
  constructor(
    readonly c: TowerSettings,
    readonly lod: TowerLod,
    readonly frame: Frame,
    root: Role = "chamber",
  ) {
    super("tower", c, lod, 1);
    this.frames.set("tower", fixed.position);
    this.parts.push({ id: id("tower"), type: symbol("part." + root), pose: fixed });
  }
  /** @param key - Stable dotted name. @param role - Recognisable type.
   * @param loc - Local datum; child poses inherit world-aligned axes while
   * their positions are relative to the closest actual semantic ancestor. */
  name(key: string, role: Role, loc: Vec3) {
    if (!this.count || this.frames.has(key)) return;
    let parent = key;
    while (parent.includes(".")) {
      parent = parent.slice(0, parent.lastIndexOf("."));
      if (this.frames.has(parent)) break;
    }
    const point = this.frame.point(...loc),
      base = at(this.frames.get(parent));
    this.frames.set(key, point);
    this.parts.push({
      id: id(key),
      parent: id(parent),
      type: symbol("part." + role),
      pose: { ...fixed, position: minus(point, base) },
    });
  }
  /** @param key - Stable ownership, never the current triangle index.
   * @param role - Semantic type. @param paint - Shared PBR finish.
   * @param n - Exterior normal hemisphere. @param points - Convex tri/quad.
   * @param layer - Structural, display or both. @param smooth - Analytic normal
   * for round columns; Facets still winds every triangle geometrically. */
  skin(
    key: string,
    role: Role,
    paint: Paint,
    n: Vec3,
    points: readonly Vec3[],
    layer: Layer = "visual",
    smooth?: (v: Vec3) => Vec3,
  ) {
    const a = at(points[0]),
      b = at(points[1]),
      c = at(points[2]),
      d = points[3];
    if (this.count && layer !== "visual") {
      const [x, y, z] = minus(b, a),
        [u, v, w] = minus(c, a);
      const flip = (y * w - z * v) * n[0] + (z * u - x * w) * n[1] + (x * v - y * u) * n[2] < 0;
      this.solid.push(...a, ...(flip ? c : b), ...(flip ? b : c));
      if (d) this.solid.push(...a, ...(flip ? d : c), ...(flip ? c : d));
    }
    if (layer === "contact") return;
    const tone = this.peel ? (`peel.${paint}` as const) : paint;
    if (this.count) {
      this.name(key, role, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]);
      const slot = key + "." + tone;
      if (!this.owners.has(slot)) {
        this.owners.set(slot, key);
        this.slots.push({
          id: id(slot),
          part: id(key),
          substance: symbol("stock." + media[paint]),
          appearance: symbol("finish." + paint),
          optical:
            paint === "glass"
              ? { kind: "transmissive", transmittance: 1 - this.c.opacity }
              : media[paint] === "projection"
                ? { kind: "ignored", reason: symbol("lightField") }
                : { kind: "opaque" },
        });
      }
    }
    this.owner = key;
    this.face(tone, n, a, b, c, d, smooth);
  }
  /** @param k - Mounted component. @param r - Type. @param t - Finish.
   * @param f - Centre and rotation. @param w - Width. @param h - Height.
   * @param d - Depth. @param layer - Physical participation. */
  box(
    k: string,
    r: Role,
    t: Paint,
    f: Frame,
    w: number,
    h: number,
    d: number,
    layer: Layer = "visual",
  ) {
    const a = w / 2,
      b = h / 2,
      c = d / 2;
    const p = (x: number, y: number, z: number) => f.point(a * x, b * y, c * z);
    if (layer !== "contact") this.name(k, r, f.origin);
    for (const s of [-1, 1]) {
      this.skin(
        k,
        r,
        t,
        f.dir(s, 0, 0),
        [p(s, -1, -1), p(s, 1, -1), p(s, 1, 1), p(s, -1, 1)],
        layer,
      );
      this.skin(
        k,
        r,
        t,
        f.dir(0, s, 0),
        [p(-1, s, -1), p(1, s, -1), p(1, s, 1), p(-1, s, 1)],
        layer,
      );
      this.skin(
        k,
        r,
        t,
        f.dir(0, 0, s),
        [p(-1, -1, s), p(1, -1, s), p(1, 1, s), p(-1, 1, s)],
        layer,
      );
    }
  }
  /** @param emit - Pure, bounded fabrication script. @returns The physical
   * stream and the full or optically peeled set of the same indexed buffers. */
  finishRoom(emit: () => void) {
    const palette = swatches(this.c),
      complete: GalleryMesh[] = [],
      meshes: GalleryMesh[] = [];
    const move = (v: Float32Array, isDir = false) => {
      for (let i = 0; i < v.length; i += 3) {
        const x = at(v[i]),
          y = at(v[i + 1]),
          z = at(v[i + 2]);
        v.set(isDir ? this.frame.dir(x, y, z) : this.frame.point(x, y, z), i);
      }
    };
    for (const draw of this.build(() => {
      emit();
      this.count = false;
    })) {
      const tag = draw.id.slice("tower.".length),
        hidden = tag.startsWith("peel.");
      const t = (hidden ? tag.slice(5) : tag) as Paint;
      move(draw.positions);
      move(at(draw.normals), true);
      const mesh: GalleryMesh = {
        part: "tower",
        material: symbol("finish." + t),
        ...palette[t],
        positions: draw.positions,
        normals: at(draw.normals),
        indices: draw.indices,
        surfaces: draw.surfaces.map((s) => ({ ...s, part: at(this.owners.get(s.slot)) })),
      };
      complete.push(mesh);
      if (!hidden || !this.c.cutaway) meshes.push(mesh);
    }
    const contact = new Float32Array(this.solid);
    move(contact);
    return { complete, meshes, contact };
  }
}
