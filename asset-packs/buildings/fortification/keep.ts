import type { Vec3 } from "@scenurgy/contracts";
import { arch, gateDrumRadius, towerSockets } from "./profile";
import type { Masonry } from "./solid";
const range = Array.from({ length: 16 }, (_, i) => (Math.PI * 2 * i) / 16);
const oct = (r: number, y: number, x = 0, z = 0, angles = range): Vec3[] =>
  angles.map((a) => [x + Math.sin(a) * r, y, z + Math.cos(a) * r]);
function drums(
  d: Masonry,
  id: string,
  x: number,
  z: number,
  r: number,
  foot: number,
  top: number,
  roof: number,
  round: boolean,
) {
  // The contact cylinder has the same sixteen structural facets at all LOD.
  // A square style uses the inscribed face envelope, not a second proxy.
  const angles = round ? range : [-Math.PI / 4, Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4];
  const ring = (w: number, y: number) => oct(w, y, x, z, angles);
  d.prism(id + ".plinth", "trim", ring(r * 1.02, foot), ring(r * 1.02, foot + 0.62));
  d.prism(id + ".body", "stone", ring(r, foot + 0.62), ring(r, top));
  if (d.lod < 2)
    for (let row = 0; row < Math.ceil((top - 0.7) / (d.lod === 0 ? 0.54 : 1.07)); row++) {
      const A = ring(r + 0.022, 0.49 + row * (d.lod === 0 ? 0.54 : 1.07)),
        B = ring(r + 0.022, Math.min(top - 0.165, 0.96 + row * (d.lod === 0 ? 0.54 : 1.07)));
      for (const [i, u] of A.entries()) {
        const j = (i + 1) % A.length,
          v = A[j],
          w = B[j],
          t = B[i];
        if (!v || !w || !t || w[1] - v[1] < 0.06) continue;
        const mix = (a: Vec3, b: Vec3, k: number): Vec3 => [
          a[0] * (1 - k) + b[0] * k,
          a[1] * (1 - k) + b[1] * k,
          a[2] * (1 - k) + b[2] * k,
        ];
        d.face(
          id + ".courses." + String(row) + "." + String(i),
          "stone",
          [mix(u, v, 0.04), mix(u, v, 0.96), mix(t, w, 0.96), mix(t, w, 0.04)],
          [u[0] + v[0] - 2 * x, 0, u[2] + v[2] - 2 * z],
          false,
          0.86 + d.random(row * 143 + i * 43) * 0.17,
        );
      }
    }
  const a = top - 0.16,
    b = top + 0.04;
  d.prism(id + ".crown", "trim", ring(r, a), ring(r * 1.065, b));
  if (roof) {
    const eaves = ring(r * 1.065, b);
    const tip: Vec3 = [x, top + roof, z];
    for (const [i, u] of eaves.entries()) {
      const v = eaves[(i + 1) % eaves.length];
      if (v)
        d.face(id + ".roof", "roof", [u, v, tip], [u[0] + v[0] - 2 * x, 0.55, u[2] + v[2] - 2 * z]);
    }
  } else {
    const rim = ring(r * 1.065, b),
      inside = ring(r * 0.82, b);
    for (const [i, u] of rim.entries()) {
      const j = (i + 1) % rim.length,
        v = rim[j],
        w = inside[j],
        t = inside[i];
      if (!v || !w || !t) continue;
      const high = (i % 2 === 0 ? d.p.crenel : 0) + d.p.parapet * 0.78;
      const base = [u, v, w, t];
      d.prism(
        id + ".guard." + String(i),
        "stone",
        base,
        base.map(([x, y, z]): Vec3 => [x, y + high, z]),
      );
    }
  }
}

/** @param d - Gatehouse, facing opposing streets on +Z/-Z. Its vault
 * must produce actual reveal triangles through the entire building,
 * not an alpha-black inset or a bounding box that seals the pass. */
