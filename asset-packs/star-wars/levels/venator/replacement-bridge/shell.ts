import type { Vec3 } from "@scenurgy/contracts";
import type { BridgeRole, Paint } from "../bridge/identity";
import type { TowerStock } from "../bridge/stock";

/** Native glTF world metres, after applying both parent transforms. The forward
 * visor looks toward −Z, the command room is aft at +Z, and the deck top is Y=0.
 * A pane is a physical opening: no opaque background quad lies behind it. */
type Quad = readonly [Vec3, Vec3, Vec3, Vec3];
type Pair = readonly [number, number];
type PointMap = (p: Vec3) => Vec3;
const up = [0, 1, 0] as const,
  rt = [1, 0, 0] as const;
const root = "bridge.shell";

/** Work in metres throughout, including reveal depths and rounded corner radii. */
const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const minus = (a: Vec3, b: Vec3): Vec3 => add(a, b, -1);
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, minus(b, a), t);
const unit = (a: Vec3) => mul(a, 1 / Math.hypot(...a));
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(x, b));
/** Fail explicitly when a malformed feature references a missing station. */
function need<T>(value: T | undefined): T {
  if (value === undefined) throw new RangeError("Missing Venator shell station");
  return value;
}
function quadAt(f: (i: number) => Vec3): Quad {
  return [f(0), f(1), f(2), f(3)];
}
function centre(q: Quad): Vec3 {
  return mul(add(add(q[0], q[1]), add(q[2], q[3])), 0.25);
}

/** Plane segment of a solid plate with two distinct skins. Adjacent spans share
 * the exact same four corner stations and so do not allocate coincident seam caps. */
function doubleSkin(
  y: TowerStock,
  id: string,
  role: BridgeRole,
  paint: Paint,
  q: Quad,
  inset: PointMap,
  out: Vec3,
  backPaint: Paint = paint,
) {
  y.faceOf(id, role, paint, out, ...q);
  y.faceOf(
    id,
    role,
    backPaint,
    mul(out, -1),
    inset(q[0]),
    inset(q[1]),
    inset(q[2]),
    inset(q[3]),
    true,
  );
}

/** A rounded trapezoid, stored by only four theoretical corners. Quadratic
 * fillets reproduce the milled window corners with a chosen radius; detail level
 * changes the arc sampling, never the number, pitch, position or pitch angle of panes.
 * The outer edge stays a continuous watertight shared four-sided panel boundary. */
function aperture(
  y: TowerStock,
  id: string,
  bound: Quad,
  cut: Quad,
  out: Vec3,
  inset: PointMap,
  radius: number,
  section: "bow" | "wing",
) {
  y.name(id, "window", centre(cut));
  const mid = centre(cut),
    bands = ["sill", "jamb", "crown", "jamb"] as const;
  const n = y.lod === 0 ? 4 : y.lod === 1 ? 2 : 1;
  // The survey describes the pane itself, not the surrounding machined rebate.
  // Grow the pressure socket outward around this contour; shaving the glass to
  // fit the gasket instead loses up to 14% of its visible projected area.
  const rebateAt = (p: Vec3) =>
    add(add(p, minus(p, mid), 0.034 / Math.max(0.25, Math.hypot(...minus(p, mid)))), out, 0.009);
  const glassAt = (p: Vec3) => add(p, out, 0.011);
  const corners: Vec3[][] = [];
  for (let j = 0; j < 4; j++) {
    const c = need(cut[j]),
      before = need(cut[(j + 3) % 4]),
      after = need(cut[(j + 1) % 4]);
    const a = add(c, unit(minus(before, c)), radius),
      b = add(c, unit(minus(after, c)), radius);
    corners[j] = Array.from({ length: n + 1 }, (_, k) => {
      const t = k / n;
      return mix(mix(a, c, t), mix(c, b, t), t);
    });
  }
  const cap = glassAt(mid); // centre only; the true glass contour carries edge rounding.
  for (let j = 0; j < 4; j++) {
    const current = need(corners[j]),
      next = need(corners[(j + 1) % 4]);
    for (let k = 0; k <= n; k++) {
      const ca = need(current[k]),
        cb = k === n ? need(next[0]) : need(current[k + 1]);
      const a = rebateAt(ca),
        b = rebateAt(cb);
      const o = need(bound[j]),
        p = need(bound[(j + 1) % 4]),
        role = need(bands[j]),
        sid = id + ".field." + String(j);
      // The arcs triangulate against their outer corner. Collinear virtual frame
      // corners must never become duplicate vertices of a zero-area quad.
      if (k === n) doubleSkin(y, sid, role, "shell", [a, o, p, b], inset, out, "shell");
      else {
        y.faceOf(sid, role, "shell", out, a, o, b);
        y.faceOf(sid, role, "shell", mul(out, -1), inset(a), inset(o), inset(b), undefined, true);
      }
      const toward = minus(mid, mix(a, b, 0.5));
      // The bulkhead stock flares into a dark machined race. Only its perimeter
      // carries this dark rubber: the middle remains optically open to outside.
      const ga = glassAt(ca),
        gb = glassAt(cb);
      y.faceOf(
        id + ".reveal",
        "jamb",
        y.lod === 2 ? "rib" : "panel",
        toward,
        inset(a),
        inset(b),
        b,
        a,
        true,
      );
      y.faceOf(id + ".gasket", "seal", "matte", out, a, b, gb, ga);
      if (y.lod < 2) {
        const ia = inset(a),
          ib = inset(b);
        const va = mix(ia, a, 0.24),
          vb = mix(ib, b, 0.24);
        y.faceOf(
          id + ".fillet",
          "trim",
          "bevel",
          toward,
          add(va, unit(toward), 0.0025),
          add(vb, unit(toward), 0.0025),
          add(mix(ib, b, 0.29), unit(toward), 0.0025),
          add(mix(ia, a, 0.29), unit(toward), 0.0025),
        );
      }
      // A real two-sided sheet. Outward and cabin rays hit opposite skins; leave
      // the rear 22 mm from the first surface as measured on the source section.
      const inside = mul(out, -0.022);
      y.faceOf(id + ".glass", "pane", "glass", out, cap, ga, gb, undefined, true);
      y.faceOf(
        id + ".glass",
        "pane",
        "glass",
        mul(out, -1),
        add(cap, inside),
        add(ga, inside),
        add(gb, inside),
      );
    }
  }
  // Faceted clips have no corresponding anonymous decorative mesh: stable part
  // names and slot ownership survive swapping between Near, Mid and Far.
  if (y.lod === 0 && section === "bow") {
    for (const j of [0, 2]) {
      const o = need(bound[j]),
        a = need(cut[j]),
        where = mix(inset(a), inset(o), 0.46);
      y.beam(
        id + ".latch." + String(j),
        "collar",
        "rib",
        where,
        add(where, minus(need(bound[(j + 1) % 4]), o), 0.045),
        0.024,
        0.018,
      );
    }
  }
}

