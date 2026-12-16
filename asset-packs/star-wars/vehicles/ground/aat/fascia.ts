import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import type { Kit } from "./shell";

type Station = readonly [centerX: number, sourceBack: number, outline: readonly Vec3[]];

/** Exact source boundary loops in the neutral frame, clockwise from the
 * crown on +X. Each has ten edges shared with untouched exterior facets.
 * The custom section retains only the corresponding half. */
export const insets: readonly Station[] = [
  [
    1.759,
    3.85968,
    [
      [1.7571301460266113, 0.5277270767211915, 4.121958658294678],
      [1.852005958557129, 0.48968167037963867, 4.120743677215576],
      [1.9118345975875854, 0.394697615814209, 4.1726550312805175],
      [1.9145442247390747, 0.2716877254962921, 4.275851175384521],
      [1.851592779159546, 0.16917202801704406, 4.364200517730713],
      [1.7608424425125122, 0.1314561161518097, 4.443820879058838],
      [1.6619911193847656, 0.16658733220100402, 4.457067892150879],
      [1.6017038822174072, 0.2635199818134308, 4.4280189724731445],
      [1.6074602603912354, 0.393967578125, 4.350843355255127],
      [1.6652168035507202, 0.49347920150756835, 4.234972879486084],
    ],
  ],
  [
    2.512,
    3.34698,
    [
      [2.511009454727173, 0.5320004913330079, 3.5582722874450683],
      [2.6102778911590576, 0.49568934173583984, 3.5222553463745117],
      [2.663858652114868, 0.3932947608947754, 3.5557841511535644],
      [2.6641499996185303, 0.2669091019153595, 3.6853365155029296],
      [2.603040933609009, 0.17009995312690734, 3.8126787396240234],
      [2.5151400566101074, 0.131093004655838, 3.9388760777282714],
      [2.4161479473114014, 0.1687216553211212, 3.986294195251465],
      [2.3600378036499023, 0.2698669228076935, 3.9770712109375],
      [2.357996702194214, 0.3910691234588623, 3.8749322148132324],
      [2.418922424316406, 0.4943737480163574, 3.736510202484131],
    ],
  ],
  [
    3.2029,
    2.35578,
    [
      [3.2037034034729004, 0.532385775756836, 2.649332627849579],
      [3.2912209033966064, 0.4890880081176758, 2.559651717739105],
      [3.357539653778076, 0.39538092346191406, 2.5724624248313903],
      [3.338837146759033, 0.24859760136604309, 2.8077562900352477],
      [3.2980122566223145, 0.1705655846118927, 2.929362699584961],
      [3.2020225524902344, 0.13095138401985168, 3.122461721496582],
      [3.101625680923462, 0.16889713139533996, 3.2206830235290527],
      [3.045389413833618, 0.26400468678474426, 3.2335347386169433],
      [3.0507092475891113, 0.3939196559906006, 3.096833631591797],
      [3.110142946243286, 0.49456495971679687, 2.8567606659698486],
    ],
  ],
];

/** @param tri - Stock points before any authored stretch or section.
 * @returns True only for a donor face behind one of the surveyed openings.
 * The triangles remain in the original fixed contact stream. */
export function obsoletePocket(tri: readonly [Vec3, Vec3, Vec3]) {
  if (tri.some((v) => v[2] < 2.345 || v[1] > 0.61 || v[1] < 0.04)) return false;
  const side = Math.sign(tri[0][0]);
  return insets.some(
    ([x, cap]) =>
      tri.every(
        (v) =>
          Math.abs(v[0] - side * x) < 0.26 &&
          Math.abs(v[1] - 0.33195) < 0.275 &&
          v[2] > cap - 0.001,
      ) && tri.some((v) => Math.abs(v[2] - cap) < 0.002),
  );
}
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
type Pair = readonly [boundary: Vec3, rollover: Vec3, opening: Vec3, well: Vec3, angular: number];

/** Least-squares tangent plane for a small patch of the crown.
 * The oval lip eases away from the irregular donor boundary into this
 * single plane. The painted backing is flat in both geometry and lighting;
 * its fan is an index implementation, not a radial shape. */
function plane(outline: readonly Vec3[]) {
  const mean = (axis: 0 | 1 | 2) => outline.reduce((n, p) => n + p[axis], 0) / outline.length;
  const x0 = mean(0),
    y0 = mean(1),
    z0 = mean(2);
  let xx = 0,
    xy = 0,
    yy = 0,
    xz = 0,
    yz = 0;
  for (const [x, y, z] of outline) {
    const dx = x - x0,
      dy = y - y0,
      dz = z - z0;
    xx += dx * dx;
    xy += dx * dy;
    yy += dy * dy;
    xz += dx * dz;
    yz += dy * dz;
  }
  const det = xx * yy - xy * xy;
  if (det <= 1e-9) throw Error("Degenerate AAT fascia boundary");
  const gx = (xz * yy - yz * xy) / det,
    gy = (yz * xx - xz * xy) / det;
  return { gx, gy, at: (x: number, y: number) => z0 + gx * (x - x0) + gy * (y - y0) };
}

