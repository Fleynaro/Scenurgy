import type { Vec3 } from "@scenurgy/contracts";
import { add, cross, mix, radial, sat, tau, unit, up } from "../tree/growth/arbor";
import type { Curve } from "../tree/growth/arbor";
import { onWood } from "../tree/growth/mesh";
import type { Mesh, Pass } from "./mesh";

/** Golden divergence in radians keeps early shoots distributed all around
 * a crown when later occurrences are pruned. */
export const turn = Math.PI * (3 - Math.sqrt(5));
/** @param v - Direction, tint or point. @param k - Component multiplier.
 * @returns Scaled tuple without changing the shared input. */
export const mul = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k];

/** A latitude sample in the common stock frame. */
export interface Sample {
  /** Surface point in metres. */ readonly point: Vec3;
  /** Outward unit normal. */ readonly normal: Vec3;
  /** Linear pigment or finish multiplier. */ readonly tint: Vec3;
}

/** @param pass - Counter / writer. @param rays - Longitudes per section.
 * @param rings - Number of *internal* sections. @param at - Evaluate at
 * latitude index 0..rings+1 and azimuth from +X toward +Z. The end sections
 * each collapse to one shared pole, not a ring of degenerate triangles.
 * @param center - Optional interior witness, only for star-shaped shells. */
export function shell(
  pass: Pass,
  rays: number,
  rings: number,
  at: (row: number, a: number) => Sample,
  center?: Vec3,
) {
  // An n-sided stack has 2n end triangles and 2n for each inter-ring belt.
  pass.emit(2 + rays * rings, 2 * rays * rings, (m) => {
    const write = (i: number, a = 0) => {
      const { point, normal, tint } = at(i, a);
      return m.vertex(point, normal, tint);
    };
    const bottom = write(0);
    for (let i = 1; i <= rings; i++) {
      for (let j = 0; j < rays; j++) write(i, (tau * j) / rays);
      const first = bottom + 1 + (i - 1) * rays;
      for (let j = 0; j < rays; j++) {
        const a = first + j,
          b = first + ((j + 1) % rays);
        if (i === 1) m.triangle(bottom, a, b);
        else {
          m.triangle(a - rays, b - rays, b);
          m.triangle(a - rays, b, a);
        }
      }
    }
    const top = write(rings + 1);
    for (let j = 0; j < rays; j++) m.triangle(top, top - rays + j, top - rays + ((j + 1) % rays));
    if (center) m.orientStar(center, 2 + rays * rings, 2 * rays * rings);
  });
}

/** @param pass - LOD writer. @param centre - Bud centre. @param rx - Horizontal
 * radius. @param ry - Vertical radius. @param tint - Linear pigment.
 * @param rays - Section size. @param rings - Interior sections. Ellipsoid
 * normals transform as inverse dimensions, unlike vertex coordinates. */
export function bud(
  pass: Pass,
  centre: Vec3,
  rx: number,
  ry: number,
  tint: Vec3,
  rays: number,
  rings: number,
) {
  // Ellipsoids have curved meridians as well as curved cross sections.
  rays = pass.samples(rays);
  rings = pass.samples(rings, 1);
  shell(pass, rays, rings, (row, a) => {
    const angle = Math.PI * (row / (rings + 1) - 0.5),
      y = Math.sin(angle),
      r = Math.cos(angle),
      horizontal = radial(a);
    return {
      point: add(add(centre, up, ry * y), horizontal, rx * r),
      normal: unit(add(mul(horizontal, r / rx), up, y / ry)),
      tint,
    };
  });
}

/** @param pass - Writer. @param axis - Plant centreline. @param radius - Basal radius.
 * @param tip - End/basal radius. @param tint - Linear pigment. @param segments -
 * Number of axial spans. @param rays - Circumference samples.
 * @returns The centreline through the retained rings; lateral buds attach to
 * the *actual* coarse stem rather than a curve floating above its chord. */
export function shoot(
  pass: Pass,
  axis: Curve,
  radius: number,
  tip: number,
  tint: Vec3,
  segments: number,
  rays: number,
): Curve {
  const knots = Array.from({ length: segments + 1 }, (_, i) => i / segments),
    line = onWood(axis, knots);
  // The same basis is transported by projection down the stem. Rebuilding
  // it against a fixed "up" would roll a vertical stalk by 180 degrees.
  let side: Vec3 = [1, 0, 0];
  // Keep axial knots fixed: lateral stems and buds attach to the same
  // retained chords, independent of the smoothness of the silhouette.
  shell(pass, pass.samples(rays), segments + 1, (row, a) => {
    const t = sat((row - 1) / segments),
      centre = line(t);
    const tangent = unit(add(line(sat(t + 0.5 / segments)), line(sat(t - 0.5 / segments)), -1));
    if (!row || row === segments + 2)
      return { point: centre, normal: mul(tangent, row ? 1 : -1), tint };
    if (a === 0) {
      const binormal = cross(tangent, side);
      side = unit(
        cross(Math.hypot(...binormal) < 0.001 ? cross(tangent, [0, 0, 1]) : binormal, tangent),
      );
    }
    const normal = add(mul(side, Math.cos(a)), cross(tangent, side), Math.sin(a));
    return {
      point: add(centre, normal, radius * (1 + (tip - 1) * t)),
      normal,
      tint: mul(tint, 0.66 + 0.34 * t),
    };
  });
  return line;
}

