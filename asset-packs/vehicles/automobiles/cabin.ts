import { beltStation, hasQuarter, rearPost, frontPost } from "./side-doors";
import { painted, stripe } from "./coachwork";
import type { Car, Paint, Pen, V } from "./mesh";
import { cockpit, mirrors, roofEquipment } from "./cabin-fittings";
import { detailedInterior, type CabinDetail } from "./cabin-interior";
export { cabinTypes } from "./cabin-types";

/** Unit-square maps in metres. On an end screen X is signed across the car,
 * on a side X runs from rear to front. Y always rises from belt to cant rail. */
type Patch = (x: number, y: number) => V;

/** One shared drawing for the five surface patches. Cut at h=0 the result is
 * the exact rectangular opening on the shoulder. Cut at h=1 and every corner
 * sits on the roof edge. This avoids projecting four windows independently
 * onto a shell and then trying to hide gaps with oversized mouldings.
 * @param car - Resolved body stations, all distances in metres.
 * @returns Point at signed half-width u, fore/aft station t, height fraction h.
 */
export function glasshouse({ p, d }: Car) {
  const rounded = 1 - p.boxiness / 100;
  const inset = d.glassWidth * (0.065 + (0.195 * p.roofNarrowing) / 100);
  const rise = p.height - d.belt;

  // Scale the crown to the smaller cabin heights. Circular-looking fourth
  // powers leave a shallow central plateau and roll over at the edges.
  const camber = Math.min(0.067, 0.13 * rise) * (0.68 + 0.32 * rounded);

  // A quadratic interpolating the two ends and a displaced midpoint has
  // derivative span + 4*displacement*(1-2t). Keep displacement < span/4
  // to exclude folds. The belt pin is already in [35%,58%] of the opening.
  const span = d.roofFront - d.roofRear;
  const baseShift = d.pillar - (d.frontBase + d.rearBase) / 2;
  const topShift = Math.max(
    -0.16 * span,
    Math.min(0.16 * span, d.pillar - (d.roofFront + d.roofRear) / 2),
  );

  // Along a highly swept pillar a short roof can fold the side projection.
  // For Y=rise*h - h*fall*(2t-1)^2 the absolute slope |Y_t| <= 4*fall.
  // Preserve a positive side Jacobian Y_h Z_t - Y_t Z_h. Bound the smallest
  // Z_t on both interpolants and the largest rake speed Z_h on the side.
  // Leave a fifth in reserve for the straight chords at the coarsest level.
  const slowest = Math.min(
    span - 4 * Math.abs(topShift),
    d.frontBase - d.rearBase - 4 * Math.abs(baseShift),
  );
  const sweep =
    1.23 *
    (Math.max(d.frontBase - d.roofFront, d.roofRear - d.rearBase) + Math.abs(topShift - baseShift));
  const limit = (0.8 * slowest * (rise - camber)) / (4 * sweep + slowest);
  const fall = Math.min(limit, Math.min(0.078, 0.16 * rise) * (0.35 + 0.65 * rounded));

  return (u: number, t: number, h: number): V => {
    const a = 2 * t - 1,
      bulge = 1 - a * a;
    const base = beltStation(d, t);
    // Bow the header outwards by 22–76 mm at centre. It dies at |u|=1,
    // so the side pillar and windscreen edges share the very same curve.
    const bow = (0.022 + 0.054 * rounded) * (1 - u * u);
    const top = d.roofRear + span * t + topShift * bulge + a * bow;
    // Mild rake acceleration and outward curvature below the rain gutter.
    // Boxier profiles approach a straight section and a flatter roof.
    const rake = h * (1 - 0.23 * rounded * (1 - h));
    const half = d.glassWidth - inset * rake + 0.013 * h * bulge - 0.022 * h ** 6;
    const drop = camber * (0.42 * u ** 2 + 0.58 * u ** 6) + fall * a * a;
    return [
      u * half,
      d.belt + (rise - drop) * h + (d.waist(base) - d.belt) * (1 - h),
      base + (top - base) * rake,
    ];
  };
}

