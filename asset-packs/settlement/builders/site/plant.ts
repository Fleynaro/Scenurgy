import type { Cell } from "../../site/model";
import { beam, turned } from "./solids";
import { mix, noise, SiteMesh, Stock, type SiteGeometry, type SitePoint } from "./stream";

/** A canopy belongs to the surface, not a parcel object. Its signed station
 * and botanical component names survive paging, yaw changes and LOD switches. */
export interface SitePlant {
  /** Growth habit. The two conifers use pendant or ascending boughs;
   * the two deciduous trees use different bark, crown spread and lobes. */
  readonly form: "spruce" | "fir" | "oak" | "birch" | "shrub" | "tuft";
  /** Station address in cells, never the position within a loaded window. */
  readonly at: Cell;
  /** Independent immutable word; no iteration- or camera-dependent draws. */
  readonly seed: number;
  /** Root collar to apical shoot, metres. */
  readonly height: number;
  /** Maximum plan radius of the woody crown or grass tuft in metres. */
  readonly radius: number;
}

/** 0 for a close asset inspection, 1 for an interactive survey, 2 for the
 * distant silhouette. The survey retains its own separate near contact mesh. */
export type PlantTier = 0 | 1 | 2;

// Successive buds do not grow directly above one another. The golden angle
// distributes any retained prefix without an obvious front-facing side.
const budAngle = Math.PI * (3 - Math.sqrt(5));
const kinds = ["spruce", "fir", "oak", "birch", "shrub", "tuft"] as const;

/** @param p - Growth habit and original station. @returns Component namespace,
 * compact enough to keep all tagged ranges inside the signed transfer budget. */
function label(p: SitePlant): string {
  return ["plant", ...p.at, p.form].join(":") + ":";
}

/** A branch mass is not a collision box. Keep its own warped external
 * surface, radial shading normals, shaded undersides and lighter flush tips.
 * @param s - Rotated branch frame. @param id - Stable construction identity.
 * @param tint - Average foliage colour. @param x - Local axial displacement.
 * @param y - Crown/canopy base datum. @param width - Horizontal semi-axis.
 * @param rise - Height of the highest visible shoot over the datum.
 * @param sides - Angular samples on every ring. @param key - Distortion word.
 * @param needle - True for a collar of sweeping evergreen boughs. */
function lens(
  s: Stock,
  id: string,
  tint: number,
  x: number,
  y: number,
  width: number,
  rise: number,
  sides: number,
  key: number,
  needle = false,
): void {
  // The retained outer silhouette, unlike interior shading, is observable from
  // below. Two chords approach a tapered apex, with alternating hanging tips.
  // All angular perturbations remain far smaller than one sample interval.
  type Vertex = { point: SitePoint; normal: SitePoint; tint: number };
  const sector = (2 * Math.PI) / sides;
  const node = (j: number, upper: boolean): Vertex => {
    const a = -sector * (j + (upper ? 0.33 : 0));
    const variation = noise(key, j, upper ? 29 : 22);
    const tip = needle && !upper && j % 2 === 0;
    const scale = needle ? (upper ? 0.58 : tip ? 1 : 0.76) : upper ? 0.87 : 1;
    const radius = width * scale * (0.82 + variation * 0.18);
    const mid = needle ? (upper ? 0.48 : tip ? -0.12 : 0.07) : upper ? 0.51 : -0.29;
    const z = mid + (noise(key, j, upper ? 35 : 36) - 0.5) * (needle ? 0.21 : 0.38);
    // The outward normal leans up at the tapered top and down near the
    // underside. Rotate vectors without the frame's world translation.
    const angle = a - s.yaw;
    const up = (needle ? (upper ? 0.64 : 0.12) : upper ? 0.56 : -0.33) + (variation - 0.5) * 0.35;
    const scaleN = 1 / Math.hypot(1, up);
    const tone = upper
      ? mix(tint, 0xb6ae64, 0.21 * variation)
      : mix(tint, 0x183124, 0.35 * variation);
    return {
      point: s.point([x + radius * Math.cos(a), y + rise * z, radius * Math.sin(a)]),
      normal: [Math.cos(angle) * scaleN, up * scaleN, Math.sin(angle) * scaleN],
      tint: tone,
    };
  };
  const apex: Vertex = {
    point: s.point([x + 0.067 * width, y + rise, 0]),
    normal: [0, 1, 0],
    tint: mix(tint, 0xc3bc74, 0.22),
  };
  const foot: Vertex = {
    point: s.point([x, y - rise * (needle ? 0.045 : 0.82), 0]),
    normal: [0, -1, 0],
    tint: mix(tint, 0x162f21, 0.48),
  };
  const emit = (...corners: Vertex[]) => {
    s.mesh.face(
      s.owner,
      id,
      "leaf",
      tint,
      corners.map((v) => v.point),
      corners.map((v) => v.normal),
      corners.map((v) => v.tint),
    );
  };
  const base = node(0, false),
    hat = node(0, true);
  let a = base,
    b = hat;
  for (let j = 1; j <= sides; j++) {
    const c = j === sides ? base : node(j, false);
    const d = j === sides ? hat : node(j, true);
    // Cap the true external buds, not a convex hull over an entire tree.
    emit(foot, c, a);
    emit(a, c, d, b);
    emit(b, d, apex);
    a = c;
    b = d;
  }
}