export function gatehouse(d: Masonry) {
  const p = d.p,
    half = p.span * 0.5,
    z = p.length * 0.5,
    h = p.height;
  const hole = p.passWidth * 0.5,
    { spring, rise } = arch(p);
  const grade = (t: number) => p.rise * t;
  const floor = (x: number, t: number, y = 0): Vec3 => [x, grade(t) + y, 2 * z * t - z];
  const solid = (id: string, x0: number, x1: number, y0: number, y1: number) => {
    const ring = (y: number): Vec3[] => [
      floor(x0, 0, y),
      floor(x0, 1, y),
      floor(x1, 1, y),
      floor(x1, 0, y),
    ];
    const top: Vec3[] = [
      [x0, y1, -z],
      [x0, y1, z],
      [x1, y1, z],
      [x1, y1, -z],
    ];
    d.prism(id, "stone", ring(y0), top);
  };
  const slab = (y: number): Vec3[] => [
    [-half, y, -p.width * 0.5],
    [-half, y, p.width * 0.5],
    [half, y, p.width * 0.5],
    [half, y, -p.width * 0.5],
  ];
  d.prism("gate.walk", "trim", slab(h - 0.23), slab(h));
  const endClear = h - 0.23;
  solid("gate.jamb.west", -half, -hole, -p.foundation, endClear);
  solid("gate.jamb.east", hole, half, -p.foundation, endClear);
  // A ramped cobble threshold confronts native ground at both portals.
  // Do not stack a second contact or a coplanar trim face on the public
  // road. The street owns the centre, two stone strips own the reveals.
  function threshold(id: string, left: number, right: number) {
    const deck = (y: number): Vec3[] => [
      floor(left, 0, y),
      floor(left, 1, y),
      floor(right, 1, y),
      floor(right, 0, y),
    ];
    d.prism(id, "trim", deck(-0.27), deck(0));
  }
  if (p.throughWidth !== undefined) {
    const margin = p.throughWidth / 2;
    threshold("gate.threshold.west", -hole, -margin);
    threshold("gate.threshold.east", margin, hole);
  } else threshold("gate.threshold", -hole, hole);
  const arches = 14;
  const arc = (i: number) => {
    const theta = Math.PI - (Math.PI * i) / arches;
    return { x: hole * Math.cos(theta), y: spring + rise * Math.sin(theta) };
  };
  for (let i = 0; i < arches; i++) {
    const a = arc(i),
      b = arc(i + 1);
    const floorLevel = (t: number) => [floor(a.x, t, a.y), floor(b.x, t, b.y)] as const;
    const [c, o] = floorLevel(0),
      [q, r] = floorLevel(1);
    const above = (x: number, t: number): Vec3 => [x, endClear, t ? z : -z];
    const section = "gate.vault." + String(i);
    d.prism(
      section,
      "stone",
      [c, q, r, o],
      [above(a.x, 0), above(a.x, 1), above(b.x, 1), above(b.x, 0)],
    );
    if (d.lod < 2)
      for (const t of [0, 1]) {
        const away = t ? 1 : -1,
          p0 = a.x * 0.997,
          p1 = b.x * 0.997;
        const local = (x: number, y: number): Vec3 => [x, y + grade(t), away * (z + 0.045)];
        const low = (y: number) => y + 0.055;
        // Thin face voussoirs behind the true civil clearance.
        d.face(
          section + ".voussoir." + String(t),
          "trim",
          [
            local(p0, low(a.y)),
            local(p1, low(b.y)),
            local(b.x * 1.112, Math.min(endClear - grade(t) - 0.018, b.y + 0.25)),
            local(a.x * 1.112, Math.min(endClear - grade(t) - 0.018, a.y + 0.25)),
          ],
          [0, 0, away],
          false,
          0.92 + d.random(i * 15 + t) * 0.12,
        );
      }
  }
  const block = (side: number) => {
    const w = (half - hole) * 0.5;
    // Both roof drums stand beside, not on, the wall-walk. Sleepers from
    // the native curtains continue across the top with a clear 90° route.
    const rd = gateDrumRadius(p);
    const x = side * (hole + w),
      at = -p.width / 2 - rd - 0.045,
      top = h + p.capHeight;
    drums(d, "gate.tower." + String(side), x, at, rd, -p.foundation, top, p.roofRise, p.round);
    if (d.lod < 2) {
      for (let i = 0; i < Math.ceil((h - 0.7) / 0.45); i++) {
        const y = 0.24 + i * 0.45,
          extra = (i % 3) * 0.084;
        const zFace = z + 0.018;
        const x0 = side < 0 ? -half + extra : hole + 0.05 + extra,
          x1 = side < 0 ? -hole - 0.07 : half - 0.05;
        for (let j = 0; j < Math.ceil((x1 - x0) / 0.98); j++) {
          const a = x0 + j * 0.98,
            b = Math.min(x1, a + 0.94);
          if (b - a < 0.07) continue;
          d.face(
            "gate.course." + String(side) + "." + String(i) + "." + String(j),
            "stone",
            [
              [a, y, zFace],
              [b, y, zFace],
              [b, y + 0.397, zFace],
              [a, y + 0.397, zFace],
            ],
            [0, 0, 1],
            false,
            0.84 + d.random(i * 31 + j * 155 + side) * 0.2,
          );
        }
      }
    }
  };
  for (const side of [-1, 1]) block(side);
  for (const side of [-1, 1]) {
    const lo = side < 0 ? -p.width * 0.5 : p.width * 0.5 - 0.38;
    d.box("gate.walk.kerb." + String(side), "stone", -half, half, h, h + p.parapet, lo, lo + 0.38);
    const bays = Math.floor(p.span / p.bay);
    for (let i = 0; i < bays; i++) {
      const a = -half + ((i + 0.22) * p.span) / bays,
        b = -half + ((i + 0.72) * p.span) / bays;
      d.box(
        "gate.walk.coping." + String(side) + "." + String(i),
        "trim",
        a,
        b,
        h + p.parapet,
        h + p.parapet + p.crenel,
        lo,
        lo + 0.38,
      );
    }
  }
}