/** Surface evaluator in signed half-width, rear-to-front and vertical coordinates. */
export type Canopy = ReturnType<typeof glasshouse>;

/** @param a - First knot. @param b - Last knot. @param n - Positive chord count.
 * @returns Ordered knots, including both ends so adjacent patches meet exactly. */
function knots(a: number, b: number, n: number): number[] {
  return Array.from({ length: n + 1 }, (_, i) => (i === n ? b : a + ((b - a) * i) / n));
}

/** @param m - Current material writer. @param paint - Assigned finish.
 * @param normal - Outward hemisphere, including the mirrored side.
 * @param point - Surface in local drawing coordinates.
 * @param xs - Horizontal subdivisions. @param ys - Vertical subdivisions.
 * @param accept - Optional rectangular cutout predicate at cell midpoints.
 * @returns Nothing. Cells belong to one material only, even around transparent
 * openings. The quarter lights and sunroof are genuine holes in the metal.
 */
function sheet(
  m: Pen,
  paint: Paint,
  normal: V,
  point: Patch,
  xs: number[],
  ys: number[],
  accept?: (x: number, y: number) => boolean,
): void {
  for (const [i, x] of xs.entries()) {
    const r = xs[i + 1];
    if (r === undefined) break;
    for (const [j, y] of ys.entries()) {
      const t = ys[j + 1];
      if (t === undefined) break;
      if (accept && !accept((x + r) / 2, (y + t) / 2)) continue;
      const a = point(x, y),
        b = point(r, y),
        c = point(r, t),
        d = point(x, t);
      // Differentiate the continuous surface so reflections do not break at
      // each chord or change abruptly between levels. A step of 1e-5 drawing
      // units (~10 μm) stays well above binary64 cancellation and far below
      // the finest seal width. X×Y faces forward at the windshield, down on
      // the roof and left on a side. The unit reference selects the sign.
      const smooth = (v: V): V => {
        const u = v === a || v === d ? x : r,
          h = v === a || v === b ? y : t;
        const dx = point(u + 1e-5, h),
          dy = point(u, h + 1e-5);
        const ax = dx[0] - v[0],
          ay = dx[1] - v[1],
          az = dx[2] - v[2];
        const bx = dy[0] - v[0],
          by = dy[1] - v[1],
          bz = dy[2] - v[2];
        const sign = normal[2] - normal[0] - normal[1];
        return [sign * (ay * bz - az * by), sign * (az * bx - ax * bz), sign * (ax * by - ay * bx)];
      };
      m.face(paint, smooth(a), a, b, c, d, smooth);
    }
  }
}

/** @param m - Requested level. @returns Heights shared by the two end caps
 * and both sides. Bottom 6.5% and top 11% are reserved for structural bands. */
function heights(m: Pen): number[] {
  return [0, 0.032, ...knots(0.065, 0.89, m.level === 0 ? 7 : m.level === 1 ? 4 : 2), 0.93, 1];
}

/** @param m - Requested level. @param car - Livery. @returns Signed width knots shared by roof and
 * windscreens. The 2% bands are the rubber seals, flanked by body-colour steel.
 * The coarsest level keeps the optical border even with just two inner chords. */
function transverse(m: Pen, car: Car): number[] {
  const cuts = [
    -1,
    -0.955,
    -0.922,
    -0.756,
    ...knots(-0.728, 0.728, m.level === 0 ? 10 : m.level === 1 ? 6 : 2),
    0.756,
    0.922,
    0.955,
    1,
  ];
  // Carry bonnet stripes across the solid roof, retaining the same samples
  // in both windscreens and in the glass insert. Resolve tiny near-coincidences
  // in favour of the graphic so the metal strip never flickers.
  const edges = stripe(car).flatMap((x) => (x === 0 ? [0] : [-x, x]));
  return [...edges, ...cuts.filter((x) => !edges.some((v) => Math.abs(x - v) < 0.005))].sort(
    (a, b) => a - b,
  );
}

