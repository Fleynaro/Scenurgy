import { curveSamples } from "./curves";
import type { Vec3 as V } from "@scenurgy/contracts";
import type { PanelWriter } from "./panels";

/** The lathe knows only these finishes. Their optical meaning lives in
 * the selected family, never in the shape of an alloy or steel wheel. */
type Paint = "rim" | "chrome" | "gunmetal" | "disc" | "rubber" | "tyre" | "frame";
type Pen = Pick<PanelWriter<Paint>, "face" | "rod" | "box" | "beam" | "level" | "geometryQuality">;
/** Minimum mounting interface shared by the heavy road vehicles. */
interface Mount {
  /** Full body and tyre dimensions in unscaled metres. */
  readonly d: { width: number; radius: number; tyreWidth: number };
  /** Styling of the tyre, hub and brake within the resolved section. */
  readonly p: {
    rimSize: number;
    rimVents: number;
    lugCount: number;
    rimStyle: "aero" | "spoke" | "dish" | "vented";
    tread: "highway" | "mixed" | "quarry";
    hubStyle: "planetary" | "cap" | "flush";
    brakes: "drum" | "disc";
  };
  /** Register visible components under the current axle, in section coordinates. */
  add(
    id: string,
    type: string,
    at: V,
    paints: readonly Paint[],
    draw: (m: Pen) => void,
    last?: number,
  ): void;
  /** Register a rectangular accessory with the same ownership. */
  box(id: string, type: string, paint: Paint, at: V, size: V, last?: number): void;
}
/** A single spindle datum independent of powertrain and suspension type. */
interface Axle {
  /** Station along local +Z in metres. */ readonly z: number;
  /** Tread clearance above the road. */ readonly lift: number;
  /** Whether to fit an inner companion. */ readonly dual: boolean;
}
/** One rolling section. Angles start at zenith, advancing towards the cab. */
interface Wheel {
  /** Signed outboard X direction. Both sides use the same meridian. */
  readonly side: number;
  /** Axle centre in unit metres including any lift. */
  readonly centre: V;
  /** Tyre half-width in metres. All axial offsets use this as their unit. */
  readonly h: number;
  /** Radius at road contact, metres. */
  readonly r: number;
  /** Wheel flange radius, metres. */
  readonly f: number;
  /** Inner twins have a plain steel centre behind the exposed disc. */
  readonly inside: boolean;
}

/** Radians in one turn. All tyre resolutions are multiples of four so the
 * exact bottom tangent is sampled even if the vent count is odd. */
const turn = Math.PI * 2;

/** @param w - Section frame. @param u - Signed outboard depth in half-widths.
 * @param r - Distance from axle in metres. @param a - Azimuth in radians.
 * @returns A point in unit-local XYZ metres. */
function point(w: Wheel, u: number, r = 0, a = 0): V {
  return [
    w.centre[0] + w.side * w.h * u,
    w.centre[1] + r * Math.cos(a),
    w.centre[2] + r * Math.sin(a),
  ];
}

/** A strip terminates at (u,r) and uses the named incoming surface. The two
 * optional coefficients prescribe a smooth axial/radial endpoint normal.
 * Machined lips and tread cuts instead use the actual facet normal. */
type Row = readonly [u: number, r: number, finish: Paint, axial?: number, radial?: number];

/** @param m - Current detail writer. @param w - Axial coordinate frame.
 * @param n - Positive radial sample count. @param start - First ring.
 * @param rows - Sweep from hub out across tread, returning down the inner face.
 * @returns Nothing. A fan at a zero end avoids zero-area triangles.
 * Each point is shared by its adjacent strips mathematically. Attribute seams
 * still allow distinct highlights on the two sides of a pressed edge. */
