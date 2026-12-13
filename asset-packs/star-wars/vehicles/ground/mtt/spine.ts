import type { Vec3 } from "@scenurgy/contracts";
import { curve, side, shift, top, Y, Z, type Frame } from "../../../shared/deck-vehicle/skin";
import { panel, type Kit } from "./sections";

/** @param m - Nominal hull. @param f - Flat top or chamfer tangent plane.
 * @param id - Stable address of one individual dark circular vent.
 * @param r - Radius constrained by both slot spacing and roof width.
 * These are closed surface reliefs, not actual openings into an interior. */
function vent(m: Kit, f: Frame, id: string, r: number) {
  m.partId(id, "porthole");
  const n = m.lod === 0 ? 12 : m.lod === 1 ? 8 : 6;
  if (m.lod < 2) m.ring("detail", f, [r * 1.17, r * 1.17, 0.006], [r, r, 0.041], n);
  m.disc("joint", f, r, 0.042, n);
}

/** @param m - Nominal vehicle. @param k - Hull side.
 * @param level - Side of the raised spine, measured above the deck.
 * The two recessed groups each contain a repeated run of small
 * rectangular wells. Their size follows cell count, and their IDs do
 * not depend on the material batching or on triangles at a given LOD. */
function slots(m: Kit, k: number, level: number) {
  const p = m.p,
    id = (k < 0 ? "port" : "starboard") + ".skirt";
  const y = level - p.recessHeight / 2 - 0.102;
  m.partId(id + ".recess", "grille");
  const f = side([k * 3.803, y, 0], k);
  for (const [row, z] of [-12.83, -7.1].entries()) {
    const name = id + ".vent." + String(row),
      center = shift(f, z, 0);
    m.partId(name, "grille");
    m.box([k * 3.776, y, z], [0.156, p.recessHeight + 0.134, 4.46], "inset");
    m.patch("detail", center, 4.32, p.recessHeight, 0.056);
    const pitch = 4.15 / p.grilleCount;
    for (let j = 0; j < p.grilleCount; j++) {
      const slot = shift(center, (j + 0.5 - p.grilleCount / 2) * pitch, 0, 0.07);
      m.partId(name + "." + String(j), "case");
      if (m.lod === 0) m.patch("trim", slot, pitch * 0.852, p.recessHeight * 0.89);
      m.patch("joint", slot, pitch * 0.67, p.recessHeight * 0.73, 0.014);
      if (m.lod === 0)
        m.patch(
          "inset",
          shift(slot, -pitch * 0.17, 0),
          pitch * 0.086,
          p.recessHeight * 0.53,
          0.022,
        );
    }
  }
  for (const j of [0, 1]) {
    m.partId(id + ".light." + String(j), "eye");
    panel(
      m,
      side([k * 3.824, y - p.recessHeight / 2 - 0.392, -13.99 + 2.12 * j], k),
      1.45,
      0.504,
      0.029,
      "light",
    );
  }
}

/** @param m - Vehicle. A taller, flatter roof behind the rounded fore
 * housing is distinct from the two skirts. The service banks now follow
 * precisely the same planes as the spine's broad top and bevels. */
