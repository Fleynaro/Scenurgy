import { skullSteps } from "./cervical";
import type { Draft, Mesh, V } from "../mesh";
import { border, type Opening } from "./apertures";
import { expressions } from "./expression";
import { type Face, type Level, type Side, bell, between, mix, ramp } from "./frame";

/** Indexed chart sample. The sign of a chart coordinate identifies the
 * anatomical side. Coordinates are measured in the face's 70 mm chart.
 */
type UV = readonly [u: number, y: number];

/**
 * @param lo - First coordinate.
 * @param hi - Exclusive end.
 * @param n - Positive subdivision count.
 * @returns Even knots, excluding hi so adjacent runs have one shared edge.
 */
function knots(lo: number, hi: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => mix(lo, hi, i / n));
}

/**
 * @param lod - Requested representation.
 * @returns One half of the frontal chart. Denser sampling around the nose
 * catches the narrow columella. All levels include identical aperture planes.
 */
export function widths(lod: Level): number[] {
  return [
    ...knots(0, 12, [7, 4, 2][lod] ?? 2),
    ...knots(12, 32, [8, 5, 3][lod] ?? 3),
    ...knots(32, 52, [8, 5, 3][lod] ?? 3),
    ...knots(52, 64, [4, 3, 2][lod] ?? 2),
    66.8,
    69,
    70,
  ];
}

/** @param lod - Requested representation. @returns Rings from the chin to
 * the crown. Preserve the mouth, eye and nose boundaries in every recipe.
 */
export function heights(lod: Level): number[] {
  const oral = ([4, 3, 1] as const)[lod],
    orbit = ([5, 3, 2] as const)[lod];
  return [
    ...(
      [
        [0, 2, 5, 9, 14, 19],
        [0, 3, 9, 16],
        [0, 6, 15],
      ] as const
    )[lod],
    // Split the aperture at the neutral lip seam. Connecting the
    // two corners to a much lower grid line used to bunch the lower
    // join into a shiny diagonal fold for broad mouths.
    ...knots(24, 45, oral),
    ...knots(45, 60, oral),
    ...knots(60, 78, ([10, 6, 4] as const)[lod]),
    ...knots(78, 90, ([4, 3, 1] as const)[lod]),
    ...knots(90, 110, orbit),
    ...knots(110, 130, orbit),
    ...knots(130, 163, ([7, 4, 2] as const)[lod]),
    ...(
      [
        [163, 172, 181, 190, 198, 205, 212, 218, 222, 226, 228, 230],
        [163, 175, 188, 201, 212, 221, 227, 230],
        [163, 186, 207, 222, 230],
      ] as const
    )[lod],
  ];
}

/**
 * @param f - Reference geometry and palette.
 * @param u - Signed chart position.
 * @param y - Vertical sculpt position.
 * @returns Regional tissue and coat pigments that retain the caller's base colour.
 * Recesses and folds are lit from the actual geometry in the renderer.
 */