/** A folded spray has two swept shoulders and a narrow terminal point.
 * @param s - Radial frame, local +X pointing out of the trunk.
 * @param id - Signed station, habit and persistent spray index.
 * @param h - Collar height. @param span - Projected bough length.
 * @param dip - Positive for spruce tips, negative for lifted fir tips.
 * @param breadth - Fraction of span to each side at half length.
 * @param tint - Midtone; the exposed ridge catches younger, paler growth. */
function spray(
  s: Stock,
  id: string,
  h: number,
  span: number,
  dip: number,
  breadth: number,
  tint: number,
): void {
  const a: SitePoint = [0, h, 0],
    b: SitePoint = [span, h - dip, 0];
  const c: SitePoint = [span * 0.43, h + span * 0.24, 0];
  const l: SitePoint = [span * 0.54, h - dip * 0.63 - span * 0.13, -span * breadth];
  const r: SitePoint = [span * 0.54, h - dip * 0.58 - span * 0.09, span * breadth];
  // Negative Z is on the left looking down at the station. Reverse the
  // underside fans so the leaf surfaces face away from the interior.
  const pale = mix(tint, 0x95a360, 0.17),
    dark = mix(tint, 0x183128, 0.32);
  s.face(id, "leaf", tint, a, c, l);
  s.face(id, "leaf", pale, c, b, l);
  s.face(id, "leaf", pale, c, r, b);
  s.face(id, "leaf", tint, a, r, c);
  s.face(id, "leaf", dark, a, l, b);
  s.face(id, "leaf", dark, a, b, r);
}

/** @param s - Rooted plant frame. @param p - Conifer dimensions.
 * @param tier - Requested construction detail. @param id - Stable station prefix. */
