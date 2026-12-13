import type { Vec2 } from "@scenurgy/contracts";
import {
  aft,
  bevel,
  deck,
  overhead,
  oval,
  Plane,
  side,
  skin,
  type Stock,
  tau,
  type Side,
} from "./stock";

/** @returns Orthonormal inward-facing sheet from a deck edge (outer skin).
 * The port frame follows the exact outside face, never a flared bezel. */
export function face(w: Stock, id: Side) {
  const a = w.c.width / 2,
    b = w.c.length / 2;
  switch (id) {
    case "fore":
      return aft([0, 0, b]);
    case "aft":
      return new Plane([0, 0, -b]);
    case "port":
      return side([-a, 0, 0], -1);
    case "starboard":
      return side([a, 0, 0], 1);
  }
}
/** @param p - Wall at its finished, inward-facing side. @param id - Address
 * of a grouped bank. Each row of indicators is independently pickable even
 * though every warm lens in the compartment lives in a single PBR draw. */
export function keypad(w: Stock, p: Plane, id: string) {
  w.pad(p, id, "control", "trim", 0.46, 1.14, 0.055, 0.055);
  w.pad(p.move(0, 0, 0.055), id + ".face", "panel", "console", 0.39, 1.06, 0.008);
  for (let j = 0; j < 4; j++) {
    const t = p.move(0, 0.374 - j * 0.25, 0.066);
    w.pad(
      t,
      id + ".key." + String(j),
      "light",
      j === 2 ? "blue" : "telltale",
      0.29,
      0.054,
      0,
      w.lod ? 0 : 0.016,
    );
    if (!w.lod)
      for (let i = 0; i < 5; i++)
        w.pad(
          t.move((i - 2) * 0.06, -0.075),
          id + ".bit." + String(j) + "." + String(i),
          "light",
          (i + j) % 3 === 0 ? "steel" : "telltale",
          0.036,
          0.029,
        );
  }
}
/** Ceiling puck: a dark retaining pan, concentric metal lip, actual lens,
 * radial dividers and an unlit central boss. No light pools on the floor. */
export function oculus(w: Stock, p: Plane, id: string, r = w.c.iris) {
  const n = ([36, 24, 12] as const)[w.lod],
    disc = (k: number) => oval(r * k, r * k, n);
  w.plate(p, id, "lamp", "trim", disc(1), 0.074);
  w.ring(p, id + ".lid", "rim", "steel", disc(0.97), disc(0.91), 0.074, 0.12);
  w.plate(p.move(0, 0, 0.074), id + ".panel", "diffuser", "lens", disc(0.91), 0.044);
  if (w.lod === 2) return;
  w.plate(p.move(0, 0, 0.118), id + ".hub", "rim", "skin", disc(0.36), 0.016);
  // Radial dividers align to the tessellated perimeter at both detail levels.
  for (let i = 0; i < 12; i++) {
    const id2 = id + ".fin." + String(i),
      angle = (i * tau) / 12;
    const point = (radius: number, t: number) =>
      p.p(radius * Math.cos(angle + t), radius * Math.sin(angle + t), 0.122);
    w.faceAt(
      id2,
      "blade",
      "trim",
      p.n,
      point(0.36 * r, -0.022),
      point(0.36 * r, 0.022),
      point(0.9 * r, 0.01),
      point(0.9 * r, -0.01),
    );
  }
}
/** A load-bearing U section in an arbitrary vertical station plane. Sample
 * a quarter ellipse at each shoulder and extrude both returns. Unlike a
 * closed frame this leaves a flush, physically unobstructed walking strip. */