export function complexion(f: Face, u: number, y: number): V {
  const x = Math.abs(u);
  // A broad malar vascular field and a smaller warm area around the
  // nasal tip. Slide both with the face, independent of lighting or dye.
  const blush =
    1.52 *
    f.p.complexion *
    (bell(x - 42, 22) * bell(y - 83, 17) + 0.74 * bell(x, 17) * bell(y - f.tip, 12));
  // Avoid tinting the whites or the lip insert. A mild warm ridge
  // around the mouth softens the transition from lip dye to skin.
  const warmth = bell(x, 25) * bell(y - f.mouth, 11);
  const hollow = f.retainedOptics
    ? (0.52 + 0.18 * f.p.maturity) * bell(x - f.eye, 22) * bell(y - 114, 16) +
      0.16 * bell(x - 10, 9) * bell(y - f.tip + 6, 5) +
      0.08 * bell(x, 17) * bell(y - f.mouth + 11, 4) +
      // The upper cheek turns under the lower orbital rim. This narrow
      // band gives the medial tear trough a softer boundary in frontal light.
      (0.09 + 0.16 * f.p.maturity) * bell(x - 24, 15) * bell(y - 100 + 0.3 * (x - 24), 3.2) +
      0.13 * bell(x - 17.3, 3.5) * bell(y - f.tip + 4, 6) +
      // Deepen the labial corners and the alar crease as the face matures.
      0.17 * bell(x - f.lips, 5) * bell(y - f.mouth, 4.2) +
      0.16 *
        f.p.maturity *
        bell(x - 19 * f.nose + (y - f.tip) * 0.44, 4.2) *
        bell(y - f.tip + 14, 17)
    : 0;
  const edge = ramp((70 - x) / 12);
  // A soft light ruff surrounds the whisker pads and chin. Attenuate
  // the red channel's lift relative to blue on warm pelts. The eye
  // mask and the crease between the paired pads stay dark. Larger
  // frequencies below are specified in radians per chart millimetre.
  const t = f.traits;
  const ruff = t
    ? (t.feline * 0.83 + 0.26 * t.fur) *
      (bell(x - 12, 17) * bell(y - f.mouth - 13, 14) + bell(x, 26) * bell(y - 26, 14)) *
      edge
    : 0;
  // Warm fur needs extra blue and green to pale toward cream. Neutral
  // and cool pelts only brighten, retaining the user's chosen hue.
  const warm = ruff * ramp(((f.p.skinColor >> 16) - (f.p.skinColor & 255)) / 128);
  const mask = t
    ? (t.feline *
        (0.66 * bell(x - 24, 6) * bell(y - 91, 15) +
          0.72 * bell(x, 3) * bell(y - f.mouth - 14, 13)) +
        t.reptile * 0.55 * bell(x - 33, 22) * bell(y - 110, 22)) *
      edge
    : 0;
  // A staggered lattice of broad scutes remains in the base tint once
  // the smaller raised plates disappear. Smoothly release the temple
  // seam and suppress pinching on the small chin and crown rings.
  const scutes = t?.scales
    ? t.scales *
      edge *
      ramp(y / 30) *
      ramp((222 - y) / 45) *
      (0.5 + 0.5 * Math.cos(0.36 * y + 1.6 * Math.sin(0.41 * x))) *
      (0.36 + 0.16 * Math.cos(0.45 * x - 0.17 * y))
    : 0;
  const shade = (1 - mask) * (1 - scutes);
  return [
    (1 + (0.07 * blush + 0.047 * warmth - hollow * 0.84) * edge + 0.56 * ruff) * shade,
    (1 - (0.18 * blush + 0.088 * warmth + hollow) * edge + 0.56 * ruff + 1.42 * warm) * shade,
    (1 - (0.12 * blush + 0.033 * warmth + 0.89 * hollow) * edge + 0.56 * ruff + 3 * warm) * shade,
  ];
}

/**
 * @param m - Output mesh.
 * @param f - Reference geometry.
 * @param u - Signed abscissa.
 * @param y - Vertical distance from chin.
 * @returns A shared skin index. Normal smoothing across construction
 * boundaries avoids a visible rectangle around the nasal patch.
 */
function skin(m: Mesh, f: Face, u: number, y: number): number {
  const at = f.skin(u, y);
  return m.weld(f.pos(at), "head", expressions(f, at, u), complexion(f, u, y));
}

/**
 * @param f - Neutral geometry.
 * @param lod - Detail index.
 * @param opening - Centred mouth or signed eye.
 * @param line - +1 upper half, -1 lower half.
 * @returns Ordered half-perimeter of the rectangular hole. Start and end
 * exactly at the seam, where both halves must share their radial boundary.
 */
function perimeter(f: Face, lod: Level, opening: Opening, line: Side): UV[] {
  const half = widths(lod);
  const xs =
    opening === 0
      ? [
          ...half
            .slice(1)
            .reverse()
            .map((u) => -u),
          ...half,
        ].filter((u) => Math.abs(u) <= 32)
      : half.filter((u) => u >= 12 && u <= 52).map((u) => opening * u);
  const mid = opening === 0 ? 45 : 110,
    radius = opening === 0 ? (line === 1 ? 15 : 21) : 20;
  const ys = heights(lod).filter((y) => (y - mid) * line >= 0 && (y - mid) * line < radius);
  if (line < 0) ys.reverse();
  const start = xs[0],
    end = xs.at(-1);
  if (start === undefined || end === undefined || f.k <= 0)
    throw new Error("Missing aperture boundary");
  return [
    ...ys.map((y): UV => [start, y]),
    ...xs.map((u): UV => [u, mid + line * radius]),
    ...ys.reverse().map((y): UV => [end, y]),
  ];
}

/** @param f - Neutral geometry. @param lod - Requested level.
 * @param opening - Mouth or signed eye. @returns Matching number of
 * horizontal segments in a lip or lid arc and its adjacent skin.
 */
export function segments(f: Face, lod: Level, opening: Opening): number {
  return perimeter(f, lod, opening, 1).length - 1;
}

/**
 * @param m - Current batch.
 * @param f - Landmark frame.
 * @param lod - Requested detail.
 * @param opening - Mouth or eye.
 * @param line - Top or bottom ring.
 * Map two concentric contours pointwise. The outer contour follows existing
 * rectangular shell edges. Cosine sampling clusters inner vertices near the
 * corners, preventing a large twist as the two arcs come together.
 */