function revolve(m: Pen, w: Wheel, n: number, start: Row, ...rows: Row[]): void {
  let prev = start;
  for (const next of rows) {
    const [u, r] = prev,
      [v, s, finish] = next;
    // Rotate the tangent (du,dr) through 90 degrees before rotating it
    // around the axle. The X reflection also reverses inside-face winding.
    const x = w.side * (s - r),
      radial = (u - v) * w.h;
    let p = point(w, u, r),
      q = point(w, v, s);
    for (let i = 1; i <= n; i++) {
      const a = (turn * i) / n,
        mid = a - Math.PI / n;
      const h = point(w, u, r, a),
        k = point(w, v, s, a);
      const outward: V = [x, radial * Math.cos(mid), radial * Math.sin(mid)];
      if (!r) m.face(finish, outward, p, q, k);
      else if (!s) m.face(finish, outward, p, q, h);
      else {
        // Smooth along the tyre and barrel only. Missing endpoint normals
        // use the actual section tangent, keeping short chamfers crisp.
        const normal = (at: V): V => {
          const row = at === p || at === h ? prev : next;
          const f = (row[4] ?? radial) / row[1];
          return [
            row[3] === undefined ? x : w.side * row[3],
            (at[1] - w.centre[1]) * f,
            (at[2] - w.centre[2]) * f,
          ];
        };
        m.face(
          finish,
          outward,
          p,
          q,
          k,
          h,
          prev[3] !== undefined || next[3] !== undefined ? normal : undefined,
        );
      }
      p = h;
      q = k;
    }
    prev = next;
  }
}

/** @param m - Writer at the requested level. @param w - Wheel envelope.
 * @returns Sector count. An occluded twin needs fewer sections. The near
 * exposed wheel's chord error is R*(1-cos(pi/36)), under 3 mm at R=760 mm. */
const slices = (m: Pen, w: Wheel) =>
  w.inside
    ? curveSamples(m, [16, 20, 24, 28], [12, 12, 16, 16], 12)
    : curveSamples(m, [24, 36, 44, 52], [16, 20, 24, 28], 12);

/** @param t - Shared construction plan. @param id - Address of the wheel.
 * @param w - Wheel envelope. @returns Nothing. The shoulder arcs stay strictly
 * within the section even on narrow tyres with the largest available flange. */
