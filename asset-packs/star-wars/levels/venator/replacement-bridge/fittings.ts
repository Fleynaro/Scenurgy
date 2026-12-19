import type { Vec3 } from "@scenurgy/contracts";
import type { Paint } from "../bridge/identity";
import type { TowerStock } from "../bridge/stock";

/** Native comparison frame: X across the room, Y up, bow at negative Z.
 * Geometry is authored in metres; the reference materials in the
 * source are not imported. The pack's seeded alloy finish supplies the grain. */
const root = "bridge.fittings";
const holoZ = 9.9;
type UV = readonly [number, number];
type Role = Parameters<TowerStock["faceOf"]>[1];

/** Difference of two local points, also usable as an outward normal hint. */
function delta(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
/** A genuine arithmetic centroid, not the midpoint of two opposite vertices:
 * these valve and door sections include truncated corners. */
function mean(a: readonly Vec3[]): Vec3 {
  const p: [number, number, number] = [0, 0, 0];
  for (const v of a) {
    p[0] += v[0];
    p[1] += v[1];
    p[2] += v[2];
  }
  return [p[0] / a.length, p[1] / a.length, p[2] / a.length];
}
/** Create a closed convex presswork slab, in a caller-supplied face frame.
 * @param loop - Convex boundary, excluding the repeated closure vertex.
 * @param point - UV in metres, signed thickness from the face datum.
 * @param d - Half-thickness. Small bevels use a coplanar ring and a recessed centre.
 * The silhouette core is also its physical surface at every LOD. */
function slab(
  f: TowerStock,
  id: string,
  role: Role,
  paint: Paint,
  loop: readonly UV[],
  point: (u: number, v: number, t: number) => Vec3,
  d: number,
  solid: boolean,
  edged = false,
) {
  const outer = (s: number) => loop.map(([u, v]) => point(u, v, s));
  const A = outer(-d),
    B = outer(d),
    ca = mean(A),
    cb = mean(B),
    centre = mean([ca, cb]);
  f.name(id, role, centre);
  for (const [ring, cap] of [
    [A, ca],
    [B, cb],
  ] as const) {
    const n = delta(cap, centre);
    for (let i = 1; i < ring.length - 1; i++)
      f.faceOf(id, role, paint, n, ring[0]!, ring[i]!, ring[i + 1]!, undefined, solid);
  }
  for (let i = 0; i < A.length; i++) {
    const j = (i + 1) % A.length,
      n = delta(mean([A[i]!, A[j]!, B[i]!, B[j]!]), centre);
    f.faceOf(id, role, edged ? "rib" : paint, n, A[i]!, A[j]!, B[j]!, B[i]!, solid);
  }
}
/** A nested decorative pressing, as a separate narrow perimeter not a giant
 * repeated coplanar surface. The daylight aperture is never encroached on. */
function swage(
  f: TowerStock,
  id: string,
  loop: readonly UV[],
  point: (u: number, v: number, t: number) => Vec3,
  depth: number,
  thickness: number,
) {
  const uc = loop.reduce((a, p) => a + p[0], 0) / loop.length,
    vc = loop.reduce((a, p) => a + p[1], 0) / loop.length;
  const inner = (p: UV): UV => [p[0] * 0.91 + uc * 0.09, p[1] * 0.91 + vc * 0.09];
  const surf = (p: UV, d: number) => point(p[0], p[1], d);
  for (const side of [-1, 1]) {
    const n = delta(point(0, 0, side), point(0, 0, 0));
    const key = id + (side < 0 ? ".front" : ".back");
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i]!,
        b = loop[(i + 1) % loop.length]!;
      f.faceOf(
        key,
        "trim",
        "rib",
        n,
        surf(a, depth * side),
        surf(b, depth * side),
        surf(inner(b), (depth + thickness) * side),
        surf(inner(a), (depth + thickness) * side),
      );
    }
  }
}

/** Recessed fore/aft separator leaves, parked open in the reference. The
 * outer shoulders have a deep diagonal cut ending in two short chamfers. */
