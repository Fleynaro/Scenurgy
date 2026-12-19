import type { GalleryMesh, SurfaceRange } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";

/** One of the provider's three native geometry recipes. Surface quality is independent. */
export type Detail = 0 | 1 | 2;
/** Four trapezoid stations in local metres. v0 and v1 may meet at one end, never cross. */
export type Profile = readonly [
  u0: number,
  u1: number,
  v00: number,
  v01: number,
  v10: number,
  v11: number,
];
/** Matter rather than source image names; each paint is authored in this provider. */
// Gallery renders both sides. Derive per-face alpha from the nominal
// paired transmission instead of applying the same full opacity twice.
export const observationPaneOpacity = 0.22;
const stock = {
  // Refit-only paints. None of these keys is referenced by the separate
  // stand-alone MB2 level. The procedural PBR renderer supplies grain,
  // clear response and weathering in local metres rather than lightmaps.
  "refit-panel": { color: [0.59, 0.615, 0.645], roughness: 0.52, metallic: 0.26,
    stock: "metal", stockStrength: 0.28, weathering: 0.10 },
  "refit-panel-muted": { color: [0.535, 0.566, 0.601], roughness: 0.55, metallic: 0.30,
    stock:"metal", stockStrength: 0.26, weathering:0.11 },
  "refit-shoulder": { color:[0.465,0.499,0.534],roughness:0.50,metallic:0.40,stock:"metal",stockStrength:0.29,weathering:0.13 },
  "refit-gasket": { color:[0.180,0.196,0.223],roughness:0.70,metallic:0.15,stock:"enamel",stockStrength:0.25 },
  "refit-deck-joint": { color:[0.105,0.12,0.14],roughness:0.66,metallic:0.27,stock:"metal",stockStrength:0.16 },
  "refit-deck-edge": { color:[0.16,0.177,0.20],roughness:.43,metallic:.51,stock:"metal",stockStrength:.19 },
  "refit-polished-deck": { color:[0.122,0.138,0.160],roughness:0.235,metallic:0.63,stock:"metal",stockStrength:0.24,clearFinish:0.85,weathering:.13 },
  "refit-deck-plate": { color:[0.134,0.151,0.174],roughness:0.26,metallic:0.61,stock:"metal",stockStrength:0.24,clearFinish:0.78,weathering:.12 },
  "refit-diffuser": { color:[0.995,0.984,0.956],roughness:0.39,metallic:0.02,emission:2.56 },
  "refit-blue": { color:[0.36,0.58,0.98],roughness:0.42,metallic:0,emission:1.15 },
  apron: {
    color: [0.26, 0.3, 0.34],
    roughness: 0.64,
    metallic: 0.64,
    stock: "panel",
    stockStrength: 0.3,
    weathering: 0.28,
  },
  plate: {
    color: [0.18, 0.21, 0.25],
    roughness: 0.56,
    metallic: 0.6,
    stock: "metal",
    stockStrength: 0.35,
    weathering: 0.24,
  },
  grate: {
    color: [0.12, 0.15, 0.19],
    roughness: 0.72,
    metallic: 0.75,
    stock: "metal",
    stockStrength: 0.5,
  },
  sill: {
    color: [0.37, 0.3, 0.2],
    roughness: 0.71,
    metallic: 0.47,
    stock: "enamel",
    stockStrength: 0.4,
  },
  bulkhead: {
    color: [0.26, 0.31, 0.36],
    roughness: 0.62,
    metallic: 0.52,
    stock: "panel",
    stockStrength: 0.36,
    weathering: 0.21,
  },
  frame: {
    color: [0.09, 0.12, 0.16],
    roughness: 0.59,
    metallic: 0.68,
    stock: "metal",
    stockStrength: 0.25,
  },
  // These three cool-grey paints are independent procedural recipes.
  // Their rounded sRGB means follow surveyed albedo observations, not
  // the source image mapping, vertex lighting or artwork. The gallery
  // converts this sRGB input to linear before applying dynamic lights.
  "soffit-plate": { color: [0.303, 0.318, 0.356], roughness: 0.96, metallic: 0,
    stock: "panel", stockStrength: 0.28, weathering: 0.14 },
  "soffit-return": { color: [0.199, 0.209, 0.232], roughness: 0.97, metallic: 0,
    stock: "enamel", stockStrength: 0.32, weathering: 0.12 },
  "soffit-mount": { color: [0.267, 0.284, 0.325], roughness: 0.95, metallic: 0,
    stock: "metal", stockStrength: 0.24, weathering: 0.12 },
  "ledge-cap": { color: [0.31, 0.35, 0.40], roughness: 0.61, metallic: 0.49, stock: "metal", stockStrength: 0.27 },
  // Self-lit ceramic diffuser only. Gallery stage light budgeting is unchanged.
  "hangar-strip": { color: [0.82, 0.86, 0.9], roughness: 0.95, metallic: 0, emission: 0.56 },
  "panel-glass": { color: [0.025, 0.065, 0.075], roughness: 0.32, metallic: 0.15 },
  "observation-glass": { color: [0.35, 0.52, 0.64], roughness: 0.15, metallic: 0,
    opacity: 1 - Math.sqrt(1 - observationPaneOpacity) },
  "panel-pixel": { color: [0.24, 0.76, 0.60], roughness: 0.48, metallic: 0, emission: 0.77 },
  "gate-leaf": {
    color: [0.36, 0.42, 0.48],
    roughness: 0.53,
    metallic: 0.47,
    stock: "panel",
    stockStrength: 0.34,
    weathering: 0.1,
  },
  "cargo-olive": {
    color: [0.33, 0.39, 0.32],
    roughness: 0.63,
    metallic: 0.38,
    stock: "enamel",
    stockStrength: 0.54,
    weathering: 0.28,
  },
  "cargo-charcoal": {
    color: [0.29, 0.32, 0.36],
    roughness: 0.62,
    metallic: 0.4,
    stock: "panel",
    stockStrength: 0.43,
    weathering: 0.31,
  },
  conduit: {
    color: [0.35, 0.38, 0.42],
    roughness: 0.47,
    metallic: 0.69,
    stock: "metal",
    stockStrength: 0.5,
    weathering: 0.2,
  },
  diffuser: { color: [0.73, 0.79, 0.86], roughness: 0.95, metallic: 0, emission: 0.53 },
  light: { color: [0.69, 0.83, 0.94], roughness: 0.42, metallic: 0, emission: 0.7 },
} as const;
export type Paint = keyof typeof stock;
type Batch = { p: number[]; n: number[]; i: number[]; ranges: (SurfaceRange & { part: string })[] };
type Lift = (u: number, v: number, extrusion: number) => Vec3;

