import type { Car, Paint, Pen, V } from "../mesh";
import type { Layout } from "./layout";
import { detail, mix, profile, shapes } from "./layout";
import { shoulder } from "./shell";

/** Surface coordinates. U runs left to right across the rounded cab,
 * −1 and +1 lie on the straight walls. H is a section address with
 * integer stations −1 fairing, 0 deck, 1 apron, 2 tip, 3 mask, 4–5 glass, 6 header,
 * 7 eaves and 8 roof. A height of 4.5 means halfway up the screen. */
export type Surface = (u: number, h: number) => V;

/** @param t - Current car. @param s - Shared stations.
 * @returns A surface and the angular limits of the windscreen and pillars.
 * A signed angle parameter avoids the infinite slope of an ellipse written
 * as z(x) at the side. Contracting the cheek at the centre without moving
 * its endpoints gives the nose its plan-view taper. */
function drawing(t: Car, s: Layout) {
  const { p } = t;
  const [, roofReach, tipBase, slender] = shapes[profile(t)];
  const height = s.eave - s.base;
  const tip = tipBase + mix(-0.044, 0.067, p.unitTip / 100);
  const taper = slender * mix(0.43, 1.21, p.unitTaper / 100);
  // A small cosine term rounds a bluff tram. Limiting the second harmonic
  // below 1/2 guarantees that reach decreases monotonically away from U=0.
  const bow = (1 - slender) * mix(0.46, 0.18, p.unitBow / 100);
  // Slender, high-speed families have a smaller glazed cockpit above a
  // long painted hood. The larger, low-sill light-rail opening lets the
  // operator see down to the platform. Both obey the same section law.
  const aero = slender >= 0.4;
  const width = mix(0.318, 0.545, p.unitGlassWidth / 100) * (aero ? 0.842 : 1);
  const low = Math.max(
    tip + 0.085,
    mix(aero ? 0.567 : 0.52, aero ? 0.49 : 0.337, p.unitGlassHeight / 100),
  );
  const high = mix(aero ? 0.784 : 0.736, aero ? 0.88 : 0.929, p.unitGlassHeight / 100);
  const drop = Math.min(s.base - 0.38, s.urban ? 0.69 : 0.511);
  const returnDepth =
    p.sillDepth +
    (s.base - p.sillDepth) * (p.skirts === "none" ? 0 : p.skirts === "full" ? 0.78 : 0.33);
  const undercut = aero ? 0.021 : 0.047 + 0.067 * slender;
  // Lift the sill and pull the header down around the outer corners.
  // Dropping the sill along the return provides a real side window behind
  // the A pillar, with a broad sight line towards the adjacent platform.
  const at: Surface = (u, h) => {
    const angle = (u * Math.PI) / 2,
      si = Math.sin(angle),
      co = Math.cos(angle);
    const v = Math.abs(u),
      corner = Math.min(1, v / width) ** 4;
    const side = Math.max(0, (v - width) / (1 - width));
    const lo = low + 0.065 * corner - 0.049 * side,
      hi = high - 0.042 * corner + 0.016 * side;
    let y: number, x: number, reach: number;
    if (h < 0) {
      // Close the gap between the cantilever and the running gear.
      // Drop smoothly beneath the chin. At the two cut edges the return
      // meets the precise depth of the adjacent solebar and its skirt.
      const r = -h;
      y = s.base - r * mix(drop, returnDepth, v ** 7);
      x = s.half - 0.073 * r * r;
      reach = 1 - undercut - (0.033 * r + 0.071 * r * r);
    } else if (h > 7) {
      // Sweeping the same shoulder ellipse as the roof makes its two
      // boundary curves coincide with the two long roof rails exactly.
      const q = ((h - 7) * Math.PI) / 2,
        r = shoulder(s, q);
      y = r.y;
      x = r.x;
      reach = roofReach * Math.cos(q);
    } else {
      const f =
        h <= 1
          ? tip * h * 0.39
          : h <= 2
            ? mix(tip * 0.39, tip, h - 1)
            : h <= 3
              ? mix(tip, lo - 0.032, h - 2)
              : h <= 4
                ? mix(lo - 0.032, lo, h - 3)
                : h <= 5
                  ? mix(lo, hi, h - 4)
                  : h <= 6
                    ? mix(hi, hi + 0.034, h - 5)
                    : mix(hi + 0.034, 1, h - 6);
      x = s.half;
      y = s.base + height * f;
      // The quadratic undercut joins the Hermite bonnet with a common
      // horizontal derivative at the tip. Hermite also reaches the eave
      // with zero derivative, tangent to the start of the shoulder roll.
      const q = (f - tip) / (1 - tip);
      reach =
        f <= tip ? 1 - undercut * (1 - f / tip) ** 2 : 1 - (1 - roofReach) * q * q * (3 - 2 * q);
    }
    return [
      x * si * (1 - taper * co * co * reach),
      y,
      s.space.b + s.run * reach * co * (1 + bow * si * si),
    ];
  };
  return { at, width, aero, returnDepth };
}