/** Each half of the outer transition can have a different apparent
 * face orientation at a sharply warped donor corner. Orient triangles
 * separately, preserving the smooth fitted normal except where a steep
 * corner needs its true face normal. The planar opaque back needs no such
 * fallback. */
function transition(m: Kit, paint: Paint, f: Vec3, a: Vec3, b: Vec3, c: Vec3, d: Vec3) {
  for (const [u, v, w] of [
    [a, b, c],
    [a, c, d],
  ] as const) {
    const i = v[0] - u[0],
      j = v[1] - u[1],
      k = v[2] - u[2];
    const x = w[0] - u[0],
      y = w[1] - u[1],
      z = w[2] - u[2];
    const nx = j * z - k * y,
      ny = k * x - i * z,
      nz = i * y - j * x;
    const area = Math.hypot(nx, ny, nz);
    if (area < 1e-9) continue;
    const dot = nx * f[0] + ny * f[1] + nz * f[2];
    const stretched =
      (nx * f[0]) / m.p.width ** 2 + (ny * f[1]) / m.p.height ** 2 + (nz * f[2]) / m.p.length ** 2;
    const smooth = dot * stretched > 0 && Math.abs(stretched) > 0.08 * area ? () => f : false;
    m.face(paint, f, u, v, w, undefined, smooth);
  }
}

/** @param m - Native facet writer. @param quality - Visible contour budget.
 * One continuous outer fillet lands precisely on the measured faceted
 * donor edges. The oval and blind backing are entirely decorative and
 * sit behind the rollover. Neither shade nor observer distance changes
 * collision, attachments or the visible rim placement. */
export function fascia(m: Kit, quality: GalleryGeometryQuality) {
  const subdivisions =
    m.lod === 2 ? 1 : m.lod === 1 ? 2 : quality === "ultra" ? 5 : quality === "high" ? 4 : 3;
  const count = subdivisions * 10;
  for (const sign of [-1, 1]) {
    if (m.p.section && sign > 0) continue;
    for (const [index, [x, , outline]] of insets.entries()) {
      const part = "skirt.recess." + (sign > 0 ? "right" : "left") + String(index + 1);
      const surface = plane(outline);
      const cy = 0.33195;
      // A radial profile uses the old lip's pitch but none of the old
      // rear geometry. Every curved tier ends in an opaque backing.
      const point = (step: number): Pair => {
        const edge = Math.floor(step / subdivisions) % 10;
        const a = outline[edge],
          b = outline[(edge + 1) % 10];
        if (!a || !b) throw Error("Missing AAT fascia anchor");
        const boundary = mix(a, b, (step % subdivisions) / subdivisions);
        const t = (2 * Math.PI * step) / count;
        const s = Math.sin(t),
          c = Math.cos(t);
        // Fade residual donor faceting toward the lip rather than carrying
        // its z oscillations into the well. Only the boundary retains the
        // exact original points. Each subsequent ring is further inside the skin.
        const residue = boundary[2] - surface.at(boundary[0], boundary[1]);
        const ring = (rx: number, ry: number, offset: number, blend: number): Vec3 => {
          const a = x + rx * s,
            b = cy + ry * c;
          return [a, b, surface.at(a, b) - offset + blend * residue];
        };
        const rollover = ring(0.119, 0.132, 0.006, 0.42);
        const opening = ring(0.112, 0.121, 0.018, 0);
        const well = ring(0.108, 0.115, 0.074, 0);
        const reflect = (v: Vec3): Vec3 => [sign * v[0], v[1], v[2]];
        return [reflect(boundary), reflect(rollover), reflect(opening), reflect(well), t];
      };
      const outward: Vec3 = [-sign * surface.gx, -surface.gy, 1];
      const smooth = () => outward;
      const center: Vec3 = [sign * x, cy, surface.at(x, cy) - 0.074];
      m.partId(part, "rim");
      let prior = point(0);
      for (let i = 1; i <= count; i++) {
        const next = point(i);
        const [a, b, c, d, t] = prior;
        const [e, f, g, h, u] = next;
        const line = (a[1] + e[1] + b[1] + f[1]) / 4;
        const paint: Paint = line > 0.462 ? "shell" : line < 0.194 ? "joint" : "trim";
        m.partId(part, "rim");
        transition(m, paint, outward, a, e, f, b);
        m.partId(part + ".edge", "trim");
        transition(m, "joint", outward, b, f, g, c);
        m.partId(part + ".lining", "lining");
        m.face("joint", [-sign * Math.sin((t + u) / 2), -Math.cos((t + u) / 2), 0.14], c, g, h, d);
        m.partId(part + ".back", "panel");
        m.face("dark", outward, d, h, center, undefined, smooth);
        prior = next;
      }
    }
  }
}