function pocketDoors(f: TowerStock, id: string, ante: boolean) {
  const z = ante ? 13.44 : 6.3,
    d = ante ? 0.065 : 0.084;
  // Span is measured from the inner vertical seal, not a bulkhead centre.
  const contour: readonly UV[] = ante
    ? [
        [1.17, -0.04],
        [2.7, -0.04],
        [3.1, 0.52],
        [3.1, 0.78],
        [2.33, 2.25],
        [2.28, 2.28],
        [1.17, 2.25],
      ]
    : [
        [3.96, -0.037],
        [7.88, -0.03],
        [8.16, 0.24],
        [8.24, 0.42],
        [8.21, 0.59],
        [7.24, 2.23],
        [7.07, 2.39],
        [6.83, 2.46],
        [3.96, 2.46],
      ];
  for (const s of [-1, 1]) {
    const leaf = id + (s < 0 ? ".port" : ".starboard"),
      point = (u: number, v: number, t: number): Vec3 => [s * u, v, z + t];
    slab(f, leaf, "leaf", "shell", contour, point, d, true, true);
    if (f.lod < 2) swage(f, leaf + ".edge", contour, point, d + 0.001, 0.006);
    if (f.lod === 0) {
      // The inset stamping has a sloping shoulder and a clipped heel. Paired
      // front/back pressings let the two neighbouring rooms read consistently.
      const recess: readonly UV[] = ante
        ? [
            [1.3, 0.16],
            [1.96, 0.16],
            [2.64, 0.77],
            [2.19, 1.93],
            [1.3, 1.93],
          ]
        : [
            [4.21, 0.18],
            [7.59, 0.18],
            [7.91, 0.54],
            [7.05, 2.06],
            [6.76, 2.19],
            [4.21, 2.19],
          ];
      swage(f, leaf + ".pressing", recess, point, d + 0.001, 0.0035);
    }
  }
}

/** Clip a convex silhouette against the nominal sill/ceiling so stowed stock
 * never pokes through the standalone room. The original diagonal leaves
 * extend along their track below the deck, but no visible part is lost. */
function clipY(loop: readonly UV[], limit: number, above: boolean): UV[] {
  const out: UV[] = [];
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i]!,
      b = loop[(i + 1) % loop.length]!;
    const test = (v: number) => (above ? v >= limit : v <= limit);
    if (test(a[1])) out.push(a);
    if (test(a[1]) !== test(b[1])) {
      const t = (limit - a[1]) / (b[1] - a[1]);
      out.push([a[0] + (b[0] - a[0]) * t, limit]);
    }
  }
  return out;
}
/** Paired diagonal closures at the three outer vestibule walls. Unlike
 * a conventional straight split, both halves travel normal to a 45° seam. */
function vestibuleDoors(f: TowerStock) {
  const top: readonly UV[] = [
    [-1.21, 2.37],
    [0.07, 3.66],
    [2.51, 1.26],
    [1.23, -0.04],
  ];
  const bottom: readonly UV[] = [
    [-2.49, 1.07],
    [-1.21, 2.37],
    [1.23, -0.04],
    [-0.05, -1.34],
  ];
  const mounts = [
    ["rear", (u: number, v: number, t: number): Vec3 => [u, v, 18.486 + t]],
    ["left", (u: number, v: number, t: number): Vec3 => [-2.585 + t, v, 16.02 - u]],
    ["right", (u: number, v: number, t: number): Vec3 => [2.585 - t, v, 16.02 - u]],
  ] as const;
  for (const [k, p] of mounts)
    for (const [kind, source, sgn] of [
      ["lower", bottom, -1],
      ["upper", top, 1],
    ] as const) {
      const id = root + ".doors." + k + "." + kind;
      // Keep a 12 mm shadow seal instead of overlapping the two faces.
      const inset = source.map(([u, y]): UV => [u + sgn * 0.0043, y + sgn * 0.0043]);
      const clipped = clipY(clipY(inset, -0.02, true), 2.43, false);
      slab(f, id, "leaf", kind === "upper" ? "shell" : "deck", clipped, p, 0.085, true, true);
      if (f.lod < 2) swage(f, id + ".perimeter", clipped, p, 0.086, 0.005);
    }
}
/** A ring of revolution with labelled stock bands. Inner radii may shrink
 * in successive steps (the projector dish is genuinely recessed). Ring
 * areas are not closed by coincident caps. */