/** Five distinct panes on the starboard half of the nine-pane visor.
 * Columns: bottom/top y; left/right intersections of the long straight sides
 * in the local tangent axis at bottom then top; radial intercept and downward
 * pitch (r=b−m*y). These are survey dimensions, NOT vertices or source triangles.
 * The alternating wide-bottom / wide-top pattern and shorter ±40° panes are
 * unmistakable in the reference; a uniform ring of windows loses its likeness. */
const forwardSections = [
  [1.277, 2.284, -1.027, 1.027, -0.507, 0.507, 5.455, 0.557],
  [1.286, 2.272, -0.212, 0.497, -0.518, 0.803, 5.554, 0.607],
  [1.246, 2.075, -0.772, 0.877, -0.317, 0.422, 5.309, 0.466],
  [1.284, 2.283, -0.388, 0.318, -0.718, 0.648, 5.488, 0.577],
  [1.298, 2.262, -0.953, 1.125, -0.392, 0.564, 5.487, 0.577],
] as const;

/** Tangent coordinates make the mirrored panes true mirrors instead of rotating
 * the readable sequence. Each surveyed facet is tilted back, not a vertical box. */
function glassEdge(sector: number, height: number, end: 0 | 1): Vec3 {
  const d = need(forwardSections[Math.abs(sector)]),
    a = (sector * Math.PI) / 9;
  const j = sector < 0 ? 1 - end : end,
    t = (height - d[0]) / (d[1] - d[0]);
  const start = j === 0 ? d[2] : d[3],
    top = j === 0 ? d[4] : d[5];
  const u = (sector < 0 ? -1 : 1) * (start + (top - start) * t),
    r = d[6] - d[7] * height;
  return [r * Math.sin(a) + u * Math.cos(a), height, -r * Math.cos(a) + u * Math.sin(a)];
}
function glassOf(i: number): Quad {
  const d = need(forwardSections[Math.abs(i)]);
  return [
    glassEdge(i, d[0], 0),
    glassEdge(i, d[0], 1),
    glassEdge(i, d[1], 1),
    glassEdge(i, d[1], 0),
  ];
}
/** Bisect each *measured* adjacent clear aperture, not 20° sectors of equal width.
 * Boundary stations lean opposite ways on successive windows, as on the original.
 * First/last station tail back 0.60 m along the straight join to the shoulder. */
function bowStation(i: number, height: number, radius: number, shapeHeight = height): Vec3 {
  if (i === -5 || i === 4) return [i === 4 ? radius : -radius, height, 0.6];
  const h = clamp(shapeHeight, 1.16, 2.36),
    p = mix(glassEdge(i, h, 1), glassEdge(i + 1, h, 0), 0.5);
  const l = Math.hypot(p[0], p[2]);
  return [(radius * p[0]) / l, height, (radius * p[2]) / l];
}
const bowInside: PointMap = (p) => {
  // Side termini use a planar offset (their z=.6 seam belongs to a cross wall).
  if (p[2] >= 0) return [p[0] - 0.18 * Math.sign(p[0]), p[1], p[2]];
  const r = Math.hypot(p[0], p[2]);
  return [(p[0] * (r - 0.18)) / r, p[1], (p[2] * (r - 0.18)) / r];
};
/** Assemble the curved forward panoramic wall. The five section radii on the
 * lower body reproduce the brake-formed kick plate and console support return.
 * Control surfaces that sit on that return belong to the separate console builder. */
