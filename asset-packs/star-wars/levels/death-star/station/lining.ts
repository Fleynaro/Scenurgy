import type { Vec3 } from "@scenurgy/contracts";
import type { StationPlan } from "./plan";
import { type StationWriter, type Role, type Coat, Y, dir, scale, shift } from "./writer";

/** Local (u,v,d) workplane. u increases to the viewer's right, v is vertical,
 * d is relief into the room. This also serves rotated display banks and piers. */
export class Lining {
  readonly u: Vec3;
  readonly n: Vec3;
  constructor(
    readonly w: StationWriter,
    readonly origin: Vec3,
    readonly yaw: number,
  ) {
    this.u = dir(yaw);
    this.n = dir(yaw + Math.PI / 2);
  }
  at(u: number, v: number, d = 0) {
    return shift(shift(shift(this.origin, this.u, u), Y, v), this.n, d);
  }
  /** Draw a bevelled panel without geometry behind the backing sheet. A zero
   * bevel is the cheap two-triangle case; trim is never a collision proxy. */
  plate(
    id: string,
    role: Role,
    coat: Coat,
    x: number,
    y: number,
    width: number,
    height: number,
    d: number,
    bevel = 0,
    solid = false,
  ) {
    if (!(width > 0 && height > 0)) throw RangeError("Collapsed station plate: " + id);
    const p = this.at(x, y, d);
    if (bevel <= 0) {
      this.w.panel(
        id,
        role,
        coat,
        p,
        scale(this.u, width / 2),
        scale(Y, height / 2),
        this.n,
        solid,
      );
      return;
    }
    const t = Math.min(bevel, width * 0.47, height * 0.47),
      l = x - width / 2,
      r = x + width / 2,
      b = y - height / 2,
      h = y + height / 2;
    const ring = [
      this.at(l + t, b, d),
      this.at(r - t, b, d),
      this.at(r, b + t, d),
      this.at(r, h - t, d),
      this.at(r - t, h, d),
      this.at(l + t, h, d),
      this.at(l, h - t, d),
      this.at(l, b + t, d),
    ];
    // Three quads have the same silhouette and winding as a six-triangle fan.
    for (const [a, b, c, e] of [
      [0, 1, 4, 5],
      [1, 2, 3, 4],
      [5, 6, 7, 0],
    ] as const)
      this.w.facet(
        id,
        role,
        coat,
        this.n,
        ring[a] as Vec3,
        ring[b] as Vec3,
        ring[c] as Vec3,
        ring[e] as Vec3,
        solid,
      );
  }
  /** A wall-mounted rectangular volume, including the cheeks. */
  box(
    id: string,
    role: Role,
    coat: Coat,
    x: number,
    y: number,
    width: number,
    height: number,
    depth: number,
    offset = 0,
    solid = false,
  ) {
    this.w.box(
      id,
      role,
      coat,
      this.at(x, y, offset + depth / 2),
      [width, height, depth],
      solid,
      this.yaw,
    );
  }
  /** Repeated perforated lamps: large vertical lozenges, smaller broken
   * side strips and a dark surround share one set of material batches. */
  light(id: string, x: number, y: number, width: number, height: number, warm: boolean, base = 0) {
    const { w } = this,
      paint = warm ? "warm" : "lamp";
    w.partAt(id, "light", this.at(x, y, base));
    this.plate(id + ".grille", "grille", "ink", x, y, width, height, base + 0.014);
    // Replace the shell of tiny lenses by continuous bars in distant views.
    const count = w.lod === 2 ? 1 : w.c.cells,
      rows = w.lod === 2 ? 3 : 5;
    const dx = width / (rows + 0.6);
    for (let i = 0; i < rows; i++) {
      const n = count + (i % 2 === 1 && w.lod !== 2 ? 1 : 0);
      const pitch = height / n;
      for (let j = 0; j < n; j++)
        this.plate(
          id + ".lens." + String(i) + "." + String(j),
          "lens",
          paint,
          x + dx * (i - (rows - 1) / 2),
          y + (j + 0.5 - n / 2) * pitch,
          dx * (i % 2 === 1 ? 0.43 : 0.63),
          pitch * (w.lod === 2 ? 0.82 : 0.78),
          base + 0.021,
          w.lod ? 0 : 0.095,
        );
    }
  }
  /** Rectangular wall interval [a,b], tiled from exact endpoints rather than
   * from cumulative offsets. The thin backing alone owns the physical wall. */
  span(id: string, a: number, b: number, height: number) {
    const { w } = this,
      c = w.c,
      distance = b - a;
    if (distance < 0.0001) return;
    this.plate(id, "wall", "ink", (a + b) / 2, height / 2, distance, height, 0, 0, true);
    const n = Math.max(1, Math.round(distance / c.pitch)),
      pitch = distance / n;
    const count = Math.min(c.lamps, n);
    for (let i = 0; i < n; i++) {
      const x = a + (i + 0.5) * pitch,
        k = id + ".bay." + String(i);
      const stripe = Math.floor(((i + 1) * count) / n) > Math.floor((i * count) / n);
      const hash =
        ((Math.imul(i + 1, 2654435761) + Math.imul(c.seed, 1597334677)) >>> 0) / 4294967296;
      this.plate(
        k,
        "panel",
        "wall",
        x,
        height / 2,
        pitch - 0.024,
        height - 0.026,
        0.005,
        w.lod === 2 ? 0 : 0.052,
      );
      if (stripe)
        this.light(
          k + ".bank",
          x,
          height * 0.508,
          Math.min(0.94, pitch * 0.66),
          height * 0.95,
          hash < c.warmth,
        );
      if (w.lod === 2) continue;
      // Two broad stamped rectangles with hairline returns make the unlit
      // sections legible at oblique angles without hundreds of nested boxes.
      if (!stripe) {
        for (const [j, y, h] of [
          [0, 0.32, 0.43],
          [1, 0.76, 0.33],
        ] as const) {
          const name = k + ".recess." + String(j);
          this.plate(name, "frame", "ink", x, height * y, pitch * 0.87, height * h, 0.012, 0.063);
          this.plate(
            name + ".cap",
            "plate",
            "wall",
            x,
            height * y,
            pitch * 0.84,
            height * (h - 0.018),
            0.018,
            0.046,
          );
        }
        this.plate(k + ".vent", "grille", "ink", x, height * 0.562, pitch * 0.75, 0.142, 0.023);
        if (w.lod === 0)
          for (let j = 0; j < c.slats; j++)
            this.plate(
              k + ".slat." + String(j),
              "grille",
              "alloy",
              x,
              height * 0.562 + ((j - (c.slats - 1) / 2) * 0.121) / c.slats,
              pitch * 0.71,
              0.039 / c.slats,
              0.025,
            );
      }
      if (!w.lod) {
        this.box(
          k + ".rib",
          "frame",
          "frame",
          x - pitch * 0.46,
          height / 2,
          0.035,
          height * 0.98,
          0.048,
          0.01,
        );
        for (const side of [-1, 1])
          this.plate(
            k + ".latch." + String(side + 1),
            "switch",
            "alloy",
            x + pitch * 0.416,
            height * 0.53,
            0.035,
            0.18,
            0.029,
          );
      }
    }
  }
  /** One opening with a 4.2 × 3.8 m clear interior. Bevels and split leaves
   * are exterior dressing; no diagonal may clip the guaranteed square hole. */
  portal(id: string, width: number, height: number, open: boolean) {
    const { w } = this,
      d = w.c.reveal;
    const a = 2.1,
      h = 3.8;
    this.span(id + ".a", -width / 2, -a, height);
    this.span(id + ".b", a, width / 2, height);
    this.plate(id + ".soffit", "wall", "frame", 0, (h + height) / 2, 2 * a, height - h, 0, 0, true);
    if (!open) {
      this.plate(id + ".seal", "hatch", "ink", 0, h / 2, 2 * a, h, 0, 0, true);
      for (const side of [-1, 1]) {
        const name = id + ".leaf." + String(side + 1);
        this.plate(name, "hatch", "wall", (side * a) / 2, h / 2, a - 0.028, h - 0.026, 0.014, 0.14);
        this.plate(
          name + ".joint",
          "panel",
          "frame",
          (side * a) / 2,
          h * 0.48,
          a * 0.88,
          h * 0.74,
          0.022,
          0.18,
        );
        this.plate(
          name + ".face",
          "plate",
          "wall",
          (side * a) / 2,
          h * 0.48,
          a * 0.85,
          h * 0.71,
          0.025,
          0.16,
        );
      }
    }
    for (const side of [-1, 1]) {
      const k = id + ".jamb." + String(side + 1);
      this.box(k, "frame", "frame", side * (a + 0.17), h / 2, 0.34, h, d);
      this.light(k + ".readout", side * (a + 0.17), h / 2, 0.23, 2.55, false, d);
      // The diagonal cheek lies wholly outside the guaranteed rectangle.
      // It links the jamb to a secondary angled bonnet without disguising
      // a smaller profile as a 4.2 m Levels seam.
      const shoulder = side * (a + 0.34);
      w.facet(
        k + ".bevel",
        "frame",
        "alloy",
        this.n,
        this.at(shoulder, h - 0.73, d),
        this.at(shoulder + side * 0.27, h - 0.48, d),
        this.at(shoulder + side * 0.27, h + 0.04, d),
        this.at(shoulder, h + 0.34, d),
      );
      this.plate(
        k + ".code",
        "light",
        "accent",
        side * (a + 0.17),
        h - 0.31,
        0.14,
        0.09,
        d + 0.008,
      );
      if (w.lod !== 2)
        for (let j = 0; j < 4; j++)
          this.plate(
            k + ".key." + String(j),
            "switch",
            j === 0 ? "accent" : "alloy",
            side * (a + 0.17),
            0.31 + j * 0.064,
            0.1,
            0.035,
            d + 0.01,
          );
    }
    this.box(id + ".crown", "frame", "frame", 0, h + 0.17, 4.88, 0.34, d);
    this.plate(
      id + ".strip",
      "light",
      open ? "lamp" : "accent",
      0,
      h + 0.12,
      2.5,
      0.045,
      d + 0.002,
    );
  }
}
/** @param p - Reservation and exits. @param w - Shared writer.
 * @returns One inward facing panel basis per rectangle edge. */