type Station = readonly [radius: number, height: number, paint: Paint];
function turn(
  f: TowerStock,
  id: string,
  role: Role,
  stations: readonly Station[],
  sides: number,
  pos: (r: number, h: number, t: number) => Vec3,
  solid = false,
) {
  const centre = (h: number) => pos(0, h, 0);
  for (let i = 0; i < stations.length - 1; i++) {
    const [ra, ha, tone] = stations[i]!,
      [rb, hb] = stations[i + 1]!;
    if (ra === 0 && rb === 0) continue;
    const k = id + ".band" + i;
    for (let j = 0; j < sides; j++) {
      const a = (j * 2 * Math.PI) / sides,
        b = ((j + 1) * 2 * Math.PI) / sides,
        m = (a + b) * 0.5;
      const A = pos(ra, ha, a),
        B = pos(ra, ha, b),
        C = pos(rb, hb, b),
        D = pos(rb, hb, a);
      // A revolution profile described bottom-to-top has outward normal
      // dH * radial - dR * axial, even on inward-turning top shoulders.
      const unit = delta(pos(1, 0, m), centre(0)),
        up = delta(centre(1), centre(0));
      const n: Vec3 = [
        unit[0] * (hb - ha) - up[0] * (rb - ra),
        unit[1] * (hb - ha) - up[1] * (rb - ra),
        unit[2] * (hb - ha) - up[2] * (rb - ra),
      ];
      if (!ra) f.faceOf(k, role, tone, n, A, D, C, undefined, solid);
      else if (!rb) f.faceOf(k, role, tone, n, A, B, D, undefined, solid);
      else f.faceOf(k, role, tone, n, A, B, C, D, solid);
    }
  }
}
const polar = (r: number, h: number, t: number): Vec3 => [
  r * Math.sin(t),
  h,
  holoZ + r * Math.cos(t),
];

/** Deck plate, narrowed shaft and four stepped rings around a shallow
 * inset map face. This is a physical table, not a blue floating hologram. */
function projectorTable(f: TowerStock) {
  const id = root + ".holo.base";
  f.name(id, "plinth", [0, 0, holoZ]);
  const profile: readonly Station[] = [
    [0, -0.012, "rib"],
    [0.532, -0.012, "rib"],
    [0.48, 0.117, "panel"],
    [0.48, 0.565, "rib"],
    [0.662, 0.565, "bevel"],
    [0.682, 0.582, "rib"],
    [0.67, 0.708, "bevel"],
    [0.646, 0.719, "shell"],
    [0.515, 0.798, "rib"],
    [0.481, 0.84, "bevel"],
    [0.43, 0.84, "rib"],
    [0.415, 0.796, "panel"],
    [0.16, 0.721, "matte"],
    [0, 0.721, "matte"],
  ];
  // Fixed support and dish silhouette also keep shoulder collision
  // deterministic irrespective of LOD. Higher tiers add only surface stock.
  turn(f, id, "plinth", profile, 20, polar, true);
  if (f.lod < 2) {
    // Rounded radial keys along the bevel are the tiny opposed breaks in
    // the accessory rim; the console sub-builder owns the separate keypad.
    const n = f.lod === 0 ? 16 : 8;
    for (let j = 0; j < n; j++) {
      const t = (2 * Math.PI * j) / n,
        r = 0.627;
      const k = id + ".rim" + j;
      const point = (u: number, v: number, t0: number): Vec3 => [
        (r + v) * Math.sin(t) + u * Math.cos(t),
        0.733 - v * 0.48 + t0,
        holoZ + (r + v) * Math.cos(t) - u * Math.sin(t),
      ];
      slab(
        f,
        k,
        "trim",
        "rib",
        [
          [-0.012, -0.026],
          [0.012, -0.026],
          [0.012, 0.025],
          [-0.012, 0.025],
        ],
        point,
        0.002,
        false,
      );
    }
  }
}

/** Outer cone, underside reflector and the six scalloped tabs. Seven lens
 * inserts (three large/four small) are actually present, rather than a
 * symmetric ring of decoration by guesswork. */