/** A v-folded, twisting, pointed surface. There are no cards or invisible
 * pixels: every triangle is pigment-bearing. A leaf is thin, not a solid. */
export interface Lamina {
  /** Spine as a fraction of length. */ readonly axis: Curve;
  /** Initial radial angle in radians. */ readonly angle: number;
  /** Half-width function in metres, positive before the apex. */ readonly width: (
    t: number,
  ) => number;
  /** Basal and apical linear tints. */ readonly base: Vec3;
  readonly tip: Vec3;
  /** Centre-to-edge fractional depression; negative gives a raised ridge. */ readonly fold: number;
  /** Total turn along the blade in radians. */ readonly twist: number;
  /** Number of retained stations before the single tip. */ readonly segments: number;
  /** Retain central rib topology. */ readonly rib: boolean;
}

/** @param m - Actual writer. @param start - Previous row's first vertex.
 * @param stride - Number of vertices across each row. @param last - The
 * tip row is one node, not a coincident quad. */
function seam(m: Mesh, start: number, stride: number, last: boolean) {
  for (let j = 0; j < stride - 1; j++) {
    const left = start + j,
      right = left + 1;
    if (last) m.triangle(left, right, start + stride);
    else {
      m.triangle(left, right, left + stride);
      m.triangle(right, right + stride, left + stride);
    }
  }
}

/** @param pass - Writer. @param leaf - Fully local morphology. Each station's
 * lateral edge follows a twisting cross-section. Normals come from the
 * longitudinal tangent and that local edge, not a fixed vertical vector. */
export function blade(pass: Pass, leaf: Lamina) {
  const { axis, angle, fold, twist, rib } = leaf;
  const n = pass.samples(leaf.segments, 2);
  // Two straight flanks suffice at ordinary range. Resolve the bowl at
  // inspection distance, retaining both margins and the actual midrib.
  // Flat ribbons and uncreased spikelets gain no redundant inner rails.
  const cupped = rib && fold !== 0 && pass.quality === "ultra";
  const stride = cupped ? 5 : rib ? 3 : 2;
  pass.emit(stride * n + 1, (stride - 1) * (2 * n - 1), (m) => {
    let previous = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        point = axis(t),
        end = i === n;
      // At the last pre-tip station, a deeply incised, tightly tapered
      // blade can be thinner than one Float32 unit at its offset. Reserve
      // sixteen local rounding units across the half-width. Only the apex
      // may truly collapse; that row uses a single vertex by construction.
      const margin =
        2 ** -19 * Math.max(0.25, Math.abs(point[0]), Math.abs(point[1]), Math.abs(point[2]));
      const tint = mix(leaf.base, leaf.tip, t),
        width = end ? 0 : Math.max(margin, leaf.width(t));
      const fwd = unit(add(axis(sat(t + 0.35 / n)), axis(sat(t - 0.35 / n)), -1));
      // A strongly swept or twisted blade can align with its tentative
      // cross-rail. Choose a perpendicular rail before forming the crease.
      let side = radial(angle + Math.PI / 2 + t * twist);
      let normal = cross(side, fwd);
      if (Math.hypot(...normal) < 0.02) {
        side = radial(angle + t * twist);
        normal = cross(side, fwd);
      }
      normal = unit(normal);
      side = unit(cross(fwd, normal));
      let first: number;
      if (end) first = m.vertex(point, normal, tint);
      else if (cupped) {
        // At signed half-width x, offset h = fold * x². The tangent in
        // this local section is side + 2*fold*x*normal, so its normal
        // subtracts the same derivative along side. This is a true curved
        // section rather than extra triangles in the old pair of planes.
        const rail = (x: number) =>
          m.vertex(
            add(add(point, side, width * x), normal, width * fold * x * x),
            unit(add(normal, side, -2 * fold * x)),
            tint,
            x === 0 ? 1.17 : 1,
          );
        first = rail(-1);
        rail(-0.5);
        rail(0);
        rail(0.5);
        rail(1);
      } else {
        first = m.vertex(
          add(add(point, side, -width), normal, width * fold),
          unit(add(normal, side, fold)),
          tint,
        );
        if (rib) m.vertex(point, normal, tint, 1.17);
        m.vertex(
          add(add(point, side, width), normal, width * fold),
          unit(add(normal, side, -fold)),
          tint,
        );
      }
      if (i > 0) seam(m, previous, stride, end);
      previous = first;
    }
  });
}
