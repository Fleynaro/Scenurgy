import type { Vec3 } from "@scenurgy/contracts";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import { side, shift } from "../../../shared/deck-vehicle/skin";
import { stand } from "../../../shared/deck-vehicle/stand";
import type { Kit } from "./sections";

/** The last station is a *single* skew plane across the whole beam,
 * not three rounded caps. +u is ship X, +v is height above the skirt
 * bottom; d is a true axial inset, positive towards the nose. Keeping
 * the longest point on the lower stainless frame fixes the measured
 * length even if the rake or the recess changes.
 * @param m - Nominal, unscaled hull. @returns Common rear drawing frame. */
function drawing(m: Kit) {
  const p = m.p,
    H = p.standHeight + 0.19,
    h = p.skirtRise - 0.19;
  const depth = (y: number, d = 0) => -17.97 + y * p.sternRake + d;
  const at = (x: number, y: number, d = 0): Vec3 => [x, H + y, depth(y, d)];
  const out: Vec3 = [0, p.sternRake, -1];
  const plate = (tone: Paint, a: number, b: number, y0: number, y1: number, d: number) => {
    m.face(tone, out, at(a, y0, d), at(b, y0, d), at(b, y1, d), at(a, y1, d));
  };
  // Reuse the writer's closed box topology (first pass only), shearing
  // the two aft edge pairs onto the physical plate. All other corners
  // stay in the hull interior. This gives the actual bezel and recess
  // depths to a contact ray without a collision box per decorative rib.
  const back = (a: number, b: number, y0: number, y1: number, d: number) => {
    const begin = m.contact.length;
    const z = depth(y0, d),
      forward = -14.88;
    m.box(
      [(a + b) / 2, H + (y0 + y1) / 2, (z + forward) / 2],
      [b - a, y1 - y0, forward - z],
      null,
      true,
    );
    for (let i = begin; i < m.contact.length; i += 3) {
      const v = m.contact[i + 1],
        w = m.contact[i + 2];
      if (v === undefined || w === undefined) throw Error("Missing rear contact");
      if (w < (z + forward) / 2) m.contact[i + 2] = depth(v - H, d);
    }
  };
  return { at, plate, back, h, H };
}

/** @param m - Vehicle. @param edge - Shared raked rear convention.
 * The actual recessed opening has a thick sill, a projecting rim,
 * dark returns, a back plate and separated upright fins. The back is
 * always solid: this exterior detail is not a passage or a prop port. */
function grate(m: Kit, edge: ReturnType<typeof drawing>) {
  const { at, plate, back, h } = edge,
    p = m.p;
  const clear = p.grateWidth / 2,
    outer = clear + 0.253;
  const top = h - 0.264,
    base = 0.21,
    cap = top - 0.244,
    d = p.grateInset;
  m.partId("hull.stern", "rear");
  for (const [a, b] of [
    [0, base],
    [cap, top],
  ] as const) {
    plate("gloss", -outer, outer, a, b, 0);
    back(-outer, outer, a, b, 0);
  }
  for (const k of [-1, 1]) {
    const x = k * outer,
      w = k * clear;
    plate("gloss", w, x, base, cap, 0);
    back(Math.min(x, w), Math.max(x, w), base, cap, 0);
    m.face("gloss", [k, 0, 0], at(x, 0), at(x, top), at(x, top, 0.191), at(x, 0, 0.191));
    m.face(
      "dark",
      [-k, 0, 0],
      at(w, base),
      at(w, cap),
      at(w, cap, d + 0.07),
      at(w, base, d + 0.07),
    );
  }
  m.face(
    "gloss",
    [0, 1, 0],
    at(-outer, top),
    at(outer, top),
    at(outer, top, 0.191),
    at(-outer, top, 0.191),
  );
  m.face(
    "dark",
    [0, 1, 0],
    at(-clear, base),
    at(clear, base),
    at(clear, base, d + 0.07),
    at(-clear, base, d + 0.07),
  );
  m.face(
    "dark",
    [0, -1, 0],
    at(-clear, cap),
    at(clear, cap),
    at(clear, cap, d + 0.07),
    at(-clear, cap, d + 0.07),
  );
  m.face("dark", [0, -1, 0], at(-outer, 0), at(outer, 0), at(outer, 0, 0.19), at(-outer, 0, 0.19));
  // Close the area between the frame and the overlying cargo spine.
  plate("shell", -outer, outer, top, h, 0.19);
  back(-outer, outer, top, h, 0.19);
  m.partId("hull.stern.grate", "grille");
  plate("joint", -clear, clear, base, cap, d + 0.07);
  back(-clear, clear, base, cap, d);
  const count = m.lod === 0 ? p.grateBars : Math.min(p.grateBars, m.lod === 1 ? 14 : 8);
  const pitch = (2 * clear) / count;
  for (let j = 0; j < count; j++) {
    const x = -clear + (j + 0.5) * pitch,
      t = pitch * 0.19;
    plate("dark", x - t, x + t, base, cap, d);
    // Real relief at close range, thin directional lines at distance.
    if (m.lod === 0)
      for (const k of [-1, 1]) {
        const u = x + k * t;
        m.face(
          "joint",
          [k, 0, 0],
          at(u, base, d),
          at(u, cap, d),
          at(u, cap, d + 0.07),
          at(u, base, d + 0.07),
        );
      }
  }
  return outer;
}