export function web(
  w: Stock,
  p: Plane,
  id: string,
  width: number,
  height: number,
  depth: number,
  thickness: number,
  corner: number,
  lit = true,
) {
  // Width and height are clear of underlying wall skins. The bottom end
  // cannot grow into the aperture; the arc only cuts the upper corners.
  const a = width / 2,
    n = ([5, 3, 1] as const)[w.lod];
  const path = (inset: number): Vec2[] => {
    const r = Math.min(corner, a - thickness - 0.1),
      x = a - inset;
    // Parallel curves share a common centre. The outer arc's radius is the
    // inner fillet plus the section thickness; this avoids a pinched lip.
    const s = r + thickness - inset;
    const left: Vec2[] = [
      [-x, 0],
      [-x, 0.23],
      [-x, 0.53],
      [-x, 0.67],
      [-x, 1.21],
    ];
    for (let i = 0; i <= n; i++) {
      const t = (i * Math.PI * 0.5) / n;
      left.push([-x + s * (1 - Math.cos(t)), height - inset - s * (1 - Math.sin(t))]);
    }
    return [
      ...left,
      ...left
        .slice()
        .reverse()
        .map(([u, v]): Vec2 => [-u, v]),
    ];
  };
  const out = path(0),
    inside = path(thickness);
  for (let i = 1; i < inside.length; i++) {
    const l = out[i - 1],
      m = out[i],
      a = inside[i - 1],
      b = inside[i];
    if (!l || !m || !a || !b) throw RangeError("Missing web vertex");
    const axis = (k: 0 | 1 | 2) => p.u[k] * (b[1] - a[1]) - p.v[k] * (b[0] - a[0]);
    const d = depth / 2;
    for (const t of [-1, 1])
      w.faceAt(
        id,
        "rib",
        "panel",
        [p.n[0] * t, p.n[1] * t, p.n[2] * t],
        p.p(...l, d * t),
        p.p(...m, d * t),
        p.p(...b, d * t),
        p.p(...a, d * t),
      );
    // Embedded back is against the continuous wall or ceiling. Only the
    // exposed inside of the web carries the low return lights.
    const station = Math.min(i, inside.length - i),
      lamp = lit && (station === 2 || station === 4);
    w.faceAt(
      lamp ? id + ".light." + String(i) : id,
      lamp ? "diffuser" : "rib",
      lamp ? "lens" : "trim",
      [axis(0), axis(1), axis(2)],
      p.p(...a, -d),
      p.p(...b, -d),
      p.p(...b, d),
      p.p(...a, d),
    );
  }
}
/** A pressure wall explicitly splits into two piers and a lintel. Neither
 * contact nor optics has a hidden quad spanning the hole. Closing an exit
 * selects an uncut pressure wall and publishes no artificial passage. */
export function bulkhead(w: Stock, id: Side, open: boolean) {
  const p = face(w, id),
    { height, doorHeight: h, doorWidth: d } = w.c,
    axial = id === "aft" || id === "fore";
  const width = axial ? w.c.width : w.c.length - 2 * skin;
  if (!open) {
    w.pad(p.move(0, height / 2), id, "wall", "skin", width, height, skin, 0, true);
    // A pair of sealed leaves with an independent dark seam, not an implied
    // navigable portal. Its collar remains well outside the actual route.
    w.pad(
      p.move(0, h * 0.5 + 0.08, skin),
      id + ".seal",
      "rim",
      "trim",
      d + 0.5,
      h + 0.16,
      0.07,
      0.15,
    );
    for (const i of [-1, 1])
      w.pad(
        p.move(i * d * 0.25, h * 0.5, skin + 0.07),
        id + ".leaf." + String(i + 1),
        "shutter",
        "panel",
        d * 0.5 - 0.024,
        h,
        0.04,
        0.11,
      );
    return;
  }
  // Widen the secondary bezel *away* from the opening. The loft never
  // crops the rectangular Levels cross-section, even with the shortest jamb.
  const corner = w.c.chamfer * (0.39 / 0.48);
  web(
    w,
    p.move(0, 0, skin + 0.111),
    id + ".casing",
    d + 0.89,
    h + 0.475,
    0.22,
    0.1 + 0.5 * w.c.rail,
    corner,
    false,
  );
  const [x, , z] = p.at;
  w.socket(id, p.at, Math.atan2(z, x));
  for (const i of [-1, 1]) {
    const name = id + (i === 1 ? ".right" : ".left");
    w.pad(
      p.move((i * (width + d)) / 4, height * 0.5),
      name,
      "jamb",
      "skin",
      (width - d) / 2,
      height,
      skin,
      0,
      true,
    );
    w.pad(
      p.move(i * (d * 0.5 + 0.09), h * 0.5, skin),
      name + ".seal",
      "rim",
      "trim",
      0.18,
      h,
      0.17,
    );
    if (w.lod !== 2)
      w.pad(
        p.move(i * (d * 0.5 + 0.09), h * 0.55, skin + 0.172),
        name + ".guide",
        "light",
        "blue",
        0.049,
        0.54,
      );
    if (i > 0 && width - d > 1.96) keypad(w, p.move(d / 2 + 0.731, 1.26, skin), id + ".keys");
    if (w.lod !== 2 && width - d > 2.5) {
      const rail = p.move(i * (d / 2 + 0.595), height * 0.5, skin);
      w.pad(rail, name + ".edge", "rail", "panel", 0.18, height - 0.36, 0.03, 0.07);
      for (let j = 0; j < 4; j++)
        w.pad(
          rail.move(0, height * 0.5 - 0.42 - j * 0.13, 0.031),
          name + ".vent." + String(j),
          "blade",
          "seam",
          0.133,
          0.044,
        );
    }
  }
  w.pad(p.move(0, (height + h) / 2), id + ".head", "lintel", "skin", d, height - h, skin, 0, true);
  w.pad(p.move(0, h + 0.11, skin), id + ".head.trim", "rim", "trim", d + 0.36, 0.22, 0.17);
  w.pad(p.move(0, h + 0.11, skin + 0.171), id + ".indicator", "light", "lens", d * 0.5, 0.048);
}
/** @param p - Segment base at the outside skin. Glass occupies a real void,
 * the opaque piers do not continue through it. The thin pane remains solid
 * to a walker, transmissive to vision. The rim only frames that same cut. */