export function spine(m: Kit) {
  const { p } = m,
    h = p.standHeight,
    low = h + p.skirtRise - 0.33;
  const shoulder = h + p.skirtRise + 0.912 + p.recessHeight;
  const roof = shoulder + p.spineRise;
  const w = 3.806,
    t = 2.33;
  // Each cross-section specifies Z, half-width, chamfer start height,
  // half-width of the top and top height. Outermost side walls tuck
  // through the deck stamping and run forward into the taller tower.
  const rings = [
    [-15.88, 3.3, shoulder - 0.42, 1.99, roof - 0.67],
    [-15.17, w, shoulder, t, roof],
    [-4.37, w, shoulder, t, roof],
    [-3.29, w, shoulder, t, roof],
    [-2.64, w, shoulder, t, roof],
    [-0.08, 3.716, shoulder, 2.09, roof + 0.023],
  ] as const;
  const point = (s: (typeof rings)[number], k: number, corner: number): Vec3 => [
    k * (corner === 2 ? s[3] : s[1]),
    corner === 2 ? s[4] : corner === 1 ? s[2] : low,
    s[0],
  ];
  m.partId("hull.spine", "shell");
  for (const [i, b] of rings.entries()) {
    const a = rings[i - 1];
    if (a) {
      const metal = i === 4 ? "trim" : i === 1 ? "detail" : "shell";
      for (const k of [-1, 1])
        for (const j of [0, 1]) {
          m.face(
            metal,
            [k, j, 0],
            point(a, k, j),
            point(a, k, j + 1),
            point(b, k, j + 1),
            point(b, k, j),
          );
        }
      m.face(metal, Y, point(a, -1, 2), point(a, 1, 2), point(b, 1, 2), point(b, -1, 2));
    }
    if (i === 0 || i === rings.length - 1) {
      for (const j of [0, 1])
        m.face(
          j === 0 ? "trim" : "detail",
          [0, 0, i === 0 ? -1 : 1],
          point(b, -1, j),
          point(b, 1, j),
          point(b, 1, j + 1),
          point(b, -1, j + 1),
        );
    }
  }
  m.box([0, (roof + low) / 2, -7.81], [2 * t, roof - low, 15.51], null, true);
  m.box([0, (shoulder + low) / 2, -7.81], [2 * w, shoulder - low, 15.51], null, true);
  const width = w - t,
    d = Math.hypot(width, p.spineRise);
  for (const k of [-1, 1]) {
    const id = k < 0 ? "port" : "starboard";
    const flat = top([k * 1.291, roof, -7.34]);
    const bevel: Frame = {
      o: [(k * (w + t)) / 2, (roof + shoulder) / 2, -7.34],
      u: Z,
      v: [(-k * width) / d, p.spineRise / d, 0],
      n: [(k * p.spineRise) / d, width / d, 0],
    };
    for (let j = 0; j < p.spineVents; j++) {
      const pitch = 5.145 / p.spineVents,
        offset = (j + 0.5 - p.spineVents / 2) * pitch;
      const r = Math.min(0.443, pitch * 0.376);
      const index = "hull.spine." + id + "." + String(j);
      vent(m, shift(flat, 0, offset - 0.14), index + ".upper", r);
      vent(m, shift(bevel, offset + 0.38, 0), index + ".lower", r);
    }
    // Two worn edges over the real shoulder bevel and dark service
    // bands echo the fluted cover farther up the transport. At far
    // distance only the broad pressed-metal recess survives.
    m.partId("hull.spine." + id + ".band", "rib");
    m.patch("inset", shift(bevel, 4.37, 0), 0.519, d, 0.019);
    if (m.lod !== 2) {
      m.patch("strut", shift(bevel, 4.056, 0), 0.066, d, 0.017);
      m.patch("detail", shift(bevel, -4.033, 0), 0.06, d, 0.015);
      m.patch("trim", shift(flat, 0, -4.033), 2.058, 0.062, 0.015);
    }
    slots(m, k, shoulder);
  }
}

/** @param m - Nominal vehicle. @param start - Start Z of crest band.
 * @param end - End Z of band. @param high - Unclipped top of the housing.
 * The near-black fluted strip follows the rounded superelliptic crest
 * instead of a flat grille floating in front of its curved cheeks. */
export function straps(m: Kit, start: number, end: number, high: number) {
  const p = m.p,
    H = p.standHeight;
  const w = p.crestWidth / 2 + 0.074,
    r = (high + 0.023 - 7.1) / 2;
  // Keep this small panel within the straight portion of the crest.
  const sections = m.lod === 0 ? 12 : m.lod === 1 ? 7 : 4;
  for (const k of [-1, 1]) {
    const id = k < 0 ? "port" : "starboard";
    m.partId("tower.crest." + id, "grille");
    const at = (a: number, z: number, proud = 0): Vec3 => [
      k * (w + proud) * curve(Math.cos(a), p.crestRound),
      H + 7.1 + r + r * curve(Math.sin(a), p.crestRound),
      z,
    ];
    const left = start + (end - start) * 0.041,
      right = end - (end - start) * 0.041;
    for (let j = 0; j < sections; j++) {
      const a = -0.51 + (1.12 * j) / sections,
        b = -0.51 + (1.12 * (j + 1)) / sections;
      m.face(
        j % 2 === 0 ? "dark" : "joint",
        [k, Math.sin(a), 0],
        at(a, left),
        at(b, left),
        at(b, right),
        at(a, right),
      );
    }
    m.partId(id + ".strap", "grille");
    const base = side([k * 3.866, H + 5.621, p.seamZ], k);
    m.patch("inset", base, p.seamWidth * 0.97, 3.868, 0.008);
    m.patch("joint", base, p.seamWidth * 0.86, 3.745, 0.021);
    for (let i = 0; i < sections; i++) {
      m.patch(
        "dark",
        shift(base, 0, 3.64 * ((i + 0.5) / sections - 0.5)),
        p.seamWidth * 0.81,
        1.74 / sections,
        0.04,
      );
    }
  }
}