/** @param d - Level turning platform. Optional roof sits above generous
 * headroom on a courtyard-side drum. A true walk connects the radial axes. */
export function tower(d: Masonry) {
  const p = d.p,
    r = p.radius,
    h = p.height;
  const angles = p.round
    ? range
    : [-Math.PI / 4, Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4];
  const shape = (y: number) => oct(r, y, 0, 0, angles);
  d.prism("tower.foundation", "trim", shape(-p.foundation), shape(0.48));
  d.prism("tower.drum", "stone", shape(0.48), shape(h - 0.24));
  d.prism("tower.platform", "trim", shape(h - 0.24), shape(h));
  for (const [i, { yaw, reach }] of towerSockets(p).entries()) {
    const ori = (x: number, y: number, z: number): Vec3 => [
      x * Math.cos(yaw) + z * Math.sin(yaw),
      y,
      z * Math.cos(yaw) - x * Math.sin(yaw),
    ];
    const rect = (x0: number, x1: number, y: number, z0: number, z1: number) => [
      ori(x0, y, z0),
      ori(x0, y, z1),
      ori(x1, y, z1),
      ori(x1, y, z0),
    ];
    const w = p.width * 0.5;
    // Clip the neck's deck to the ACTUAL polygon of the tower. Where an
    // outer vertex crosses this mouth it introduces a cut line, so the
    // platform and neck share a boundary, not coplanar stone faces.
    const rim = shape(h).map(([x, , z]) => ({
      x: x * Math.cos(yaw) - z * Math.sin(yaw),
      z: x * Math.sin(yaw) + z * Math.cos(yaw),
    }));
    const profile = (x: number) => {
      let furthest = -Infinity;
      for (const [k, a] of rim.entries()) {
        const b = rim[(k + 1) % rim.length];
        if (!b || x < Math.min(a.x, b.x) - 1e-8 || x > Math.max(a.x, b.x) + 1e-8) continue;
        if (Math.abs(a.x - b.x) < 1e-8) furthest = Math.max(furthest, a.z, b.z);
        else furthest = Math.max(furthest, a.z + ((b.z - a.z) * (x - a.x)) / (b.x - a.x));
      }
      if (!Number.isFinite(furthest) || furthest >= reach) throw RangeError("Unfitted tower neck");
      return furthest;
    };
    const stops = [-w, ...rim.filter((v) => Math.abs(v.x) < w - 1e-7 && v.z > 0).map((v) => v.x), w]
      .sort((u, v) => u - v)
      .filter((x, k, a) => k === 0 || x - Number(a[k - 1]) > 1e-7);
    for (const [k, x] of stops.entries()) {
      const b = stops[k + 1];
      if (b === undefined) continue;
      const ring = (y: number): Vec3[] => [
        ori(x, y, profile(x)),
        ori(x, y, reach),
        ori(b, y, reach),
        ori(b, y, profile(b)),
      ];
      d.prism("tower.neck." + String(i) + "." + String(k), "stone", ring(-p.foundation), ring(h));
    }
    for (const side of [-1, 1]) {
      const x = side < 0 ? -w : w - 0.38;
      d.prism(
        "tower.neck.guard." + String(i) + "." + String(side),
        "trim",
        rect(x, x + 0.38, h, Math.max(profile(x), profile(x + 0.38)) - 0.08, reach),
        rect(x, x + 0.38, h + p.parapet, Math.max(profile(x), profile(x + 0.38)) - 0.08, reach),
      );
    }
  }
  const allowed = (x: number, z: number) =>
    towerSockets(p).every(({ yaw }) => {
      const along = x * Math.sin(yaw) + z * Math.cos(yaw),
        Across = x * Math.cos(yaw) - z * Math.sin(yaw);
      return along <= 0 || Math.abs(Across) > p.width * 0.5 + 0.26;
    });
  // The drum's rim is kept open where the necks land; no merlon can
  // obstruct these junctions, even on the smallest square platform.
  const rim = shape(h),
    inset = oct(r - 0.31, h, 0, 0, angles);
  for (const [i, a] of rim.entries()) {
    const j = (i + 1) % rim.length;
    const b = rim[j],
      c = inset[j],
      e = inset[i];
    if (!b || !c || !e) continue;
    const split = p.round ? 1 : 4;
    const put = (v: Vec3, w: Vec3, t: number): Vec3 => [
      v[0] * (1 - t) + w[0] * t,
      h,
      v[2] * (1 - t) + w[2] * t,
    ];
    for (let k = 0; k < split; k++) {
      const u = k / split,
        v = (k + 1) / split;
      const base = [put(a, b, u), put(a, b, v), put(e, c, v), put(e, c, u)];
      if (base.some((q) => !allowed(q[0], q[2]))) continue;
      const rise = p.parapet + ((i + k) % 2 ? p.crenel : 0);
      d.prism(
        "tower.rim." + String(i) + "." + String(k),
        "stone",
        base,
        base.map(([x, y, z]): Vec3 => [x, y + rise, z]),
      );
    }
  }
  const clear = r - p.width + 0.76 - 0.37;
  if (p.roofRise > 0 && clear > 0.92) {
    drums(
      d,
      "tower.upper",
      0,
      0,
      Math.min(r * 0.46, clear),
      h - 0.55,
      h + p.capHeight,
      p.roofRise,
      p.round,
    );
  } else if (p.roofRise > 0) {
    // Small towers get a raised open pavilion, never a solid stump across
    // the only wall-walk. The 2.3 m clear height applies at every LOD.
    const y = h + Math.max(p.capHeight, 2.48),
      rad = r * 0.78;
    for (const [i, q] of oct(rad * 0.83, h)
      .filter((_, i) => i % 4 === 2)
      .entries()) {
      if (!allowed(q[0], q[2])) continue;
      d.box(
        "tower.pavilion.post." + String(i),
        "wood",
        q[0] - 0.11,
        q[0] + 0.11,
        h,
        y,
        q[2] - 0.11,
        q[2] + 0.11,
      );
    }
    const cap = oct(rad, y);
    for (const [i, a] of cap.entries()) {
      const b = cap[(i + 1) % cap.length];
      if (b)
        d.face(
          "tower.pavilion.cover",
          "roof",
          [a, b, [0, y + p.roofRise, 0]],
          [a[0] + b[0], 0.75, a[2] + b[2]],
        );
    }
  }
}