function conifer(s: Stock, p: SitePlant, tier: PlantTier, id: string): void {
  const { seed, height: h, radius: r } = p;
  const pendant = p.form === "spruce";
  const green = mix(
    pendant ? 0x1c382b : 0x294636,
    pendant ? 0x46553a : 0x536b40,
    noise(seed, 5, 19),
  );
  const sides = tier === 0 ? 14 : tier === 1 ? 8 : 5;
  // Inner foliage connects the sweeps. The old sparse folded blades left
  // regular daylight holes at medium distance, especially under a high sun.
  // Staggered chords give three interlocking, independently visible collars.
  for (let i = 0; i < 3; i++) {
    const base = (pendant ? 0.235 : 0.3) + i * (pendant ? 0.2 : 0.185);
    const angle = i * budAngle + 0.23 * noise(seed, i, 29);
    const width = r * (0.96 - i * (pendant ? 0.218 : 0.236));
    lens(
      s.child([0, 0, 0], angle),
      id + (i === 2 ? "leader" : "whorl." + String(i)),
      mix(green, 0x909044, i * 0.062),
      0,
      base * h,
      width,
      i === 2 ? h * (1 - base) : h * 0.42,
      sides,
      seed + i,
      true,
    );
  }
  if (tier === 2) return;
  // At medium range one in four terminal sprays breaks up the silhouette.
  // The finest tier adds the intervening shoots and two branchlets per spray.
  // The offsets remain within one radius of the ground attachment.
  for (let i = 0; i < 24; i += tier === 0 ? 1 : 4) {
    const t = i / 24,
      swing = noise(seed, i, 5);
    const y = h * (0.26 + 0.55 * t + 0.025 * (swing - 0.5));
    const span = r * (1 - 0.65 * t) * (0.94 + 0.06 * noise(seed, i, 4));
    const angle = i * budAngle + 0.28 * swing;
    const branch = s.child([0, 0, 0], angle);
    const dip = span * (pendant ? 0.16 + 0.16 * swing : -0.1 + 0.09 * swing);
    const tint = mix(green, 0x9caa65, t * 0.22 + 0.09 * swing);
    const k = id + "spray." + String(i);
    spray(branch, k, y, span, dip, 0.31, tint);
    if (tier !== 0) continue;
    for (const sign of [-1, 1])
      spray(
        branch.child([0.37 * span, y + 0.17 * span, 0], sign * 0.57),
        k + (sign < 0 ? ".left" : ".right"),
        0,
        span * 0.55,
        dip * 0.62,
        0.27,
        tint,
      );
  }
}

/** @param s - Rooted frame. @param p - Tree or understory dimensions.
 * @param tier - Requested detail. @param id - Stable station prefix.
 * @param bark - Dry wood sRGB, also used at the fork of the trunk. */
function broadleaf(s: Stock, p: SitePlant, tier: PlantTier, id: string, bark: number): void {
  const { seed, height: h, radius: r } = p;
  const shrub = p.form === "shrub",
    slim = p.form === "birch";
  const tone = noise(seed, 3, 19);
  const leaf = mix(slim ? 0x627337 : 0x354d25, shrub ? 0x777c3b : 0x798047, tone);
  const sides = tier === 0 ? 9 : tier === 1 ? 6 : 4;
  const limbs = tier === 0 ? 7 : tier === 1 ? 3 : 2;
  for (let i = 0; i < limbs; i++) {
    const arm = s.child([0, 0, 0], i * budAngle + 0.3 * noise(seed, i, 3));
    const y = h * ((shrub ? 0.4 : 0.54) + noise(seed, i, 21) * 0.19);
    const x = r * (slim ? 0.34 : 0.41);
    // Budget the terminal spread independently of the supporting limb.
    // Its centre stays below 0.42 radius; the lens stays within 0.98.
    const w = r * (slim ? 0.5 : 0.57) * (0.82 + noise(seed, i, 22) * 0.18);
    const k = id + "fork." + String(i);
    if (!shrub && tier !== 2)
      beam(arm, k, "wood", bark, [0, h * (0.29 + i * 0.025), 0], [x, y, 0], r * 0.072);
    lens(
      arm,
      k + ".leaves",
      mix(leaf, 0x9d963d, noise(seed, i, 32) * 0.18),
      x,
      y,
      w,
      h * (shrub ? 0.36 : 0.22),
      sides,
      seed + i,
    );
    if (tier === 0) {
      // Left and right buds remain inside the parent radial reservation.
      for (const sign of [-1, 1])
        lens(
          arm.child([x, y, sign * w * 0.55]),
          k + (sign < 0 ? ".bud.a" : ".bud.b"),
          leaf,
          w * 0.24,
          h * 0.075,
          w * 0.48,
          h * 0.14,
          6,
          seed + i + sign,
        );
    }
  }
  lens(s, id + "leader", leaf, 0, h * 0.79, r * (slim ? 0.53 : 0.64), h * 0.21, sides, seed + 43);
}

/** Emit rooted, curved grass strips; collision and opaque vision specifically
 * exclude blades while picking still resolves the signed tuft. @param s - Ground frame.
 * @param p - Radius and blade height. @param tier - Requested detail. */