const difference = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Owns batches and a detail-independent structural contact stream.
 * Parts retain IDs even though PBR stock is shared across unrelated modules. */
export type PanelJoins = Readonly<{
  /** Exclude only the covered segment of a side return, not the facade itself. */
  lowU?: readonly [number, number];
  highU?: readonly [number, number];
  coveredBottom?: boolean;
  coveredTop?: boolean;
  coveredBack?: boolean;
}>;

export class Structure {
  private readonly batches = new Map<Paint, Batch>();
  readonly contact: number[] = [];

  /** Append one CCW face, skipping intentionally closed trapezoid tips.
   * A mathematical cross product detects a collapsed triangle before upload. */
  private tri(
    id: string,
    material: Paint,
    a0: Vec3,
    b0: Vec3,
    c0: Vec3,
    solid: boolean,
    shading?: readonly [Vec3, Vec3, Vec3],
  ) {
    // Validate in the representation actually uploaded. Two distinct
    // double-precision vertices may be the same after Float32 packing.
    const upload = ([x, y, z]: Vec3): Vec3 => [Math.fround(x), Math.fround(y), Math.fround(z)];
    const [a, b, c] = [upload(a0), upload(b0), upload(c0)] as const;
    if (![...a, ...b, ...c].every(Number.isFinite))
      throw new RangeError("Non-finite stock surface");
    const [ax, ay, az] = difference(b, a);
    const [bx, by, bz] = difference(c, a);
    const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    const len = Math.hypot(...n);
    if (len < 1e-10) return;
    let g = this.batches.get(material);
    if (!g) {
      g = { p: [], n: [], i: [], ranges: [] };
      this.batches.set(material, g);
    }
    const first = g.i.length;
    const i = g.p.length / 3;
    g.i.push(i, i + 1, i + 2);
    g.p.push(...a, ...b, ...c);
    const N = n.map((x) => x / len);
    if (shading) {
      for (const n of shading) {
        const d = Math.hypot(...n);
        if (!(d > 0) || !Number.isFinite(d)) throw new RangeError("Invalid smooth stock normal");
        g.n.push(n[0] / d, n[1] / d, n[2] / d);
      }
    } else g.n.push(...N, ...N, ...N);
    const last = g.ranges.at(-1);
    if (last?.part === id)
      g.ranges[g.ranges.length - 1] = { ...last, indexCount: last.indexCount + 3 };
    else
      g.ranges.push({
        part: id,
        slot: parseLocalId(id + "." + material, ""),
        firstIndex: first,
        indexCount: 3,
      });
    if (solid) this.contact.push(...a, ...b, ...c);
  }

