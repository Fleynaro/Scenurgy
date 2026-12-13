import type { Vec3 } from "@scenurgy/contracts";
import type { TowerPlan } from "./controls";
import type { Paint } from "./identity";
import { Frame, type Stock, tau, up, down } from "./stock";

/** @param s - Local writer. @param p - Drum geometry.
 * Construct the reference floral pavement using flat, individually bound
 * leaves rather than an opaque image. Inlay surfaces rise 1–6 mm in order,
 * losing only their smallest branches at distance. The slab alone collides. */
export function marquetry(s: Stock, p: TowerPlan) {
  const { c, centreZ: z } = p,
    r = c.radius * c.rose,
    f = c.flower * r,
    key = "tower.floor.rose";
  const n = s.lod === 0 ? 112 : s.lod === 1 ? 64 : 32;
  const point = (a: number, d: number, y: number): Vec3 => [
    d * Math.sin(a),
    y,
    z + d * Math.cos(a),
  ];
  s.name(key, "medallion", [0, 0, z]);
  const ring = (name: string, paint: Paint, inner: number, outer: number, y: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n,
        b = ((i + 1) * tau) / n;
      const corners = [point(a, inner, y), point(a, outer, y), point(b, outer, y)];
      if (inner) corners.push(point(b, inner, y));
      s.skin(key + "." + name, "band", paint, up, corners);
    }
  };
  ring("field", "ground", 0, r, 0.001);
  ring("brass", "gold", r * 0.989, r, 0.002);
  ring("core", "rust", 0, f, 0.002);
  ring("heart", "rust", 0, 0.18 * f, 0.006);
  ring("fillet", "gold", f * 1.012, f * 1.052, 0.002);
  ring("outline", "rust", f * 1.23, f * 1.249, 0.002);
  if (s.lod !== 2) ring("tracer", "ivory", 0.962 * f, 0.975 * f, 0.003);
  /** @param jig - Polar blossom orientation. @param stem - Radial starting
   * distance. @param length - Radial length. @param width - Leaf half-width.
   * @param sweep - Forward lean toward the flank. @param name - Owner.
   * @param ink - Inlay pigment. @param y - Relief. Each leaf is pointed at
   * both ends; emit triangles there rather than a quad with a collapsed edge. */
  const leaf = (
    jig: Frame,
    stem: number,
    length: number,
    width: number,
    sweep: number,
    name: string,
    ink: Paint,
    y: number,
  ) => {
    const steps = s.lod === 0 ? 6 : s.lod === 1 ? 4 : 2;
    const q = (j: number, side: number) => {
      const t = j / steps;
      return jig.point(
        sweep * t + side * width * Math.sin(Math.PI * t) * (0.8 + t * 0.4),
        y,
        stem + length * t,
      );
    };
    for (let j = 0; j < steps; j++) {
      const pts = [q(j, -1), q(j + 1, -1)];
      if (j + 1 < steps) pts.push(q(j + 1, 1));
      if (j > 0) pts.push(q(j, 1));
      s.skin(name, ink === "ink" ? "feather" : "petal", ink, up, pts);
    }
  };
  for (let i = 0; i < c.sprigs; i++) {
    const jig = new Frame([0, 0, z], (i * tau) / c.sprigs),
      k = key + ".sprig." + String(i);
    const base = Math.max(r * 0.7, f * 1.28),
      length = r * 0.972 - base,
      half = (r * 1.95) / c.sprigs;
    s.name(k, "feather", jig.point(0, 0, base));
    leaf(jig, base, length, half * 0.27, 0, k, "ink", 0.003);
    for (let j = 0; j < (s.lod === 0 ? 4 : s.lod === 1 ? 2 : 1); j++)
      for (const sign of [-1, 1]) {
        const t = j * 0.16;
        leaf(
          jig,
          base + t * length,
          length * 0.33,
          half * 0.17,
          sign * half * (0.85 - t * 0.6),
          k + (sign > 0 ? ".e" : ".w") + String(j),
          "ink",
          0.0035 + 0.00035 * j,
        );
      }
  }
  for (let i = 0; i < c.petals; i++) {
    const jig = new Frame([0, 0, z], (i * tau) / c.petals),
      k = key + ".petal." + String(i);
    const w = (1.28 * f) / c.petals;
    leaf(jig, f * 0.22, f * 0.68, w, 0, k, "ivory", 0.003);
    if (s.lod !== 2)
      for (const side of [-1, 1])
        leaf(
          jig,
          f * 0.38,
          f * 0.42,
          w * 0.44,
          side * w * 1.62,
          k + (side > 0 ? ".east" : ".west"),
          "ivory",
          0.004,
        );
    if (s.lod === 0) leaf(jig, f * 0.29, f * 0.53, w * 0.17, 0, k + ".vein", "rust", 0.005);
  }
  if (s.lod !== 2)
    for (let i = 0; i < c.bays * 3; i++) {
      // Three rays per bay at 1/3, 1 and 5/3 half-bay angles; the last
      // belongs to the next chord. Its signed angle from that chord is
      // -1/3, giving the same ray length as the first joint in this group.
      const fraction = ((i % 3) * 2 + 1) / 3,
        d = c.radius / Math.cos((fraction > 1 ? fraction - 2 : fraction) * p.angle),
        start = r + 0.008;
      const v = new Frame([0, 0, z], ((2 * i + 1) * p.angle) / 3);
      s.skin("tower.floor.seam." + String(i), "joint", "onyx", up, [
        v.point(-0.005, 0.001, start),
        v.point(0.005, 0.001, start),
        v.point(0.005, 0.001, d),
        v.point(-0.005, 0.001, d),
      ]);
    }
}

