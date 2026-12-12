import type { Point } from "../core/index";
import type { RouteSkin } from "../core/skin";
import { mix, random } from "./alignment";
import type { Course } from "./alignment";
import type { PedestrianValues } from "./controls";
import { anchor, drape, floor, knot, surround, topFinish } from "./surface";
import type { Chart, Panel } from "./surface";

/** @param i - Boundary address. @param n - Number of nominal blocks.
 * @param shift - Offset of alternate courses in unit widths.
 * @param row - Course. @param v - Design.
 * @returns A shared joint. Jitter is less than a quarter unit in either
 * direction so adjacent blocks cannot exchange order. Clipped end units
 * form a running bond without cutting across the fixed curb alignment. */
function joint(i: number, n: number, shift: number, row: Course, v: PedestrianValues) {
  const x = (i - shift + v.irregularity * (random(v.seed, row.index, i + 800) - 0.5) * 0.44) / n;
  return i === 0 ? 0 : i >= n + (shift ? 1 : 0) ? 1 : Math.max(0, Math.min(1, x));
}
/** @param x - Width interval. @param z - Course interval.
 * @param r - Geometric corner radii in their respective chart axes.
 * @param h - Relative elevation (m).
 * @returns Convex octagon in +Y winding or a sharp rectangle. */
function outline(
  x: readonly [number, number],
  z: readonly [number, number],
  r: readonly [number, number],
  h: number,
): Chart[] {
  const [a, b] = x,
    [c, d] = z,
    [u, v] = r;
  if (!u || !v)
    return [
      [a, c, h],
      [a, d, h],
      [b, d, h],
      [b, c, h],
    ];
  return [
    [a, c + v, h],
    [a, d - v, h],
    [a + u, d, h],
    [b - u, d, h],
    [b, d - v, h],
    [b, c + v, h],
    [b - u, c, h],
    [a + u, c, h],
  ];
}
/** @param skin - Current LOD. @param row - Fitted ramp, landing or tread.
 * @param v - Independent settings. @returns Number of actual visible units.
 * The substrate always exists. Missing units reveal its lower surface rather
 * than a hole in the walkable mesh or a hidden dummy optical hit. */
function masonry(skin: RouteSkin, row: Course, v: PedestrianValues) {
  const panel = floor(row),
    width = (row.a.width + row.b.width) * 0.5;
  const length = (row.b.t - row.a.t) * v.length;
  const n = Math.max(1, Math.round(width / v.block));
  const shift = row.index % 2 ? v.bond : 0;
  let count = 0;
  for (let j = 0; j < n + (shift ? 1 : 0); j++) {
    const key = j + 128 * row.index;
    const a = joint(j, n, shift, row, v),
      b = joint(j + 1, n, shift, row, v);
    // Effective rounded ends never turn inside out in a clipped last unit.
    // Limit reveals to 1/4 the shorter dimension, leaving real face area.
    const short = Math.min((b - a) * width, length);
    if (short < 0.004 || random(v.seed, key, 103) < v.missing) {
      if (b > a) drape(skin, panel, row.part, "bedding", outline([a, b], [0, 1], [0, 0], 0));
      continue;
    }
    const reveal = Math.min(v.joint / 2000, 0.125 * short);
    const dx = reveal / width,
      dz = reveal / length;
    const x: [number, number] = [a + dx, b - dx],
      z: [number, number] = [dz, 1 - dz];
    const h = (v.lift / 1000) * (1 - v.wear * random(v.seed, key, 201) * 0.6);
    const id = row.part + ".unit." + String(row.index) + "." + String(j);
    const paint = topFinish(v, row.index, j);
    if (skin.lod === 0) {
      // The inner and outer rings share their vertex count. Each bevel is
      // clipped independently onto the same physical diagonal as its top.
      const corner = Math.min(
        short * 0.25,
        short * v.chamfer * (1 + v.irregularity * (random(v.seed, key, 202) - 0.5)),
      );
      const radii: [number, number] = [corner / width, corner / length];
      const chamfer = Math.min(0.07 * short, h * (1 + v.wear));
      surround(skin, panel, row.part, "bedding", a, b, dx, dz);
      const base = outline(x, z, radii, 0);
      // Fill exactly the four corner triangles not covered by an octagon.
      // A square cut has no such residual area.
      if (corner) {
        const square = outline(x, z, [0, 0], 0);
        for (const [k, p] of square.entries()) {
          const left = base[(2 * k + 7) % 8],
            right = base[2 * k];
          if (left && right) drape(skin, panel, row.part, "bedding", [left, p, right]);
        }
      }
      const top = outline(
        [x[0] + chamfer / width, x[1] - chamfer / width],
        [z[0] + chamfer / length, z[1] - chamfer / length],
        radii,
        h,
      );
      drape(skin, panel, id, paint, top);
      for (const [k, point] of base.entries()) {
        const next = (k + 1) % base.length,
          b1 = base[next],
          t1 = top[next],
          t0 = top[k];
        if (b1 && t1 && t0) drape(skin, panel, id, paint, [point, b1, t1, t0]);
      }
    } else {
      // Project a flush face and one row joint rather than lifting a
      // second sheet above the whole bed. The two regions partition it.
      drape(skin, panel, row.part, "bedding", outline([a, b], [0, 2 * dz], [0, 0], 0));
      drape(skin, panel, id, paint, outline([a, b], [2 * dz, 1], [0, 0], 0));
    }
    count++;
  }
  return count;
}