function rubber(t: Mount, id: string, w: Wheel): void {
  const { r, f } = w;
  const wall = r - f;
  // The tread wraps down the outer 12% of sidewall. Position the carcass'
  // widest point near mid-height. Keep an exposed rolled protector at the bead.
  const shoulder = r - 0.12 * wall;
  const edge: Row = [0.88, shoulder, "tyre", 0.62, 0.78];
  const back: Row = [-0.88, shoulder, "tyre", -0.62, 0.78];
  t.add(id + ".tyre", "Tyre", w.centre, ["tyre", "rubber"], (m) => {
    const n = slices(m, w);
    // Far rubber reaches the same lateral bound with one strip per side.
    // Keep the bead fixed to the flange. The 12-sector crown takes over
    // from the outermost sidewall station without any change to axle height.
    if (m.level === 2) {
      revolve(m, w, n, [0.9, f, "tyre", 1, 0], [1, shoulder, "tyre", 0.62, 0.78]);
      revolve(m, w, n, [-1, shoulder, "tyre", -0.62, 0.78], [-0.9, f, "rubber", -1, 0]);
      return;
    }
    const rows: Row[] = [];
    if (!m.level && !w.inside)
      rows.push([0.97, f + 0.08 * wall, "rubber"], [0.945, f + 0.15 * wall, "tyre", 1, -0.1]);
    rows.push([1, f + 0.54 * wall, "tyre", 1, 0]);
    if (!m.level && !w.inside) rows.push([0.978, f + 0.76 * wall, "tyre", 1, 0.25]);
    revolve(m, w, n, [0.9, f, "tyre"], ...rows, edge);
    revolve(m, w, n, back, [-1, f + 0.54 * wall, "tyre", -1, 0], [-0.9, f, "rubber"]);
  });
  t.add(id + ".tyre.tread", "TyreTread", w.centre, ["tyre", "rubber"], (m) => {
    const n = slices(m, w);
    const rows: Row[] = [];
    if (m.level === 2) {
      // One unbroken centreline ring preserves the road port exactly.
      revolve(
        m,
        w,
        n,
        [1, shoulder, "tyre", 0.62, 0.78],
        [0, r, "tyre", 0, 1],
        [-1, shoulder, "tyre", -0.62, 0.78],
      );
      return;
    }
    const style = t.p.tread;
    // Narrow highway cuts become open mud channels. The middle land stays
    // exactly at R for all designs and gives the physical road contact.
    const depth = r * { highway: 0.014, mixed: 0.024, quarry: 0.042 }[style];
    const cut = { highway: 0.046, mixed: 0.083, quarry: 0.134 }[style];
    for (const side of [1, -1]) {
      const bands: Row[] = [];
      if (!m.level && !w.inside)
        bands.push(
          [0.69 * side, r - 0.014 * wall, "tyre", 0.14 * side, 1],
          [side * (0.39 + cut), r, "tyre"],
          [0.39 * side, r - depth, "rubber"],
        );
      bands.push([side * (0.39 - cut), r, "tyre", 0, 1]);
      if (side < 0) bands.reverse();
      rows.push(...bands);
    }
    revolve(m, w, n, edge, ...rows, back);
    if (!m.level && !w.inside && style !== "highway") {
      // Slanted moulded lug faces catch light around the shoulders. Their
      // foot lies within the carcass and their tips never exceed R.
      const pitch = turn / n;
      const span = style === "quarry" ? 0.36 : 0.23;
      for (let i = 0; i < n; i++) {
        const a = i * pitch;
        const vertex = (offset: number, tip: boolean) =>
          point(
            w,
            tip ? 0.94 : 0.64,
            tip ? r - 0.082 * wall : r - 0.006 * wall,
            a + pitch * (offset + (tip ? 0.22 : 0)),
          );
        const p = vertex(-span, false),
          q = vertex(span, false),
          h = vertex(span, true),
          k = vertex(-span, true);
        const base = point(w, 0.9, r - 0.21 * wall, a);
        m.face("tyre", [w.side, Math.cos(a), Math.sin(a)], p, q, h, k);
        m.face("rubber", [w.side, 0, 0], k, h, base);
        m.face("rubber", [0, Math.sin(a), -Math.cos(a)], p, k, base);
        m.face("rubber", [0, -Math.sin(a), Math.cos(a)], q, h, base);
      }
    }
  });
}

/** @param t - Admitted rim style. @param m - Near-level writer.
 * @param w - Wheel frame. @param u - Centre-disc face in half-widths.
 * @returns Nothing. Tile the annulus with one eight-sided pierced patch per
 * sector. The boundary has two edges on each radius, matching the neighbouring
 * rings exactly. Through each hole the viewer sees the actual brake surface. */
function windows(t: Mount, m: Pen, w: Wheel, u: number): void {
  const pitch = turn / t.p.rimVents;
  const thin = t.p.rimStyle === "spoke";
  const pressed = t.p.rimStyle === "dish";
  // Radii are flange fractions. The normalized window width is limited by
  // the pitch so the sidewalls cannot touch even on a twelve-hole disc.
  const hole = thin ? 0.37 : Math.min(0.31, (pressed ? 0.098 : 0.153) / pitch);
  const rise = thin ? 0.137 : pressed ? 0.078 : 0.114;
  const out: V = [w.side, 0, 0];
  for (let i = 0; i < t.p.rimVents; i++) {
    const angle = i * pitch;
    // A flattened octagon suggests a cast window. A circular octagon
    // instead follows the rolled lip of a punched sheet-metal disc.
    const ring = (j: number, outer: boolean, sink = 0): V => {
      const a = (j * Math.PI) / 4;
      const round = outer || thin ? 1.415 : 1;
      const x = Math.max(-1, Math.min(1, round * Math.cos(a)));
      const y = Math.max(-1, Math.min(1, round * Math.sin(a)));
      // Evaluate inside the polygonal sector by interpolating on its
      // chord. Sampling a circle for the opening would bow it beyond
      // the chord at wide pitches (notably five narrow cast spokes).
      const radius = (0.69 + x * (outer ? 0.155 : rise)) * w.f;
      const centre = point(w, u - sink, radius, angle);
      const corner = point(w, u - sink, radius, angle + (Math.sign(y) * pitch) / 2);
      const weight = Math.abs(y) * (outer ? 1 : 2 * hole);
      return [
        centre[0],
        centre[1] + weight * (corner[1] - centre[1]),
        centre[2] + weight * (corner[2] - centre[2]),
      ];
    };
    const centre = point(w, u, 0.69 * w.f, angle);
    for (let j = 0; j < 8; j++) {
      const a = ring(j, false),
        b = ring(j + 1, false);
      m.face("rim", out, ring(j, true), ring(j + 1, true), b, a);
      // Return to a darker rear edge. Point the cut wall towards the
      // opening centre, not down the normal of the surrounding sheet.
      m.face(
        "gunmetal",
        [0, centre[1] - a[1], centre[2] - a[2]],
        a,
        b,
        ring(j + 1, false, 0.115),
        ring(j, false, 0.115),
      );
    }
  }
}