/** @param s - Current stock. @param p - Reference drum. The roof has an
 * independent spoke count and luminous quatrefoil. With no lamp, fine
 * etched compasses take the place of the overhead service opening. */
export function soffit(s: Stock, p: TowerPlan) {
  const { c, centreZ: z } = p,
    h = c.height;
  s.peel = true;
  for (let i = 0; i < c.beams; i++) {
    const f = new Frame([0, h, z], (tau * (i + 0.5)) / c.beams),
      r = c.radius;
    const w = Math.min(r * 0.167, (1.2 * r) / c.beams);
    s.skin("tower.ceiling.rib." + String(i), "beam", "shade", down, [
      f.point(-w, -0.04, r * 0.97),
      f.point(w, -0.04, r * 0.97),
      f.point(0, -0.04, r * 0.52),
    ]);
  }
  const l = c.radius * 0.297;
  if (c.arms) {
    const w = Math.min(0.19, 0.65 / c.arms) * l;
    for (let i = 0; i < c.arms; i++) {
      const frame = new Frame([0, h, z], (tau * i) / c.arms);
      const k = "tower.ceiling.arm." + String(i);
      for (const trim of [true, false]) {
        const r = w * (trim ? 1.17 : 1),
          y = trim ? -0.08 : -0.089;
        const t = trim ? "onyx" : "light",
          a = trim ? k + ".rim" : k;
        const pos = (u: number, v: number) => frame.point(u, y, v);
        s.skin(a, trim ? "frame" : "diffuser", t, down, [
          pos(-r, 0),
          pos(r, 0),
          pos(r, l),
          pos(-r, l),
        ]);
        const n = s.lod === 0 ? 14 : s.lod === 1 ? 8 : 4;
        const dot = (q: number) => pos(r * Math.cos(q), l + r * Math.sin(q));
        for (let j = 0; j < n; j++)
          s.skin(a, trim ? "frame" : "diffuser", t, down, [
            pos(0, l),
            dot((j * Math.PI) / n),
            dot(((j + 1) * Math.PI) / n),
          ]);
      }
    }
  } else if (s.lod !== 2) {
    for (let i = 0; i < c.bays; i++) {
      const f = new Frame([0, h, z], (tau * i) / c.bays);
      const dist = c.radius * 0.63,
        size = Math.min(c.radius * 0.24, dist * Math.sin(p.angle) * 0.9);
      const k = "tower.ceiling.compass." + String(i);
      for (let j = 0; j < 12; j++) {
        const ray = new Frame(f.point(0, -0.006, dist), (j * tau) / 12);
        s.skin(k, "trim", "gold", down, [
          ray.point(0, 0, size),
          ray.point(0.016, 0, size * 0.09),
          ray.point(-0.016, 0, size * 0.09),
        ]);
      }
    }
  }
  s.peel = false;
}

/** @param s - Current stock. @param p - Projection height and reach.
 * Stable indexed hashing keeps the same distribution at every LOD. The
 * luminous points are intentionally not physical obstacles or hidden stars
 * in a sky bitmap. The faint halo is omitted for distant inspection. */
export function field(s: Stock, p: TowerPlan) {
  const { c, centreZ } = p;
  if (!c.projection) return;
  const seed = (i: number) => {
    let x = Math.imul(i + c.seed, 0x9e3779b1);
    x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
    return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
  };
  s.name("tower.field", "projection", [0, c.height / 2, centreZ]);
  for (let i = 0; i < c.projection; i++) {
    const k = "tower.field.point." + String(i),
      u = i * 4,
      a = tau * seed(u),
      r = c.radius * c.spread * Math.sqrt(seed(u + 1));
    const y = c.height * (0.22 + seed(u + 2) * 0.6),
      size = 0.005 + 0.013 * seed(u + 3) ** 6;
    const point: Vec3 = [r * Math.sin(a), y, centreZ + r * Math.cos(a)];
    s.name(k, "mote", point);
    for (let j = 0; j < 4; j++) {
      const frame = new Frame(point, (j * tau) / 4);
      for (const side of [-1, 1]) {
        const ord = frame.dir(1, side, 1);
        const corners = (d: number) => [
          frame.point(d, 0, 0),
          frame.point(0, side * d, 0),
          frame.point(0, 0, d),
        ];
        s.skin(k, "mote", "sparkle", ord, corners(size));
        if (s.lod === 0) s.skin(k, "mote", "halo", ord, corners(size * 2.45));
      }
    }
  }
}