export function walls(p: StationPlan, w: StationWriter) {
  return [
    { via: "front", face: new Lining(w, [0, 0, -p.z], 0), width: p.c.width },
    { via: "back", face: new Lining(w, [0, p.rise, p.z], Math.PI), width: p.c.width },
    { via: "west", face: new Lining(w, [-p.x, 0, 0], -Math.PI / 2), width: p.c.depth },
    { via: "east", face: new Lining(w, [p.x, 0, 0], Math.PI / 2), width: p.c.depth },
  ] as const;
}
/** Deck plates and trim are visual; one continuous floor stays authoritative. */
export function shell(p: StationPlan, w: StationWriter) {
  const { c, x, z } = p;
  w.panel("station.floor", "deck", "deck", [0, 0, 0], [x, 0, 0], [0, 0, z], Y, true);
  w.panel(
    "station.roof",
    "wall",
    "frame",
    [0, c.height, 0],
    [x, 0, 0],
    [0, 0, z],
    scale(Y, -1),
    true,
  );
  for (const { face, width, via } of walls(p, w)) {
    const k = "station." + via,
      open = p.ports.some((s) => s.via === via);
    if (open || c.shutters) face.portal(k, width, c.height, open);
    else face.span(k, -width / 2, width / 2, c.height);
  }
  for (const side of [-1, 1]) {
    const prefix = "station.edge." + String(side + 1);
    w.panel(prefix, "trim", "alloy", [side * (x - 0.48), 0.006, 0], [0.035, 0, 0], [0, 0, z], Y);
    if (w.lod !== 2)
      w.box(
        prefix + ".return",
        "rail",
        "ink",
        [side * (x - 0.32), c.height - 0.145, 0],
        [0.16, 0.21, c.depth],
      );
  }
  const count = Math.ceil(c.depth / c.pitch);
  for (let i = 0; i < count; i++) {
    const v = c.depth * ((i + 0.5) / count - 0.5),
      k = "station.cassette." + String(i);
    if (w.lod === 0)
      w.panel(k + ".joint", "trim", "ink", [0, 0.005, v], [x - 0.61, 0, 0], [0, 0, 0.011], Y);
    if (w.lod === 2) continue;
    w.box(k, "frame", "ink", [0, c.height - 0.05, v], [1.7, 0.1, 0.78]);
    if (c.lamps)
      for (const s of [-1, 1])
        w.panel(
          k + ".bar." + String(s + 1),
          "light",
          "lamp",
          [0, c.height - 0.102, v + s * 0.165],
          [0.68, 0, 0],
          [0, 0, 0.046],
          scale(Y, -1),
        );
  }
}
/** Split out roof and the two camera-facing skins only for the inspector.
 * The contact and complete semantic ranges remain available to the parent. */
export const visibleStationPart = (part: string) =>
  !/^station\.(roof|back|east|cassette|edge\.[02]\.return)(\.|$)/u.test(part);
