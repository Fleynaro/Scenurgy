import { wishbone } from "./layout";
import { curveSamples } from "../fabrication/curves";
import type { Car, Paint, Pen, V } from "./mesh";

/** Positive angles run from +Y towards the nose (+Z), on either side of the car. */
const tau = 2 * Math.PI;

/** A wheel has a signed outboard direction, but all design dimensions are positive.
 * Keep the normalized face depth independent of the bead radius. Otherwise a
 * narrow tyre with a large rim can push the spokes through the wheel arch. */
interface Station {
  /** Absolute centre in the vehicle frame, metres. */
  readonly at: V;
  /** Sign of the outward axle, -1 for left, +1 for right. */
  readonly side: number;
  /** Half the tyre section width in metres. Axial offsets use this as one unit. */
  readonly half: number;
  /** Distance from ground to axle, metres. */
  readonly radius: number;
  /** Outer flange radius, metres. The layout reserves positive rubber above it. */
  readonly rim: number;
}

/** @param w - Wheel frame. @param u - Fraction of half-width, positive outboard.
 * @param r - Radius in metres. @param a - Bearing in radians.
 * @returns Absolute vehicle-space position in metres. */
function point(w: Station, u: number, r = 0, a = 0): V {
  return [w.at[0] + w.side * u * w.half, w.at[1] + r * Math.cos(a), w.at[2] + r * Math.sin(a)];
}

/** @param m - Actual wheel draw.
 * @returns Sectors per revolution. Multiples of four preserve the ground
 * contact and horizontal extents exactly. The circular chord error is
 * R(1 - cos(pi/n)), under 1.1 mm at 48 sectors even for a 470 mm tyre. */
function divisions(m: Pen): number {
  return curveSamples(m, [36, 48, 56, 64], [20, 28, 32, 36], 16);
}

/** Meridian station. The paint coats the incoming strip. The optional last
 * pair gives the signed axial and radial components of a smooth normal.
 * Absent components preserve hard edges on machined steps and tread cuts. */
type Ring = readonly [paint: Paint, u: number, radius: number, axial?: number, radial?: number];

/** Build a surface of revolution, following the section from the outboard
 * centre through increasing radius and back towards the inboard centre.
 * @param m - Scoped surface writer. @param w - Hub frame.
 * @param n - Angular resolution, shared where two pieces meet.
 * @param start - First edge of the section. @param rows - Subsequent edges.
 * @param cut - Optional shoulder cut depth in metres on the two outermost bands.
 * @returns Nothing. A zero-radius end creates a fan instead of collapsed quads. */