/** @param m - Current vehicle. @param edge - Common inclined end frame.
 * @param k - Mirrored hull side. @param id - Stable owner prefix.
 * @param x - Outer frame edge. Each pair of dark inspection inserts
 * scales into the remaining width, not into the vent between them. */
function endPlate(m: Kit, edge: ReturnType<typeof drawing>, k: number, id: string, x: number) {
  const { at, plate, back, h } = edge;
  const u = k * x,
    v = 7.15 * k,
    rise = h - 0.72;
  m.partId(id + ".stern", "panel");
  plate("shell", u, v, 0, rise, 0.19);
  back(Math.min(u, v), Math.max(u, v), 0, rise, 0.19);
  m.face(
    "detail",
    [0, m.p.sternRake, -1],
    at(u, rise, 0.19),
    at(v, rise, 0.19),
    at(k * 6.29, h, 0.19),
    at(u, h, 0.19),
  );
  plate("inset", u, v, 0.284 * h, 0.307 * h, 0.179);
  if (m.lod !== 2) plate("detail", u, v, 0.018, 0.163, 0.179);
  for (const i of [0, 1]) {
    const cell = (7.15 - x) * 0.415;
    const a = k * (x + 0.198 + cell * i),
      b = a + k * cell * 0.86;
    m.partId(id + ".stern." + String(i), "case");
    plate("strut", a, b, 0.358 * h, 0.668 * h, 0.168);
    plate("inset", a + k * 0.058, b - k * 0.058, 0.371 * h, 0.659 * h, 0.157);
    plate("dark", a + k * 0.086, b - k * 0.086, 0.389 * h, 0.641 * h, 0.146);
  }
}

/** @param m - Vehicle. @param edge - Terminal datum. @param k - Side.
 * @param id - Left/right skirt. The cross-section is an intentionally
 * planar pressing, not a rounded pod. End points match the shared rake;
 * each of the following cross-sections turns inward on the way forward.
 * The abrupt step at the bottom exposes the recessed underbody. */