function forwardVisor(y: TowerStock) {
  for (let i = -4; i <= 4; i++) {
    const id =
        root +
        ".visor." +
        (i === 0 ? "centre" : (i < 0 ? "port" : "starboard") + String(Math.abs(i))),
      angle = (i * Math.PI) / 9;
    const out: Vec3 = [Math.sin(angle), 0, -Math.cos(angle)];
    const quad = (yb: number, rb: number, yt: number, rr: number): Quad => [
      bowStation(i - 1, yb, rb),
      bowStation(i, yb, rb),
      bowStation(i, yt, rr),
      bowStation(i - 1, yt, rr),
    ];
    const q = quad(1.16, 4.76, 2.38, 4.09);
    aperture(y, id, q, glassOf(i), unit(add(out, up, 0.52)), bowInside, 0.115, "bow");
    bowApron(y, i, id, out);
    const crown = quad(2.38, 4.09, 2.88, 4.07);
    doubleSkin(y, id + ".crown", "crown", "shell", crown, bowInside, out);
    if (y.lod < 2) {
      const a = bowInside(crown[3]),
        b = bowInside(crown[2]);
      y.beam(id + ".headerRail", "rail", "rib", add(a, up, -0.08), add(b, up, -0.08), 0.035, 0.04);
      // A discrete lap edge catches a moving key light; no fake dark outline
      // or painted ambient occlusion under the projecting header.
      if (y.lod === 0) {
        const lo = bowInside(q[0]),
          hi = bowInside(q[3]);
        y.beam(id + ".seam", "seam", "rib", mix(lo, hi, 0.08), mix(lo, hi, 0.9), 0.012, 0.013);
      }
    }
  }
}

/** A plan station on the semicircle and its straight 0.60 m shoulder extensions.
 * There is no sawtooth band across a small control: successive apparatus panels
 * can aim along precise 20-degree normals while still sharing a circular fascia. */
function polar(r: number, h: number, angle: number): Vec3 {
  const side = Math.sign(angle),
    aa = Math.abs(angle);
  return aa > Math.PI / 2
    ? [side * r, h, 4.76 * Math.tan(aa - Math.PI / 2)]
    : [r * Math.sin(angle), h, -r * Math.cos(angle)];
}
const innerApronRadius = (h: number) => 4.711 - 0.534 * h;
function apronArc(i: number, lod: TowerStock["lod"]) {
  const left = bowStation(i - 1, 1.16, 4.76),
    right = bowStation(i, 1.16, 4.76);
  const a = Math.atan2(left[0], -left[2]),
    b = Math.atan2(right[0], -right[2]);
  const steps = Math.max(1, Math.ceil((b - a) / (lod === 0 ? 0.092 : lod === 1 ? 0.14 : 0.18)));
  return { left, right, a, b, steps };
}
function bowApron(y: TowerStock, i: number, id: string, n: Vec3) {
  const { left, right, a, b, steps } = apronArc(i, y.lod);
  for (let k = 0; k < steps; k++) {
    const t = k / steps,
      s = (k + 1) / steps,
      al = a + (b - a) * t,
      ar = a + (b - a) * s;
    const ring = (r: number, h: number): readonly [Vec3, Vec3] => [
      polar(r, h, al),
      polar(r, h, ar),
    ];
    const span = (r0: number, h0: number, r1: number, h1: number): Quad => {
      const l = ring(r0, h0),
        u = ring(r1, h1);
      return [l[0], l[1], u[1], u[0]];
    };
    const bottom = span(4.68, 0, innerApronRadius(0.115), 0.115);
    const inner = span(innerApronRadius(0.115), 0.115, innerApronRadius(0.797), 0.797);
    y.faceOf(id + ".apron.toe", "sill", "rib", mul(n, -1), ...bottom, true);
    y.faceOf(id + ".apron.brushed", "plate", "shell", mul(n, -1), ...inner, true);
    // Keep an intact, outward-facing pressure skin. The independent black
    // console is the actual inner top at .79–1.10m; a copied support face
    // there occludes its buttons by as much as 80 mm, especially on chords.
    y.faceOf(id + ".apron.pressure", "sill", "shell", n, ...span(4.775, 0, 4.775, 1.105));
    const topEdge: Quad = [...ring(4.775, 1.105), mix(right, left, 1 - s), mix(left, right, t)];
    y.faceOf(id + ".apron.return", "sill", "rib", n, ...topEdge);
    const bottomBack: Quad = [...ring(4.68, 0), polar(4.775, 0, ar), polar(4.775, 0, al)];
    y.faceOf(id + ".apron.base", "sill", "rib", mul(up, -1), ...bottomBack);
    const innerFoot = ring(innerApronRadius(0.797), 0.797);
    // The small return ends exactly at the underside of the console (rather
    // than being coplanar with the user-facing switch desk).
    y.faceOf(
      id + ".apron.underside",
      "sill",
      "rib",
      up,
      innerFoot[0],
      innerFoot[1],
      polar(4.775, 0.791, ar),
      polar(4.775, 0.791, al),
    );
  }
}