function projectorCrown(f: TowerStock) {
  const id = root + ".holo.crown";
  f.name(id, "crown", [0, 2.5, holoZ]);
  const wall: readonly Station[] = [
    [0, 2.563, "matte"],
    [0.15, 2.563, "rib"],
    [0.42, 2.65, "panel"],
    [0.57, 2.67, "rib"],
    [0.67, 2.76, "panel"],
    [0.79, 2.96, "panel"],
    [0.86, 3.04, "matte"],
    [0.98, 2.76, "rib"],
    [1.13, 2.49, "rib"],
    [1.2, 2.478, "bevel"],
    [1.209, 2.5, "shell"],
    [0.887, 3.089, "rib"],
    [0, 3.089, "rib"],
  ];
  const n = f.lod === 0 ? 32 : f.lod === 1 ? 20 : 14;
  turn(f, id + ".reflector", "housing", wall, n, polar);
  const tabs = [
    [-180, 17, 1.905],
    [-68, 17, 1.905],
    [68, 17, 1.905],
    [0, 24, 2.199],
    [-124, 15, 2.199],
    [124, 15, 2.199],
  ] as const;
  const rad = Math.PI / 180;
  for (let i = 0; i < tabs.length; i++) {
    const [ang, width, low] = tabs[i]!,
      t0 = ang * rad;
    const along = (x: number, r: number, y: number) => polar(r, y, (ang + width * x) * rad);
    const lower = (x: number) => low + (Math.max(0, Math.abs(x) - 0.63) / 0.37) * (2.47 - low);
    const edges = [-1, -0.63, 0, 0.63, 1];
    const k = id + ".hood" + i;
    f.name(k, "crown", polar(1.17, (low + 2.49) * 0.5, t0));
    for (let j = 0; j < edges.length - 1; j++) {
      const a = edges[j]!,
        b = edges[j + 1]!,
        ta = lower(a),
        tb = lower(b),
        n0 = delta(along((a + b) * 0.5, 1, 0), polar(0, 0, 0));
      f.faceOf(
        k,
        "crown",
        "shell",
        n0,
        along(a, 1.201, 2.485),
        along(b, 1.201, 2.485),
        along(b, 1.196, tb),
        along(a, 1.196, ta),
      );
      f.faceOf(
        k,
        "crown",
        "rib",
        delta([0, 0, 0], n0),
        along(a, 1.13, 2.485),
        along(b, 1.13, 2.485),
        along(b, 1.122, tb),
        along(a, 1.122, ta),
      );
      f.faceOf(
        k,
        "crown",
        "bevel",
        [0, -1, 0],
        along(a, 1.196, ta),
        along(b, 1.196, tb),
        along(b, 1.122, tb),
        along(a, 1.122, ta),
      );
    }
  }
  for (const [i, deg] of [-180, -68, 68, -124, 124, -14, 14].entries()) {
    const t = deg * rad,
      large = i < 3,
      rr = large ? 0.207 : 0.116,
      h = large ? 2.208 : 2.448,
      r = large ? 1.066 : 1.088;
    // Lens discs face the space above the table, not the roof or the player;
    // no fabricated volumetric cone when the reference only has emitters.
    const pos = (radius: number, travel: number, theta: number): Vec3 => [
      (r - travel) * Math.sin(t) + radius * Math.cos(theta) * Math.cos(t),
      h + radius * Math.sin(theta),
      (r - travel) * Math.cos(t) + holoZ - radius * Math.cos(theta) * Math.sin(t),
    ];
    const p: readonly Station[] = [
      [rr, -0.069, "panel"],
      [rr, 0.012, "bevel"],
      [rr * 0.88, 0.023, "rib"],
      [rr * 0.82, 0.023, "lamp"],
      [rr * 0.69, 0.05, "lamp"],
      [0, 0.06, "lamp"],
    ];
    turn(f, id + ".lens" + i, "lamp", p, f.lod === 0 ? 16 : f.lod === 1 ? 12 : 8, pos);
  }
}

/** Three small low-set sockets; no duplicate command pad is installed at
 * the top of the control post. XY is the circular face, axial Z is depth. */
