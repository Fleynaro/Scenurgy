import type { Paint, Pen, V } from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { TenParameters } from "./parameters";

/** @param m - Live native geometry writer. @param points - Posed lens.
 * @param indices - Source triangles. @param p - Optical settings.
 * @returns Nothing. Flutes and projectors have to follow the bent lamp;
 * projecting onto a rectangular box would leave them in front of the lens. */
export function lampDetail(m: Pen, points: V[], indices: Uint16Array, p: TenParameters) {
  const mirror = Number(points[0]?.[0]) > 0 ? 1 : -1;
  const rise = p.ride / 1000;
  const project = (x: number, y: number, depth: number): V | undefined => {
    x *= mirror;
    y += rise;
    let z = -Infinity;
    for (let i = 0; i < indices.length; i += 3) {
      const a = points[Number(indices[i])],
        b = points[Number(indices[i + 1])],
        c = points[Number(indices[i + 2])];
      if (!a || !b || !c) continue;
      const ax = b[0] - a[0],
        ay = b[1] - a[1],
        bx = c[0] - a[0],
        by = c[1] - a[1];
      const det = ax * by - ay * bx;
      if (Math.abs(det) < 1e-9) continue;
      const u = ((x - a[0]) * by - (y - a[1]) * bx) / det;
      const v = ((y - a[1]) * ax - (x - a[0]) * ay) / det;
      if (Math.min(u, v, 1 - u - v) < -0.00001) continue;
      z = Math.max(z, a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]));
    }
    return z > 0 ? [x, y, z + depth] : undefined;
  };
  const n: V = [0, 0, 1];
  // There is a genuine circular aperture in the uploaded sheet (the
  // original headlamp lens is its own mesh). Construct a reflector, bezel
  // and clear optical core in this socket instead of painting a black dot
  // on a blocked or absent lens. All three remain on the native lamp ID.
  const x0 = 0.553 * mirror,
    y0 = 0.5586 + rise,
    z0 = 1.986;
  const centre: V = [x0, y0, z0];
  // At Near the socket edge is a 24-sided loop; the panes are sloped in
  // both directions so derive every edge sample directly from the sheet.
  const rim = m.level
    ? []
    : points
        .filter(([x, y]) => Math.abs(Math.hypot((x - x0) / 0.04, (y - y0) / 0.0444) - 1) < 0.036)
        .sort((a, b) => Math.atan2(a[1] - y0, a[0] - x0) - Math.atan2(b[1] - y0, b[0] - x0));
  const size = rim.length || (m.level === 1 ? 12 : 8);
  const ring = (i: number, r: number, depth: number): V => {
    const v = rim[i % size];
    const theta = (2 * Math.PI * i) / size;
    const dx = v ? v[0] - x0 : 0.058 * Math.cos(theta);
    const dy = v ? v[1] - y0 : 0.059 * Math.sin(theta);
    const dz = v ? v[2] - z0 : -0.319 * dx * mirror - 0.711 * dy;
    return [x0 + r * dx, y0 + r * dy, z0 + dz * r + depth];
  };
  const bevel = (i: number, r: number, z: number, u: number, w: number, paint: Paint) => {
    const a = ring(i, r, z),
      b = ring(i + 1, r, z),
      c = ring(i + 1, u, w),
      d = ring(i, u, w);
    m.face(paint, n, a, b, c);
    m.face(paint, n, a, c, d);
  };
  const plain = p.headlamps === "block";
  for (let i = 0; i < size; i++) {
    if (m.level) {
      m.face("head", n, ring(i, 1, 0.004), ring(i + 1, 1, 0.004), centre);
      continue;
    }
    bevel(i, 1, 0, 0.92, 0.0036, plain ? "reflector" : "gunmetal");
    bevel(i, 0.92, 0.0036, 0.71, -0.001, "chrome");
    bevel(i, 0.71, -0.001, 0.36, plain ? -0.006 : 0.005, plain ? "head" : "reflector");
    const tip = plain ? -0.006 : 0.005;
    m.face(plain || p.powered ? "head" : "lens", n, ring(i, 0.36, tip), ring(i + 1, 0.36, tip), [
      x0,
      y0,
      z0 + tip + 0.004,
    ]);
  }
  if (m.level === 2) return;
  const put = (coat: Paint, a?: V, b?: V, c?: V, d?: V) => {
    if (a && b && c && d) m.face(coat, n, a, b, c, d);
  };
  if (!m.level && m.geometryQuality !== "eco") {
    const samples = m.geometryQuality === "ultra" ? 34 : m.geometryQuality === "high" ? 25 : 14;
    for (let i = 1; i < samples; i++) {
      const x = 0.29 + (i * 0.323) / samples;
      for (let j = 0; j < 5; j++) {
        const y = 0.509 + j * 0.022;
        put(
          "reflector",
          project(x, y, 0.0014),
          project(x + 0.0014, y, 0.0014),
          project(x + 0.0014, y + 0.022, 0.0014),
          project(x, y + 0.022, 0.0014),
        );
      }
    }
  }
  const centres = p.headlamps === "twinRound" ? [0.383] : [];
  for (const x of centres) {
    const count = m.level ? 10 : m.geometryQuality === "ultra" ? 32 : 18;
    const ring = (i: number, r: number) =>
      project(
        x + r * Math.cos((i * Math.PI * 2) / count),
        0.568 + r * Math.sin((i * Math.PI * 2) / count),
        0.0033,
      );
    const centre = project(x, 0.568, 0.0033);
    for (let i = 0; i < count; i++) {
      const a = ring(i, 0.032),
        b = ring(i + 1, 0.032);
      put("gunmetal", ring(i, 0.049), ring(i + 1, 0.049), ring(i + 1, 0.042), ring(i, 0.042));
      put("chrome", ring(i, 0.042), ring(i + 1, 0.042), b, a);
      if (a && b && centre) m.face("head", n, a, b, centre);
    }
  }
}
