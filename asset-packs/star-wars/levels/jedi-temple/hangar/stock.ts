import type {
  AssetConstruction,
  AssetPart,
  AttachmentPort,
  GalleryMesh,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { parseSymbol, type Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../../shared/facets";
import { fixed } from "../../shared/assembly";
import { beamFade } from "./lighting";
import type { Controls, Detail } from "./controls";
import { key, local, stock, type Paint, type Role } from "./identity";

export const up: Vec3 = [0, 1, 0],
  down: Vec3 = [0, -1, 0],
  fore: Vec3 = [0, 0, 1],
  aft: Vec3 = [0, 0, -1];
export const tau = 2 * Math.PI,
  signs = [-1, 1] as const;
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Coats are independent of semantics; a painted line remains a guide even
 * if its enamel is set to the colour of the paving. No runtime light budget
 * is consumed by the little warning lamps or the cone of suspended dust. */
function coats(c: Controls) {
  const coat = (t: number, scale: number, metallic: number, roughness: number, emission = 0) => {
    const channel = (s: number) => Math.min(1, (scale * ((t >>> s) & 255)) / 255);
    const color: Vec3 = [channel(16), channel(8), channel(0)];
    return { color, metallic, roughness, emission };
  };
  return {
    wall: coat(c.panels, 1, 0.3, 0.61),
    deck: coat(c.deck, 1, 0.18, 0.69 - 0.25 * c.trim),
    inlay: coat(c.deck, 0.77, 0.3, 0.52),
    frame: coat(c.ribTint, 1, 0.48, 0.55 - 0.21 * c.trim),
    shadow: coat(c.ribTint, 0.52, 0.25, 0.65),
    steel: coat(c.panels, 1.43, 0.63, 0.55 - 0.3 * c.trim),
    guide: coat(c.brass, 1, 0.49, 0.58 - 0.3 * c.trim),
    chalk: coat(0xcdd4d4, 1, 0.05, 0.67),
    light: coat(c.lamp, 1, 0, 0.3, c.gain),
    warm: coat(c.pilot, 1, 0, 0.3, c.gain),
    beam: { ...coat(c.lamp, 1, 0, 0.8, c.gain * 0.38), opacity: c.mist },
  } satisfies Record<
    Paint,
    Pick<GalleryMesh, "color" | "metallic" | "roughness" | "emission" | "opacity">
  >;
}

/** One drawing per coating, ranges per hit target. Keep the triangles used
 * in contact in a separate stream so LOD can remove stamping without
 * changing the walkable deck or the clearance of an opening. */
export class Jig extends Facets<Controls, Paint> {
  readonly parts: AssetPart[] = [];
  private readonly slots: SurfaceSlot[] = [];
  private readonly datums = new Map<string, Vec3>([["root", fixed.position]]);
  private readonly bindings = new Map<string, string>();
  private readonly soup: number[] = [];
  private measuring = true;
  constructor(
    readonly c: Controls,
    readonly lod: Detail,
    role: Role,
    // Signed room recipes keep their original hard-edge optics. A loose
    // turned fitting can request smooth flanks without changing its collider.
    private readonly smoothTurns = false,
  ) {
    super("root", c, lod, 1);
    this.parts.push({ id: local("root"), type: key("part." + role), pose: fixed });
  }
  /** First meaningful anchor wins. Children use the nearest real parent,
   * expressed in parent coordinates, never a second absolute translation. */
  partAt(id: string, role: Role, at: Vec3) {
    if (!this.measuring || this.datums.has(id)) return;
    let parent = id;
    while (!this.datums.has(parent))
      parent = parent.includes(".") ? parent.slice(0, parent.lastIndexOf(".")) : "root";
    this.parts.push({
      id: local(id),
      type: key("part." + role),
      parent: local(parent),
      pose: { ...fixed, position: minus(at, this.datums.get(parent) ?? fixed.position) },
    });
    this.datums.set(id, at);
  }
  /** Reflections must flip contact winding exactly as Facets flips optics. */
  patch(
    id: string,
    role: Role,
    coat: Paint,
    n: Vec3,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d?: Vec3,
    solid = false,
    normal?: (v: Vec3) => Vec3,
  ) {
    if (this.measuring) {
      this.partAt(id, role, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]);
      const slot = id + "." + coat;
      if (!this.bindings.has(slot)) {
        this.bindings.set(slot, id);
        this.slots.push({
          part: local(id),
          id: local(slot),
          appearance: key("finish." + coat),
          substance: coat === "beam" ? key("haze") : parseSymbol("star-wars:" + stock[coat], ""),
          optical: coat === "beam" ? { kind: "ignored", reason: key("haze") } : { kind: "opaque" },
        });
      }
      if (solid) {
        const [x, y, z] = minus(b, d ?? a),
          [u, v, w] = minus(c, a);
        const flip = (y * w - z * v) * n[0] + (z * u - x * w) * n[1] + (x * v - y * u) * n[2] < 0;
        this.soup.push(...a, ...(flip ? c : b), ...(flip ? b : c));
        if (d) this.soup.push(...a, ...(flip ? d : c), ...(flip ? c : d));
      }
    }
    this.owner = id;
    this.face(coat, n, a, b, c, d, normal);
  }
  /** A closed solid centred at @param at; size is full (not half) metres. */
  box(id: string, role: Role, coat: Paint, at: Vec3, size: Vec3, solid = false) {
    this.partAt(id, role, at);
    const [x, y, z] = at,
      [w, h, d] = size;
    const pt = (i: number, j: number, k: number): Vec3 => [
      x + (i * w) / 2,
      y + (j * h) / 2,
      z + (k * d) / 2,
    ];
    for (const s of signs) {
      this.patch(
        id,
        role,
        coat,
        [s, 0, 0],
        pt(s, -1, -1),
        pt(s, 1, -1),
        pt(s, 1, 1),
        pt(s, -1, 1),
        solid,
      );
      this.patch(
        id,
        role,
        coat,
        [0, s, 0],
        pt(-1, s, -1),
        pt(1, s, -1),
        pt(1, s, 1),
        pt(-1, s, 1),
        solid,
      );
      this.patch(
        id,
        role,
        coat,
        [0, 0, s],
        pt(-1, -1, s),
        pt(1, -1, s),
        pt(1, 1, s),
        pt(-1, 1, s),
        solid,
      );
    }
  }
  /** Stamp a circular guide in the XZ deck, XY back wall or underside.
   * A true fan at zero inner radius avoids collapsed quads at the hub. */
  ring(
    id: string,
    role: Role,
    coat: Paint,
    at: Vec3,
    outer: number,
    inner: number,
    normal: Vec3 = up,
    start = 0,
    sweep = tau,
    solid = false,
  ) {
    this.partAt(id, role, at);
    const steps = solid ? 48 : Math.ceil((([64, 32, 16] as const)[this.lod] * sweep) / tau);
    const pt = (r: number, t: number): Vec3 => [
      at[0] + r * Math.cos(t),
      at[1] + (normal[2] ? r * Math.sin(t) : 0),
      at[2] + (normal[1] ? r * Math.sin(t) : 0),
    ];
    for (let i = 0; i < steps; i++) {
      const a = start + (i * sweep) / steps,
        b = start + ((i + 1) * sweep) / steps;
      this.patch(
        id,
        role,
        coat,
        normal,
        pt(outer, a),
        pt(outer, b),
        pt(inner, b),
        inner ? pt(inner, a) : undefined,
        solid,
      );
    }
  }
  /** Revolve one profile segment. Both radius and height may vary. */
  lathe(
    id: string,
    role: Role,
    coat: Paint,
    at: Vec3,
    r0: number,
    r1: number,
    height: number,
    solid = false,
    inward = false,
  ) {
    this.partAt(id, role, at);
    const steps = solid ? 48 : ([48, 24, 12] as const)[this.lod];
    // For radius varying linearly with Y, the flank normal is
    // (cos(theta), -dr/dy, sin(theta)). Normalise *after* the offset
    // from this fitting's own axis, not the room or the pilot bank.
    const s = inward ? -1 : 1;
    const normal = this.smoothTurns
      ? ([x, , z]: Vec3): Vec3 => {
          const dx = x - at[0],
            dz = z - at[2],
            r = Math.hypot(dx, dz);
          return [s * dx, (s * r * (r0 - r1)) / height, s * dz];
        }
      : undefined;
    const pt = (a: number, r: number, h: number): Vec3 => [
      at[0] + r * Math.cos(a),
      at[1] + h,
      at[2] + r * Math.sin(a),
    ];
    for (let i = 0; i < steps; i++) {
      const a = (tau * i) / steps,
        b = (tau * (i + 1)) / steps,
        mid = (a + b) / 2;
      this.patch(
        id,
        role,
        coat,
        [s * Math.cos(mid), 0, s * Math.sin(mid)],
        pt(a, r0, 0),
        pt(b, r0, 0),
        pt(b, r1, height),
        pt(a, r1, height),
        solid,
        normal,
      );
    }
  }
  /** The collider digest addresses the *local* shell, not the survey.
   * Measure all optical vertices (including beams), not a room-sized guess. */
  async make(emit: () => void, attachments: readonly AttachmentPort[]) {
    const palette = coats(this.c);
    const meshes: GalleryMesh[] = this.build(() => {
      emit();
      this.measuring = false;
    }).map((b) => {
      const coat = b.id.slice(5) as Paint;
      return {
        part: "root",
        material: key("finish." + coat),
        ...palette[coat],
        ...(coat === "beam" ? { colors: beamFade(this.c, b.positions) } : {}),
        ...(this.lod === 0 && stock[coat] === "alloy"
          ? { weathering: this.c.wear, weatheringScale: 1.7 }
          : {}),
        positions: b.positions,
        normals: b.normals,
        indices: b.indices,
        surfaces: b.surfaces.map((s) => {
          const part = this.bindings.get(s.slot);
          if (!part) throw Error("Missing Temple hangar optical slot " + s.slot);
          return { ...s, part };
        }),
      };
    });
    const contact = new Float32Array(this.soup);
    const min: [number, number, number] = [Infinity, Infinity, Infinity],
      max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const coords of [contact, ...meshes.map((m) => m.positions)]) {
      for (let i = 0; i < coords.length; i++) {
        const k = (i % 3) as 0 | 1 | 2,
          v = coords[i] ?? NaN;
        min[k] = Math.min(min[k], v);
        max[k] = Math.max(max[k], v);
      }
    }
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    const construction: AssetConstruction = {
      schemaVersion: 1,
      accuracy: "conservative",
      parts: this.parts,
      slots: this.slots,
      attachments,
      supports: [],
      bounds: { min, max },
      body: { kind: "static" },
      fracture: { kind: "none", reason: key("static") },
      colliders: [
        {
          id: local("shell"),
          part: local("root"),
          pose: fixed,
          response: "solid",
          shape: { kind: "mesh", digest },
        },
      ],
      lods: [0, 0.13, 0.41].map((deviation, level) => ({
        level,
        deviation,
        maxTriangles: 90000,
        maxBytes: 12 * 1024 * 1024,
        exactParts: level === this.lod ? [...new Set(this.slots.map((s) => s.part))] : [],
        ports: attachments.map((a) => a.id),
      })),
    };
    return {
      meshes,
      construction,
      contact,
      facts: {
        LOD: this.lod,
        Triangles: meshes.reduce((n, m) => n + m.indices.length / 3, 0),
        "Contact triangles": contact.length / 9,
        "Semantic parts": this.parts.length,
      },
    };
  }
}
