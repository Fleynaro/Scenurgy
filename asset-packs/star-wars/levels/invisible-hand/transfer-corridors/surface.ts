import { metal } from "./metal";
import { need } from "./safe";
import {
  composePoses,
  type AttachmentPort,
  type GalleryMesh,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../../shared/facets";
import { local, sym, type Paint, type Role } from "./identity";
import type { Detail, TransferControls, TransferPart } from "./controls";
export const up: Vec3 = [0, 1, 0],
  down: Vec3 = [0, -1, 0];
export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec3, b: Vec3, t = 1): Vec3 => [
  a[0] + t * b[0],
  a[1] + t * b[1],
  a[2] + t * b[2],
];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a: Vec3): Vec3 => {
  const r = Math.hypot(...a);
  if (!(r > 1e-9)) throw RangeError("Collapsed transfer axis");
  return [a[0] / r, a[1] / r, a[2] / r];
};
export const tau = 2 * Math.PI;
export type Kit = Exclude<TransferPart, "corridor" | "junction">;
export type Mount = AttachmentPort & { readonly section: readonly number[] };
/** @param face - Wall or floor seat. @param part - Installed fitting.
 * A 180° rotation around local Y reverses the +Z normal while keeping
 * clocking, including for the socket below a slanted bank of louvers. */
export function checkTransferMate(face: Mount, part: Mount) {
  const turn: LocalPose = { position: [0, 0, 0], rotation: [0, 1, 0, 0] },
    expected = composePoses(face.pose, turn);
  const cosine = expected.rotation.reduce((n, x, i) => n + x * (part.pose.rotation[i] ?? NaN), 0);
  if (
    face.contract !== part.contract ||
    face.version !== 1 ||
    part.version !== 1 ||
    !face.section.length ||
    face.section.length !== part.section.length ||
    !face.section.every((n, i) => Math.abs(n - (part.section[i] ?? NaN)) <= 0.00001) ||
    ![face, part].every(
      (p) =>
        Math.abs(Math.hypot(...p.pose.rotation) - 1) < 1e-8 &&
        p.tolerance > 0 &&
        Number.isFinite(p.tolerance),
    ) ||
    !(Math.abs(Math.abs(cosine) - 1) < 1e-10) ||
    !(
      Math.hypot(...sub(expected.position, part.pose.position)) <=
      Math.min(0.0001, face.tolerance, part.tolerance)
    )
  )
    throw RangeError("Transfer mount does not fit host");
}
/** @param c - Finish controls. @returns Material palette. The strips, amber
 * lamps and tiny pilots are independent from the cold brushed steel. The
 * exposed blue metal is deliberately not an emissive substitute for light. */
function paints(c: TransferControls) {
  const coat = (n: number, gain: number, metallic: number, roughness = c.roughness, glow = 0) => {
    const v = (i: number) => Math.min(1, (((n >> i) & 255) * gain) / 255);
    return {
      color: [v(16), v(8), v(0)] as const,
      roughness,
      metallic,
      emission: c.glow * glow,
      weathering: glow ? 0 : c.wear,
      weatheringScale: 1.4,
    };
  };
  return {
    shadow: coat(c.frame, 0.32, 0.18, 0.75),
    lining: coat(c.wall, 1.05, 0.3),
    frame: coat(c.frame, 1.12, 0.32),
    edge: coat(c.wall, 1.37, 0.42),
    piston: coat(c.alloy, 1.05, 0.62, 0.39),
    gold: coat(c.brass, 1.04, 0.5, 0.37),
    deck: coat(c.deck, 1, 0.32),
    tile: coat(c.tile, 1, 0.29),
    stripe: coat(c.stamp, 1, 0.12),
    crown: coat(c.tile, 0.69, 0.26),
    light: coat(c.light, 0.85, 0, 0.34, 0.81),
    amber: coat(c.lens, 0.89, 0, 0.38, 0.72),
    red: coat(0xf34622, 1, 0, 0.38, 0.8),
    halo: coat(c.light, 0.72, 0, 0.44, 0.39),
  } satisfies Record<Paint, unknown>;
}
/** One coating batch across the entire sweep; physical thickness never
 * depends on the visual tessellation. All labels are authored at source. */
