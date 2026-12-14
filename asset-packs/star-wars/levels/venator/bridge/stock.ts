import { rolledAlloy } from "./grain";
import {
  GallerySurfaceMapBudget,
  type AssetPart,
  type SurfaceSlot,
  type AssetConstruction,
  type GalleryMesh,
  type AttachmentPort,
} from "@scenurgy/asset-sdk";
import { parseSymbol, type Vec3 } from "@scenurgy/contracts";
import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import { Facets } from "../../../shared/facets";
import { fixed } from "../../shared/assembly";
import type { LiftRole } from "../lift/identity";
import { key, local, substance, type Paint, type BridgeRole } from "./identity";
import type { Finish } from "./controls";

export type Lod = 0 | 1 | 2;
type Role = BridgeRole | LiftRole;
const plus = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const sub = (a: Vec3, b: Vec3) => plus(a, b, -1);
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - b[1] * a[2],
  a[2] * b[0] - b[2] * a[0],
  a[0] * b[1] - a[1] * b[0],
];
export const up: Vec3 = [0, 1, 0],
  right: Vec3 = [1, 0, 0],
  forward: Vec3 = [0, 0, 1];
/** Reject a missing loop vertex or slot binding. Silently re-closing a broken
 * cross section against the origin would make a spike through the walkway. */
function check<T>(v: T | undefined): T {
  if (v === undefined) throw RangeError("Missing Venator section");
  return v;
}
function unit(a: Vec3) {
  const n = Math.hypot(...a);
  if (!(n > 1e-8)) throw RangeError("Collapsed Venator section");
  return plus(fixed.position, a, 1 / n);
}
/** Floor-centred aperture, measured in metres. In Levels a room yaw is the
 * XZ angle from +X, not the angle from a Babylon camera's forward vector. */
export function mouth(
  owner: string,
  id: string,
  at: Vec3,
  sign: -1 | 1,
  width: number,
  height: number,
) {
  const socket: Socket = {
    via: id,
    at,
    yaw: (sign * Math.PI) / 2,
    width,
    height,
    profile: "square",
  };
  return { socket, port: passageAttachment(owner, id, socket) };
}
/** All colours are straight pigments. A lamp is a new surface with its own
 * linear emission. No light field, baked edge glow or AO touches the alloy. */
function coatings(c: Finish) {
  const metal = (rgb: number, metallic: number, roughness = c.roughness, emission = 0) => {
    const ch = (k: number) => ((rgb >>> k) & 255) / 255;
    return { color: [ch(16), ch(8), ch(0)] as Vec3, metallic, roughness, emission };
  };
  return {
    shell: metal(c.shellTint, 0.24),
    deck: metal(c.deckTint, 0.29),
    rib: metal(c.ribTint, 0.48),
    panel: metal(c.panelTint, 0.22),
    bevel: metal(c.trimTint, 0.66, 0.33),
    matte: metal(0x151921, 0.09, 0.72),
    lamp: metal(c.lampTint, 0, 0.26, c.glow),
    red: metal(c.signalTint, 0, 0.32, c.glow * 0.85),
    blue: metal(c.screenTint, 0, 0.32, c.glow * 0.77),
    glass: { ...metal(c.glassTint ?? 0, 0, 0.13), opacity: c.opacity ?? 1 },
  } satisfies Record<Paint, unknown>;
}
/** Budget each module independently, including records, maps and intact roof.
 * A peeled inspector projection must not evade the intact limit. */
export const towerBudget = {
  maxTriangles: 55000,
  maxDraws: 12,
  maxBytes: 5 * 1024 * 1024,
  maxRecords: 11500,
};
/** Per-call fabricator for both room and lift. Coordinates are absolute to
 * the module while semantic parts store nearest-parent local translations.
 * A finish is batched once, not once per screen, lamp or glazing strip. */