function turn(m: Pen, w: Station, n: number, start: Ring, rows: readonly Ring[], cut = 0): void {
  let from = start;
  for (const to of rows) {
    const [paint, u, r] = to;
    const [, v, s] = from;
    // Rotate the meridian tangent (du, dr) by a quarter turn. Its normal
    // (dr, -du) also handles a return lip whose inside wall looks inward.
    const dx = w.side * (r - s),
      dr = (v - u) * w.half;
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n,
        b = (tau * ((i + 1) % n)) / n;
      const c = Math.cos(a),
        d = Math.sin(a),
        e = Math.cos(b),
        f = Math.sin(b);
      // Adding unit rays, including across the wrap, gives the bisector.
      const out: V = [dx, (dr * (c + e)) / 2, (dr * (d + f)) / 2];
      const p = point(w, v, s, a),
        q = point(w, v, s, b);
      const t = point(w, u, r, a),
        h = point(w, u, r, b);
      if (!s) m.face(paint, out, p, t, h);
      else if (!r) m.face(paint, out, p, t, q);
      else if (cut && (from === start || to === rows[rows.length - 1])) {
        // Slanted voids cross the shoulders in mirrored pairs. Interpolate
        // on the chord, not on the circle, so both ends meet the neighbouring
        // unsplit strip even where the diagonal crosses a sector boundary.
        const flip = v < 0;
        const span = cut / w.radius;
        const width = span > 0.02 ? 0.14 : 0.065;
        const lead = flip ? 0.65 : 0.35;
        const trail = 1 - lead;
        const sample = (x: V, y: V, k: number, depth = 0): V => [
          x[0],
          x[1] + k * (y[1] - x[1]) - (depth * (c + e)) / 2,
          x[2] + k * (y[2] - x[2]) - (depth * (d + f)) / 2,
        ];
        const l = sample(p, q, lead - width),
          j = sample(t, h, trail - width);
        const z = sample(p, q, lead, cut),
          k = sample(t, h, trail, cut);
        const g = sample(p, q, lead + width),
          y = sample(t, h, trail + width);
        m.face(paint, out, p, l, j, t);
        m.face("rubber", out, l, z, k, j);
        m.face("rubber", out, z, g, y, k);
        m.face(paint, out, g, q, h, y);
        // The channel bottom is recessed below both neighbouring lands.
        // Close both V ends so a grazing sight line cannot see the wheel well.
        m.face("rubber", [-w.side, 0, 0], l, z, g);
        m.face("rubber", [w.side, 0, 0], j, k, y);
      } else {
        // Smooth only along the rubber shoulder. Using the matching endpoint
        // ray avoids a floating-point position search and a seam at angle zero.
        const normal = (x: V): V => {
          const row = x === p || x === q ? from : to;
          const axial = row[3] ?? r - s,
            radial = row[4] ?? dr;
          return [
            w.side * axial,
            radial * (x === p || x === t ? c : e),
            radial * (x === p || x === t ? d : f),
          ];
        };
        m.face(
          paint,
          out,
          p,
          q,
          h,
          t,
          from[3] !== undefined || to[3] !== undefined ? normal : undefined,
        );
      }
    }
    from = to;
  }
}

/** Register both sidewalls and a pickable rolling surface.
 * @param car - Shared construction registry. @param id - Wheel root key.
 * @param w - Section dimensions. @returns Nothing. */
function tyre(car: Car, id: string, w: Station): void {
  const { rim, radius: r } = w;
  const wall = r - rim;
  // Artistic radial stations use available sidewall height, so low-profile
  // tyres keep the same bead and shoulder order as tall off-road sections.
  const shoulder = rim + 0.9 * wall;
  const bead = 0.89;
  const edge = 0.86;
  car.add(id + ".tyre", "Tyre", w.at, ["tyre", "rubber"], (m) => {
    for (const side of [1, -1]) {
      // The exposed face receives an extra raised bead protector.
      // The inside wall returns smoothly to the barrel. Width peaks below the rounded shoulder.
      const profile: Ring[] = [["tyre", side * bead, rim, side, 0]];
      if (m.level === 0 && side > 0) {
        profile.push(
          ["rubber", side * 0.95, rim + 0.055 * wall, side, -0.18],
          ["tyre", side * 0.965, rim + 0.14 * wall, side, -0.12],
        );
      }
      profile.push(["tyre", side, rim + 0.5 * wall, side, 0]);
      if (m.level < 2) profile.push(["tyre", side * 0.972, rim + 0.74 * wall, side, 0.34]);
      profile.push(["tyre", side * edge, shoulder, side * 0.58, 0.82]);
      // Inboard radii must decrease so the exterior normal points inward
      // along the axle. Reversing the order also moves each incoming finish.
      if (side < 0) profile.reverse();
      const [first, ...rest] = profile;
      if (first) turn(m, w, divisions(m), first, rest);
    }
  });
  car.add(id + ".tyre.tread", "TyreTread", w.at, ["tyre", "rubber"], (m) => {
    const rows: Ring[] = [];
    const slick = car.p.tread === "slick";
    const rugged = car.p.tread === "trail";
    const detailed = m.level === 0 && !slick;
    // Two longitudinal water channels with V bases are bounded by the
    // crown height. Leave the centre land exactly at R to support the car.
    const depth = detailed ? Math.min(wall * 0.12, r * (rugged ? 0.029 : 0.014)) : 0;
    if (m.level < 2) rows.push(["tyre", 0.54, r - wall * 0.012, 0.065, 1]);
    if (detailed) rows.push(["tyre", 0.39, r], ["rubber", 0.33, r - depth]);
    rows.push(["tyre", 0.27, r, 0, 1], ["tyre", -0.27, r, 0, 1]);
    if (detailed) rows.push(["rubber", -0.33, r - depth], ["tyre", -0.39, r]);
    if (m.level < 2) rows.push(["tyre", -0.54, r - wall * 0.012, -0.065, 1]);
    rows.push(["tyre", -edge, shoulder, -0.58, 0.82]);
    turn(m, w, divisions(m), ["tyre", edge, shoulder, 0.58, 0.82], rows, depth);
  });
}