/** Eight surveyed vertical light blades, mirrored about the centre aisle.
 * Their y-limits, angular bearings and widths were measured on Main_Light, not
 * scattered around the circle. The lens traces the sloped grey kick panel.
 * Slender charcoal slot recesses are grouped between the blades. */
function apronFittings(y: TowerStock) {
  const bands: readonly (readonly [number, number, number, number])[] = [
    [7.59, 0.085, 0.145, 0.451],
    [9.83, 0.166, 0.15, 0.794],
    [40.53, 0.186, 0.15, 0.794],
    [55.88, 0.412, 0.15, 0.795],
  ];
  const render = (
    side: number,
    degrees: number,
    w: number,
    low: number,
    high: number,
    uid: string,
    lens: boolean,
  ) => {
    const az = (degrees * Math.PI) / 180,
      half = w / (2 * 4.46);
    const pt = (h: number, dt: number, delta: number): Vec3 =>
      polar(innerApronRadius(h) + delta, h, side * (az + dt));
    // Keep detail coplanar with the slope but a few millimetres proud. Faceted
    // coarse LOD panels need slightly greater geometric relief at mid-chord.
    const delta = y.lod === 0 ? -0.014 : y.lod === 1 ? -0.019 : -0.025;
    const inward = unit([-side * Math.sin(az), -0.53, Math.cos(az)]);
    if (lens && y.lod === 0) {
      y.faceOf(
        uid + ".trim",
        "collar",
        "rib",
        inward,
        pt(low - 0.013, -half - 0.0018, delta + 0.002),
        pt(low - 0.013, half + 0.0018, delta + 0.002),
        pt(high + 0.005, half + 0.0018, delta + 0.002),
        pt(high + 0.005, -half - 0.0018, delta + 0.002),
      );
    }
    y.faceOf(
      uid,
      lens ? "lamp" : "vent",
      lens ? "lamp" : "matte",
      inward,
      pt(low, -half, delta),
      pt(low, half, delta),
      pt(high, half, delta),
      pt(high, -half, delta),
    );
    if (!lens && y.lod === 0) {
      y.faceOf(
        uid + ".wall",
        "trim",
        "rib",
        inward,
        pt(low, half, delta - 0.001),
        pt(high, half, delta - 0.001),
        pt(high, half + 0.003, delta - 0.001),
        pt(low, half + 0.003, delta - 0.001),
      );
    }
  };
  for (const s of [-1, 1]) {
    const uid = root + ".visor." + (s < 0 ? "port" : "starboard") + ".apron";
    bands.forEach(([deg, w, low, hi], i) => {
      render(s, deg, w, low, hi, uid + ".illuminator." + String(i), true);
    });
    for (const [angle, num, pitch] of [
      [22.0, 3, 1.72],
      [64.1, 8, 1.54],
    ] as const) {
      const count = y.lod === 2 ? 1 : num,
        width = y.lod === 2 ? (num === 3 ? 0.34 : 0.65) : num === 3 ? 0.067 : 0.041;
      for (let j = 0; j < count; j++) {
        const deg = count === 1 ? angle + ((num - 1) * pitch) / 2 : angle + j * pitch;
        render(
          s,
          deg,
          width,
          num === 3 ? 0.165 : 0.197,
          num === 3 ? 0.772 : 0.716,
          uid + ".vent." + String(Math.trunc(angle)) + "." + String(j),
          false,
        );
      }
    }
  }
}

/** Fabricate one exposed wall strip given two stations on an interior plan.
 * The interior remains at the measured coordinate; thickness projects to the
 * outside, rather than stealing walkthrough space or covering nearby controls. */
function wallStrip(
  y: TowerStock,
  id: string,
  a: Pair,
  b: Pair,
  lo: number,
  hi: number,
  normal: Pair,
  paint: Paint = "shell",
  thickness = 0.105,
  role: BridgeRole = "wall",
) {
  const n: Vec3 = unit([normal[0], 0, normal[1]]);
  const q: Quad = [
    [a[0], lo, a[1]],
    [b[0], lo, b[1]],
    [b[0], hi, b[1]],
    [a[0], hi, a[1]],
  ];
  y.faceOf(id, role, paint, mul(n, -1), ...q, true);
  const outer = quadAt((j) => add(need(q[j]), n, thickness));
  y.faceOf(id, role, "shell", n, ...outer);
  y.faceOf(id, role, "rib", up, q[3], q[2], outer[2], outer[3]);
  y.faceOf(id, role, "rib", mul(up, -1), q[0], q[1], outer[1], outer[0]);
}

/** A strip between successive inclined end frames. Profile data are paired
 * absolute (transverse distance, height) so the jamb can widen at knee level.
 * Mirroring this cross-section does not change passage width or headroom. */
