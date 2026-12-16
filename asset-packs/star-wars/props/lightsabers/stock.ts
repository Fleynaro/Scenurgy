import { parseLocalId, parseSymbol, type SymbolDefinition, type Vec3 } from "@scenurgy/contracts";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { CutList, type Detail } from "../shared/stock";
import { block, medallion, mapProfile, turned, type Profile } from "../shared/profiles";
import type { LightsaberRecipe } from "./parameters";

const roles = {
  hilt: "Hilt",
  shell: "Hilt shell",
  flute: "Emitter flute",
  lip: "Emitter lip",
  neck: "Neck",
  shroud: "Shroud",
  aperture: "Aperture",
  grip: "Grip",
  rib: "Grip division",
  rail: "Grip cushion",
  polish: "Inset strip",
  seam: "Recess",
  ring: "Collar",
  switch: "Switch housing",
  key: "Button",
  jewel: "Inlay",
  stud: "Stud",
  cap: "Pommel",
  cog: "Pommel lug",
  coupling: "Junction",
  medal: "Joint insignia",
  blade: "Luminous blade",
} as const;
type Role = keyof typeof roles;
const media = {
  body: "alloy",
  trim: "polishedAlloy",
  grip: "polymer",
  accent: "bronze",
  dark: "elastomer",
  jewel: "enamel",
  green: "enamel",
  aLight: "luminous",
  bLight: "luminous",
} as const;
export type Finish = keyof typeof media;
export const symbol = (s: string) => parseSymbol("star-wars:saber." + s, "/saber");
export const local = (s: string) => parseLocalId(s, "/saber");
const settings = [parseSymbol("star-wars:galaxy", "/saber")];
/** Model-local vocabulary: no modification of pinned World symbol tables. */
export const lightsaberSymbols: readonly SymbolDefinition[] = [
  ...Object.entries(roles).map(
    ([k, label]): SymbolDefinition => ({ id: symbol("part." + k), label, kind: "type", settings }),
  ),
  ...[
    "staticProp",
    "palm",
    "coupler",
    ...new Set(Object.values(media)),
    ...Object.keys(media).map((k) => "finish." + k),
  ].map(
    (k): SymbolDefinition => ({ id: symbol(k), label: "Lightsaber " + k, kind: "value", settings }),
  ),
];
/** @returns Existing stock writer with an independent grip and surface vocabulary. */
export function stock() {
  return new CutList<"saber", Role, Finish>(
    "saber",
    [1, 1, 1],
    {
      type: () => symbol("part.hilt"),
      symbol,
      substances: media,
      mount: () => ({
        id: local("palm"),
        part: local("saber"),
        contract: symbol("palm"),
        version: 1,
        required: false,
        tolerance: 0.001,
        pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
      }),
    },
    true,
  );
}
const tau = 2 * Math.PI;
/** @param shape - Local section. @param radians - Rotation around its long axis.
 * @returns Unchanged axial stations and a new, clocked section. */
export function spin(shape: Profile, radians: number) {
  const c = Math.cos(radians),
    s = Math.sin(radians);
  return mapProfile(shape, ([x, y, z]) => [x * c + z * s, y, z * c - x * s]);
}
type Section = readonly [number, number];
/** Normalized modelling frame. Heights are fractions of this half's length.
 * Radial distances are multiples of its body radius. Reflect by rotating
 * about Z, not by inverting one scale and breaking triangle orientation. */