/** @param car - Resolved vehicle. @param at - Analytic glasshouse.
 * @param end - Longitudinal sign. A positive end faces the road ahead.
 * @returns Nothing. Register the glass before its perimeter and wiping blades.
 */
function windscreen(car: Car, at: Canopy, end: number): void {
  const front = end > 0,
    id = front ? "cabin.windshield" : "cabin.backlight";
  const point: Patch = (u, h) => at(u, front ? 1 : 0, h);
  const normal: V = [0, 0, end];
  // The dark ceramic border extends to the scuttle at the bottom. The two
  // remaining exterior strips close the metal A or C/D pillar in the end view.
  const glass = (u: number, h: number) => Math.abs(u) < 0.922 && h > 0.065 && h < 0.93;
  const metal = (u: number, h: number) => Math.abs(u) > 0.955 || h > 0.93;
  car.add(id, front ? "Windshield" : "RearWindow", point(0, 0.5), ["glass"], (m) => {
    sheet(m, "glass", normal, point, transverse(m, car), heights(m), glass);
  });
  car.add(id + ".seal", "WindowSeal", point(0, 0.032), ["rubber"], (m) => {
    const xs = transverse(m, car),
      ys = heights(m);
    sheet(m, "rubber", normal, point, xs, ys, (u, h) => !glass(u, h) && !metal(u, h));
  });
  car.add(id + ".frame", "WindshieldFrame", point(0, 0.965), ["body"], (m) => {
    sheet(m, "body", normal, point, transverse(m, car), heights(m), metal);
  });

  if (!front) return;
  // Each flexible blade follows the curved pane with short segments. Their
  // resting positions are staggered to keep both swept edges above the seal.
  for (const sign of [-1, 1]) {
    const root = sign < 0 ? -0.23 : 0.68;
    const height = sign < 0 ? 0.135 : 0.09;
    const blade = (s: number): V => {
      const [x, y, z] = point(root - 0.62 * s, height + 0.026 * s);
      return [x, y + 0.005, z + 0.006];
    };
    car.add(
      id + (car.isLeft(sign) ? ".left" : ".right"),
      "Wiper",
      blade(0.5),
      ["plastic"],
      (m) => {
        const n = m.level === 0 ? 5 : 2;
        for (let i = 0; i < n; i++)
          m.rod("plastic", blade(i / n), blade((i + 1) / n), 0.007, 5, false);
        m.rod("plastic", point(root, 0.028), blade(0.42), 0.009, 5);
      },
      1,
    );
  }
}

/** One bay along a side elevation. Endpoints are normalized longitudinal
 * knots, and panel depth controls curvature without changing semantic IDs. */
interface Bay {
  /** Stable ID relative to the current side. */ readonly key: string;
  /** Initial and final station, rear to front. */ readonly a: number;
  /** Final station of this bay. */ readonly b: number;
  /** A pillar uses steel or a dark applique. A window also has end seals. */
  readonly pillar: boolean;
}

/** @param quarter - A separate rear quarter light fits on longer roofs.
 * @param leading - Front hinge shared with the painted sheet.
 * @param quarterStart - Optional measured end of the D pillar.
 * @param measured - Closing edge of the C pillar and door jamb.
 * @returns Side bays covering [0,1] without overlap. Wide buttresses take
 * 12% at the rear and a slim 7% at front, the B post straddles the door pin.
 * A compact side keeps a single rear pane. */
function bays(quarter: boolean, leading: number, quarterStart = 0.12, measured?: number): Bay[] {
  const divider = measured === undefined ? 0.254 : measured - 0.032;
  const layout: Bay[] = [
    { key: quarter ? "pillarD" : "pillarC", a: 0, b: quarter ? quarterStart : 0.12, pillar: true },
  ];
  if (quarter)
    layout.push(
      { key: "quarter", a: quarterStart, b: divider, pillar: false },
      { key: "pillarC", a: divider, b: rearPost(quarter, measured), pillar: true },
    );
  layout.push(
    { key: "rear", a: rearPost(quarter, measured), b: 0.477, pillar: false },
    { key: "pillarB", a: 0.477, b: 0.523, pillar: true },
    { key: "front", a: 0.523, b: leading, pillar: false },
    { key: "pillarA", a: leading, b: 1, pillar: true },
  );
  return layout;
}