/** @param car - Owning pack builder. @param id - Wheel key.
 * @param w - Dimensions. @returns Nothing. Installs the continuous barrel
 * and its flange. The dark well ends at the opposite bead, never a floating ring. */
function barrel(car: Car, id: string, w: Station): void {
  const r = w.rim;
  car.add(id + ".rim", "WheelRim", w.at, ["rim", "chrome", "gunmetal"], (m) => {
    // Run backwards from the inboard bead over the return, through the
    // bore, then roll over a narrow polished edge at the outboard bead.
    const rows: Ring[] = [
      ["gunmetal", -0.89, 0.91 * r],
      ["gunmetal", 0.82, 0.91 * r],
    ];
    if (m.level < 2) rows.push(["rim", 0.93, 0.945 * r]);
    if (m.level === 0) rows.push(["chrome", 0.945, 0.962 * r]);
    rows.push(["rim", 0.89, r]);
    turn(m, w, divisions(m), ["gunmetal", -0.89, r], rows);
  });
}

/** A control section of one cast spoke. Angles use fractions of one spoke
 * pitch, radii use flange units, and depth uses tyre half-width units. */
type Blade = readonly [radius: number, centre: number, halfSpan: number, depth: number];

/** @param car - Admitted design controls. @param fork - Branch side for
 * bifurcated designs or zero for one-piece blades.
 * @returns Root, waist and tip. These are authored taper and sweep curves.
 * Half-spans stay strictly inside one pitch, including at ten-spoke density. */
function blade(car: Car, fork: number): readonly [Blade, Blade, Blade] {
  switch (car.p.rimStyle) {
    case "split":
      // A joined root parts into two slender arms with a deep Y opening.
      return [
        [0.27, fork * 0.115, 0.115, 0.72],
        [0.5, fork * 0.098, 0.077, 0.87],
        [0.95, fork * 0.225, 0.051, 0.85],
      ];
    case "mesh":
      // Consecutive paired webs touch between sectors at the middle ring.
      return [
        [0.27, fork * 0.08, 0.08, 0.72],
        [0.65, fork * 0.432, 0.068, 0.9],
        [0.95, fork * 0.273, 0.043, 0.85],
      ];
    case "star":
      // Broad roots and almost straight edges on a simple five-arm casting.
      return [
        [0.27, 0, 0.32, 0.72],
        [0.56, 0, 0.124, 0.9],
        [0.95, 0, 0.097, 0.86],
      ];
    case "aero":
      // Broad overlapping silhouette, a small tapered inlet between vanes.
      return [
        [0.27, -0.14, 0.345, 0.72],
        [0.64, 0.025, 0.404, 0.94],
        [0.95, 0.136, 0.345, 0.87],
      ];
    case "turbine":
      // Directional sweep leaves considerably more open area than aero.
      return [
        [0.27, -0.207, 0.193, 0.72],
        [0.62, 0.035, 0.129, 0.915],
        [0.95, 0.24, 0.077, 0.86],
      ];
    case "steel":
      // A pressed dish with scalloped ventilation rather than thin arms.
      return [
        [0.27, 0, 0.5, 0.72],
        [0.72, 0, car.d.survey?.stampedVent ?? 0.31, 0.82],
        [0.95, 0, 0.49, 0.85],
      ];
  }
}