  /** A construction-defined contact facet. Dynamic gameplay state is not
   * inferred from the installation of this stationary asset. */
  stockFace(id: string, paint: Paint, a: Vec3, b: Vec3, c: Vec3) {
    this.tri(id, paint, a, b, c, true);
  }

  /** Preserve the same validated Float32 contact surface when the Far
   * representation no longer draws the full authored radial section. */
  contactOnlyFace(a0: Vec3, b0: Vec3, c0: Vec3) {
    const upload = ([x, y, z]: Vec3): Vec3 => [Math.fround(x), Math.fround(y), Math.fround(z)];
    const a = upload(a0), b = upload(b0), c = upload(c0);
    if (![...a, ...b, ...c].every(Number.isFinite)) throw new RangeError("Non-finite contact face");
    const [ax, ay, az] = difference(b, a), [bx, by, bz] = difference(c, a);
    if (Math.hypot(ay*bz-az*by, az*bx-ax*bz, ax*by-ay*bx) < 1e-10)
      throw new RangeError("Degenerate contact face");
    this.contact.push(...a, ...b, ...c);
  }

  /** One triangle of decorative stock, explicitly separate from contact. */
  facet(id: string, paint: Paint, a: Vec3, b: Vec3, c: Vec3) {
    this.tri(id, paint, a, b, c, false);
  }

  /** Four CCW points on one decorative sweep patch. */
  panel(id: string, paint: Paint, a: Vec3, b: Vec3, c: Vec3, d: Vec3) {
    this.facet(id, paint, a, b, c);
    this.facet(id, paint, a, c, d);
  }

  /** One correctly wound curved triangle, including a welded fan tip. */
  curvedFace(id: string, paint: Paint, points: readonly [Vec3, Vec3, Vec3],
    normals: readonly [Vec3, Vec3, Vec3], solid = false) {
    this.tri(id, paint, points[0], points[1], points[2], solid, normals);
  }

  /** Smooth a curved stock patch with independent analytic vertex normals.
   * This changes illumination only, never the actual geometric silhouette
   * or the positions of stock, mount supports, or route clearances. */
  curvedPanel(
    id: string,
    paint: Paint,
    points: readonly [Vec3, Vec3, Vec3, Vec3],
    normals: readonly [Vec3, Vec3, Vec3, Vec3],
    solid = false,
  ) {
    const [a, b, c, d] = points,
      [na, nb, nc, nd] = normals;
    this.tri(id, paint, a, b, c, solid, [na, nb, nc]);
    this.tri(id, paint, a, c, d, solid, [na, nc, nd]);
  }