function join(m: Mesh, f: Face, lod: Level, opening: Opening, line: Side): void {
  const outer = perimeter(f, lod, opening, line);
  const n = outer.length - 1;
  const rows = ([4, 2, 1] as const)[lod];
  m.grid(
    n,
    rows,
    (s, v) => {
      const uv = outer[Math.round(s * n)];
      if (!uv) throw new Error("Invalid aperture sample");
      if (v === 1) return skin(m, f, ...uv);
      const t = -Math.cos(Math.PI * s);
      const a = border(f, opening, line, t, 1);
      const u = mix(a.u, uv[0], v),
        y = mix(a.at[1], uv[1], v);
      // Instead of interpolating chord depth across the lips or the eye,
      // evaluate the skin at the true sample. Only taper the border relief.
      const [x, , z] = f.skin(u, y);
      const at: V = [x, y, z + (a.at[2] - f.skin(a.u, a.at[1])[2]) * (1 - ramp(v))];
      const muscle =
        opening === 0
          ? { lip: line, seal: 0.66 * (1 - ramp(v)) }
          : { lid: line, orbit: t, lidWeight: 0.12 * (1 - ramp(v)) };
      const tint = opening === 0 ? complexion(f, u, y) : between(a.tint, complexion(f, u, y), v);
      return m.weld(f.pos(at), "head", expressions(f, at, u, muscle), tint);
    },
    false,
    line * (opening || 1) < 0,
  );
}

/**
 * @param m - Target batch.
 * @param f - Neutral geometry.
 * @param lod - Requested level.
 * @param nose - True for the separately addressable nasal bridge and tip.
 * Emit each occupied frontal cell once. The rectangular exclusions below
 * belong to the polar patches, never to a hidden solid skin backing.
 */
function front(m: Mesh, f: Face, lod: Level, nose: boolean): void {
  const ys = heights(lod),
    half = widths(lod);
  const xs = [
    ...half
      .slice(1)
      .reverse()
      .map((u) => -u),
    ...half,
  ];
  for (const [j, y] of ys.entries()) {
    const nextY = ys[j + 1];
    if (nextY === undefined) break;
    for (const [i, u] of xs.entries()) {
      const nextU = xs[i + 1];
      if (nextU === undefined) break;
      const centre = Math.abs((u + nextU) / 2);
      if (y >= 24 && y < 60 && centre < 32) continue;
      if (y >= 90 && y < 130 && centre > 12 && centre < 52) continue;
      if ((y >= 60 && y < 130 && centre < (y < 90 ? 32 : 12)) !== nose) continue;
      m.quad(
        skin(m, f, u, y),
        skin(m, f, nextU, y),
        skin(m, f, nextU, nextY),
        skin(m, f, u, nextY),
      );
    }
  }
}

/**
 * @param d - Shared construction draft.
 * @param f - Resolved frame.
 * Build the cranial vault, mandible, cheeks and bridge. Close the small
 * end rings with triangle fans to avoid singular spherical poles.
 */
export function skull(d: Draft, f: Face): void {
  d.part("head", "head", "neck", f.pos([0, 105, 0]), "skin", 2, (m, lod) => {
    front(m, f, lod, false);
    // The Studio neck closes the posterior mandible through the ear
    // plane. Retain the anterior chin pad and vault, not a second closed
    // skull receding through that same skin.
    const ys = heights(lod).filter((y) => !f.studio || y >= 78);
    const steps = (y: number) => (f.studio ? skullSteps(lod, y) : ([23, 16, 9] as const)[lod]);
    m.grid(steps(230), ys.length - 1, (s, v) => {
      const y = ys[Math.round(v * (ys.length - 1))];
      if (y === undefined) throw new Error("Invalid cranial latitude");
      const at = f.shell((0.5 + s) * Math.PI, y);
      return m.weld(f.pos(at), "head", expressions(f, at, 70));
    });
    for (const y of [0, 230]) {
      const n = steps(y);
      // The small chin fan follows the same jaw morph as its perimeter.
      const at: V = [0, y, f.ring(y)[4]];
      const centre = m.vertex(f.pos(at), "head", f.studio && y === 0 ? expressions(f, at, 0) : {});
      const half = widths(lod);
      const boundary = [
        ...half
          .slice(1)
          .reverse()
          .map((u) => skin(m, f, -u, y)),
        ...half.map((u) => skin(m, f, u, y)),
        ...knots(0, 1, n)
          .slice(1)
          .map((s) => m.weld(f.pos(f.shell((0.5 + s) * Math.PI, y)))),
      ];
      for (const [i, a] of boundary.entries()) {
        const b = boundary[(i + 1) % boundary.length];
        if (b === undefined) throw new Error("Open cranial cap");
        if (y === 0) m.tri(centre, b, a);
        else m.tri(centre, a, b);
      }
    }
    for (const opening of [-1, 0, 1] as const)
      for (const line of [-1, 1] as const) join(m, f, lod, opening, line);
  });
  d.part("nose", "nose", "head", f.pos(f.skin(0, f.tip)), "skin", 2, (m, lod) => {
    front(m, f, lod, true);
  });
}