/** Build an angular blade as a peaked machined surface over a darker casting.
 * @param m - Scoped writer. @param w - Wheel frame. @param angle - Sector centre.
 * @param pitch - Radians between sectors. @param shape - Axial loft controls.
 * @param cover - Broad blades need an extra angular division at the outer edge.
 * @returns Nothing. The far shape retains the same fork, sweep and taper. */
function spoke(
  m: Pen,
  w: Station,
  angle: number,
  pitch: number,
  shape: readonly [Blade, Blade, Blade],
  cover: boolean,
): void {
  const out: V = [w.side, 0, 0];
  const vertex = ([r, c, b, u]: Blade, offset: number, sink: number): V =>
    point(w, u - sink, r * w.rim, angle + pitch * (c + offset * b));
  const [root, waist, tip] = shape;
  for (const [a, b] of [
    [root, waist],
    [waist, tip],
  ] as const) {
    const left = vertex(a, -1, 0.029),
      right = vertex(a, 1, 0.029);
    const endLeft = vertex(b, -1, 0.029),
      endRight = vertex(b, 1, 0.029);
    if (m.level === 2 && !cover) {
      m.face("rim", out, left, right, endRight, endLeft);
      continue;
    }
    // A raised central crease allows the two bevels to catch the key
    // light at different camera angles. Arc subdivision keeps wide tips
    // seated in the lip, even on a four-sector wheel cover.
    // Narrow sectors need only two slices to seat their outer edge.
    const slices = cover && pitch > Math.PI / 3 ? 3 : 2;
    const top = (row: Blade, i: number): V => {
      const t = i / slices;
      return vertex(row, 2 * t - 1, i === 0 || i === slices ? 0.029 : 0);
    };
    for (let i = 0; i < slices; i++) {
      m.face("rim", out, top(a, i), top(a, i + 1), top(b, i + 1), top(b, i));
    }
    if (m.level === 2) continue;
    // A recessed rear face and actual side walls cast dark reveals at
    // oblique angles. Terminations are embedded in the hub and flange.
    for (const sign of [-1, 1]) {
      const theta = angle + (pitch * (a[1] + b[1] + sign * (a[2] + b[2]))) / 2;
      const tangent: V = [0, -sign * Math.sin(theta), sign * Math.cos(theta)];
      m.face(
        "gunmetal",
        tangent,
        vertex(a, sign, 0.029),
        vertex(b, sign, 0.029),
        vertex(b, sign, 0.155),
        vertex(a, sign, 0.155),
      );
    }
    if (m.level === 0)
      m.face(
        "gunmetal",
        [-w.side, 0, 0],
        vertex(a, -1, 0.155),
        vertex(a, 1, 0.155),
        vertex(b, 1, 0.155),
        vertex(b, -1, 0.155),
      );
  }
}

/** @param car - Owning builder. @param id - Root part ID.
 * @param w - Hub frame. @returns Nothing. Each cut or paired arm keeps
 * a deterministic picking key. Changing LOD never renumbers the blades. */
function spokes(car: Car, id: string, w: Station): void {
  const { spokes: count, rimStyle } = car.p;
  const pitch = tau / count;
  const forks = rimStyle === "split" || rimStyle === "mesh" ? [-1, 1] : [0];
  const cover = rimStyle === "aero" || rimStyle === "steel";
  for (let i = 0; i < count; i++) {
    for (const fork of forks) {
      const shape = blade(car, fork);
      const angle = i * pitch,
        mid = shape[1];
      const at = point(w, mid[3], mid[0] * w.rim, angle + mid[1] * pitch);
      const index = i * forks.length + (fork > 0 ? 2 : 1);
      car.add(id + ".rim.spoke" + String(index), "WheelSpoke", at, ["rim", "gunmetal"], (m) => {
        if (rimStyle === "steel" && car.d.survey?.pressedDish && m.level !== 2)
          pressedWeb(m, w, angle, pitch, mid[2]);
        else spoke(m, w, angle, pitch, shape, cover);
      });
    }
  }
}