/** @param m - Requested level. @param bay - One logical column.
 * @returns Column knots shared by side glass and matching roof. Keep 1.2%
 * of the drawing for each upright glass seal, regardless of tessellation. */
function columns(m: Pen, { a, b, pillar }: Bay): number[] {
  if (pillar) return knots(a, b, m.level === 0 || (a < 0.5 && b > 0.5) ? 2 : 1);
  const n = Math.ceil((b - a) * (m.level === 0 ? 19 : m.level === 1 ? 10 : 4));
  return [a, ...knots(a + 0.012, b - 0.012, n), b];
}

/** @param car - Resolved recipe. @param at - Continuous section evaluator.
 * @param parts - Ordered bays. @param side - Signed outboard direction.
 * @param articulated - Split the waist and upper seal by actual door leaf
 * in Models only. The continuous cant rail above h=0.93 belongs to the roof.
 * @returns Nothing. The installed v1 projection retains uninterrupted rails.
 */
function sideLight(car: Car, at: Canopy, parts: Bay[], side: number, articulated: boolean): void {
  const id = car.isLeft(side) ? "cabin.left" : "cabin.right";
  const trim = car.p.windowTrim,
    normal: V = [side, 0, 0];
  const point: Patch = (s, h) => at(side, s, h);
  const moves = (bay: Bay) =>
    articulated && (bay.key === "front" || (bay.key === "rear" && car.p.doors === "four"));
  const rails = (m: Pen, x: number[]) => {
    sheet(m, trim, normal, point, x, [0, 0.032]);
    sheet(m, "rubber", normal, point, x, [0.032, 0.065]);
    sheet(m, trim, normal, point, x, [0.89, 0.93]);
  };
  car.add(
    id,
    "WindowMoulding",
    point(0.5, 0.04),
    trim === "body" ? ["body", "rubber"] : ["body", "rubber", trim],
    (m) => {
      for (const bay of parts) {
        const x = columns(m, bay);
        // Painted returns join roof and waist. The trim and flocked weather
        // seals are flush with the glass, avoiding translucent overlays.
        // Stop the bright line at the outer posts so the flank paint flows
        // through both ends, including on cars with polished window trim.
        if (bay.a === 0 || bay.b === 1) {
          sheet(m, "body", normal, point, x, [0, 0.032, 0.065]);
          sheet(m, "body", normal, point, x, [0.89, 0.93, 1]);
          continue;
        }
        if (!moves(bay)) rails(m, x);
        sheet(m, "body", normal, point, x, [0.93, 1]);
      }
    },
  );
  for (const bay of parts) {
    const { a, b, pillar, key } = bay;
    const centre = point((a + b) / 2, 0.5);
    const name = id + "." + key;
    if (pillar) {
      const finish =
        !car.d.survey?.paintedPillars && (key === "pillarB" || (key === "pillarC" && a > 0))
          ? "black"
          : "body";
      car.add(name, "RoofPillar", centre, [finish], (m) => {
        sheet(m, finish, normal, point, columns(m, bay), heights(m).slice(2, -2));
        // When both leaves open, the B post must still meet the chassis,
        // not end in mid-air at the belt. Its lower half sits behind both
        // liners (22 mm deep), with a short return up to the glazing.
        if (articulated && key === "pillarB" && car.p.doors === "four") {
          const { glassWidth, floor, belt, pillar } = car.d;
          const width = (point(b, 0)[2] - point(a, 0)[2]) * 0.9;
          m.box(
            finish,
            [side * (glassWidth - 0.055), (belt + floor + 0.07) / 2, pillar],
            [0.055, belt - floor - 0.07, width],
          );
          m.box(finish, [side * (glassWidth - 0.014), belt - 0.006, pillar], [0.028, 0.012, width]);
        }
      });
    } else {
      car.add(name, "SideWindow", centre, ["glass"], (m) => {
        sheet(m, "glass", normal, point, columns(m, bay).slice(1, -1), heights(m).slice(2, -2));
      });
      if (moves(bay))
        car.add(
          name + ".moulding",
          "WindowMoulding",
          point((a + b) / 2, 0.032),
          [trim, "rubber"],
          (m) => {
            rails(m, columns(m, bay));
          },
        );
      car.add(name + ".seal", "WindowSeal", point(a + 0.006, 0.5), ["rubber"], (m) => {
        const h = heights(m).slice(2, -2);
        sheet(m, "rubber", normal, point, [a, a + 0.012], h);
        sheet(m, "rubber", normal, point, [b - 0.012, b], h);
      });
    }
  }
}