function wrap(m: Kit, edge: ReturnType<typeof drawing>, k: number, id: string) {
  const { H, h, at } = edge,
    p = m.p;
  const inner = 2.51;
  const ring = (
    z: number,
    w: number,
    bottom: number,
    rise: number,
    bevel: number,
  ): readonly Vec3[] => [
    [k * w, H + bottom, z],
    [k * w, H + rise - bevel, z],
    [k * (w - bevel * 1.194444), H + rise, z],
    [k * inner, H + rise, z],
    [k * inner, H + bottom, z],
  ];
  // Index zero is the outer bottom. Traverse the tall side, chamfer,
  // upper return, inner wall and belly, then connect the same two edges.
  const ribs: readonly (readonly Vec3[])[] = [
    [
      at(k * 7.15, 0, 0.19),
      at(k * 7.15, h - 0.72, 0.19),
      at(k * 6.29, h, 0.19),
      at(k * inner, h, 0.19),
      at(k * inner, 0, 0.19),
    ],
    ring(-15.06, 7.15, 0, h, 0.72),
    ring(-11.97, 7.15, 0, h, 0.72),
    ring(-10.65, 7.15, 0.57, h, 0.72),
    ring(-8.14, 7.15, 0.64, h, 0.72),
    ring(-7.45, 6.79, 0.69, h - 0.07, 0.68),
    ring(-5.49, 4.66 + p.skirtSplay * 1.48, 0.8, h - 0.52, 0.53),
    ring(p.skirtEnd, 3.99 + 0.926 * p.skirtSplay, 0.92, 1.77, 0.28),
  ];
  const normal: Vec3[] = [
    [k, 0, 0],
    [k, 1, 0],
    [0, 1, 0],
    [-k, 0, 0],
    [0, -1, 0],
  ];
  m.partId(id, "skirt");
  for (let i = 1; i < ribs.length; i++) {
    const a = ribs[i - 1],
      b = ribs[i];
    if (!a || !b) throw Error("Missing skirt section");
    for (let j = 0; j < 5; j++) {
      const u = (j + 1) % 5,
        n = normal[j],
        A = a[j],
        B = a[u],
        C = b[u],
        D = b[j];
      if (!n || !A || !B || !C || !D) throw Error("Missing skirt corner");
      // Colour follows pressed panels, not screen coordinates. Deliberately
      // leave the rear corner a little darker than the bevel next to it.
      const finish =
        j >= 3
          ? "inset"
          : i === 5
            ? "trim"
            : j === 1
              ? i === 2 || i === 3
                ? "shell"
                : "detail"
              : j === 0
                ? i === 4 || i === 6
                  ? "detail"
                  : "shell"
                : i === 2
                  ? "detail"
                  : "shell";
      m.face(finish, n, A, B, C, D);
    }
  }
  const end = ribs.at(-1);
  if (!end) throw Error("Missing skirt tip");
  for (let j = 1; j < 4; j++) {
    const a = end[0],
      b = end[j],
      c = end[j + 1];
    if (!a || !b || !c) throw Error("Missing skirt end");
    m.face("detail", [0, 0, 1], a, b, c);
  }
  m.box([k * 5.17, H + h / 2, -13.48], [3.94, h, 3.12], null, true);
  m.box([k * 5.17, H + 0.38 + h / 2, -9.81], [3.94, h - 0.76, 4.71], null, true);
  m.box([k * 4.11, H + 1.61, (p.skirtEnd - 8.4) / 2], [2.09, 1.34, p.skirtEnd + 8.4], null, true);
  stand(m, id + ".foot", k * 5.42, -12.1, 1.24, 3.66, 0.236);
  // Stamped edges run around the actual two planar landings. Unlike
  // a box pasted onto the skirt, they do not conceal its upper bevel.
  m.partId(id + ".replaceable", "panel");
  const wall = side([7.15 * k, H, 0], k);
  m.patch("trim", shift(wall, -11.98, h - 0.766), 7.64, 0.063, 0.05);
  for (const [z, base] of [
    [-12, 0],
    [-8.36, 0.67],
  ] as const) {
    const len = h - base - 0.766;
    m.patch("inset", shift(wall, z, base + len / 2), 0.058, len, 0.025);
    if (m.lod !== 2) m.patch("strut", shift(wall, z - 0.064, base + len / 2), 0.02, len, 0.023);
  }
  if (m.lod !== 2) {
    // The shallow bevel at the waist is 72 cm high and 86 cm inboard.
    // Mirror its real slope for a thin rolled lip and a few short worn
    // edges. Repeated stock, not a decal or an extra material draw.
    // The stamping is geometric; wear intensity only changes its PBR
    // finish, never the shape or the contact digest.
    const slope = Math.hypot(0.72, 0.86);
    const edgeFrame = {
      o: [k * (7.15 - 0.032 * 0.86), H + h - 0.72 + 0.032 * 0.72, -11.98],
      u: [0, 0, 1],
      v: [(-k * 0.86) / slope, 0.72 / slope, 0],
      n: [(k * 0.72) / slope, 0.86 / slope, 0],
    } as const;
    m.patch("inset", edgeFrame, 7.63, 0.035, 0.006);
    if (m.lod === 0) {
      // Offset the two sides by half a pitch. The seed is the side
      // and panel index so repeated builds never change their wear.
      for (let i = 0; i < 13; i++) {
        const z = (i - 6) * 0.56 + k * 0.11;
        const width = (0.15 + (0.27 * ((i * 37 + 7) % 17)) / 16) * 0.76;
        m.patch(i % 4 === 0 ? "strut" : "faded", shift(edgeFrame, z, 0.035), width, 0.039, 0.012);
      }
    }
  }
}

/** @param m - Vehicle with its main shell in place. Preserve the same
 * frame, footprint and load-unrated deck shoes at all three LODs. */
export function stern(m: Kit) {
  const edge = drawing(m),
    rim = grate(m, edge);
  m.partId("hull.stern", "rear");
  // A single roof and belly tuck under the raised vent housing. Sharing
  // these lines closes the interval between both mirrored side returns.
  for (const y of [0, edge.h]) {
    const a = edge.at(-2.51, y, 0.19),
      b = edge.at(2.51, y, 0.19);
    m.face(
      y ? "shell" : "inset",
      [0, y ? 1 : -1, 0],
      a,
      b,
      [b[0], b[1], -15.06],
      [a[0], a[1], -15.06],
    );
  }
  for (const k of [-1, 1]) {
    const id = (k < 0 ? "port" : "starboard") + ".skirt";
    wrap(m, edge, k, id);
    endPlate(m, edge, k, id, rim);
  }
}