  /** Extrude a 2D profile behind its visible plane. flip selects the handedness
   * of its supplied lifting frame so the visual face always points outward. */
  prism(
    id: string,
    material: Paint,
    p: Profile,
    lift: Lift,
    depth: number,
    flip: boolean,
    solid = true,
    joins?: PanelJoins,
  ) {
    const [u, v, p0, p1, q0, q1] = p;
    if (!(v > u && p0 <= p1 && q0 <= q1 && depth > 0) || !p.every(Number.isFinite)) {
      throw new RangeError("Invalid bulkhead module profile: " + id + " " + p.join(","));
    }
    const a = (d: number) => lift(u, p0, d),
      b = (d: number) => lift(v, q0, d);
    const c = (d: number) => lift(v, q1, d),
      e = (d: number) => lift(u, p1, d);
    const F = [a(0), b(0), c(0), e(0)] as const;
    const B = [a(depth), b(depth), c(depth), e(depth)] as const;
    const q = (i: Vec3, j: Vec3, k: Vec3, l: Vec3) => {
      this.tri(id, material, i, flip ? k : j, flip ? j : k, solid);
      this.tri(id, material, i, flip ? l : k, flip ? k : l, solid);
    };
    q(F[0], F[1], F[2], F[3]);
    if (!joins?.coveredBack) q(B[3], B[2], B[1], B[0]);
    if (!joins?.coveredBottom) q(F[1], F[0], B[0], B[1]);
    const exposed = (lo: number, hi: number, cut?: readonly [number, number]) => {
      const spans: readonly (readonly [number, number])[] = cut
        ? [[lo, Math.min(hi, cut[0])], [Math.max(lo, cut[1]), hi]]
        : [[lo, hi]];
      return spans.filter(([start, end]) => end - start > 1e-8);
    };
    for (const [lo, hi] of exposed(q0, q1, joins?.highU))
      q(lift(v, hi, 0), lift(v, lo, 0), lift(v, lo, depth), lift(v, hi, depth));
    if (!joins?.coveredTop) q(F[3], F[2], B[2], B[3]);
    for (const [lo, hi] of exposed(p0, p1, joins?.lowU))
      q(lift(u, lo, 0), lift(u, hi, 0), lift(u, hi, depth), lift(u, lo, depth));
  }

  /** Convert only the requested representation into owned transferable draw arrays. */
  draws(): GalleryMesh[] {
    return Array.from(this.batches, ([key, g]) => ({
      part: "structure",
      material: "star-wars:mb2-structure-" + key,
      ...stock[key],
      positions: new Float32Array(g.p),
      normals: new Float32Array(g.n),
      indices: g.p.length / 3 <= 65536 ? new Uint16Array(g.i) : new Uint32Array(g.i),
      surfaces: g.ranges,
    }));
  }
}

/** A closed floor or catwalk module. Lateral boundaries can be angled while
 * thickness and top height remain consistent on both sides of a seam. */
export function deckModule(
  w: Structure,
  id: string,
  p: Profile,
  atY: number,
  paint: Paint,
  depth: number,
) {
  w.prism(id, paint, p, (u, v, d) => [u, atY - d, v], depth, true);
}

export type Plane = Readonly<{ axis: 0 | 2; at: number; sign: 1 | -1 }>;
/** Make a facade frame, with u along the bulkhead and positive d inside stock.
 * +X walls use the [Z, Y] order, whereas +Z walls use [X, Y]. */
export function wallLift(q: Plane, inset = 0): Lift {
  return q.axis === 0
    ? (u, v, d) => [q.at + (inset - d) * q.sign, v, u]
    : (u, v, d) => [u, v, q.at + (inset - d) * q.sign];
}
const flipped = ({ axis, sign }: Plane) => (axis === 0 ? -sign : sign) < 0;

/** Standalone structural casing. Depth never takes space from the surveyed
 * room. The optical-only raised battens and lenses have no contact or spoofed
 * surface at Far. Style changes are paint values, not copied UV maps. */
