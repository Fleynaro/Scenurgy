import type { Assembly } from "./assembly";
import { finish, range, stockChoice, tint, toggle, type Values } from "./inputs";
import type { V } from "./frame";
import type { Stock } from "./surface";
import type { Sweep } from "./sweep";

/** A portable shoe and a bolted flange share the attachment axis. Neither
 * branch moves the board or controls how a host reserves the pavement. */
export const support = {
  mount: stockChoice("Foundation", "post", "portable"),
  clearance: range("Ground to lower edge", 2.1, 0.85, 4.15, 0.05, "m"),
  size: range("Module width", 0.7, 0.45, 1.3, 0.01, "m"),
  radius: range("Post radius", 0.038, 0.022, 0.065, 0.001, "m"),
  square: toggle("Square tube", false),
  fasteners: toggle("Exposed anchor bolts", true),
  ...finish,
  metal: tint("Coated steel", 0x899297),
  trim: tint("Brackets & hardware", 0x596368),
  lining: tint("Rubber foot", 0x333534),
};

/** @param w - Local fixture. @param p - Checked stock. @param top - Axial
 * attachment height. Base fasteners sit on the plate, never on the road. */
export function mast(w: Assembly, p: Values<typeof support>, top: number) {
  const at = (y: number): V => [0, y, 0],
    r = p.radius;
  const portable = p.mount === "portable",
    b = portable ? 0.108 : 0.026;
  const pad = Math.max(0.105, r * 2.36);
  w.foot("sole", at(0));
  w.datum("post", at(top));
  if (portable) {
    w.box("mast", "base", "shoe", "lining", at(b / 2), [0.56, b, 0.42], { taper: 0.85 });
    for (const side of [-1, 1])
      w.box(
        "mast",
        "band",
        "strip." + String(side),
        "trim",
        [side * 0.19, b + 0.001, 0],
        [0.046, 0.002, 0.28],
        { last: 1 },
      );
  } else w.box("mast", "base", "flange", "metal", at(b / 2), [pad * 2, b, pad * 2]);
  const pitch = portable ? 0.126 : pad * 0.77;
  if (p.fasteners)
    for (const x of [-pitch, pitch])
      for (const z of [-pitch, pitch]) {
        const id = String(Number(x > 0) * 2 + Number(z > 0));
        w.rod("mast", "fastener", id, "trim", [x, b, z], [x, b + 0.018, z], 0.012, {
          last: 0,
          fine: true,
        });
      }
  w.rod("mast", "post", "upright", "metal", at(b), at(top), r, {}, !p.square);
  w.rod(
    "mast",
    "collar",
    "socket",
    "trim",
    at(b),
    at(b + 0.115),
    r * 1.53,
    { last: 1, taper: 1.26 },
    !p.square,
  );
  w.rod(
    "mast",
    "collar",
    "neck",
    "trim",
    at(top - 0.044),
    at(top),
    r * 1.22,
    { last: 1 },
    !p.square,
  );
}

type Point = readonly [number, number];
export type Blank = NonNullable<Sweep["outline"]>;
const k = Math.SQRT2 - 1;
export const blank = {
  rectangle: [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ],
  octagon: [
    [-k, 1],
    [k, 1],
    [1, k],
    [1, -k],
    [k, -1],
    [-k, -1],
    [-1, -k],
    [-1, k],
  ],
  diamond: [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ],
  pointUp: [
    [0, 1],
    [1, -1],
    [-1, -1],
  ],
  pointDown: [
    [-1, 1],
    [1, 1],
    [0, -1],
  ],
} as const satisfies Record<string, Blank>;

/** Local artwork in module widths; laid only on the outward, +Z face.
 * Raised film has actual hit owners, no collider and no font/atlas fetch.
 * Overlapping ends close acute joins without changing materials. */
export class Lettering {
  constructor(
    private readonly w: Assembly,
    private readonly group: string,
    private readonly centre: V,
    private readonly scale: number,
    // Display boards span an entire traffic lane and retain their artwork
    // at Far. Smaller regulatory plates preserve their original cutoff.
    private readonly last: 1 | 2 = 1,
  ) {}
  private at([x, y]: Point): V {
    return [this.centre[0] + x * this.scale, this.centre[1] + y * this.scale, this.centre[2]];
  }
  /** @param id - Glyph address. @param paint - Surface. @param width - Stroke
   * width in module units. @param points - Ordered stroke endpoints. */
  line(id: string, paint: Stock, width: number, ...points: readonly Point[]) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      if (!a || !b) throw Error("Missing stroke endpoint");
      const dx = b[0] - a[0],
        dy = b[1] - a[1];
      const extend = (width * 0.32) / Math.hypot(dx, dy);
      this.w.rod(
        this.group,
        "glyph",
        id + "." + String(i),
        paint,
        this.at([a[0] - dx * extend, a[1] - dy * extend]),
        this.at([b[0] + dx * extend, b[1] + dy * extend]),
        [(width * this.scale) / 2, 0.001],
        { last: this.last, solid: false },
        false,
      );
    }
  }
  /** @param id - Plate owner. @param paint - Surface. @param at - Centre.
   * @param width - Width. @param height - Height. */
  block(id: string, paint: Stock, at: Point, width: number, height: number) {
    this.w.plate(
      this.group,
      "glyph",
      id,
      paint,
      this.at(at),
      [width * this.scale, height * this.scale, 0.002],
      blank.rectangle,
      { last: this.last, solid: false },
    );
  }
  /** @param id - Round mark. @param paint - Surface. @param at - Centre.
   * @param radius - Radius, in artwork modules. */
  disk(id: string, paint: Stock, at: Point, radius: number) {
    const [x, y, z] = this.at(at);
    this.w.rod(
      this.group,
      "glyph",
      id,
      paint,
      [x, y, z - 0.001],
      [x, y, z + 0.001],
      radius * this.scale,
      { last: this.last, solid: false },
    );
  }
}
