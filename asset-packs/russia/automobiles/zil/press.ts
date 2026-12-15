import {
  curveSamples,
  type Paint,
  type Pen,
  type V,
} from "@scenurgy/vehicles-pack/trucks/coachbuilder";

/** @param m - Current LOD and curve policy. @returns Full-circle samples. */
export const turns = (m: Pen) => curveSamples(m, [12, 20, 28, 40], [8, 12, 16, 20], 8);

/** A rounded rectangular extrusion along any major axis. The cap is a fan
 * with a single hard normal; outer strips interpolate the actual radius,
 * retaining nearly flat metal between arcs instead of an inflated cushion.
 * @param m - Bounded mesh writer. @param paint - Stock role.
 * @param at - Centre. @param size - Full extents. @param r - Corner radius.
 * @param k - Extrusion axis, default fore-aft.
 * @param roll - Positive end-cap roll radius; metal pressings only. */
export function press(m: Pen, paint: Paint, at: V, size: V, r: number, k: 0 | 1 | 2 = 2, roll = 0) {
  if (m.level === 2) {
    m.box(paint, at, size);
    return;
  }
  const i = ((k + 1) % 3) as 0 | 1 | 2,
    j = ((k + 2) % 3) as 0 | 1 | 2;
  const h = size[k] / 2,
    R = Math.min(r, size[i] * 0.485, size[j] * 0.485);
  const a = size[i] / 2 - R,
    b = size[j] / 2 - R;
  const point = (x: number, y: number, z: number): V => {
    const p: [number, number, number] = [...at];
    p[i] += x;
    p[j] += y;
    p[k] += z;
    return p;
  };
  const normal = (x: number, y: number, z: number): V => {
    const p: [number, number, number] = [0, 0, 0];
    p[i] = x;
    p[j] = y;
    p[k] = z;
    return p;
  };
  // Die fillets terminate on the outer cap. This keeps the inner seam
  // flat where a bonnet, a lamp mask or a roof seats on its surround.
  const bevel = Math.min(h * 1.8, R * 0.94, roll);
  const steps = curveSamples(m, [1, 3, 4, 6], [1, 1, 2, 2], 1);
  const rings = bevel > 0 ? Math.max(steps, 2) : 0;
  function rim(q: number, j: number) {
    const theta = ((q / steps) * Math.PI) / 2,
      group = Math.floor(q / (steps + 1));
    const u = theta - (group * Math.PI) / (2 * steps);
    const x = Math.cos(u),
      y = Math.sin(u);
    const phi = j < 1 ? 0 : (j * Math.PI) / (2 * rings);
    const d = R - bevel * (1 - Math.cos(phi));
    const xyz = point(
      (group === 0 || group === 3 ? a : -a) + x * d,
      (group < 2 ? b : -b) + y * d,
      j < 0 ? -h : h - bevel * (1 - Math.sin(phi)),
    );
    return { xyz, n: normal(x * Math.cos(phi), y * Math.cos(phi), Math.sin(phi)) };
  }
  const total = 4 * (steps + 1);
  for (let q = 0; q < total; q++) {
    const r = (q + 1) % total;
    let A = rim(q, -1),
      B = rim(r, -1);
    m.face(paint, normal(0, 0, -1), point(0, 0, -h), A.xyz, B.xyz);
    for (let j = 0; j <= rings; j++) {
      const C = rim(r, j),
        D = rim(q, j);
      const f = A,
        g = B;
      m.face(paint, f.n, f.xyz, g.xyz, C.xyz, D.xyz, (v) =>
        v === f.xyz ? f.n : v === g.xyz ? g.n : v === C.xyz ? C.n : D.n,
      );
      A = D;
      B = C;
    }
    m.face(paint, normal(0, 0, 1), point(0, 0, h), A.xyz, B.xyz);
  }
}

/** Closed strips follow a parametric centreline with round cross section.
 * @param m - Writer. @param paint - Tube material. @param count - Number of segments.
 * @param point - Angle in radians to centre. @param radius - Wire radius. */
export function ring(m: Pen, paint: Paint, count: number, point: (q: number) => V, radius: number) {
  let a = point(0);
  for (let i = 1; i <= count; i++) {
    const b = point((i * 2 * Math.PI) / count);
    m.rod(paint, a, b, radius, m.level ? 5 : 8, false, true);
    a = b;
  }
}