/** @param at - Continuous cab geometry. @param u - Signed azimuth fraction.
 * @param h - Height station. @returns Unit exterior normal.
 * Differentiate the underlying surface rather than its coarse chords.
 * The small centred step resolves the 30 mm gasket and stays well above
 * cancellation in double precision. The roof terminates in a horizontal
 * tangent, so use its known normal at that collapsed pair of corners. */
export function normal(at: Surface, u: number, h: number): V {
  if (h >= 8) return [0, 1, 0];
  const e = 0.0001;
  const a = at(Math.max(-1, u - e), h),
    b = at(Math.min(1, u + e), h);
  const c = at(u, Math.max(-1, h - e)),
    d = at(u, h + e);
  const ax = b[0] - a[0],
    ay = b[1] - a[1],
    az = b[2] - a[2];
  const bx = d[0] - c[0],
    by = d[1] - c[1],
    bz = d[2] - c[2];
  const x = ay * bz - az * by,
    y = az * bx - ax * bz,
    z = ax * by - ay * bx;
  const k = 1 / Math.hypot(x, y, z);
  return [x * k, y * k, z * k];
}

/** @param m - Requested writer. @param paint - Material role.
 * @param at - Surface in section coordinates. @param a - Initial azimuth.
 * @param b - Final azimuth. @param l - First station. @param r - Last.
 * @param cols - Horizontal segments. @param rows - Vertical segments.
 * Four smooth corner normals are reused across each row. Corners on the
 * same mathematical surface share highlights even across material seams. */
function patch(
  m: Pen,
  paint: Paint,
  at: Surface,
  a: number,
  b: number,
  l: number,
  r: number,
  cols: number,
  rows: number,
) {
  for (let j = 0; j < rows; j++) {
    const h = mix(l, r, j / rows),
      k = mix(l, r, (j + 1) / rows);
    let left = at(a, h),
      upper = at(a, k),
      nl = normal(at, a, h),
      nu = normal(at, a, k);
    for (let i = 1; i <= cols; i++) {
      const u = mix(a, b, i / cols);
      const right = at(u, h),
        top = at(u, k),
        nr = normal(at, u, h),
        nt = normal(at, u, k);
      // The reference lies in the correct exterior half-space on the
      // curved returns too, where the outward direction is mostly ±X.
      const out: V = [nl[0] + nt[0], nl[1] + nt[1], nl[2] + nt[2]];
      const smooth = (v: V) => (v === left ? nl : v === right ? nr : v === upper ? nu : nt);
      // On both shoulder returns the outer edge and the top edge converge
      // on Z = space.b. Split the quad from its interior point to the
      // shared corner. The other diagonal puts all three vertices of one
      // triangle on the cut plane, normal to the intended roof tangent.
      if (h >= 7 && u <= 0) m.face(paint, out, right, top, upper, left, smooth);
      else m.face(paint, out, left, right, top, upper, smooth);
      left = right;
      upper = top;
      nl = nr;
      nu = nt;
    }
  }
}

/** A shared angular cut. All vertical zones including the closing floor
 * must use the same azimuth knots, especially at a narrow centre post. */
interface Column {
  /** Signed initial azimuth divided by π/2. */ readonly a: number;
  /** Signed final azimuth divided by π/2. */ readonly b: number;
  /** Treatment between stations 4 and 5. */ readonly kind: "screen" | "side" | "pillar" | "metal";
}

/** @param t - Car receiving the cab. @param s - Same plan as the deck cut.
 * Partition the overall shell before drawing. The glazing owns exactly
 * those quadrilaterals omitted by the metalworker. No opaque duplicate
 * shell is hidden beneath the windshield. */