const throatProfile: readonly Pair[] = [
  [3.9, 0],
  [4.22, 0.41],
  [3.23, 2.19],
  [2.86, 2.4],
  [2.86, 2.47],
];
function throat(y: TowerStock, id: string, z0: number, z1: number, s: number) {
  const n: Vec3 = [s, 0, 0],
    ib = (x: number, h: number, z: number): Vec3 => [s * x, h, z];
  for (let k = 1; k < throatProfile.length; k++) {
    const [xa, ha] = need(throatProfile[k - 1]),
      [xb, hb] = need(throatProfile[k]);
    const q: Quad = [ib(xa, ha, z0), ib(xa, ha, z1), ib(xb, hb, z1), ib(xb, hb, z0)];
    y.faceOf(
      id + ".lining." + String(k),
      "jamb",
      k === 1 ? "rib" : "shell",
      mul(n, -1),
      ...q,
      true,
    );
    const thick = 0.095;
    y.faceOf(
      id + ".lining." + String(k),
      "jamb",
      "rib",
      n,
      ...quadAt((j) => add(need(q[j]), n, thick)),
    );
    // A real in-plane front/rear return closes the thickness of the skin.
    for (const j of [0, 1] as const) {
      const z = j === 0 ? z0 : z1,
        fx: Vec3 = [0, 0, j === 0 ? -1 : 1];
      const insideA = ib(xa, ha, z),
        insideB = ib(xb, hb, z);
      const outsideA = ib(throatBacking(ha), ha, z),
        outsideB = ib(throatBacking(hb), hb, z);
      y.faceOf(
        id + ".cheek." + String(j) + "." + String(k),
        "jamb",
        "shell",
        fx,
        insideA,
        insideB,
        outsideB,
        outsideA,
        undefined,
      );
    }
    if (y.lod < 2) {
      // Narrow replaceable wear strip runs along the inner face of the frame,
      // not transversely across the passage at the player's head.
      const z = (z0 + z1) / 2;
      y.beam(
        id + ".wear." + String(k),
        "trim",
        "rib",
        ib(xa - 0.011, ha, z),
        ib(xb - 0.011, hb, z),
        0.027,
        0.058,
      );
    }
  }
  // The door/tunnel frame stops 2.4 m above the deck. Overhead panels are
  // a separate owner; the lintel is only a structural spine, not a second roof.
  y.box(id + ".header", "beam", "rib", [s * 1.45, 2.49, (z0 + z1) / 2], [2.91, 0.12, z1 - z0]);
}
function throatBacking(h: number): number {
  return h < 1.09 ? 4.75 : 4.75 - (Math.min(h, 2.4) - 1.09) * 0.516;
}

/** Shared outer extremities of the two lateral glazing bands, in source-room metres. The port band uses negative x and the starboard band positive x; sill and header are wall boundaries, not the clear aperture itself. Fairings use these same datums. */
export const bridgeFlankOutline = Object.freeze({
  x: 7.735,
  minZ: 1.87,
  maxZ: 5.345,
  sill: 0.935,
  header: 2.065,
});

/** Starboard and port projecting viewing bays: three genuinely transparent
 * trapezoids forming an up/down/up group on each outer wall. These are at ±7.73m,
 * NOT on the side of the central nave at ±4.68m. Open room volume connects them. */
function flank(y: TowerStock, s: number) {
  const label = s < 0 ? "port" : "starboard",
    id = root + ".wing." + label;
  const frame = bridgeFlankOutline;
  const n: Vec3 = [s, 0, 0];
  const p = (x: number, h: number, z: number): Vec3 => [s * x, h, z];
  const inset: PointMap = (v) => add(v, n, -0.19);
  const bottom = 1.039,
    top = 1.956;
  const clears = [
    [2.059, 3.2, 2.349, 2.911],
    [3.33, 3.892, 3.04, 4.182],
    [4.021, 5.163, 4.311, 4.873],
  ] as const;
  const borders = (h: number): number[] => {
    const f = (h - bottom) / (top - bottom);
    const edge = (j: number, e: 0 | 1) => {
      const a = need(clears[j]);
      return need(a[e]) + (need(a[e + 2]) - need(a[e])) * f;
    };
    return [frame.minZ, (edge(0, 1) + edge(1, 0)) / 2, (edge(1, 1) + edge(2, 0)) / 2, frame.maxZ];
  };
  const lower = borders(frame.sill),
    upper = borders(frame.header);
  for (let j = 0; j < clears.length; j++) {
    const [lb, rb, lt, rr] = need(clears[j]);
    const bound: Quad = [
      p(frame.x, frame.sill, need(lower[j])),
      p(frame.x, frame.sill, need(lower[j + 1])),
      p(frame.x, frame.header, need(upper[j + 1])),
      p(frame.x, frame.header, need(upper[j])),
    ];
    aperture(
      y,
      id + ".window." + String(j),
      bound,
      [p(7.733, bottom, lb), p(7.733, bottom, rb), p(7.733, top, rr), p(7.733, top, lt)],
      n,
      inset,
      0.1,
      "wing",
    );
  }
  // Section offsets match the side sill and top cornice. Preserve the sill
  // height so the separate bridge consoles meet it without clipping glass.
  const sec: readonly Pair[] = [
    [7.71, 0],
    [7.31, 0.69],
    [7.15, 0.81],
    [frame.x, frame.sill],
  ];
  const cap: readonly Pair[] = [
    [frame.x, frame.header],
    [7.65, 2.34],
    [6.91, 2.4],
  ];
  for (const [name, seq] of [
    ["base", sec],
    ["header", cap],
  ] as const) {
    for (let k = 1; k < seq.length; k++) {
      const [x0, h0] = need(seq[k - 1]),
        [x1, h1] = need(seq[k]);
      const q: Quad = [
        p(x0, h0, frame.minZ),
        p(x0, h0, frame.maxZ),
        p(x1, h1, frame.maxZ),
        p(x1, h1, frame.minZ),
      ];
      doubleSkin(
        y,
        id + "." + name + "." + String(k),
        name === "base" ? "sill" : "crown",
        k === 2 ? "rib" : "shell",
        q,
        inset,
        n,
      );
    }
  }
  // The recessed box returns into cheek walls near the fore/aft corner. Do
  // not draw a third wall behind the cockpit windows or over the approach.
  const edge = (z: number, back: boolean) => {
    const f = back ? 1 : -1,
      zShoulder = back ? 5.71 : 1.25,
      zThroat = back ? 6.0 : 1.2;
    const name = id + (back ? ".aftCheek" : ".foreCheek");
    wallStrip(y, name + ".nave", [s * 4.68, zThroat], [s * 4.81, zShoulder], 0, 2.4, [s * 0.18, f]);
    wallStrip(y, name + ".face", [s * 4.81, zShoulder], [s * 6.85, zShoulder], 0, 2.4, [0, f]);
    wallStrip(y, name + ".pilaster", [s * 6.85, zShoulder], [s * 6.85, z], 0, 2.4, [s, 0]);
    wallStrip(y, name + ".return", [s * 6.85, z], [s * frame.x, z], 0, 2.34, [0, f]);
    // The source has a trapezoidal shoulder framing each side-alcove
    // opening. Set its outer contour behind the glazing, not through the bay.
    if (y.lod < 2) {
      y.box(
        name + ".toe",
        "trim",
        "rib",
        [s * 5.82, 0.15, zShoulder - f * 0.015],
        [1.98, 0.16, 0.045],
      );
      y.box(
        name + ".tie",
        "beam",
        "rib",
        [s * 5.82, 2.28, zShoulder - f * 0.018],
        [1.98, 0.07, 0.07],
      );
    }
  };
  edge(frame.minZ, false);
  edge(frame.maxZ, true);
  throat(y, id + ".foreArch", 0.6, 1.2, s);
  throat(y, id + ".aftArch", 6.0, 6.6, s);
}