/** @param car - Resolved drawing. @param detail - Optional cabin furnishings.
 * @param articulated - Split moving rails and expose the fixed B post in Models.
 * @returns Nothing. Generate only the
 * selected detail level. The five patches share knots even on a low fastback
 * fitted with a luggage rack or an upright, short-wheelbase panoramic car.
 */
export function cabin(car: Car, detail?: CabinDetail, articulated = false): void {
  glazedShell(car, articulated, mirrors);
  const at = glasshouse(car);
  cockpit(car, at, articulated);
  if (detail) detailedInterior(car, at, detail, articulated);
}

/** @param car - Plan owning the roof, glazing and fixed posts.
 * @param articulated - Carry the pane on its own door leaf.
 * @param mirror - Mirror assembly for this particular greenhouse.
 * Leave the occupant area clear for independent coachbuilders. */
export function glazedShell(car: Car, articulated: boolean, mirror: typeof mirrors): void {
  const { p, d } = car,
    at = glasshouse(car);
  // The second fixed upright must leave usable glass behind it. The shorter
  // of the belt and roof spans controls the available quarter-light length.
  const parts = bays(hasQuarter(d), frontPost(d), d.survey?.quarterStart, d.survey?.rearPost);
  const point: Patch = (u, t) => at(u, t, 1);
  const top: V = [0, 1, 0];
  const start = p.roof === "panorama" ? 0.12 : 0.5;
  // Both sunroof dimensions coincide with existing cut lines. Seal and pane
  // replace metal from the same partition, so vision can see the actual seats.
  const opening = (x: number, y: number) =>
    p.roof !== "solid" && Math.abs(x) < 0.756 && y > start && y < 0.93;
  const pane = (x: number, y: number) =>
    Math.abs(x) < 0.728 && y > (start === 0.5 ? 0.523 : 0.132) && y < 0.918;
  const rows = (m: Pen) => [0, ...parts.flatMap((b) => columns(m, b).slice(1))];
  car.add(
    "cabin",
    "RoofPanel",
    point(0, 0.5),
    stripe(car).length ? ["roof", "accent"] : ["roof"],
    (m) => {
      const xs = transverse(m, car),
        ys = rows(m);
      sheet(m, "roof", top, point, xs, ys, (x, y) => !opening(x, y) && !painted(car, x));
      if (stripe(car).length)
        sheet(m, "accent", top, point, xs, ys, (x, y) => !opening(x, y) && painted(car, x));
    },
  );
  if (p.roof !== "solid") {
    car.add("cabin.sunroof", "Sunroof", point(0, (start + 0.93) / 2), ["glass"], (m) => {
      sheet(m, "glass", top, point, transverse(m, car), rows(m), pane);
    });
    car.add("cabin.sunroof.seal", "SunroofSeal", point(0, start), ["rubber"], (m) => {
      sheet(
        m,
        "rubber",
        top,
        point,
        transverse(m, car),
        rows(m),
        (x, y) => opening(x, y) && !pane(x, y),
      );
    });
  }
  for (const sign of [-1, 1]) {
    windscreen(car, at, sign);
    sideLight(car, at, parts, sign, articulated);
    mirror(car, at, sign);
  }
  roofEquipment(car, at);
}