export function observation(w: Stock, p: Plane, id: string, width: number, sill: number) {
  const h = w.c.height,
    head = h * 0.81,
    span = width * 0.82;
  w.pad(p.move(0, sill * 0.5), id + ".sill", "wall", "skin", width, sill, skin, 0, true);
  w.pad(
    p.move(0, (h + head) * 0.5),
    id + ".head",
    "lintel",
    "skin",
    width,
    h - head,
    skin,
    0,
    true,
  );
  for (const i of [-1, 1])
    w.pad(
      p.move((i * (width + span)) / 4, (sill + head) / 2),
      id + ".post." + String(i + 1),
      "jamb",
      "trim",
      (width - span) / 2,
      head - sill,
      skin,
      0,
      true,
    );
  const q = p.move(0, (sill + head) / 2, skin / 2),
    a = head - sill;
  w.pad(q, id + ".glass", "pane", "pane", span, a, 0, 0, true);
  const outer = bevel(span + 0.18, a + 0.18, 0.29),
    inner = bevel(span - 0.12, a - 0.12, 0.23);
  w.ring(q, id + ".frame", "rim", "steel", outer, inner, skin * 0.5 + 0.009, skin * 0.5 + 0.035);
  w.ring(q, id + ".lining", "rim", "trim", inner, inner, skin * 0.5 + 0.035, 0);
}
/** @param w - Prepared stock. @param tracks - Pairs of deck guides. The
 * bearing plane extends all the way to every outer jamb, not just to the
 * decorative floor field. Inspection mode only masks the overhead skin. */
export function shell(w: Stock, tracks = 1) {
  const { width: lengthX, length: lengthZ, height: h } = w.c;
  w.pad(deck([0, -skin, 0]), "deck", "floor", "deck", lengthX, lengthZ, skin, 0, true);
  for (const s of [-1, 1]) {
    for (let j = 0; j < tracks; j++) {
      const x = s * (lengthX * 0.24 + 0.116 * j);
      w.pad(
        deck([x, 0.003, 0]),
        "deck.track." + String(s + 1) + "." + String(j),
        "stripe",
        j % 2 ? "steel" : "trim",
        j % 2 ? 0.022 : 0.076,
        lengthZ - 0.02,
      );
    }
  }
  if (w.lod < 2) {
    const count = Math.ceil(lengthZ / w.c.pitch);
    for (let i = 1; i < count; i++)
      w.pad(
        deck([0, 0.002, lengthZ * (i / count - 0.5)]),
        "deck.joint." + String(i),
        "seam",
        "seam",
        lengthX - 0.32,
        0.017,
      );
  }
  w.lid = true;
  w.pad(overhead([0, h + skin, 0]), "roof", "roof", "panel", lengthX, lengthZ, skin, 0, true);
  w.lid = false;
}
