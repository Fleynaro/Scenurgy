import type { AssetPart, GalleryMesh, SurfaceSlot } from "@scenurgy/asset-sdk";
import { parseSymbol, type Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../../shared/facets";
import { fixed } from "../../shared/assembly";
import { stationFinish, type StationFinish } from "../shared/finish";
import { key, local, substrates, type Role, type Coat } from "./identity";
import { planStationModule, type StationControls, type StationDetail } from "./plan";

export type { Role, Coat };
export const X: Vec3 = [1, 0, 0],
  Y: Vec3 = [0, 1, 0],
  Z: Vec3 = [0, 0, 1];
export const shift = (p: Vec3, d: Vec3, t = 1): Vec3 => [
  p[0] + d[0] * t,
  p[1] + d[1] * t,
  p[2] + d[2] * t,
];
export const minus = (p: Vec3, q: Vec3) => shift(p, q, -1);
export const scale = (p: Vec3, k: number): Vec3 => [p[0] * k, p[1] * k, p[2] * k];
export const cross = (u: Vec3, v: Vec3): Vec3 => [
  u[1] * v[2] - u[2] * v[1],
  u[2] * v[0] - u[0] * v[2],
  u[0] * v[1] - u[1] * v[0],
];
export const dir = (angle: number): Vec3 => [Math.cos(angle), 0, Math.sin(angle)];
/** Packed sRGB controls describe pigments, not linear light intensity. Never
 * bake the glow of a marker into the metallicity of the surrounding panel. */
function palette(c: StationControls) {
  const mix = (rgb: number, metallic: number, roughness: number, light = 0) => {
    const ch = (i: number) => ((rgb >> i) & 255) / 255;
    return {
      color: [ch(16), ch(8), ch(0)] as Vec3,
      metallic,
      roughness,
      emission: c.intensity * light,
      weathering: light ? 0 : c.wear,
    };
  };
  return {
    wall: mix(c.enamel, 0.06, 0.63),
    deck: mix(c.deck, 0.08, 0.78 - c.polish * 0.54),
    alloy: mix(c.steel, 0.8, 0.48 - c.polish * 0.28),
    frame: mix(0x282e39, 0.36, 0.52),
    ink: mix(0x111621, 0.11, 0.74),
    lamp: mix(0xddeaff, 0, 0.3, 1.1),
    warm: mix(0xffbd62, 0, 0.36, 1.1),
    blue: mix(0x66cafa, 0, 0.3, 1),
    accent: mix(c.accent, 0, 0.4, 0.82),
    glass: { ...mix(0x6590b1, 0, 0.12), opacity: 0.16, weathering: 0 },
    jade: mix(0x90ff61, 0, 0.3, 1.65),
    mist: { ...mix(0x60fd3f, 0, 0.7, 0.42), opacity: 0.075 },
    white: mix(0xe7e7dd, 0.02, 0.57),
  } satisfies Record<Coat, unknown>;
}
/** Single-use material-major writer. The shared Facets counter sizes all
 * draws first; register labels, optical slots and collision exactly once.
 * Contact is the stable physical shell, not a copy of the chosen LOD. */
export class StationWriter extends Facets<StationControls, Coat> {
  readonly parts: AssetPart[] = [{ id: local("station"), type: key("part.shell"), pose: fixed }];
  readonly slots: SurfaceSlot[] = [];
  readonly contact: number[] = [];
  private readonly origins = new Map<string, Vec3>([["station", fixed.position]]);
  private readonly owners = new Map<string, string>();
  private counting = true;
  constructor(
    readonly lod: StationDetail,
    readonly c = planStationModule("corridor").c,
    private readonly paint: StationFinish = stationFinish(lod),
  ) {
    super("station", c, lod, 1);
  }
  /** @param id - Dotted identity. @param role - Specific physical function.
   * @param at - Local datum. Store the difference to the nearest declared
   * ancestor so an outer assembly can apply its parent transform just once. */
  partAt(id: string, role: Role, at: Vec3) {
    if (!this.counting || this.origins.has(id)) return;
    let parent = id;
    do {
      parent = parent.includes(".") ? parent.slice(0, parent.lastIndexOf(".")) : "station";
    } while (!this.origins.has(parent));
    const base = this.origins.get(parent);
    if (!base) throw RangeError("Missing station root");
    this.parts.push({
      id: local(id),
      parent: local(parent),
      type: key("part." + role),
      pose: { position: minus(at, base), rotation: fixed.rotation },
    });
    this.origins.set(id, at);
  }
  /** @param out - Preferred visible half-space. Reverse contact winding with
   * the same signed area test as the optical author; faces need not be axis aligned. */
  facet(
    id: string,
    role: Role,
    coat: Coat,
    out: Vec3,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d?: Vec3,
    solid = false,
  ) {
    if (this.counting) {
      this.partAt(id, role, shift(a, minus(c, a), 0.5));
      const slot = id + "." + coat;
      if (!this.owners.has(slot)) {
        this.owners.set(slot, id);
        this.slots.push({
          id: local(slot),
          part: local(id),
          appearance: key("finish." + coat),
          substance: parseSymbol("star-wars:" + substrates[coat], ""),
          optical:
            coat === "mist"
              ? { kind: "ignored", reason: key("halo") }
              : coat === "glass"
                ? { kind: "transmissive", transmittance: 0.84 }
                : { kind: "opaque" },
        });
      }
      if (solid) {
        const n = cross(minus(b, d ?? a), minus(c, a));
        const reverse = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
        this.contact.push(...a, ...(reverse ? c : b), ...(reverse ? b : c));
        if (d) this.contact.push(...a, ...(reverse ? d : c), ...(reverse ? c : d));
      }
    }
    this.owner = id;
    this.face(coat, out, a, b, c, d);
  }
  /** Rectangular facet centred on p. U,V are the actual half-spans. */
  panel(id: string, role: Role, coat: Coat, p: Vec3, u: Vec3, v: Vec3, n: Vec3, solid = false) {
    const l = minus(p, u),
      r = shift(p, u);
    this.facet(id, role, coat, n, minus(l, v), minus(r, v), shift(r, v), shift(l, v), solid);
  }
  /** Closed rectangular prism. All size components are full metres. Yaw
   * increases from +X to +Z, in the same convention as Levels sockets. */
  box(id: string, role: Role, coat: Coat, p: Vec3, size: Vec3, solid = false, yaw = 0) {
    const u = scale(dir(yaw), size[0] / 2),
      v = scale(Y, size[1] / 2),
      n = scale(dir(yaw + Math.PI / 2), size[2] / 2);
    this.partAt(id, role, p);
    for (const s of [-1, 1]) {
      this.panel(id, role, coat, shift(p, u, s), v, n, scale(u, s), solid);
      this.panel(id, role, coat, shift(p, v, s), u, n, scale(v, s), solid);
      this.panel(id, role, coat, shift(p, n, s), u, v, scale(n, s), solid);
    }
  }
  /** Circular duct, rail or light lens. Axial end faces are optional when
   * both ends die into a solid wall. Use a fixed segment count for contacts. */
  tube(
    id: string,
    role: Role,
    coat: Coat,
    a: Vec3,
    b: Vec3,
    r: number,
    n: number,
    caps = true,
    solid = false,
  ) {
    const normal = (v: Vec3) => scale(v, 1 / Math.hypot(...v));
    const axis = normal(minus(b, a)),
      u = normal(cross(axis, Math.abs(axis[1]) > 0.95 ? X : Y)),
      v = cross(axis, u);
    const rim = (i: number) =>
      shift(scale(u, r * Math.cos((2 * Math.PI * i) / n)), v, r * Math.sin((2 * Math.PI * i) / n));
    this.partAt(id, role, shift(a, minus(b, a), 0.5));
    for (let i = 0; i < n; i++) {
      const l = rim(i),
        h = rim((i + 1) % n),
        p = shift(a, l),
        q = shift(a, h),
        s = shift(b, h),
        t = shift(b, l);
      this.facet(id, role, coat, l, p, q, s, t, solid);
      if (caps) {
        this.facet(id, role, coat, scale(axis, -1), a, p, q, undefined, solid);
        this.facet(id, role, coat, axis, b, s, t, undefined, solid);
      }
    }
  }
  /** @returns Compact geometry and exact part ranges. No light or window
   * inherits a plate texture. All other draws share one job-owned tile. */
  pour(draw: () => void): GalleryMesh[] {
    const colors = palette(this.c);
    return this.build(() => {
      draw();
      this.counting = false;
    }).map((b) => {
      const coat = b.id.slice("station.".length) as Coat;
      return {
        part: "station",
        material: key("finish." + coat),
        ...colors[coat],
        ...(substrates[coat] === "alloy" && coat !== "white" ? this.paint(b) : {}),
        positions: b.positions,
        normals: b.normals,
        indices: b.indices,
        surfaces: b.surfaces.map((s) => {
          const part = this.owners.get(s.slot);
          if (!part) throw RangeError("Lost station surface owner");
          return { ...s, part };
        }),
      };
    });
  }
}