/** @param m - Batched spoke writer. @param w - Local hub coordinate frame.
 * @param centre - Sector axis. @param pitch - Sector angle.
 * @param half - Half-width of the solid web as a fraction of the pitch.
 * @returns Nothing. Form a real aperture, not a black disc on the wheel.
 * Map a ring outward to the four edges of a polar cell. The same radial
 * stations on both sides keep all neighbouring stampings welded visually. */
function pressedWeb(m: Pen, w: Station, centre: number, pitch: number, half: number) {
  const steps = curveSamples(m, [8, 12, 16, 20], [8, 8, 8, 12], 8);
  const normal: V = [w.side, 0, 0];
  const section = (i: number) => {
    const phase = (tau * i) / steps + Math.PI / 4;
    const c = Math.cos(phase),
      s = Math.sin(phase);
    const k = 1 / Math.max(Math.abs(c), Math.abs(s));
    const edgeR = 0.683 + c * k * (c < 0 ? 0.414 : 0.265);
    const edgeA = centre + pitch * 0.5 * s * k;
    const radius = 0.683 + c * 0.106,
      angle = centre + pitch * s * (0.5 - half);
    return {
      edge: point(w, 0.743 + 0.17 * (edgeR - 0.27), edgeR * w.rim, edgeA),
      bead: point(w, 0.904, (radius + c * 0.021) * w.rim, angle + pitch * s * 0.027),
      lip: point(w, 0.856, radius * w.rim, angle),
      root: point(w, 0.691, radius * w.rim, angle),
    };
  };
  let left = section(0);
  for (let i = 1; i <= steps; i++) {
    const right = section(i);
    m.face("rim", normal, left.edge, right.edge, right.bead, left.bead);
    m.face("rim", normal, left.bead, right.bead, right.lip, left.lip);
    const axis = point(w, 0.7, 0.683 * w.rim, centre);
    const inward: V = [0, axis[1] - left.lip[1], axis[2] - left.lip[2]];
    m.face("gunmetal", inward, left.lip, right.lip, right.root, left.root);
    left = right;
  }
}

/** @param car - Builder and resolved design. @param id - Stable wheel key.
 * @param w - Hub frame. @returns Nothing. Add the central attachment,
 * removable cap and repeated hex heads under their actual parent. */
function hub(car: Car, id: string, w: Station): void {
  const r = w.rim;
  car.add(id + ".hub", "WheelHub", point(w, 0.72), ["rim", "gunmetal", "disc"], (m) => {
    // 30% flange radius covers the roots. The hub steps down into a
    // spindle at the disc and reaches the inboard suspension datum.
    const rows: Ring[] = [];
    if (m.level === 0) rows.push(["rim", 0.795, 0.256 * r]);
    rows.push(["rim", 0.716, 0.308 * r]);
    if (m.level < 2) rows.push(["gunmetal", 0.3, 0.308 * r]);
    rows.push(["disc", -0.89, 0.163 * r], ["gunmetal", -0.89, 0]);
    turn(m, w, m.level === 0 ? 24 : m.level === 1 ? 16 : 8, ["rim", 0.795, 0], rows);
  });
  car.add(
    id + ".hub.cap",
    "HubCap",
    point(w, 0.85),
    ["rim", "black", "chrome"],
    (m) => {
      // A slightly proud, dark centre with a machined retaining ring remains
      // distinguishable when lug nuts disappear at middle distance.
      const rows: Ring[] = [["black", 0.86, 0.109 * r]];
      if (!m.level) rows.push(["chrome", 0.853, 0.128 * r]);
      rows.push(["rim", 0.77, 0.145 * r]);
      turn(m, w, m.level === 0 ? 20 : 12, ["black", 0.865, 0], rows);
    },
    1,
  );
  // The platform's bolt circle is independent of the decorative spokes.
  const bolts = car.d.survey?.lugCount ?? 5;
  for (let i = 0; i < bolts; i++) {
    const angle = (tau * i) / bolts;
    const position = (u: number): V => point(w, u, 0.205 * r, angle);
    car.add(
      id + ".hub.nut" + String(i + 1),
      "WheelNut",
      position(0.814),
      ["disc", "gunmetal"],
      (m) => {
        m.rod("gunmetal", position(0.786), position(0.808), r * 0.052, 8);
        m.rod("disc", position(0.808), position(0.866), r * 0.036, 6);
      },
      0,
    );
  }
}