/** Return a position along a chamfered rectangular room's wall. This ordinary
 * four-station loft deliberately differs from the conical bow and the projecting
 * side stations. The holo room needs space behind its built-in console banks. */
function aftChamber(y: TowerStock, s: number) {
  const id = root + ".briefing." + (s < 0 ? "port" : "starboard");
  const path: readonly Pair[] = [
    [s * 4.704, 6.6],
    [s * 6, 7.92],
    [s * 6, 11.88],
    [s * 4.704, 13.2],
  ];
  for (let j = 0; j < path.length - 1; j++) {
    const a = need(path[j]),
      b = need(path[j + 1]),
      dx = b[0] - a[0],
      dz = b[1] - a[1];
    const l = Math.hypot(dx, dz),
      vx = dx / l,
      vz = dz / l,
      n: Pair = [s * vz, -s * vx];
    wallStrip(y, id + ".wall." + String(j), a, b, 0, 2.46, n);
    const pt = (t: number, d: number, h: number): Vec3 => [
      a[0] + t * dx + d * n[0],
      h,
      a[1] + t * dz + d * n[1],
    ];
    y.beam(
      id + ".kick." + String(j),
      "sill",
      "rib",
      pt(0.01, -0.013, 0.29),
      pt(0.99, -0.013, 0.29),
      0.053,
      0.06,
    );
    y.beam(
      id + ".cap." + String(j),
      "crown",
      "rib",
      pt(0.008, -0.012, 2.4),
      pt(0.992, -0.012, 2.4),
      0.06,
      0.08,
    );
    if (y.lod < 2) {
      // Separately pickable bolted joint edges under the existing console
      // banking. Darker because the material is bare frame, not baked shadow.
      const seams = j === 1 ? 4 : 2;
      for (let k = 1; k < seams; k++) {
        const f = k / seams;
        y.beam(
          id + ".joint." + String(j) + "." + String(k),
          "seam",
          "rib",
          pt(f, -0.011, 0.38),
          pt(f, -0.011, 2.36),
          0.022,
          0.025,
        );
      }
    }
  }
  // Lens and control faces live ahead of the back plates and are owned by the
  // console builder. The cabin wall should never project into those panels.
}
/** Door aperture from a measured end-face profile. Local u follows the width,
 * local v is height; normal is the horizontal thickness direction into the wall.
 * jambHalf(v) describes the clear silhouette. Constructing material around it
 * leaves a real void for the separately built diagonal sliding leaves. */