function servicePorts(f: TowerStock) {
  const anchors = [
    [-2.04, 13.139, 1],
    [-2.04, 13.716, -1],
    [4.3, 5.943, 1],
  ] as const;
  for (const [i, [x, z, sign]] of anchors.entries()) {
    const id = root + ".ports.socket" + i;
    const pos = (r: number, h: number, t: number): Vec3 => [
      x + r * Math.cos(t),
      0.24 + r * Math.sin(t),
      z + sign * h,
    ];
    f.name(id, "housing", pos(0, 0.086, 0));
    const s: readonly Station[] = [
      [0, 0, "rib"],
      [0.088, 0, "bevel"],
      [0.088, 0.172, "rib"],
      [0, 0.172, "rib"],
    ];
    turn(f, id, "housing", s, f.lod === 0 ? 12 : 8, pos);
    if (f.lod < 2)
      turn(
        f,
        id + ".socket",
        "collar",
        [
          [0.07, -0.001, "rib"],
          [0.046, -0.002, "bevel"],
          [0.04, -0.004, "matte"],
          [0, -0.004, "matte"],
        ],
        12,
        pos,
      );
  }
}
type SeatFrame = (forward: number, height: number, across: number) => Vec3;
/** Six-foot low pedestal, thin centre post and a one-piece curved bucket.
 * The height is relative to the recessed floor, not the command walkway.
 * @param point - Local forward/height/right in metres; the forward direction
 * points to that seat's corresponding screen rather than always to ship bow. */
function operatorChair(f: TowerStock, id: string, point: SeatFrame, seed: number) {
  f.name(id, "housing", point(0, 0, 0));
  const arm = (r: number, h: number, t: number) => point(r * Math.cos(t), h, r * Math.sin(t));
  // Stable support stock; its outer radius stays below the ends of the feet.
  f.drum(id + ".base", "plinth", "rib", point(0, 0.026, 0), "y", 0.071, [0.099, 0.084], 8, true);
  f.drum(id + ".spindle", "pipe", "bevel", point(0, 0.09, 0), "y", 0.382, [0.039, 0.039], 8, true);
  for (let j = 0; j < 6; j++) {
    const t = (j * Math.PI) / 3 + Math.PI / 6,
      key = id + ".foot" + j;
    const foot = (d: number, w: number, h: number) =>
      point(
        d * Math.cos(t) - w * Math.sin(t),
        0.078 - (0.057 * (d - 0.042)) / 0.246 + h,
        d * Math.sin(t) + w * Math.cos(t),
      );
    const shoe: readonly UV[] = [
      [0.042, -0.03],
      [0.256, -0.024],
      [0.288, -0.011],
      [0.288, 0.011],
      [0.256, 0.024],
      [0.042, 0.03],
    ];
    slab(f, key, "frame", "rib", shoe, foot, 0.021, true);
    if (f.lod === 0) {
      const shoeAt = arm(0.269, 0.02, t);
      f.drum(
        key + ".pad",
        "cap",
        "matte",
        [shoeAt[0], shoeAt[1] - 0.02, shoeAt[2]],
        "y",
        0.02,
        [0.03, 0.024],
        6,
      );
    }
  }
  // Sweep a softened cross section over the seat/seatback bend. Thick
  // cuboids would intersect at the lumbar turn and lose the molded U profile.
  const path = [
    [-0.123, 0.956, 0.182],
    [-0.126, 0.925, 0.218],
    [-0.126, 0.864, 0.232],
    [-0.126, 0.63, 0.232],
    [-0.118, 0.567, 0.232],
    [-0.095, 0.531, 0.232],
    [-0.05, 0.498, 0.232],
    [0.018, 0.475, 0.232],
    [0.11, 0.474, 0.232],
    [0.21, 0.474, 0.228],
    [0.249, 0.476, 0.21],
  ] as const;
  const rings: Vec3[][] = [],
    centres: Vec3[] = [];
  for (const [i, [df, h, w]] of path.entries()) {
    const pre = path[Math.max(0, i - 1)]!,
      post = path[Math.min(path.length - 1, i + 1)]!;
    const dist = Math.hypot(post[0] - pre[0], post[1] - pre[1]);
    const nf = -(post[1] - pre[1]) / dist,
      nh = (post[0] - pre[0]) / dist;
    const thick = 0.026,
      b = 0.011;
    const section: readonly UV[] = [
      [-w + b, -thick],
      [w - b, -thick],
      [w, -thick + b],
      [w, thick - b],
      [w - b, thick],
      [-w + b, thick],
      [-w, thick - b],
      [-w, -thick + b],
    ];
    rings.push(section.map(([x, v]) => point(df + nf * v, h + nh * v, x)));
    centres.push(point(df, h, 0));
  }
  for (let i = 0; i < rings.length - 1; i++) {
    const A = rings[i]!,
      B = rings[i + 1]!,
      centre = mean([centres[i]!, centres[i + 1]!]);
    for (let j = 0; j < A.length; j++) {
      const s = (j + 1) % A.length,
        quad = [A[j]!, A[s]!, B[s]!, B[j]!] as const;
      const paint = j === 4 ? "panel" : j === 0 ? "matte" : "rib";
      f.faceOf(
        id + (i < 6 ? ".back" : ".pan"),
        "panel",
        paint,
        delta(mean(quad), centre),
        ...quad,
        true,
      );
    }
  }
  for (const i of [0, rings.length - 1]) {
    const a = rings[i]!,
      centre = centres[i]!,
      n = delta(centre, centres[i === 0 ? 1 : i - 1]!);
    for (let j = 1; j < a.length - 1; j++)
      f.faceOf(
        id + (i === 0 ? ".back" : ".pan"),
        "panel",
        "rib",
        n,
        a[0]!,
        a[j]!,
        a[j + 1]!,
        undefined,
        true,
      );
  }
  // The little mounting collar below the pan sits in the shade and can be
  // omitted in the far representation; never remove a whole backrest.
  if (f.lod < 2) {
    f.drum(
      id + ".pivot",
      "collar",
      seed % 5 === 0 ? "rib" : "panel",
      point(0, 0.406, 0),
      "y",
      0.041,
      [0.06, 0.073],
      10,
    );
  }
}
/** Use one builder, one identified installation per actual console. The
 * opposed inner pair face each other; the forward pair face diagonal desks. */