export class Half {
  readonly radius: number;
  readonly length: number;
  readonly sign: number;
  readonly base: number;
  readonly n: number;
  readonly phase: number;
  readonly prefix: string;
  /** @param cuts - Shared batch list. @param p - Validated controls.
   * @param id - A faces left in front view. @param quality - Local detail tier. */
  constructor(
    readonly cuts: ReturnType<typeof stock>,
    readonly p: LightsaberRecipe,
    readonly id: "a" | "b",
    quality: GalleryGeometryQuality,
  ) {
    this.sign = id === "a" ? -1 : 1;
    this.radius = p.diameter / 2000;
    this.length = p.length * 0.001 * (id === "b" ? p.balance / 100 : 1);
    this.base = p.assembly === "double" ? p.gap / 2000 : -this.length * 0.5;
    this.phase = id === "b" ? (p.offset * Math.PI) / 180 : 0;
    this.n = { eco: 16, standard: 32, high: 48, ultra: 64 }[quality];
    this.prefix = id + ".";
  }
  /** @param h - Fraction along this hilt. @returns Signed X coordinate in metres. */
  x(h: number) {
    return this.sign * (this.base + this.length * h);
  }
  /** @param name - Stable occurrence. @param role - Semantic role.
   * @param paint - Optical finish. @param shape - Local profile.
   * @param last - Coarsest representation. @param solid - Permanent box contact.
   * @param transmittance - Optional lens coverage; absent means opaque. */
  add(
    name: string,
    role: Role,
    paint: Finish,
    shape: Profile,
    last: Detail = 2,
    solid = false,
    transmittance?: number,
  ) {
    const frame = mapProfile(
      spin(shape, this.phase),
      ([x, h, z]): Vec3 => [this.x(h), -this.sign * x * this.radius, z * this.radius],
    );
    this.cuts.add(this.prefix + name, role, paint, frame, {
      last,
      solid,
      ...(transmittance === undefined ? {} : { transmittance }),
    });
  }
  /** @param section - Height, radius pairs. @param n - Meridians, divisible by four.
   * @returns A closed turned shape; use fewer meridians for small features. */
  lathe(section: readonly Section[], n = this.n) {
    return turned(
      section.map(([h, r]) => [h, r, r]),
      n,
    );
  }
  /** @param name - Stable occurrence. @param role - Optical role.
   * @param paint - Finish. @param rows - Axial profile. @param last - Coarsest LOD.
   * @param solid - Add handle contact only to structural stock. */
  body(
    name: string,
    role: Role,
    paint: Finish,
    rows: readonly Section[],
    last: Detail = 2,
    solid = false,
  ) {
    this.add(name, role, paint, this.lathe(rows), last, solid);
  }
  /** @param name - Visible band. @param paint - Finish. @param h - Centre.
   * @param w - Span. @param r - Radius. @param last - Coarsest detail. */
  ring(name: string, paint: Finish, h: number, w: number, r: number, last: Detail = 1) {
    // Match the enclosing sleeve's meridians before *and* after the shared
    // LOD stride. Sampling only half the angles put chord midpoints behind
    // the sleeve, so an otherwise continuous band broke into patches.
    this.add(
      name,
      "ring",
      paint,
      this.lathe(
        [
          [h - w * 0.5, r * 0.957],
          [h - w * 0.34, r],
          [h + w * 0.34, r],
          [h + w * 0.5, r * 0.957],
        ],
        this.n,
      ),
      last,
    );
  }
  /** @param name - Optical ID. @param role - Meaning. @param paint - Finish.
   * @param angle - Clocking angle. @param h - Centre height. @param w - Width.
   * @param span - Height. @param lo - Inner face. @param hi - Outer face.
   * @param last - Coarsest LOD. */
  pad(
    name: string,
    role: Role,
    paint: Finish,
    angle: number,
    h: number,
    w: number,
    span: number,
    lo: number,
    hi: number,
    last: Detail = 2,
  ) {
    this.add(
      name,
      role,
      paint,
      spin(block(0, h, (lo + hi) * 0.5, w, span, hi - lo, 0.34), angle),
      last,
    );
  }
  /** @param name - Button ID. @param paint - Enamel.
   * @param angle - Clock angle. @param h - Axial centre. @param z - Base.
   * @param r - Button radius. @param last - Coarsest LOD. */
  button(
    name: string,
    paint: Finish,
    angle: number,
    h: number,
    z: number,
    r: number,
    last: Detail = 1,
  ) {
    const cut = (width: number, lo: number, hi: number) =>
      spin(
        medallion(
          0,
          h,
          width,
          (width * this.radius) / this.length,
          lo,
          hi,
          Math.max(16, this.n / 2),
        ),
        angle,
      );
    this.add(name + ".bezel", "key", "trim", cut(r, 0.89, z), last);
    this.add(name + ".lens", "jewel", paint, cut(r * 0.81, z - 0.013, z + 0.087), last);
  }
}
export const radians = (degrees: number) => (tau * degrees) / 360;
export const clock = (i: number, n: number) => (tau * i) / n;
