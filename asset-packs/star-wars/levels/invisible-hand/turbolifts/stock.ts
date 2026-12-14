import type { AssetPart, GalleryMesh, LocalPose, SurfaceSlot } from "@scenurgy/asset-sdk";
import type { Vec2, Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../../shared/facets";
import { finishes, liftId, liftKey, type Paint, type Role } from "./identity";
import type { LiftLod, LiftPlan, TurboliftControls } from "./plan";

export const centre: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
export const tau = 2 * Math.PI;
/** Orthonormal jig. U runs to the right of a wall as seen from its exposed
 * side, V goes up. For a deck V points into the room; D always points out of
 * the sheet being drawn. Thus moving a lamp never changes its local recipe. */
export class Plane {
  readonly n: Vec3;
  constructor(
    readonly at: Vec3,
    readonly u: Vec3 = [1, 0, 0],
    readonly v: Vec3 = [0, 1, 0],
  ) {
    this.n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  }
  /** @returns A point in bank metres; the Levels transform runs at packing. */
  p(x: number, y: number, d = 0): Vec3 {
    const { at: a, u, v, n } = this;
    return [
      a[0] + x * u[0] + y * v[0] + d * n[0],
      a[1] + x * u[1] + y * v[1] + d * n[1],
      a[2] + x * u[2] + y * v[2] + d * n[2],
    ];
  }
  move(x: number, y: number, d = 0) {
    return new Plane(this.p(x, y, d), this.u, this.v);
  }
}
export const deck = (at: Vec3) => new Plane(at, [1, 0, 0], [0, 0, -1]);
export const overhead = (at: Vec3) => new Plane(at, [1, 0, 0], [0, 0, 1]);
export const aft = (at: Vec3) => new Plane(at, [-1, 0, 0]);
export const side = (at: Vec3, sign: number) => new Plane(at, [0, 0, sign]);
export type Loop = readonly Vec2[];
/** Every section has an explicit index domain. Never draw through a missing vertex. */
export function at(loop: Loop, i: number) {
  const p = loop[i];
  if (!p) throw RangeError("Broken turbolift contour");
  return p;
}
/** A corner need not be circular. Elliptical end radii let the same
 * sections trace both thin diffuser slots and rounded mechanical sockets. */
export function bevel(w: number, h: number, r: number, steps = 1): Loop {
  const a = w / 2,
    b = h / 2;
  if (r === 0)
    return [
      [a, b],
      [-a, b],
      [-a, -b],
      [a, -b],
    ];
  const radius = Math.min(r, a * 0.995, b * 0.995),
    out: Vec2[] = [];
  for (let q = 0; q < 4; q++)
    for (let i = 0; i <= steps; i++) {
      const t = ((q + i / steps) * Math.PI) / 2;
      out.push([
        (q === 0 || q === 3 ? a - radius : radius - a) + radius * Math.cos(t),
        (q < 2 ? b - radius : radius - b) + radius * Math.sin(t),
      ]);
    }
  return out;
}
/** @returns A CCW ellipse with exact cardinal vertices for every LOD. */
export const oval = (x: number, y: number, n: number): Loop =>
  Array.from(
    { length: n },
    (_, i): Vec2 => [Math.cos((tau * i) / n) * x, Math.sin((tau * i) / n) * y],
  );
export type Layer = "both" | "visual" | "contact";
type Channel = Paint | `peel.${Paint}`;
/** Palette values are sRGB. This is a painted interior, not glossy raw
 * steel everywhere. Small bright trim, rubbed gaskets and diffusers use
 * distinct physical responses instead of simply changing the same RGB. */
function pigment(c: TurboliftControls, paint: Paint) {
  const rgb: Record<Paint, number> = {
    plate: c.panelTint,
    slate: c.panelTint,
    frame: c.frameTint,
    seam: c.frameTint,
    bright: c.deckTint,
    tile: c.deckTint,
    inlay: 0xd2d4ca,
    stripe: 0xdfc077,
    brass: 0xba874b,
    code: c.codeTint,
    red: c.codeTint,
    warm: c.lampTint,
    white: 0xf6f7ff,
    cyan: c.statusTint,
  };
  const gain =
    ({ slate: 0.76, seam: 0.4, bright: 1.24 } as Partial<Record<Paint, number>>)[paint] ?? 1;
  const v = (s: number) => Math.min(1, (((rgb[paint] >>> s) & 255) * gain) / 255);
  const color: Vec3 = [v(16), v(8), v(0)];
  const substance = finishes[paint];
  if (substance === "diffuser" || paint === "code") {
    return {
      color,
      emission: c.glow * (paint === "code" ? 0.38 : paint === "white" ? 1.38 : 0.96),
      metallic: 0,
      roughness: 0.24,
    };
  }
  const alloy = substance === "alloy";
  return {
    color,
    metallic: alloy ? (paint === "brass" ? 0.58 : 0.32) : 0.035,
    roughness: alloy ? 0.82 - 0.59 * c.gloss : 0.72,
    clearFinish: alloy ? 0.28 * c.gloss : 0,
    weathering: alloy ? c.wear : 0,
    weatheringScale: 2.2,
  };
}

/** Counting and writing are separate passes. Physical triangles and virtual
 * bindings are gathered once; every painted face is written once. The
 * cutaway flag only affects display groups, never the presence of contact. */
export class LiftStock extends Facets<LiftPlan, Channel> {
  readonly parts: AssetPart[] = [{ id: liftId("lift"), type: liftKey("part.bank"), pose: centre }];
  readonly slots: SurfaceSlot[] = [];
  readonly solid: number[] = [];
  readonly known = new Set<string>(["lift"]);
  readonly visible = new Set<string>();
  private readonly slotOwners = new Map<string, string>();
  private sizing = true;
  /** Separate draw group for peel-away inspection skins. */
  peel = false;
  constructor(
    readonly plan: LiftPlan,
    readonly lod: LiftLod,
  ) {
    super("lift", plan, lod, 1);
  }
  get c() {
    return this.plan.c;
  }
  get sides() {
    return this.lod === 0 ? 32 : this.lod === 1 ? 16 : 8;
  }
  /** Named ownership uses stable component addresses. Every part uses the
   * bank frame (including for poses of already world-positioned SDK ports). */
  ownerPart(id: string, role: Role) {
    if (!this.sizing || this.known.has(id)) return;
    let parent = id;
    while (parent.includes(".")) {
      parent = parent.slice(0, parent.lastIndexOf("."));
      if (this.known.has(parent)) break;
    }
    this.known.add(id);
    this.parts.push({
      id: liftId(id),
      parent: liftId(this.known.has(parent) && parent !== id ? parent : "lift"),
      type: liftKey("part." + role),
      pose: centre,
    });
  }
  /** @param out - Direction of the exposed side. Structural winds are
   * computed independently from the optical writer and remain fixed across
   * detail levels. No louver, lettering or decorative glow is ever a blocker. */
  skin(
    id: string,
    role: Role,
    paint: Paint,
    out: Vec3,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d?: Vec3,
    mode: Layer = "visual",
  ) {
    if (this.sizing && mode !== "visual") {
      const x = b[0] - a[0],
        y = b[1] - a[1],
        z = b[2] - a[2],
        u = c[0] - a[0],
        v = c[1] - a[1],
        w = c[2] - a[2];
      const flip =
        (y * w - z * v) * out[0] + (z * u - x * w) * out[1] + (x * v - y * u) * out[2] < 0;
      this.solid.push(...a, ...(flip ? c : b), ...(flip ? b : c));
      if (d) this.solid.push(...a, ...(flip ? d : c), ...(flip ? c : d));
    }
    if (mode === "contact") return;
    const channel: Channel = this.peel ? `peel.${paint}` : paint;
    if (this.sizing) {
      this.ownerPart(id, role);
      this.visible.add(id);
      const key = id + "." + channel;
      if (!this.slotOwners.has(key)) {
        this.slotOwners.set(key, id);
        this.slots.push({
          id: liftId(key),
          part: liftId(id),
          substance: liftKey("substance." + finishes[paint]),
          appearance: liftKey("finish." + paint),
          optical: { kind: "opaque" },
        });
      }
    }
    this.owner = id;
    this.face(channel, out, a, b, c, d);
  }
  /** @param r - Clockwise or counter-clockwise boundary of a convex polygon.
   * Start at its centre, not the first vertex: the first few vertices of a
   * portal can be collinear. No zero-area fan triangles at those shoulders. */
  fill(s: Plane, id: string, role: Role, t: Paint, r: Loop, d: number, mode: Layer = "visual") {
    const m = s.p(0, 0, d);
    for (let i = 0; i < r.length; i++)
      this.skin(
        id,
        role,
        t,
        s.n,
        m,
        s.p(...at(r, i), d),
        s.p(...at(r, (i + 1) % r.length), d),
        undefined,
        mode,
      );
  }
  /** Non-overlapping loft. Equal loops create a perpendicular side return;
   * unequal loops add a physical chamfer, not a second coplanar decal. */
  ring(
    s: Plane,
    id: string,
    role: Role,
    t: Paint,
    r: Loop,
    q: Loop,
    d: number,
    e: number,
    mode: Layer = "visual",
  ) {
    if (r.length !== q.length) throw RangeError("Unmatched loft sections");
    for (let i = 0; i < r.length; i++) {
      const j = (i + 1) % r.length,
        A = at(r, i),
        B = at(r, j);
      const u = B[1] - A[1],
        v = A[0] - B[0];
      const component = (k: 0 | 1 | 2) => (e > d ? 1 : -1) * (s.u[k] * u + s.v[k] * v);
      const normal: Vec3 = d === e ? s.n : [component(0), component(1), component(2)];
      this.skin(
        id,
        role,
        t,
        normal,
        s.p(...A, d),
        s.p(...B, d),
        s.p(...at(q, j), e),
        s.p(...at(q, i), e),
        mode,
      );
    }
  }
  /** Centred bill of stock: width and height in metres, paint depth normal to the plane. */
  rect(
    s: Plane,
    id: string,
    role: Role,
    t: Paint,
    x: number,
    y: number,
    w: number,
    h: number,
    d = 0,
    mode: Layer = "visual",
  ) {
    const l = x - w / 2,
      r = x + w / 2,
      b = y - h / 2,
      a = y + h / 2;
    if (!(w > 0 && h > 0)) throw RangeError("Invalid turbolift rectangle " + id);
    this.skin(id, role, t, s.n, s.p(l, b, d), s.p(r, b, d), s.p(r, a, d), s.p(l, a, d), mode);
  }
  /** Raised panel with its rear against the mounting surface. */
  pad(
    s: Plane,
    id: string,
    role: Role,
    t: Paint,
    w: number,
    h: number,
    depth: number,
    radius = 0,
    steps = 1,
    mode: Layer = "visual",
  ) {
    const loop = bevel(w, h, radius, steps);
    if (depth) this.ring(s, id, role, t, loop, loop, 0, depth, mode);
    if (radius) this.fill(s, id, role, t, loop, depth, mode);
    else this.rect(s, id, role, t, 0, 0, w, h, depth, mode);
  }
  private binding(slot: string) {
    const owner = this.slotOwners.get(slot);
    if (!owner) throw RangeError("Unregistered turbolift slot " + slot);
    return owner;
  }
  /** @returns Material-batched draws and an untouched full render set, sharing
   * the exact CPU buffers. Rotate *after* local construction without modifying
   * the nominal contact shape or baking a second mesh per rotated placement. */
  render(draw: () => void) {
    const complete: GalleryMesh[] = [],
      meshes: GalleryMesh[] = [];
    // One rigid basis per installation. Avoid a matrix allocation or
    // a trig operation per vertex, including for the unindexed collider.
    const { at: origin, yaw } = this.plan.entry.socket;
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw);
    const transform = (a: Float32Array, direction = false) => {
      const ox = direction ? 0 : origin[0],
        oy = direction ? 0 : origin[1],
        oz = direction ? 0 : origin[2];
      for (let i = 0; i < a.length; i += 3) {
        const x = a[i] ?? NaN,
          z = a[i + 2] ?? NaN;
        a[i] = ox + sin * x + cos * z;
        a[i + 1] = oy + (a[i + 1] ?? NaN);
        a[i + 2] = oz - cos * x + sin * z;
      }
    };
    for (const batch of this.build(() => {
      draw();
      this.sizing = false;
    })) {
      const channel = batch.id.slice(5),
        hidden = channel.startsWith("peel.");
      const t = (hidden ? channel.slice(5) : channel) as Paint;
      transform(batch.positions);
      transform(batch.normals, true);
      const mesh: GalleryMesh = {
        part: "lift",
        material: liftKey("finish." + t),
        ...pigment(this.c, t),
        positions: batch.positions,
        normals: batch.normals,
        indices: batch.indices,
        surfaces: batch.surfaces.map((r) => ({ ...r, part: this.binding(r.slot) })),
      };
      complete.push(mesh);
      if (!hidden || !this.c.cutaway) meshes.push(mesh);
    }
    const contact = new Float32Array(this.solid);
    transform(contact);
    return { meshes, complete, contact };
  }
}