export function nose(t: Car, s: Layout) {
  const { p } = t,
    { at, width, aero, returnDepth } = drawing(t, s);
  const columns: Column[] = [];
  const count = p.unitGlass === "panoramic" ? 1 : p.unitGlass === "split" ? 2 : 3;
  const step = (2 * width) / count;
  for (let i = 0; i < count; i++) {
    const l = -width + i * step;
    // A centre mullion occupies roughly 40 mm at nominal width.
    if (i > 0) columns.push({ a: l - 0.01, b: l + 0.01, kind: "pillar" });
    columns.push({
      a: i === 0 ? l : l + 0.01,
      b: i === count - 1 ? width : l + step - 0.01,
      kind: "screen",
    });
  }
  for (const sign of [-1, 1]) {
    const add = (a: number, b: number, kind: Column["kind"]) => {
      columns.push({ a: sign < 0 ? -b : a, b: sign < 0 ? -a : b, kind });
    };
    if (aero) {
      add(width, width + 0.026, "pillar");
      add(width + 0.026, width + 0.103, "metal");
      add(width + 0.103, width + 0.126, "pillar");
    } else add(width, width + 0.042, "pillar");
    add(width + (aero ? 0.126 : 0.042), 0.92, "side");
    add(0.92, 1, "metal");
  }
  // The central cut captures the exact tip even for a single windscreen.
  // A finer step at the near LOD is important for smooth swept lamp carriers.
  const samples = (m: Pen, c: Column) => {
    const n = Math.max(1, Math.ceil((c.b - c.a) * detail(m, 21, 11, 5)));
    return c.a < 0 && c.b > 0 ? n + (n % 2) : n;
  };
  const apron: Paint = p.unitApron === "auto" ? (s.urban ? "body" : "secondary") : p.unitApron;
  const atCab: V = [0, (s.eave + s.base) / 2, s.space.b + s.run / 2];
  t.add("coach.cab", "DrivingCab", atCab, [], () => {}, -1);
  t.proxy("coach.cab", atCab, [t.d.width, t.d.height, s.run]);
  t.add("coach.cab.chin", "CabShell", at(0, -0.5), ["frame", apron], (m) => {
    // The front floor follows the rounded perimeter, including both side
    // returns. One indexed triangle per azimuth closes the underside.
    const centre: V = [0, s.base - returnDepth, s.space.b];
    for (const c of columns) {
      const n = samples(m, c);
      patch(m, "frame", at, c.a, c.b, -1, -0.8, n, 1);
      patch(m, apron, at, c.a, c.b, -0.8, 0, n, detail(m, 4, 2, 1));
      for (let i = 0; i < n; i++)
        m.face(
          "frame",
          [0, -1, 0],
          centre,
          at(mix(c.a, c.b, i / n), -1),
          at(mix(c.a, c.b, (i + 1) / n), -1),
        );
    }
  });
  t.add("coach.cab.shell", "CabShell", atCab, ["body", p.coachRoof], (m) => {
    for (const c of columns) {
      const n = samples(m, c);
      patch(m, "body", at, c.a, c.b, 0, 1, n, 1);
      patch(m, "body", at, c.a, c.b, 1, 2, n, detail(m, 3, 2, 1));
      patch(m, "body", at, c.a, c.b, 2, 3, n, detail(m, 3, 2, 1));
      if (c.kind === "metal") {
        // Match the side-glass knots. A single coarser strip here would
        // bridge the curved pillar with a chord and leave a visible leak.
        patch(m, "body", at, c.a, c.b, 3, 4, n, 1);
        patch(m, "body", at, c.a, c.b, 4, 5, n, detail(m, 7, 4, 2));
        patch(m, "body", at, c.a, c.b, 5, 6, n, 1);
      }
      patch(m, "body", at, c.a, c.b, 6, 7, n, detail(m, 3, 2, 1));
      patch(m, p.coachRoof, at, c.a, c.b, 7, 8, n, detail(m, 9, 5, 3));
    }
  });
  t.add("coach.cab.floor", "CabFloor", [0, s.base, atCab[2]], [p.coachFloor], (m) => {
    // Fill the exact bottom curve with a fan. Its diameter touches the
    // frame deck only at the join, so a long nose has no projecting plate.
    const origin: V = [0, s.base, s.space.b];
    for (const c of columns) {
      const n = samples(m, c);
      for (let i = 0; i < n; i++) {
        const a = at(mix(c.a, c.b, i / n), 0),
          b = at(mix(c.a, c.b, (i + 1) / n), 0);

        m.face(p.coachFloor, [0, 1, 0], origin, a, b);
      }
    }
  });
  t.add("coach.cab.seal", "WindscreenSeal", at(0, 3.5), [p.unitMask], (m) => {
    for (const c of columns) {
      if (c.kind === "metal") continue;
      const n = samples(m, c);
      patch(m, p.unitMask, at, c.a, c.b, 3, 4, n, 1);
      patch(m, p.unitMask, at, c.a, c.b, 5, 6, n, 1);
      if (c.kind === "pillar") patch(m, p.unitMask, at, c.a, c.b, 4, 5, n, detail(m, 7, 4, 2));
    }
  });
  for (const [i, c] of columns.entries()) {
    if (c.kind !== "screen" && c.kind !== "side") continue;
    t.add(
      "coach.cab.pane" + String(i),
      c.kind === "screen" ? "Windscreen" : "CoachWindow",
      at((c.a + c.b) / 2, 4.5),
      ["glass"],
      (m) => {
        patch(m, "glass", at, c.a, c.b, 4, 5, samples(m, c), detail(m, 7, 4, 2));
      },
    );
  }
  return { at, width };
}