/** @param t - Controls and semantic inventory. @param id - Stable wheel key.
 * @param w - Wheel section. @param u - Disc offset in tyre half-widths.
 * @returns Nothing. An offset centre leaves a deep well on the dual drive
 * wheel. The front single has a convex press and a shallow lip instead. */
function wheelCentre(t: Mount, id: string, w: Wheel, u: number): void {
  const f = w.f;
  t.add(id + ".rim", "WheelRim", w.centre, ["rim", "chrome", "gunmetal", "disc"], (m) => {
    const n = slices(m, w);
    // Keep the dish flat at the far level and fold its outer edge into
    // a single recessed lip. A cone all the way to the hub would invert
    // the highlight when the camera crosses the LOD threshold.
    if (m.level === 2) {
      revolve(m, w, n, [u, 0.28 * f, "rim"], [u, 0.865 * f, "rim"], [0.9, f, "disc"]);
      revolve(m, w, n, [-0.9, f, "gunmetal"], [-0.9, 0, "gunmetal"]);
      return;
    }
    const open = !m.level && !w.inside && t.p.rimStyle !== "aero";
    // Each aperture owns two subdivisions on the inner and outer perimeter.
    // The sloped dish transitions to a separate enclosing cylindrical bore.
    const div = open ? 2 * t.p.rimVents : n;
    const rows: Row[] = [];
    if (!w.inside) rows.push([0.887, 0.904 * f, "rim"], [0.965, 0.951 * f, "chrome"]);
    rows.push([0.9, f, "rim"]);
    revolve(
      m,
      w,
      n,
      [-0.9, f, "gunmetal"],
      [-0.9, 0.882 * f, "gunmetal"],
      [0.86, 0.882 * f, "disc", 0, -1],
      ...rows,
    );
    if (open) {
      windows(t, m, w, u);
      revolve(m, w, div, [u, 0.845 * f, "rim"], [u - 0.074, 0.944 * f, "rim"]);
    }
    // The inner edge of the web touches the hub. On the far version the
    // whole press is one continuous surface, omitting subpixel apertures.
    revolve(m, w, div, [u, 0.295 * f, "rim"], [u, (open ? 0.535 : 0.944) * f, "rim"]);
  });
  const cap = t.p.hubStyle;
  const raised = cap === "planetary" ? 0.47 : cap === "flush" ? 0.065 : 0.25;
  const end = w.inside ? u + 0.08 : Math.min(1.01, u + raised);
  t.add(id + ".hub", "WheelHub", point(w, u), ["gunmetal", "rim"], (m) => {
    const n = m.level === 0 ? (w.inside ? 12 : 20) : m.level === 1 ? 12 : 8;
    if (m.level === 2) {
      revolve(m, w, n, [end, 0, "rim"], [end, 0.3 * f, "rim"], [u - 0.04, 0.34 * f, "gunmetal"]);
      return;
    }
    // Collar overlaps the centre plate and the axle, closing the inner bore.
    revolve(
      m,
      w,
      n,
      [end, 0, "rim"],
      [end, 0.296 * f, "rim"],
      [u - 0.09, 0.348 * f, "gunmetal"],
      [-0.9, 0.245 * f, "gunmetal"],
      [-0.9, 0, "gunmetal"],
    );
  });
  if (w.inside) return;
  t.add(
    id + ".hub.cap",
    "HubCap",
    point(w, end),
    ["chrome", "gunmetal", "rim"],
    (m) => {
      const n = m.level === 0 ? 16 : 10;
      const face = cap === "planetary" ? "gunmetal" : cap === "flush" ? "rim" : "chrome";
      revolve(
        m,
        w,
        n,
        [end + 0.036, 0, face],
        [end + 0.036, 0.194 * f, face],
        [end + 0.01, 0.238 * f, "chrome"],
        [end - 0.009, 0.238 * f, "gunmetal"],
      );
    },
    1,
  );
  for (let i = 0; i < t.p.lugCount; i++) {
    const a = (turn * i) / t.p.lugCount;
    const at = (z: number) => point(w, z, 0.442 * f, a);
    // A 0.062 flange-radius head clears the hub and the narrowest vent
    // boundary. The six flats are functional machining, not LOD faceting.
    t.add(
      id + ".hub.lug" + String(i + 1),
      "WheelNut",
      at(u + 0.07),
      ["chrome"],
      (m) => {
        m.rod("chrome", at(u - 0.018), at(u + 0.165), 0.062 * f, 6);
      },
      0,
    );
  }
}