function grass(s: Stock, p: SitePlant, tier: PlantTier): void {
  const { seed, height: h, radius: r } = p;
  const count = tier === 0 ? 22 : tier === 1 ? 9 : 4;
  const id = label(p) + "blade";
  for (let i = 0; i < count; i++) {
    const blade = s.child([0, 0, 0], i * budAngle + 0.25 * noise(seed, i, 10));
    const rise = h * (0.52 + 0.48 * noise(seed, i, 1)),
      reach = r * (0.28 + 0.7 * noise(seed, i, 2));
    const tint = mix(0x415329, 0xa29b54, noise(seed, i, 3));
    const intervals = tier === 0 ? 3 : tier === 1 ? 2 : 1;
    // Each blade begins below the measured local collar. Tip has exactly one
    // vertex; a zero-width closing chord would issue a degenerate triangle.
    const edge = (u: number, sign: number): SitePoint => [
      reach * (0.02 + u * u * 0.96),
      rise * (u * 1.08 - 0.08),
      sign * r * (1 - u) * 0.085,
    ];
    for (let k = 0; k < intervals; k++) {
      const u = k / intervals,
        v = (k + 1) / intervals;
      const a = edge(u, -1),
        b = edge(u, 1),
        c = edge(v, 1);
      if (v === 1) blade.face(id, "leaf", tint, a, b, c);
      else blade.face(id, "leaf", mix(tint, 0x2c3a1d, 0.36 * (1 - u)), a, b, c, edge(v, -1));
    }
  }
}

/** @param s - Plant-local origin at the accepted ground interface.
 * @param p - Growth habit and dimensions. @param tier - Requested geometry only. */
export function plant(s: Stock, p: SitePlant, tier: PlantTier): void {
  const { form, seed, height: h, radius: r } = p;
  if (form === "tuft") {
    grass(s, p, tier);
    return;
  }
  const id = label(p);
  const bark = form === "birch" ? 0xafa998 : mix(0x473a30, 0x735d45, noise(seed, 8, 7));
  const pine = form === "spruce" || form === "fir";
  // Seat the buttress below the collar. A rooted shrub has a short bole;
  // its main leafy forks start lower than those of a standard tree.
  const reach = form === "shrub" ? 0.65 : pine ? 0.92 : 0.78;
  turned(
    s,
    id + "bole",
    "wood",
    bark,
    [0, 0, 0],
    [
      { y: -0.09 * r, x: r * 0.13, z: r * 0.14 },
      ...(tier === 0 ? [{ y: 0.14 * h, x: r * 0.086, z: r * 0.083 }] : []),
      { y: h * reach, x: r * 0.034, z: r * 0.037 },
    ],
    tier === 0 ? 9 : tier === 1 ? 5 : 4,
  );
  if (pine) conifer(s, p, tier, id);
  else broadleaf(s, p, tier, id, bark);
}

/** Public local inspection stream. As in a survey, material groups share
 * indexed buffers and each component retains its signed station address.
 * @param p - Rooted growth with finite metric envelope. @param tier - Standalone
 * LOD0/1/2, of which 1 and 2 are the survey's near/far presentations.
 * @returns One local reservation at the origin, never a World placement. */
export function materializeSitePlant(p: SitePlant, tier: PlantTier): SiteGeometry {
  if (
    !kinds.includes(p.form) ||
    ![0, 1, 2].includes(tier) ||
    !Number.isSafeInteger(p.seed) ||
    p.seed < 0 ||
    p.seed > 0xffff_ffff ||
    !Object.is(p.at.length, 2) ||
    ((p.form === "spruce" || p.form === "fir") && p.radius > p.height * 0.58) ||
    !p.at.every((k) => Number.isSafeInteger(k) && Math.abs(k) <= 2 ** 35) ||
    !(p.height >= 0.08 && p.height <= 24 && p.radius >= 0.05 && p.radius <= 6)
  )
    throw RangeError("Invalid plant");
  const mesh = new SiteMesh(tier === 2 ? "far" : "near");
  plant(new Stock(mesh, null, [0, 0, 0]), p, tier);
  return mesh.finish({ size: 1, cellSize: 2 * p.radius, firstRow: 0, endRow: 1 });
}