export class TowerStock extends Facets<Finish, Paint> {
  readonly parts: AssetPart[] = [];
  readonly slots: SurfaceSlot[] = [];
  private readonly centres = new Map<string, Vec3>();
  private readonly bindings = new Map<string, string>();
  private readonly contact: number[] = [];
  // A moving component must carry its solid faces, not just the visible
  // coating. Record contiguous float ranges while the exact writer owns
  // them; do not reconstruct collision geometry from visual triangles.
  readonly contactBindings: { part: string; start: number; end: number }[] = [];
  private sizing = true;
  constructor(
    readonly root: "bridge" | "lift",
    readonly lod: Lod,
    readonly finishSpec: Finish,
  ) {
    super(root, finishSpec, lod, 1);
    this.centres.set(root, fixed.position);
    this.parts.push({ id: local(root), type: key("part." + root), pose: fixed });
  }
  /** @param at - Stable occurrence datum in room coordinates. Subsequent
   * surfaces share the parent transform established at the first feature. */
  name(id: string, role: Role, at: Vec3) {
    if (!this.sizing || this.centres.has(id)) return;
    let parent = id;
    do {
      parent = parent.slice(0, parent.lastIndexOf("."));
    } while (!this.centres.has(parent) && parent.includes("."));
    const origin = check(this.centres.get(parent));
    this.parts.push({
      id: local(id),
      parent: local(parent),
      type: key("part." + role),
      pose: { ...fixed, position: sub(at, origin) },
    });
    this.centres.set(id, at);
  }
  /** @param n - Outward half-space. @param solid - Structural faces only.
   * Resolve the winding of mirrored colliders independently of render LOD. */
  faceOf(
    id: string,
    role: Role,
    paint: Paint,
    n: Vec3,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d?: Vec3,
    solid = false,
  ) {
    if (this.sizing) {
      this.name(id, role, plus(a, sub(c, a), 0.5));
      const slot = id + "." + paint;
      if (!this.bindings.has(slot)) {
        this.bindings.set(slot, id);
        this.slots.push({
          id: local(slot),
          part: local(id),
          appearance: key("finish." + paint),
          substance: parseSymbol("star-wars:" + substance[paint], ""),
          optical:
            paint === "glass"
              ? { kind: "transmissive", transmittance: 1 - check(this.finishSpec.opacity) }
              : { kind: "opaque" },
        });
      }
      if (solid) {
        const start = this.contact.length;
        const flip = dot(cross(sub(b, a), sub(c, a)), n) < 0;
        this.contact.push(...a, ...(flip ? c : b), ...(flip ? b : c));
        if (d) this.contact.push(...a, ...(flip ? d : c), ...(flip ? c : d));
        if (this.root === "lift") {
          const preceding = this.contactBindings.at(-1);
          if (preceding?.part === id) preceding.end = this.contact.length;
          else this.contactBindings.push({ part: id, start, end: this.contact.length });
        }
      }
    }
    this.owner = id;
    this.face(paint, n, a, b, c, d);
  }
  /** @param a,b - End centres of a rectangular structural member. Local U
   * is the projection of +X onto its cross-section. V is the
   * positive orthogonal direction. Never normalize the near-zero parallel
   * case: choose +Z instead for near-transverse members. */
  beam(
    id: string,
    role: Role,
    paint: Paint,
    a: Vec3,
    b: Vec3,
    width: number,
    height: number,
    solid = false,
  ) {
    const n = unit(sub(b, a));
    const fallback = Math.abs(n[0]) > 0.96 ? forward : right;
    const v = unit(cross(n, fallback)),
      u = cross(v, n);
    const point = (o: Vec3, x: number, y: number) =>
      plus(plus(o, u, (x * width) / 2), v, (y * height) / 2);
    const loop = (p: Vec3) =>
      [point(p, -1, -1), point(p, 1, -1), point(p, 1, 1), point(p, -1, 1)] as const;
    const A = loop(a),
      B = loop(b),
      centre = plus(a, sub(b, a), 0.5);
    this.name(id, role, centre);
    this.faceOf(id, role, paint, sub(a, b), ...A, solid);
    this.faceOf(id, role, paint, n, ...B, solid);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4,
        x = check(A[i]),
        y = check(A[j]);
      this.faceOf(
        id,
        role,
        paint,
        sub(plus(x, sub(y, x), 0.5), centre),
        x,
        y,
        check(B[j]),
        check(B[i]),
        solid,
      );
    }
  }
  /** @param at - Centre. @param dimensions - Full world XYZ size, metres. */
  box(id: string, role: Role, paint: Paint, at: Vec3, dimensions: Vec3, solid = false) {
    const [w, h, d] = dimensions;
    if (!(w > 0 && h > 0 && d > 0)) throw RangeError("Non-positive Venator stock " + id);
    this.beam(id, role, paint, plus(at, forward, -d / 2), plus(at, forward, d / 2), w, h, solid);
  }
  /** @param radial - Ring radius at first and last station. @param axis -
   * Y for circular pedestals and Z for longitudinal overhead conduits.
   * Structural solids always receive a fixed polygon count across LOD. */
  drum(
    id: string,
    role: Role,
    paint: Paint,
    a: Vec3,
    axis: "y" | "z",
    length: number,
    radial: readonly [number, number],
    sides: number,
    solid = false,
  ) {
    const n = axis === "y" ? up : forward,
      v = axis === "y" ? forward : up;
    const b = plus(a, n, length);
    this.name(id, role, plus(a, n, length / 2));
    const arm = (i: number) => {
      const t = (2 * Math.PI * i) / sides;
      return plus(plus(fixed.position, right, Math.cos(t)), v, Math.sin(t));
    };
    for (let i = 0; i < sides; i++) {
      const r = arm(i),
        s = arm(i + 1),
        A = plus(a, r, radial[0]),
        B = plus(a, s, radial[0]),
        C = plus(b, s, radial[1]),
        D = plus(b, r, radial[1]);
      this.faceOf(id, role, paint, r, A, B, C, D, solid);
      this.faceOf(id, role, paint, sub(a, b), a, A, B, undefined, solid);
      this.faceOf(id, role, paint, n, b, C, D, undefined, solid);
    }
  }
  /** Return real intact construction; cutaway is applied only by the Gallery.
   * The passage port is parented to an identity root, so SDK and Levels
   * consumer frames can be composed without applying the same offset twice. */
  async finishModule(emit: () => void, ports: readonly AttachmentPort[]) {
    const texture = rolledAlloy(this.finishSpec, this.lod);
    const paints = coatings(this.finishSpec),
      atlas = new GallerySurfaceMapBudget();
    const meshes = this.build(() => {
      emit();
      this.sizing = false;
    }).map((b): GalleryMesh => {
      const paint = b.id.slice(this.root.length + 1) as Paint;
      const alloy = substance[paint] === "alloy";
      return {
        part: this.root,
        material: key("finish." + paint),
        ...paints[paint],
        ...(alloy && this.lod < 2
          ? {
              ...(texture ? { surfaceMap: texture(b.positions, check(b.normals)) } : {}),
              weathering: this.finishSpec.wear,
              weatheringScale: this.finishSpec.grainPitch,
              clearFinish: this.finishSpec.polish,
            }
          : {}),
        positions: b.positions,
        normals: check(b.normals),
        indices: b.indices,
        surfaces: b.surfaces.map((s) => ({ ...s, part: check(this.bindings.get(s.slot)) })),
      };
    });
    const min: [number, number, number] = [Infinity, Infinity, Infinity],
      max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    const contact = new Float32Array(this.contact);
    for (const p of [contact, ...meshes.map((m) => m.positions)])
      for (let i = 0; i < p.length; i += 3)
        for (const q of [0, 1, 2] as const) {
          const x = check(p[i + q]);
          if (!Number.isFinite(x)) throw RangeError("Non-finite tower vertex");
          min[q] = Math.min(min[q], x);
          max[q] = Math.max(max[q], x);
        }
    const triangles = meshes.reduce((s, m) => s + m.indices.length / 3, 0);
    const bytes = meshes.reduce(
      (s, m) =>
        s +
        m.positions.byteLength +
        check(m.normals).byteLength +
        m.indices.byteLength +
        atlas.bytes(m.surfaceMap, m.positions.length / 3),
      0,
    );
    const records = this.parts.length + this.slots.length + ports.length;
    if (
      !contact.length ||
      triangles > towerBudget.maxTriangles ||
      bytes > towerBudget.maxBytes ||
      meshes.length > towerBudget.maxDraws ||
      records > towerBudget.maxRecords
    )
      throw RangeError("Venator module exceeds budget");
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
    const exact = [...new Set(this.slots.map((s) => s.part))];
    const construction: AssetConstruction = {
      schemaVersion: 1,
      accuracy: "conservative",
      parts: this.parts,
      slots: this.slots,
      bounds: { min, max },
      attachments: ports,
      supports: [],
      body: { kind: "static" },
      fracture: { kind: "none", reason: key("static") },
      colliders: [
        {
          response: "solid",
          id: local(this.root + ".contact"),
          part: local(this.root),
          pose: fixed,
          shape: { kind: "mesh", digest },
        },
      ],
      lods: [0, 0.18, 0.74].map((deviation, level) => ({
        level,
        deviation,
        maxBytes: towerBudget.maxBytes,
        maxTriangles: towerBudget.maxTriangles,
        exactParts: level === this.lod ? exact : [],
        ports: ports.map((p) => p.id),
      })),
    };
    return {
      meshes,
      construction,
      contact,
      facts: {
        LOD: this.lod,
        Triangles: triangles,
        "Resident bytes": bytes,
        "Contact faces": contact.length / 9,
        "Semantic parts": this.parts.length,
        "Levels entries": ports.length,
      },
    };
  }
}
/** Inspector-only section. Retain source vertex arrays and the exact range
 * binding for each triangle; no cutaway enters physics or assembly. */
export function survey(meshes: readonly GalleryMesh[], hidden: RegExp) {
  return meshes.flatMap((m) => {
    const kept = m.surfaces?.filter((s) => !hidden.test(s.part));
    if (!kept || kept.length === m.surfaces?.length) return [m];
    if (!kept.length) return [];
    const indices = new Uint16Array(kept.reduce((n, r) => n + r.indexCount, 0));
    let cursor = 0;
    const surfaces = kept.map((s) => {
      const firstIndex = cursor;
      indices.set(m.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount), cursor);
      cursor += s.indexCount;
      return { ...s, firstIndex };
    });
    return [{ ...m, indices, surfaces }];
  });
}