function crewSeats(f: TowerStock, seed: number) {
  f.name(root + ".seats", "bay", [0, -1.68, 1.3]);
  const chairs = [
    ["outer0", 2.305, 1.319, 1, 0],
    ["outer1", 2.305, 2.902, 1, 0],
    ["outer2", 2.305, 4.488, 1, 0],
    ["inner0", 1.488, 0.393, 0, 1],
    ["inner1", 1.49, 2.382, 0, -1],
    ["forward", 1.666, -1.106, 0.819, -0.574],
  ] as const;
  for (const sign of [-1, 1]) {
    const group = root + ".seats." + (sign < 0 ? "port" : "starboard");
    f.name(group, "well", [sign * 2, -1.68, 1.3]);
    for (const [key, x, z, fx, fz] of chairs) {
      const x0 = sign * x,
        dx = sign * fx,
        dist = Math.hypot(dx, fz);
      const seat: SeatFrame = (d, h, u) => [
        x0 + (dx * d - fz * u) / dist,
        h - 1.68,
        z + (fz * d + dx * u) / dist,
      ];
      operatorChair(f, group + "." + key, seat, seed);
    }
  }
}

/** Furnish the reference bridge, not the Venator exterior. Individual
 * leaves, each chair, both projector assemblies and three service sockets
 * keep stable semantic identities after surface batching.
 * @param yard - Room-owned fabricator. Source coordinates are used directly.
 * @param seed - Deterministic near-only hardware patina; never moves a prop. */
export function buildFittings(yard: TowerStock, seed = 1): void {
  yard.name(root, "bay", [0, 0, 6.3]);
  yard.name(root + ".doors", "frame", [0, 0, 13.44]);
  pocketDoors(yard, root + ".doors.divider", false);
  pocketDoors(yard, root + ".doors.ante", true);
  vestibuleDoors(yard);
  yard.name(root + ".holo", "plinth", [0, 0, holoZ]);
  projectorTable(yard);
  projectorCrown(yard);
  yard.name(root + ".ports", "bay", [0, 0, 13.44]);
  servicePorts(yard);
  crewSeats(yard, seed);
}
