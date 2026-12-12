import type { Draft, Mesh, V } from "../mesh";
import { type Face, type Level, bell } from "./frame";

/** Azimuth in the same direction as Face.shell, measured from +Z towards +X. */
const turn = 2 * Math.PI;

/**
 * @param a - Azimuth in radians.
 * @returns Height of the hat opening, in sculpt millimetres above the chin.
 * A 14 mm pitch from back to front leaves the eyebrows clear while keeping
 * the rear band down on the occiput. Hair uses the very same section to
 * locate its last row under the band, regardless of the hat's outer shape.
 */
export function seat(a: number): number {
  return 156 + 7 * Math.cos(a);
}

/**
 * @param f - Adult head. The eventual depth scale is applied by Face.pos.
 * @param a - Circumferential coordinate in radians.
 * @param rise - Vertical offset from the opening, in sculpt millimetres.
 * @param r - Radius relative to the fitted crown at its widest section.
 * @param allowance - Additional radial thickness in mm for seams or brim.
 * @returns A ring point in sculpt coordinates. A flattened front follows
 * the skull rather than cutting a circular chord across the temples. The
 * extra 11 mm on both axes covers a compressed layer of hair and cloth.
 */
function ring(f: Face, a: number, rise: number, r = 1, allowance = 0): V {
  const s = Math.sin(a),
    c = Math.cos(a);
  // 163 mm is the high end of the opening. At this station a neutral
  // skull has a 73 mm radius, centre Z = -10 and half-depth around 94 mm.
  const w = f.ring(163)[1] + 11;
  const depth = 106 + Math.max(0, c) * 29 * s * s;
  return [s * (w * r + allowance), 156 + rise + 7 * c * r, -10 + c * (depth * r + allowance)];
}

/**
 * @param m - Textile stream for a single hat component.
 * @param f - Shared portrait frame, owns the only conversion to metres.
 * @param at - Point on the cut pattern in sculpt mm.
 * @param value - Achromatic linear dye multiplier.
 * @returns A welded vertex index. Welding makes the angular seam smooth
 * and merges all coincident samples at the top into a single pole.
 */
function cloth(m: Mesh, f: Face, at: V, value: number): number {
  return m.weld(f.pos(at), "head", {}, [value, value, value]);
}

/**
 * @param m - Main cloth writer.
 * @param f - Hat parameters and cranium dimensions.
 * @param lod - Requested resolution. The coarser rings retain the profile
 * but discard individual knit ribs and panel furrows before aliasing.
 * Build a cap of revolution with independently shaped axial sections.
 */
function crown(m: Mesh, f: Face, lod: Level): void {
  const style = f.p.headwear;
  const knit = style === "beanie",
    felt = style === "fedora",
    stiff = felt || style === "bucket";
  // Multiples of six place vertices at each cap panel join. The extra
  // meridians sample both light and dark sides of the near knit ribs.
  const columns = (knit ? ([64, 32, 16] as const) : ([36, 24, 12] as const))[lod];
  const rows = ([10, 7, 4] as const)[lod];
  m.grid(
    columns,
    rows,
    (s, v) => {
      const a = s * turn;
      // A rigid felt or canvas hat has a wall and a separate top. Reserve
      // the final quarter for that top, with a shoulder even at four rows.
      const wall = Math.min(1, v / 0.75);
      const inset = Math.max(0, 4 * v - 3);
      const phi = v * Math.PI * 0.5;
      // Circular arc for the cap. A higher exponent on sin(phi) leaves
      // vertical ease at the temples on the way to the crown. A woollen
      // beanie has an extra 22 mm of gathered material above the vault.
      const r = stiff
        ? (1 - 0.14 * wall) * (1 - inset)
        : v === 1
          ? 0
          : Math.sqrt(Math.max(0, 1 - Math.sin(phi) ** 3));
      const rise = stiff
        ? (felt ? 106 : 90) * wall - (felt ? 17 : -3) * inset
        : (knit ? 114 : 92) * Math.sin(phi);
      // Compress two symmetric thumb dents near the front of a felt crown.
      // Use shortest angular distance so neither dent tears across 2π.
      const pinch = felt
        ? 20 * bell(Math.acos(Math.cos(a)) - 0.62, 0.32) * bell(v - 0.67, 0.25)
        : 0;
      const seam = style === "cap" && lod < 2 ? Math.max(0, Math.cos(6 * a)) ** 4 : 0;
      const folds = knit
        ? 3.1 * Math.sin(5 * a + 3 * v) * v + (lod === 0 ? 0.85 * Math.cos(21 * a) : 0)
        : 0;
      const [x, y, z] = ring(f, a, rise, r, r * (folds - pinch - seam));
      // Shift the soft crown back 14 mm at its tip. All offset terms at
      // the pole are independent of azimuth, including the linear tint.
      const tone = 1 - r * (0.29 * seam + 0.11 * (1 - v) + 0.048 * folds);
      return cloth(m, f, [x, y, z - (knit ? 14 * v * v : 0)], tone);
    },
    true,
  );
}

/**
 * @param m - Separately dyed band stream.
 * @param f - Same head as the crown.
 * @param lod - Resolution of the ribbing and welt.
 * Wrap the opening with a turned-under welt. Its first row intersects
 * the underlying head so a bald figure also has a closed lower edge.
 */