function pressureFrame(
  y: TowerStock,
  id: string,
  o: Vec3,
  tangent: Vec3,
  n: Vec3,
  span: number,
  depth: number,
  profile: readonly Pair[],
  wallHeight: number,
) {
  const at = (u: number, h: number, d: number): Vec3 => add(add(add(o, tangent, u), up, h), n, d);
  for (const s of [-1, 1]) {
    const uid = id + (s < 0 ? ".left" : ".right");
    for (let i = 1; i < profile.length; i++) {
      const [x0, h0] = need(profile[i - 1]),
        [x1, h1] = need(profile[i]);
      const q: Quad = [
        at(s * x0, h0, 0),
        at(s * span, h0, 0),
        at(s * span, h1, 0),
        at(s * x1, h1, 0),
      ];
      const b = quadAt((k) => add(need(q[k]), n, depth));
      y.faceOf(uid, "jamb", "shell", mul(n, -1), ...q, true);
      y.faceOf(uid, "jamb", "shell", n, ...b);
      y.faceOf(uid + ".reveal", "jamb", "rib", mul(tangent, -s), q[0], q[3], b[3], b[0], true);
      if (y.lod < 2) {
        const a = at(s * (x0 + 0.025), h0, -0.013),
          c = at(s * (x1 + 0.025), h1, -0.013);
        y.beam(uid + ".bezel." + String(i), "trim", "bevel", a, c, 0.026, 0.035);
      }
    }
  }
  const last = need(profile[profile.length - 1]);
  // Full-width crown sits above, never across, the passage. Even on Far it has
  // a proper underside; diagonal leaves are not silently replaced by wall.
  const [uw, hh] = last;
  const q: Quad = [
    at(-span, hh, 0),
    at(span, hh, 0),
    at(span, wallHeight, 0),
    at(-span, wallHeight, 0),
  ];
  doubleSkin(y, id + ".crown", "crown", "shell", q, (p) => add(p, n, depth), mul(n, -1), "rib");
  y.faceOf(
    id + ".soffit",
    "crown",
    "rib",
    mul(up, -1),
    at(-uw, hh, 0),
    at(uw, hh, 0),
    at(uw, hh, depth),
    at(-uw, hh, depth),
    true,
  );
}

/** Press-formed capsule indicators flanking all three vestibule hatches.
 * The source carries 5 columns by 6 rows on each side of each hatch, rather
 * than generic horizontal sci-fi stripes. Geometry is tapered without bevel
 * spam and the lens is emissive material, not light baked into the panelling. */
function lampBank(y: TowerStock, id: string, o: Vec3, t: Vec3, n: Vec3, s: number, seed: number) {
  const at = (u: number, h: number, d: number): Vec3 => add(add(add(o, t, s * u), up, h), n, d);
  const xStart = Math.abs(t[0]) > 0.5 ? 1.575 : 1.482;
  const mid = xStart + 0.33;
  const plate: Quad = [
    at(mid - 0.41, 0.043, -0.004),
    at(mid + 0.41, 0.043, -0.004),
    at(mid + 0.41, 2.346, -0.004),
    at(mid - 0.41, 2.346, -0.004),
  ];
  y.faceOf(id + ".bank", "panel", "panel", mul(n, -1), ...plate);
  const ext = mul(n, -1),
    rows = [0.19, 0.535, 0.985, 1.408, 1.86, 2.21];
  for (let row = 0; row < rows.length; row++) {
    // The distant pass abstracts neighbouring capsules into one strip per row.
    const count = y.lod === 2 ? 1 : 5;
    for (let j = 0; j < count; j++) {
      const u = count === 1 ? mid : xStart + j * 0.165;
      const stagger =
        count === 1 || row === 0 || row === 5 ? 0 : (row + j) % 2 === 0 ? 0.046 : -0.046;
      const h = need(rows[row]) + stagger;
      const w = count === 1 ? 0.37 : 0.057,
        hh = row === 0 || row === 5 ? 0.106 : 0.152;
      const ch = count === 1 ? 0.018 : 0.029,
        elem = id + ".lens." + String(row) + "." + String(j);
      // The reference light is a milled rectangle with softened corners. A
      // chamfered six/eight-edge silhouette catches light without 22 vertices.
      const contour: Pair[] = [
        [-w + ch, -hh],
        [w - ch, -hh],
        [w, -hh + ch],
        [w, hh - ch],
        [w - ch, hh],
        [-w + ch, hh],
        [-w, hh - ch],
        [-w, -hh + ch],
      ];
      const pt = (i: number, d: number, k = 1) =>
        at(u + need(contour[i])[0] * k, h + need(contour[i])[1] * k, d);
      const corners = y.lod === 0 ? 8 : 4;
      for (let k = 0; k < corners; k++) {
        const a = corners === 4 ? (2 * k) % 8 : k,
          b = corners === 4 ? (2 * k + 2) % 8 : (k + 1) % 8;
        if (k > 0 && k < corners - 1)
          y.faceOf(elem, "lamp", "lamp", ext, pt(0, -0.009), pt(a, -0.009), pt(b, -0.009));
        // The gasket is a single convex octagonal backing plate 1 mm behind
        // its lens. Six triangles per socket suffice; the lens itself covers
        // its centre, so a separate four-triangle wall on every edge wastes stock.
        if (y.lod === 0 && k > 0 && k < 7) {
          y.faceOf(
            elem + ".rim",
            "collar",
            (seed + j) % 9 === 0 ? "bevel" : "matte",
            ext,
            pt(0, -0.008, 1.12),
            pt(k, -0.008, 1.12),
            pt(k + 1, -0.008, 1.12),
          );
        }
      }
    }
  }
}