/** Form a curved painted caliper with bevelled ends, aligned with its rotor.
 * @param m - Scoped writer. @param w - Wheel frame.
 * @param radius - Radius of the friction track in metres.
 * @param angle - Bearing towards the centre of the wheelbase, in radians.
 * @param sweep - Half angle spanned by the contact pads, in radians.
 * @returns Nothing. The bridge clears the barrel and the rear of the spokes. */
function caliper(m: Pen, w: Station, radius: number, angle: number, sweep: number): void {
  // Clamping pad spans the outer third of the disc. Taper its two ends
  // and lower the painted face near the tips to catch a highlight.
  const steps = m.level === 0 ? 6 : 3;
  const out: V = [w.side, 0, 0];
  const section = (i: number) => {
    const t = (2 * i) / steps - 1;
    const a = angle + t * sweep;
    const trim = Math.abs(t) ** 4;
    const inner = radius * (0.685 + 0.095 * trim),
      outer = radius * (1.072 - 0.064 * trim);
    const face = 0.524 - 0.071 * trim;
    return [
      point(w, face, inner, a),
      point(w, face, outer, a),
      point(w, 0.364, outer, a),
      point(w, 0.364, inner, a),
    ] as const;
  };
  for (let i = 0; i < steps; i++) {
    const [a, b, c, d] = section(i),
      [e, f, g, h] = section(i + 1);
    const theta = angle + ((2 * i + 1) / steps - 1) * sweep;
    const y = Math.cos(theta),
      z = Math.sin(theta);
    m.face("brake", out, a, b, f, e);
    m.face("brake", [0, y, z], b, c, g, f);
    m.face("brake", [0, -y, -z], d, a, e, h);
    if (i === 0) m.face("brake", [0, z, -y], a, b, c, d);
    if (i === steps - 1) m.face("brake", [0, -z, y], e, f, g, h);
  }
}

/** @param car - Builder with brake selection. @param id - Parent station.
 * @param w - Wheel frame. @returns Nothing. Fit the rotor and opposing
 * caliper in the cavity behind the spokes. Rear brakes have less swept area. */