function band(m: Mesh, f: Face, lod: Level): void {
  const knit = f.p.headwear === "beanie";
  // Narrow bias binding on athletic caps and field hats, a wider ribbon
  // on felt, or a 32 mm cuff folded up from the hem of the woollen hat.
  const height = knit ? 32 : f.p.headwear === "fedora" ? 20 : 8;
  const columns = (knit ? ([72, 36, 16] as const) : ([36, 24, 12] as const))[lod];
  m.grid(
    columns,
    3,
    (s, v) => {
      const a = turn * s;
      // A rectangular profile with hidden inner edges. Negative allowances
      // reach under the crown and, below, into the skull. The outside
      // grows 5 mm on the cuff, 2 mm on thinner woven ribbons.
      const bottom = v === 0,
        top = v === 1;
      const rib = knit && lod < 2 ? Math.cos((columns / 3) * a) : 0;
      const relief = (knit ? 5 : 2) + 0.65 * rib;
      const size = bottom ? -22 : top ? -7 : relief;
      const rise = v < 0.5 ? -2 : height;
      const tone = bottom ? 0.52 : top ? 0.74 : 0.94 + 0.24 * rib;
      return cloth(m, f, ring(f, a, rise, 1, size), tone);
    },
    true,
  );
}

/**
 * @param f - Brim width selector and opening.
 * @param s - Angular fraction across the bill or around the hat.
 * @param v - Radial location, zero at the opening and one at the edge.
 * @param underside - Use the lower cloth face, 3 mm below the outer face.
 * @returns Brim location in sculpt mm. Both layers share the same bend.
 */
function brimPoint(f: Face, s: number, v: number, underside: boolean): V {
  const p = f.p,
    bill = p.headwear === "cap",
    down = p.headwear === "bucket";
  const t = 2 * s - 1;
  // Restrict a ball cap bill to about 125 degrees. Decreasing both radius
  // and angle at the outer corners rounds the sides instead of flaring.
  const a = bill ? t * (1.09 - 0.31 * v) : s * turn;
  const span = bill ? (49 + 39 * p.brimWidth) * (1 - 0.49 * t ** 4) : 30 + 39 * p.brimWidth;
  // A field hat slopes down all around. A fedora snaps down in front,
  // turns up behind, and rolls along the sides. The visor cups the face.
  const bend = bill
    ? -v * (8 + 15 * t * t)
    : down
      ? -0.56 * span * v
      : v * v * (11 * Math.sin(a) ** 2 - 13 * Math.cos(a));
  return ring(f, a, 2 + bend - (underside ? 3 : 0), 1, v * span);
}

/**
 * @param m - Main cloth writer.
 * @param f - Fitted opening.
 * @param lod - Angular and radial tessellation.
 * Close both the underside and the free rim. Duplicate edge normals
 * deliberately so the thin bill retains a crisp silhouette when lit.
 */
function brim(m: Mesh, f: Face, lod: Level): void {
  const wrap = f.p.headwear !== "cap";
  const n = (wrap ? ([36, 24, 12] as const) : ([20, 12, 8] as const))[lod];
  const rows = ([3, 2, 1] as const)[lod];
  /** @param s - Position around edge. @param v - Radius. @param lower - Face selector.
   * @param tint - Darker inner fabric. @returns An independently lit vertex index. */
  function at(s: number, v: number, lower: boolean, tint: number): number {
    return m.vertex(f.pos(brimPoint(f, s, v, lower)), "head", {}, [tint, tint, tint]);
  }
  // du points towards +X at the front, dv towards +Z. Their cross
  // product points down, so reverse the upper sheet and outer wall.
  m.grid(n, rows, (s, v) => at(s, v, false, 0.8 + 0.2 * v), wrap, true);
  m.grid(n, rows, (s, v) => at(s, v, true, 0.58), wrap);
  m.grid(n, 1, (s, v) => at(s, 1, v === 1, 0.76), wrap, true);
  if (!wrap) {
    // The two cut ends of a visor are the only non-periodic edges.
    for (const side of [0, 1])
      m.grid(rows, 1, (s, v) => at(side, s, v === 1, 0.76), false, side === 0);
  }
}

/**
 * @param d - Shared draft. All cloth follows the existing head bone.
 * @param f - Head and independent hat controls.
 * Omission removes the entire hierarchy, including the dye batches.
 * A beanie has a turned cuff but no projecting brim. The fabric button
 * on a ball cap is too small to claim a visible hit at the far level.
 */
export function headwear(d: Draft, f: Face): void {
  const hat = f.p.headwear;
  if (hat === "none") return;
  d.group("hat", "headwear", "head", f.pos([0, 156, -10]));
  d.part("hat.crown", "hatCrown", "hat", f.pos([0, 220, -10]), "headwear", 2, (m, lod) => {
    crown(m, f, lod);
  });
  d.part("hat.band", "hatBand", "hat", f.pos(ring(f, 0, 3)), "hatBand", 2, (m, lod) => {
    band(m, f, lod);
  });
  if (hat !== "beanie") {
    const front = brimPoint(f, hat === "cap" ? 0.5 : 0, 0.66, false);
    d.part("hat.brim", "hatBrim", "hat", f.pos(front), "headwear", 2, (m, lod) => {
      brim(m, f, lod);
    });
  }
  if (hat === "cap") {
    // A covered 14 mm button seats against the crown's 156 + 92 mm pole.
    const at = f.pos([0, 249, -10]);
    d.part("hat.button", "button", "hat.crown", at, "hatBand", 1, (m, lod) => {
      m.ellipsoid(at, f.delta([7, 4, 7]), lod ? 6 : 10, lod ? 3 : 5);
    });
  }
}