function vestibule(y: TowerStock, seed: number) {
  // The aft opening narrows at its upper haunches, while the central crossing
  // is deliberately broad. Source doors are parked outside the clear passage
  // at z=6.30 and z=13.44; leaves are fittings, not filled-in bulkheads here.
  const join: readonly Pair[] = [
    [1.57, 0],
    [1.92, 0.52],
    [1.92, 0.81],
    [1.14, 2.27],
  ];
  pressureFrame(
    y,
    root + ".vestibule.bulkhead",
    [0, 0, 13.2],
    rt,
    [0, 0, 1],
    4.704,
    0.48,
    join,
    2.47,
  );
  // Side reveal runs to x=3.0 and stern reveal to z=18.91, accommodating all
  // six diagonal door leaves. Lamp panels stop before every clear opening.
  const profile: readonly Pair[] = [
    [1.015, 0],
    [1.278, 0.3],
    [1.278, 1.98],
    [1.015, 2.28],
  ];
  for (const side of [-1, 1]) {
    const id = root + ".vestibule." + (side < 0 ? "port" : "starboard"),
      o: Vec3 = [side * 2.4, 0, 15.995],
      t: Vec3 = [0, 0, 1],
      n: Vec3 = [side, 0, 0];
    pressureFrame(y, id, o, t, n, 2.315, 0.6, profile, 2.4);
    for (const j of [-1, 1])
      lampBank(y, id + ".indicators." + (j < 0 ? "fore" : "aft"), o, t, n, j, seed);
  }
  const exit: readonly Pair[] = [
      [1.145, 0],
      [1.472, 0.3],
      [1.472, 1.98],
      [1.14, 2.3],
    ],
    back = root + ".vestibule.end",
    o: Vec3 = [0, 0, 18.31],
    n: Vec3 = [0, 0, 1];
  pressureFrame(y, back, o, rt, n, 2.4, 0.6, exit, 2.4);
  for (const j of [-1, 1])
    lampBank(y, back + ".indicators." + (j < 0 ? "port" : "starboard"), o, rt, n, j, seed);
}

/** Emission for the architectural envelope only. Source-measured metres are
 * invariant under seed and LOD; the separately batched floor, roof, mechanisms
 * and control banks remain independently replaceable. The common TowerStock
 * resolves procedural metre-scale alloy roughness, wear/clear coat and glass. */
export function buildShell(yard: TowerStock, seed = 1): void {
  yard.name(root, "wall", [0, 0, 6.3]);
  yard.name(root + ".visor", "visor", [0, 1.74, -4.49]);
  yard.name(root + ".wing", "bay", [0, 0, 3.6]);
  yard.name(root + ".briefing", "bay", [0, 0, 9.9]);
  yard.name(root + ".vestibule", "entry", [0, 0, 15.995]);
  forwardVisor(yard);
  apronFittings(yard);
  for (const s of [-1, 1]) {
    flank(yard, s);
    aftChamber(yard, s);
  }
  vestibule(yard, seed);
}

/** A distant ship keeps the same surveyed outer glazing, not a lit rectangular
 * decal. Close the otherwise empty volume behind it with a dark standing
 * backplate. This is projection stock only; never used in the real room. */
export function buildShellFrontage(yard: TowerStock): void {
  yard.name(root, "wall", [0, 0, 0]);
  yard.name(root + ".visor", "visor", [0, 1.74, -4.49]);
  forwardVisor(yard);
  yard.faceOf(
    root + ".visor.distantBacking",
    "plate",
    "matte",
    [0, 0, -1],
    [-4.76, 0, 0.6],
    [4.76, 0, 0.6],
    [4.09, 2.88, 0.6],
    [-4.09, 2.88, 0.6],
    true,
  );
}

/** Outermost corners of the installed visor, in room-space metres. The ten stations run from port to starboard around the bow. Sill and header correspond one-to-one to the actual tilting window panel surfaces; a fairing may meet these edges, never bridge the transparent interior. A fresh array avoids state shared between instances. */
export function bridgeVisorOutline(): { sill: readonly Vec3[]; header: readonly Vec3[] } {
  const stations = (h: number, r: number) =>
    Array.from({ length: 10 }, (_, i) => bowStation(i - 5, h, r));
  return { sill: stations(1.16, 4.76), header: stations(2.38, 4.09) };
}

/** Actual mating edges of the opaque casing, not the transparent glass.
 * A ship can close its housing above the visor and below the outer apron
 * without lofting a visible funnel over either of them. */
export function bridgeCasingRims(lod: TowerStock["lod"]): {
  head: readonly Vec3[];
  foot: readonly Vec3[];
} {
  const head = Array.from({ length: 10 }, (_, i) => bowStation(i - 5, 2.88, 4.07));
  const foot: Vec3[] = [];
  for (let i = -4; i <= 4; i++) {
    const { a, b, steps } = apronArc(i, lod);
    for (let j = 0; j < steps; j++) foot.push(polar(4.775, 0, a + (b - a) * (j / steps)));
    if (i === 4) foot.push(polar(4.775, 0, b));
  }
  return { head, foot };
}