export function wallModule(
  w: Structure,
  id: string,
  p: Profile,
  plane: Plane,
  paint: Paint,
  depth: number,
  lod: Detail,
  joins?: PanelJoins,
) {
  w.prism(id, paint, p, wallLift(plane), depth, flipped(plane), true, joins);
  if (lod === 2) return;
  const [a, b, lowA, hiA, lowB, hiB] = p;
  const low = Math.max(lowA, lowB),
    high = Math.min(hiA, hiB),
    length = b - a;
  // Thin shims are only generated for architectural spans, not fragments.
  // Wider stock receives evenly fitted seams; this does not change the frame.
  if (high - low < 0.76 || length < 1.65) return;
  const n = Math.min(7, Math.floor(length / (lod === 0 ? 1.42 : 2.85)));
  for (let i = 0; i < n; i++) {
    const u = a + length * ((i + 1) / (n + 1));
    const foot = low + 0.1,
      head = high - 0.1;
    w.prism(
      id + ".rib." + i,
      "frame",
      [u - 0.026, u + 0.026, foot, head, foot, head],
      wallLift(plane, 0.019),
      0.019,
      flipped(plane),
      false,
    );
    if (lod === 0 && high - low > 1.45) {
      const v = foot + (head - foot) * 0.72;
      w.prism(
        id + ".marker." + i,
        "light",
        [u - 0.011, u + 0.011, v, v + 0.14, v, v + 0.14],
        wallLift(plane, 0.021),
        0.002,
        flipped(plane),
        false,
      );
    }
  }
}

/** Stock allowance is exterior to the finished Levels aperture. */
export const gateMargin = { jamb: 0.115, lintel: 0.16 } as const;

/** Two jambs and one lintel surround the clear rectangle. Stock thickness
 * extends out, never into the passage. Make the threshold separately. */
export function gateModule(
  w: Structure,
  id: string,
  q: Plane,
  u: number,
  atY: number,
  width: number,
  height: number,
  depth: number,
  lod: Detail,
  surroundDepth?: number,
) {
  const half = width / 2,
    edge = gateMargin.jamb,
    head = atY + height;
  const rect = (a: number, b: number, c: number, d: number): Profile => [a, b, c, d, c, d];
  if (surroundDepth !== undefined) {
    if (!(surroundDepth >= depth && depth > 0)) throw new RangeError("Invalid portal reveal depth");
    // A measured deep reveal has one inward face per jamb and at the soffit.
    // The adjacent panels supply the facades; do not add translucent seals,
    // extruded end caps or a second soffit on this same surface.
    const point = wallLift(q);
    const d = surroundDepth / 2, l = u - half, r = u + half;
    const face = (suffix: string, paint: Paint, a: Vec3, b: Vec3, c: Vec3, e: Vec3) => {
      const owner = id + "." + suffix;
      if (flipped(q)) {
        w.stockFace(owner, paint, a, c, b);
        w.stockFace(owner, paint, a, e, c);
      } else {
        w.stockFace(owner, paint, a, b, c);
        w.stockFace(owner, paint, a, c, e);
      }
    };
    face("left", "frame", point(l, atY, -d), point(l, atY, d), point(l, head, d), point(l, head, -d));
    face("right", "frame", point(r, atY, d), point(r, atY, -d), point(r, head, -d), point(r, head, d));
    face("header", "bulkhead", point(l, head, -d), point(l, head, d), point(r, head, d), point(r, head, -d));
    return;
  }
  const plane: Plane = { ...q, at: q.at + (q.sign * depth) / 2 };
  const put = (key: string, p: Profile, material: Paint, inset = 0, solid = true) =>
    w.prism(
      id + "." + key,
      material,
      p,
      wallLift(plane, inset),
      solid ? depth : inset,
      flipped(plane),
      solid,
    );
  put("left", rect(u - half - edge, u - half, atY, head), "frame");
  put("right", rect(u + half, u + half + edge, atY, head), "frame");
  put("header", rect(u - half - edge, u + half + edge, head, head + gateMargin.lintel), "bulkhead");
  if (lod !== 2) {
    put(
      "header.indicator",
      rect(u - 0.25, u + 0.25, head + 0.082, head + 0.102),
      "light",
      0.004,
      false,
    );
  }
}
/** Sloped stock links two finished levels. Local +v is travel direction,
 * +u is across, and a single yaw preserves hand and port phase. */