/** @param t - Common layout. @param axle - Lift and Z station.
 * @param parent - Stable axle key. @param side - Signed outboard X.
 * @returns Nothing. Mount both tyres of a dual station on one spindle, with
 * distinct support evidence.
 * @param inset - Outside shoulder inset in metres. @param gap - Clear air between section bulges. */
export function wheels(
  t: Mount,
  axle: Axle,
  parent: string,
  side: number,
  inset: number,
  gap: number,
): void {
  const { d, p } = t;
  const h = d.tyreWidth / 2;
  const outer = d.width / 2 - inset - h;
  const key = parent + (side < 0 ? ".left" : ".right");
  for (const inside of axle.dual ? [false, true] : [false]) {
    const x = side * (outer - (inside ? 2 * h + gap : 0));
    const w: Wheel = {
      side,
      h,
      inside,
      centre: [x, d.radius + axle.lift, axle.z],
      r: d.radius,
      f: (d.radius * p.rimSize) / 100,
    };
    const id = key + (inside ? "Inner" : "");
    t.add(id, "Wheel", w.centre, [], () => {}, -1);
    rubber(t, id, w);
    // A wide dual casing must not bury the hub in shadow at a three-
    // quarter angle. Limit the offset from the 0.86 lip by 24% of the
    // flange radius, then reserve an inboard brake cavity on thin wheels.
    const dish = Math.max(0.07, 0.86 - (0.24 * w.f) / w.h);
    const u = inside ? 0.67 : p.rimStyle === "aero" ? 0.76 : axle.dual ? dish : 0.65;
    wheelCentre(t, id, w, u);
    if (inside) continue;
    // The brake sits behind the face, visible through the disc openings.
    // The caliper bridge stays inside the 88% flange-radius bore.
    const drum = p.brakes === "drum";
    t.add(
      id + ".brake",
      drum ? "BrakeDrum" : "BrakeDisc",
      point(w, u - 0.31),
      ["disc", "gunmetal"],
      (m) => {
        m.rod(
          drum ? "gunmetal" : "disc",
          point(w, u - (drum ? 0.53 : 0.39)),
          point(w, u - 0.23),
          0.781 * w.f,
          m.level === 0 ? 20 : 12,
        );
      },
      1,
    );
    if (!drum)
      t.box(
        id + ".brake.caliper",
        "BrakeCaliper",
        "frame",
        point(w, u - 0.31, 0.71 * w.f, Math.PI / 2),
        [0.32 * h, 0.46 * w.f, 0.232 * w.f],
        0,
      );
  }
}