function brakes(car: Car, id: string, w: Station): void {
  const front = w.at[2] === car.d.front;
  const standard = car.p.brakes === "standard",
    ceramic = car.p.brakes === "ceramic";
  // Larger swept tracks and longer pads for performance brakes. The
  // largest bridge is 1.072*0.81 = 0.868 of the rim, inside the 0.91 bore.
  const radius = w.rim * (front ? 1 : 0.91) * (standard ? 0.675 : ceramic ? 0.81 : 0.766);
  const angle = (front ? -1 : 1) * 0.43 * Math.PI;
  car.add(id + ".rotor", "BrakeDisc", point(w, 0.29), ["disc", "gunmetal"], (m) => {
    const rows: Ring[] = [];
    if (m.level < 2) rows.push(["gunmetal", 0.35, radius * 0.54]);
    rows.push(["disc", 0.35, radius]);
    if (m.level < 2) rows.push(["gunmetal", 0.21, radius], ["disc", 0.21, 0]);
    turn(m, w, m.level === 0 ? 32 : m.level === 1 ? 20 : 16, ["disc", 0.35, 0], rows);
    if (m.level === 0 && !standard) {
      // Shallow dark drill marks. The friction track stays closed, so
      // these marks never masquerade as optical openings through the disc.
      // Separate the dark inserts from the track by 0.2 mm to avoid flicker.
      const marks = ceramic ? 32 : 20;
      const out: V = [w.side, 0, 0];
      for (let i = 0; i < marks; i++) {
        const a = (tau * i) / marks,
          rr = radius * (i % 2 ? 0.862 : 0.741);
        const [x, y, z] = point(w, 0.35 + 0.0002 / w.half, rr, a);
        const s = radius * 0.023;
        m.face("gunmetal", out, [x, y - s, z], [x, y, z + s], [x, y + s, z], [x, y, z - s]);
      }
    }
  });
  car.add(
    id + ".caliper",
    "BrakeCaliper",
    point(w, 0.45, 0.88 * radius, angle),
    ["brake"],
    (m) => {
      caliper(m, w, radius, angle, standard ? 0.33 : 0.49);
    },
    1,
  );
}

/** @param car - Chassis datums and part registry. @param id - Wheel key.
 * @param w - Wheel frame. @returns Nothing. Connect the hub to two inboard
 * pivots. Motion uses the exact same inboard and outboard bearings. */
function suspension(car: Car, id: string, w: Station): void {
  // Live front spindles reach the centre bearing. The wishbone stays
  // attached to the fixed end as the hub turns around its own centre.
  // Keep the short static spindle in the signed recipe and rear axle.
  const tip = car.previewOptics && w.at[2] === car.d.front ? 0 : -0.84;
  const { joint, mount: pivot } = wishbone(car.d, w.side, w.at[2]);
  car.add(
    id + ".spindle",
    "WheelSpindle",
    joint,
    ["disc"],
    (m) => {
      m.rod("disc", point(w, tip), point(w, -1.12), w.rim * 0.139, m.level === 0 ? 10 : 6);
    },
    1,
  );
  // The underbody covers the centre strip between the well liners.
  // Anchor both pivots 65 mm above its underside, with 280 mm fore-aft
  // separation. Keeping the signed vertical difference also handles a
  // lifted chassis where the floor is higher than the spindle.
  for (const direction of [1, -1]) {
    const mount: V = [pivot[0], pivot[1], pivot[2] + 0.14 * direction];
    const key = direction > 0 ? ".forwardArm" : ".trailingArm";
    car.add(
      id + key,
      "SuspensionArm",
      mount,
      ["gunmetal"],
      (m) => {
        // Both ends terminate inside solids. Six- and four-sided tubes keep
        // this largely occluded bracing inexpensive at the first two levels.
        m.rod(
          "gunmetal",
          joint,
          mount,
          Math.min(w.rim * 0.085, 0.023),
          m.level === 0 ? 6 : 4,
          false,
        );
      },
      1,
    );
  }
}

/** Register four wheel stations on the shared axle datums. All proportions
 * derive from the wheel envelope, independent of body and gallery identity.
 * @param car - Construction plan. The geometry callbacks only run for the
 * selected LOD. @returns Nothing. The registry retains stable part keys. */
export function wheels(car: Car): void {
  const d = car.d;
  for (const [axle, z] of [
    ["front", d.front],
    ["rear", d.rear],
  ] as const) {
    for (const side of [-1, 1]) {
      const id = axle + (car.isLeft(side) ? "Left" : "Right");
      const w: Station = {
        at: [side * d.track, d.r, z],
        side,
        half: d.tyre / 2,
        radius: d.r,
        rim: d.rim,
      };
      car.add(id, "Wheel", w.at, [], () => {}, -1);
      tyre(car, id, w);
      barrel(car, id, w);
      spokes(car, id, w);
      hub(car, id, w);
      brakes(car, id, w);
      suspension(car, id, w);
    }
  }
}