export type RampSpec = Readonly<{
  at: Vec3;
  heading: number;
  width: number;
  run: number;
  rise: number;
  depth: number;
}>;

/** Sweep the top from the near station to the far station at constant
 * pitch. The same stock supports industrial cowls and route surfaces;
 * calling the cowl a solid does not assert that it is walkable. */
function slopeStock(w: Structure, id: string, r: RampSpec, paint: Paint) {
  if (
    !r.at.every(Number.isFinite) ||
    ![r.heading, r.width, r.run, r.rise, r.depth].every(Number.isFinite) ||
    r.width <= 0 ||
    r.run <= 0 ||
    r.depth <= 0
  )
    throw new RangeError("Invalid sloping module profile");
  const c = Math.cos(r.heading),
    s = Math.sin(r.heading);
  const lift: Lift = (u, v, d) => [
    r.at[0] + u * c + v * s,
    r.at[1] + r.rise * (v / r.run) - d,
    r.at[2] - u * s + v * c,
  ];
  const half = r.width / 2;
  w.prism(id, paint, [-half, half, 0, r.run, 0, r.run], lift, r.depth, true);
  return { lift, half };
}

/** Nonwalkway cap: unmarked steel with a variable pitch and full backing. */
export function cowlModule(w: Structure, id: string, r: RampSpec) {
  slopeStock(w, id, r, "bulkhead");
}

/** A thin threshold bevel is drawn and collides on the same upward
 * face. Its endpoints sit on existing floor stock; do not emit a box with
 * hidden full-height end faces that would become a second step. */
export function thresholdBevelModule(w:Structure,id:string,r:RampSpec) {
  const {at,heading,width,run,rise}=r;
  if (![...at,heading,width,run,rise].every(Number.isFinite) || !(width>0&&run>0) || Math.abs(rise)>run*.35)
    throw new RangeError("Invalid threshold bevel");
  const c=Math.cos(heading),s=Math.sin(heading),h=width/2;
  const point=(u:number,v:number):Vec3=>[at[0]+u*c+v*s,at[1]+rise*v/run,at[2]-u*s+v*c];
  const a=point(-h,0),b=point(-h,run),d=point(h,0),e=point(h,run);
  w.stockFace(id,"sill",a,b,e);
  w.stockFace(id,"sill",a,e,d);
}

/** On the swept ramp, y(v) = first floor + rise * (v / run); brackets
 * follow this exact plane and never alter the collision/render level datum. */
export function rampModule(w: Structure, id: string, r: RampSpec, lod: Detail) {
  const { lift, half } = slopeStock(w, id, r, "plate");
  if (lod === 2) return;
  // Machine the inset safety channels continuously along the surface; no
  // invented flights of stairs or raised collision strips on the surveyed incline.
  for (const side of [-1, 1] as const) {
    const u = side * (half - 0.047);
    const edge = side < 0 ? "left" : "right";
    w.prism(
      id + ".channel." + edge,
      "frame",
      [u - 0.032, u + 0.032, 0, r.run, 0, r.run],
      (x, v, d) => lift(x, v, d - 0.025),
      0.025,
      true,
      false,
    );
    if (lod === 0 && r.run > 0.5) {
      const n = Math.min(10, Math.max(1, Math.floor(r.run / 0.48))),
        pad = r.run / (n + 1);
      for (let k = 1; k <= n; k++) {
        const v = k * pad;
        w.prism(
          id + ".register." + edge + ".n" + k,
          "sill",
          [u - 0.021, u + 0.021, v - 0.06, v + 0.06, v - 0.06, v + 0.06],
          (x, y, d) => lift(x, y, d - 0.028),
          0.003,
          true,
          false,
        );
      }
    }
  }
}