export class Skin extends Facets<TransferControls, Paint> {
  readonly roles = new Map<string, Role>();
  readonly solid: number[] = [];
  readonly mounts: { face: Mount; part: Mount }[] = [];
  readonly prefix: string;
  private first = true;
  private triangles = 0;
  constructor(
    id: string,
    readonly c: TransferControls,
    readonly lod: Detail,
  ) {
    super(id, c, lod, 1);
    this.prefix = id;
  }
  /** @param id - Local instance key. @param kit - Independent fitting family.
   * @param pose - Host seat in metres, +Z outward. @param section - Clear
   * shape witness. @param loose - True for the child without receiving wall.
   * A complete kit exposes occupied seats separately from open Levels ends. */
  mount(id: string, kit: Kit, pose: LocalPose, section: readonly number[], loose: boolean) {
    if (!this.first) return;
    const root = this.prefix + "." + id;
    const face: Mount = {
      id: local(root + ".seat"),
      part: local(this.prefix),
      contract: sym("mount." + kit),
      version: 1,
      required: false,
      tolerance: 0.0001,
      pose,
      section,
    };
    const part: Mount = {
      ...face,
      id: local(root + ".back"),
      required: loose,
      pose: composePoses(pose, { position: [0, 0, 0], rotation: [0, 1, 0, 0] }),
    };
    checkTransferMate(face, part);
    this.mounts.push({ face, part });
  }
  /** @param id - Stable part. @param role - Semantic type. @param paint -
   * Finish. @param out - Visible side. @param a - First corner.
   * @param b - Next. @param p - Opposite. @param d - Optional fourth.
   * @param solid - Structural only. Match the exact Facets quad diagonal
   * when writing the independent CPU triangle stream. */
  skin(
    id: string,
    role: Role,
    paint: Paint,
    out: Vec3,
    a: Vec3,
    b: Vec3,
    p: Vec3,
    d?: Vec3,
    solid = false,
  ) {
    this.owner = this.prefix + "." + id;
    if (this.first) {
      if (this.roles.has(this.owner) && this.roles.get(this.owner) !== role)
        throw Error("Ambiguous transfer role " + id);
      this.roles.set(this.owner, role);
      this.triangles += d ? 2 : 1;
      if (this.triangles > 110000 || this.roles.size > 5200)
        throw RangeError("Split long transfer run at a native passage seam");
      if (solid) {
        const n = cross(sub(b, d ?? a), sub(p, a)),
          flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
        this.solid.push(...a, ...(flip ? p : b), ...(flip ? b : p));
        if (d) this.solid.push(...a, ...(flip ? d : p), ...(flip ? p : d));
      }
    }
    this.face(paint, out, a, b, p, d);
  }
  /** @param emit - Pure kit operations. @returns Transferable indexed
   * geometry, retaining stable occurrence addresses after batching. */
  render(emit: () => void): GalleryMesh[] {
    const pigment = paints(this.c),
      patina = this.lod === 2 ? undefined : metal(this.c, this.lod);
    return this.build(() => {
      emit();
      this.first = false;
    }).map((b) => {
      const paint = b.id.slice(this.prefix.length + 1) as Paint;
      const finish =
        ["frame", "lining", "piston", "gold", "crown", "tile", "deck", "edge"].includes(paint) &&
        patina
          ? patina(b, paint)
          : {};
      return {
        ...finish,
        part: this.prefix,
        material: sym("finish." + paint),
        ...pigment[paint],
        positions: b.positions,
        indices: b.indices,
        normals: b.normals,
        surfaces: b.surfaces.map((s) => ({ ...s, part: s.slot.slice(0, -paint.length - 1) })),
      };
    });
  }
}
/** An oriented surface chart. U = longitudinal bay fraction, V = normalized
 * wall height or transverse floor fraction; D = inward offset in metres. */
export type Chart = (u: number, v: number, d?: number) => Vec3;
/** @param chart - Receiving patch. @param out - Side towards the viewer.
 * @param cuts - Landmark fractions where a creased surface changes slope.
 * The same panel remains useful on an arch, a tapered ramp or a flat wall. */
export class Plate {
  constructor(
    readonly w: Skin,
    readonly chart: Chart,
    readonly out: Vec3,
    readonly cuts: readonly number[] = [],
    readonly spans: readonly number[] = [],
  ) {}
  /** @param id - Owner. @param role - Semantic role. @param paint - Coat.
   * @param x - Start U. @param y - Start V. @param X - End U. @param Y -
   * End V. @param d - Front depth. @param base - Extruded sides down to
   * this depth. @param solid - Add true bearing surface to CPU contact. */
  box(
    id: string,
    role: Role,
    paint: Paint,
    x: number,
    y: number,
    X: number,
    Y: number,
    d: number,
    base?: number,
    solid = false,
  ) {
    const { chart: p, w, out } = this;
    // Split wide panels on every crossed chord, not just at shoulder
    // landmarks. An inner arc otherwise hides an insert inside the lining.
    const us = [x, ...this.spans.filter((u) => u > x + 1e-7 && u < X - 1e-7), X];
    const vs = [y, ...this.cuts.filter((v) => v > y + 1e-7 && v < Y - 1e-7), Y];
    for (let i = 0; i < us.length - 1; i++)
      for (let j = 0; j < vs.length - 1; j++) {
        const x = need(us[i]),
          X = need(us[i + 1]);
        const a = need(vs[j]),
          b = need(vs[j + 1]);
        const A = p(x, a, d),
          B = p(X, a, d),
          C = p(X, b, d),
          D = p(x, b, d);
        w.skin(id, role, paint, out, A, B, C, D, solid);
        if (base === undefined) continue;
        const emit = (a: Vec3, b: Vec3, c: Vec3, e: Vec3) => {
          w.skin(id, role, paint, sub(a, mix(A, C, 0.5)), a, b, c, e, solid);
        };
        if (i === 0) emit(A, D, p(x, b, base), p(x, a, base));
        if (i === us.length - 2) emit(B, C, p(X, b, base), p(X, a, base));
        if (j === 0) emit(A, B, p(X, a, base), p(x, a, base));
        if (j === vs.length - 2) emit(C, D, p(x, b, base), p(X, b, base));
      }
  }
  /** @param id - Individual indicator. @param role - Physical identity.
   * @param paint - Glass or trim. @param x - Centre U. @param y - Centre V.
   * @param rx - Horizontal radius. @param ry - Vertical radius.
   * @param d - Front depth. @param inset - Inner radius / outer radius.
   * An annulus never overlaps the centre panel, even at the coarsest LOD. */
  oval(
    id: string,
    role: Role,
    paint: Paint,
    x: number,
    y: number,
    rx: number,
    ry: number,
    d: number,
    inset = 0,
  ) {
    const n = ([24, 12, 8] as const)[this.w.lod];
    const at = (i: number, r: number) =>
      this.chart(x + r * rx * Math.cos((tau * i) / n), y + r * ry * Math.sin((tau * i) / n), d);
    for (let i = 0; i < n; i++)
      this.w.skin(
        id,
        role,
        paint,
        this.out,
        at(i, 1),
        at(i + 1, 1),
        at(i + 1, inset),
        inset ? at(i, inset) : undefined,
      );
  }
}