/** @param skin - Writer. @param id - Exposed lane ownership. @param paint - Tint.
 * @param a - First structural corner. @param b - Second. @param c - Third.
 * @param relief - Optical height in metres; the perimeter always stays put.
 * @returns A clod or rolled strip, not a new physics obstacle. Decreasing
 * the tessellation removes the facet's gently raised shoulder, then its peak. */
function soil(
  skin: RouteSkin,
  id: string,
  paint: string,
  a: Point,
  b: Point,
  c: Point,
  relief: number,
) {
  skin.contactTri(a, b, c);
  if (skin.lod === 2 || relief === 0) {
    skin.tri(id, paint, a, b, c);
    return;
  }
  const peak: Point = [
    (a[0] + b[0] + c[0]) / 3,
    (a[1] + b[1] + c[1]) / 3 + relief,
    (a[2] + b[2] + c[2]) / 3,
  ];
  // Interpolate in the support plane before applying 76% of the peak
  // height. A second absolute Y blend would warp steep surfaces.
  const shoulder = (p: Point): Point => [
    mix(p[0], peak[0], 0.44),
    mix(p[1], peak[1] - relief, 0.44) + relief * 0.76,
    mix(p[2], peak[2], 0.44),
  ];
  for (const [p, q] of [
    [a, b],
    [b, c],
    [c, a],
  ] as const) {
    if (skin.lod === 1) skin.tri(id, paint, p, q, peak);
    else {
      const x = shoulder(p),
        y = shoulder(q);
      skin.quad(id, paint, p, q, y, x);
      skin.tri(id, paint, x, y, peak);
    }
  }
}

/** @param skin - LOD and semantic writer. @param panel - Fixed surface.
 * @param row - Run station. @param v - Surface and seed.
 * @returns Number of visual stones. Positions are stratified in metres,
 * never a per-frame random scatter. Inscribed caps omit a buried bottom. */
function gravel(skin: RouteSkin, panel: Panel, row: Course, v: PedestrianValues) {
  if (!v.aggregate || skin.lod === 2) return 0;
  const total = Math.round(v.aggregate * v.length),
    first = Math.floor(row.a.t * total),
    last = Math.floor(row.b.t * total);
  let count = 0;
  for (let j = first; j < last; j++) {
    const radius = (v.grain / 1000) * (0.25 + 0.75 * random(v.seed, j, 113));
    if (skin.lod === 1 && radius < v.grain / 1300) continue;
    const t = 0.12 + 0.76 * random(v.seed, j, 117);
    const u = 0.08 + 0.84 * random(v.seed, j, 120);
    const p = anchor(panel, u, t);
    // On tiled patches gravel lies atop the finish, not inside a paver.
    const base = p[1] + (v.tiled ? v.lift * 0.0005 : 0);
    const peak: Point = [p[0] + radius * 0.16, base + radius * 0.62, p[2] - radius * 0.12];
    const sides = skin.lod === 0 ? 7 : 4;
    const point = (k: number): Point => {
      const a = (k / sides + random(v.seed, j, 121)) * Math.PI * 2;
      const r = radius * (0.65 + 0.35 * random(v.seed, j, k + 130));
      return [p[0] + Math.sin(a) * r, p[1] - 0.3 * r, p[2] + Math.cos(a) * r * 0.73];
    };
    for (let k = 0; k < sides; k++)
      skin.tri(
        "pebble." + String(j),
        j % 3 ? "stone" : "dark",
        peak,
        point(k),
        point((k + 1) % sides),
      );
    count++;
  }
  return count;
}

/** @param skin - LOD and material writer. @param row - Fitted course.
 * @param v - Resolved controls. @returns Visible accent counts.
 * The same bearing triangles go to physics in the same order at all LODs. */
export function pave(skin: RouteSkin, row: Course, v: PedestrianValues) {
  const panel = floor(row);
  const blocks = v.tiled && v.missing < 1 && skin.lod !== 2;
  const varied = v.tiled && skin.lod === 2 && v.missing < 1;
  for (let j = 0; j < panel.front.length - 1; j++) {
    const a = knot(panel.front, j),
      b = knot(panel.back, j),
      c = knot(panel.back, j + 1),
      d = knot(panel.front, j + 1);
    const paint = topFinish(v, row.index, j);
    if (v.tiled) {
      const p = varied ? (v.band && row.index % v.band === 0 ? "accent" : "top") : "bedding";
      if (blocks) skin.contactQuad(a, b, c, d);
      else skin.quad(row.part, p, a, b, c, d, true);
    } else {
      // Base roughness contributes less than 2 mm; geometric dirt relief
      // can add another 5 mm. Neither changes the actual end profile.
      const h =
        (v.roughness * 0.0017 + v.relief / 6000) * (0.5 + random(v.seed, row.index, 230 + j) * 0.5);
      soil(skin, row.part, paint, a, b, c, h);
      soil(skin, row.part, paint, a, c, d, h);
    }
  }
  return { units: blocks ? masonry(skin, row, v) : 0, pebbles: gravel(skin, panel, row, v) };
}
