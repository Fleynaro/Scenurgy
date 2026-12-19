import { deck, painted, patch, run, side, stripe } from "./coachwork";
import type { Car, V, Paint, Pen } from "./mesh";
import { mix, clamp, type Valance } from "./layout";
import { previewCabinDatums } from "./layout";
import {
  beltStation,
  frontPost,
  doorBays,
  doorLining,
  doorSills,
  ventPlacement,
} from "./side-doors";
import { tuning } from "./tuning";
import { closureLimits, liftgateBody } from "./service-bays";
import type { ServiceSettings } from "./service-settings";

/** @param car - Side profile. @param axle - Wheel station in metres.
 * @param z - Longitudinal cut. @returns Unpainted lower boundary height.
 *
 * Build a semicircular wheel house with a short near-vertical return below
 * the axle. A lifted floor intersects the circle above its centre and needs
 * no return. The 5 mm run leaves a single-valued function even at the feet. */
function opening({ d }: Car, axle: number, z: number) {
  const R = d.r + d.gap,
    dist = Math.abs(z - axle);
  if (dist > R)
    return mix(d.floor, Math.max(d.floor, d.r), clamp((R + 0.005 - dist) / 0.005, 0, 1));
  return Math.max(d.floor, d.r + Math.sqrt(Math.max(0, R ** 2 - dist ** 2)));
}
/** @param car - Wheel and shoulder constraints. @param z - Section position.
 * @returns Bottom of the side skin in local shoulder fractions. The tiny
 * upper clamp keeps a positive strip on an extreme forward-sloping coupe. */
function bottom(car: Car, z: number) {
  const { d } = car;
  return clamp(
    (opening(car, z < 0 ? d.rear : d.front, z) - d.floor) / (d.shoulder(z) - d.floor),
    0,
    0.986,
  );
}
/** @param car - Glasshouse and wheel datums. @returns Panel boundaries
 * from the tail. The rear door ends before a wagon's fixed quarter light.
 * @param articulated - Use the glasshouse knots in Models and retain the
 * original v1 coachwork datums for installed asset recipes. */
function cuts(car: Car, articulated: boolean) {
  const { d, p } = car;
  if (articulated) {
    const bays = doorBays(car);
    return [d.tail, ...bays.map((bay) => bay.from), beltStation(d, frontPost(d)), d.nose];
  }
  const a = d.rearBase + 0.19 * (d.pillar - d.rearBase);
  const b = d.frontBase - 0.08 * (d.frontBase - d.pillar);
  return [d.tail, ...(p.doors === "four" ? [a] : []), d.pillar, b, d.nose];
}
/** @param car - Assembly. @param m - Requested detail. @returns One shared
 * longitudinal sampling. Door creases, wheel arches and lid edges retain
 * their analytic registration when the straight spans are simplified.
 * Insert the most important knots first. Submillimetre slivers at coincident
 * arc/door cuts would turn into zero-area faces in a Float32Array. */
function sections(car: Car, m: Pen, articulated = false) {
  const { d } = car,
    R = d.r + d.gap;
  const knots = [...cuts(car, articulated), d.frontBase, d.rearBase];
  const add = (z: number, tol = 0.0005) => {
    if (!knots.some((x) => Math.abs(x - z) < tol)) knots.push(z);
  };
  for (const axle of [d.rear, d.front]) {
    const t = Math.acos(Math.max(0, (d.floor - d.r) / R));
    for (const a of run(-t, t, m.level === 0 ? 24 : m.level === 1 ? 14 : 10))
      add(axle + R * Math.sin(a));
    if (d.floor < d.r) for (const sign of [-1, 1]) add(axle + sign * (R + 0.005));
  }
  // Short lids still need enough rows to resolve their camber. The pickup
  // cutout replaces a rectangle bounded by exact rows in the same sheet.
  for (const end of [-1, 1]) {
    const base = end === 1 ? d.frontBase : d.rearBase;
    if (end < 0 && car.p.body === "pickup") for (const t of [0.09, 0.9]) add(mix(base, d.tail, t));
    for (const t of run(0, 1, m.level === 0 ? 10 : m.level === 1 ? 6 : 3))
      add(mix(base, end * d.nose, t), 0.028);
  }
  for (const z of run(d.rearBase, d.frontBase, m.level === 0 ? 13 : 7)) add(z, 0.055);
  return knots.sort((a, b) => a - b);
}
/** @param knots - Increasing knots. @param draw - One callback per interval.
 * The iterator never joins the last and first points of an open sheet. */
function pairs(knots: readonly number[], draw: (a: number, b: number) => void) {
  for (const [i, a] of knots.entries()) {
    const b = knots[i + 1];
    if (b !== undefined) draw(a, b);
  }
}
/** @param level - Tessellation level. @returns Side highlights are driven
 * by tighter samples at the rolled bottom and pronounced upper shoulder. */
const heights = (level: number) =>
  level === 0
    ? [0, 0.065, 0.14, 0.23, 0.36, 0.5, 0.66, 0.77, 0.86, 0.93, 0.972, 1]
    : level === 1
      ? [0, 0.13, 0.26, 0.5, 0.72, 0.89, 1]
      : [0, 0.18, 0.57, 0.88, 1];
/** @param m - Active tessellation. @param press - Optional hem and lamp rebate.
 * @returns Normalised rows. Retain shared knots on the
 * stationary quarter and the end sheet even when the rest simplifies. */
function apronRows(m: Pen, press?: Valance) {
  const rows = heights(m.level);
  if (!press) return rows;
  for (const row of press.recess ? [0.092, 0.32, 0.5, 0.556, 0.862, 0.926] : [0.092, 0.32])
    if (!rows.some((v) => Math.abs(v - row) < 0.009)) rows.push(row);
  return rows.sort((a, b) => a - b);
}

/** @param car - Current appearance. @param m - Representation.
 * @returns Shared X cuts across the end face, lid and closing belly pan.
 * Include the graphics edges to retain clean stripe widths at all levels. */
function widths(car: Car, m: Pen) {
  const xs = [0, 1, ...stripe(car)];
  if (car.p.body === "pickup") xs.push(0.7);
  for (const x of run(0, 1, m.level === 0 ? 14 : m.level === 1 ? 8 : 5))
    if (!xs.some((v) => Math.abs(v - x) < 0.018)) xs.push(x);
  return [...new Set(xs.flatMap((x) => [x, -x]))].sort((a, b) => a - b);
}
/** @param car - Shared profile. @param end - Front +1 or back −1.
 * Close the curved bumper exactly under the relief created by fascia.ts.
 * The load bed is a hole with a lined tub, never a black decal on a boot. */
function lids(car: Car, end: number, service?: ServiceSettings) {
  const { d, p } = car,
    front = end === 1,
    pickup = !front && p.body === "pickup";
  const base = front ? d.frontBase : d.rearBase,
    tip = end * d.nose;
  const lid = (u: number, t: number) => deck(car, end, u, t);
  const cap = (u: number, v: number) => d.end(end, u, v);
  const name = front ? "bonnet" : pickup ? "bed" : "boot";
  const split = service && !pickup;
  const aperture = closureLimits(car, end);
  // The hatch screen and deck share the glass foot; there is no stationary
  // scuttle strip between them. A sedan's short boot instead has a sill.
  const divider = front ? "bonnetSurround" : "bootSurround";
  function knots(m: Pen) {
    const rows = sections(car, m)
      .filter((z) => end * (z - base) >= 0)
      .map((z) => (z - base) / (tip - base))
      .sort((a, b) => a - b);
    const xs = widths(car, m);
    if (!split) return { xs, rows };
    const withBoundaries = (input: number[], fixed: number[]) =>
      [...input.filter((v) => !fixed.some((f) => Math.abs(f - v) < 0.0005)), ...fixed].sort(
        (a, b) => a - b,
      );
    return {
      xs: withBoundaries(xs, [-aperture.half, aperture.half]),
      rows: withBoundaries(rows, [aperture.inner, aperture.outer]),
    };
  }
  const moving = (u: number, t: number) =>
    Math.abs(u) < aperture.half && t > aperture.inner && t < aperture.outer;
  if (split)
    car.add(
      divider,
      front ? "BonnetSurround" : "BootSurround",
      lid(0, 0.5),
      ["body", "accent"],
      (m) => {
        const { xs, rows } = knots(m);
        pairs(xs, (x, r) => {
          pairs(rows, (a, b) => {
            const u = (x + r) / 2;
            if (!moving(u, (a + b) / 2))
              patch(m, painted(car, u) ? "accent" : "body", [0, 1, 0], lid, x, r, a, b);
          });
        });
      },
    );
  car.add(
    front ? "nosePanel" : "tailPanel",
    front ? "FrontApron" : pickup ? "Tailgate" : "RearApron",
    cap(0, 0.5),
    ["body", "accent", "black"],
    (m) => {
      const rows = apronRows(m, front ? d.survey?.frontPress : d.survey?.rearPress);
      pairs(widths(car, m), (x, r) => {
        pairs(rows, (a, b) => {
          const coat =
            painted(car, (x + r) / 2) || (p.livery === "lower" && b <= 0.3)
              ? "accent"
              : p.livery === "blackout" && b <= 0.3
                ? "black"
                : "body";
          patch(m, coat, [0, 0, end], cap, x, r, a, b);
        });
      });
    },
  );
  car.add(
    name,
    front ? "Bonnet" : pickup ? "LoadBed" : "BootLid",
    lid(0, 0.48),
    ["body", "accent", "black", "plastic", "rubber"],
    (m) => {
      const { xs, rows } = knots(m);
      const top: V = [0, 1, 0];
      const rim = (u: number, t: number): V => {
        const [x, , z] = lid(u, t);
        return [x, d.belt - Math.min(0.42, (d.belt - d.floor) * 0.61), z];
      };
      pairs(xs, (x, r) => {
        const u = (x + r) / 2;
        pairs(rows, (a, b) => {
          if (split && !moving(u, (a + b) / 2)) return;
          if (pickup && Math.abs(u) < 0.7 && (a + b) / 2 > 0.09 && (a + b) / 2 < 0.9) {
            m.face("plastic", top, rim(x, a), rim(r, a), rim(r, b), rim(x, b));
            // Each cutout wall follows precisely the same tangent knots as its rail.
            for (const s of [-1, 1]) {
              const edge = s > 0 ? r : x,
                row = s > 0 ? b : a;
              if (Math.abs(edge - s * 0.7) < 0.0001)
                m.face("black", [-s, 0, 0], lid(edge, a), lid(edge, b), rim(edge, b), rim(edge, a));
              if (Math.abs(row - (s > 0 ? 0.9 : 0.09)) < 0.001)
                m.face("black", [0, 0, s], lid(x, row), lid(r, row), rim(r, row), rim(x, row));
            }
          } else
            patch(
              m,
              (front && d.survey?.contrastBonnet) || painted(car, u) ? "accent" : "body",
              top,
              lid,
              x,
              r,
              a,
              b,
            );
          if (!split) return;
          // A folded inner skin, joined at the four perimeter edges. This
          // follows the outer profile rather than showing paper-thin paint.
          const inner = (u0: number, t: number): V => deck(car, end, u0, t, -0.014);
          patch(m, "plastic", [0, -1, 0], inner, x, r, a, b);
          for (const [edge, sign] of [
            [x, -1],
            [r, 1],
          ] as const)
            if (Math.abs(edge - aperture.half * sign) < 0.00001)
              m.face(
                "body",
                [sign, 0, 0],
                lid(edge, a),
                lid(edge, b),
                inner(edge, b),
                inner(edge, a),
              );
          for (const [t, sign] of [
            [a, -1],
            [b, 1],
          ] as const)
            if (Math.abs(t - (sign < 0 ? aperture.inner : aperture.outer)) < 0.00001)
              m.face("body", [0, 0, sign * end], lid(x, t), lid(r, t), inner(r, t), inner(x, t));
        });
        // Larger dark seals mark the transverse metal panel joins at close range.
        if (m.level !== 2 && (!split || Math.abs(u) < aperture.half)) {
          const line = front ? 0.951 : 0.94;
          m.face(
            "rubber",
            top,
            deck(car, end, x, line, 0.0015),
            deck(car, end, r, line, 0.0015),
            deck(car, end, r, line + 0.007, 0.0015),
            deck(car, end, x, line + 0.007, 0.0015),
          );
        }
      });
      if (pickup && m.level !== 2)
        for (const u of run(-0.62, 0.62, 11)) {
          const [x, y, z] = rim(u, 0.5);
          m.box("black", [x, y + 0.005, z], [0.021, 0.014, (base - tip) * 0.74]);
        }
    },
  );
}
/** @param car - Side assembly. @param sign - Vehicle side sign.
 * @param prefix - Stable local side name. @param axle - Centre of wheel.
 * @param articulated - Share the exact door hem sampling in Models.
 * The arch tunnel spans the tyre width with margin for the most inset track.
 * The dark rear wall is supplied by the continuous central underbody. */
function well(car: Car, sign: number, prefix: string, axle: number, articulated: boolean) {
  const { p, d } = car,
    r = d.r + d.gap;
  const id = prefix + (axle > 0 ? "FrontWell" : "RearWell");
  const fix: V = [sign * d.half, d.r, axle];
  const path = (m: Pen) =>
    sections(car, m, articulated).filter((z) => Math.abs(z - axle) <= r + 0.0051);
  const at = (z: number) => side(car, sign, z, bottom(car, z));
  const inset = (z: number): V => [sign * d.inner, at(z)[1], at(z)[2]];
  car.add(id, "WheelWell", fix, ["void"], (m) => {
    pairs(path(m), (a, b) => {
      const A = at(a),
        B = at(b);
      m.face("void", [0, -(B[2] - A[2]), B[1] - A[1]], A, B, inset(b), inset(a));
    });
  });
  if (p.flares === "plain") return;
  const rough = p.flares !== "painted";
  const paint = rough ? "plastic" : "body";
  // The local lip follows a circular normal until the straight leg. Reduce
  // width under a low shoulder to keep it on the fender instead of the lid.
  const point = (z: number, f: number): V => {
    const a = at(z),
      // Apply the radial offset only to the circular part of the lip.
      // A raised trailing foot need not end below the hub.
      k = Math.max(0, (d.survey?.rearPress && z < d.rear ? opening(car, axle, z) : a[1]) - d.r);
    const extra = Math.min(rough ? 0.051 : 0.023, Math.max(0.007, (d.shoulder(z) - a[1]) * 0.71));
    const y = a[1] + (f * k * extra) / r;
    const depth = rough ? 0.034 : 0.014;
    return [
      sign *
        (d.flank(z, clamp((y - d.floor) / (d.shoulder(z) - d.floor), 0, 1)) +
          depth * (1 - 0.53 * f)),
      y,
      a[2] + (f * extra * (z - axle)) / r,
    ];
  };
  car.add(id + ".lip", "ArchTrim", fix, [paint, "gunmetal", "chrome"], (m) => {
    pairs(path(m), (a, b) => {
      const n: V = [sign, 0, 0];
      const A = point(a, 0),
        B = point(b, 0),
        C = point(b, 1),
        D = point(a, 1);
      m.face(paint, n, A, B, C, D);
      const mid = mix(a, b, 0.5);
      m.face(paint, [0, d.r - A[1], axle - mid], at(a), at(b), B, A);
      const sink = ([x, y, z]: V): V => [x - sign * 0.047, y, z];
      m.face(paint, [0, A[1] - d.r, mid - axle], D, C, sink(C), sink(D));
    });
    if (p.flares === "bolted" && !m.level)
      for (const a of run(-1.32, 1.32, 9)) {
        const [x, y, z] = point(axle + r * Math.sin(a), 0.55);
        m.rod("chrome", [x - sign * 0.007, y, z], [x + sign * 0.005, y, z], 0.007, 6);
      }
  });
}

/** @param car - Complete specification. @param sign - Outward direction.
 * @param prefix - Unique side key. @param articulated - Split moving Models stock.
 * Draw the metal between the arches as a
 * continuous surface, assigning the cells to the appropriate movable panel.
 * A door can straddle part of an arch. Its actual hem follows the aperture. */
function panels(car: Car, sign: number, prefix: string, articulated: boolean) {
  const { d, p } = car,
    n: V = [sign, 0, 0],
    limits = cuts(car, articulated);
  const h = (z: number, v: number, x = 0) => side(car, sign, z, v, x);
  const ledge = (z: number, f: number): V => [
    sign * mix(d.glassWidth, d.flank(z, 1), f),
    d.waist(z) - 0.032 * f * f,
    z,
  ];
  pairs(limits, (z0, z1) => {
    const door = z0 !== d.tail && z1 !== d.nose;
    const front = z0 >= d.pillar;
    // Reserve the lower 70 mm for the fixed step. Leave a little extra
    // steel over the actual arch, even when its top is close to the belt.
    const hem = (z: number) =>
      door && articulated
        ? Math.max(mix(bottom(car, z), 1, 0.085), 0.07 / (d.shoulder(z) - d.floor))
        : bottom(car, z);
    const vAt = (z: number, t: number) => mix(hem(z), 1, t);
    const id = prefix + (door ? (front ? "FrontDoor" : "RearDoor") : front ? "Fender" : "Quarter");
    const mid = mix(z0, z1, 0.5);
    const spans = (m: Pen) => sections(car, m, articulated).filter((z) => z >= z0 && z <= z1);
    if (door && articulated) {
      const low = (z: number) => h(z, hem(z));
      const outline = (m: Pen, z: number) => ({
        skin: heights(m.level).map((t) => ({ t, point: h(z, vAt(z, t)) })),
        lip: run(1, 0, m.level === 0 ? 4 : 2).map((t) => ledge(z, t)),
      });
      doorLining(car, id, sign, spans, low, outline, mid);
      doorSills(car, id, sign, spans, low, (z) => h(z, bottom(car, z)), mid);
    }
    car.add(
      id,
      door ? "Door" : front ? "Fender" : "QuarterPanel",
      h(mid, vAt(mid, 0.63)),
      ["body", "accent", "black", "rubber"],
      (m) => {
        const knots = spans(m);
        const rows = apronRows(
          m,
          door ? undefined : front ? d.survey?.frontPress : d.survey?.rearPress,
        );
        pairs(knots, (a, b) => {
          const center = (a + b) / 2;
          pairs(rows, (l, r) => {
            const x = vAt(a, l),
              y = vAt(a, r),
              u = vAt(b, l),
              v = vAt(b, r);
            const low = p.livery === "lower" || p.livery === "blackout";
            const paint: Paint =
              low && r <= 0.3 ? (p.livery === "lower" ? "accent" : "black") : "body";
            // The vertical parameter starts at a different height at each end of
            // the chord. Use the real lateral slope at each corner, not this strongly
            // skewed cut's secant. This avoids pinched highlights over the arch.
            m.face(paint, n, h(a, x), h(b, u), h(b, v), h(a, y), (point) => {
              const z = Math.abs(point[2] - h(a, x)[2]) < Math.abs(point[2] - h(b, u)[2]) ? a : b;
              const q = (point[1] - d.floor) / (d.shoulder(z) - d.floor);
              const dxdy =
                (d.flank(z, q + 0.0001) - d.flank(z, q - 0.0001)) /
                (0.0002 * (d.shoulder(z) - d.floor));
              const dxdz = (d.flank(z + 0.001, q) - d.flank(z - 0.001, q)) / 0.002;
              return [sign, -dxdy, -dxdz];
            });
          });
          // Each open flank has a rolled rain ledge from the glass foot to the
          // shoulder. Four close samples carry the same curvature as the lid edge.
          if (center > d.rearBase && center < d.frontBase) {
            pairs(run(0, 1, m.level === 0 ? 4 : 2), (u, v) => {
              patch(m, "body", [0, 1, 0], ledge, a, b, u, v);
            });
          }
          // The graphics have their own projected width and rise. Clip them to
          // the visible door instead of drawing through a wheel opening.
          if (
            ["track", "spear", "rally"].includes(p.livery) &&
            a >= d.rear + d.r + d.gap &&
            b <= d.front - d.r - d.gap
          ) {
            const art = (z: number, t: number): V => {
              const f = (z - d.rear - d.r - d.gap) / (d.front - d.rear - 2 * (d.r + d.gap));
              const w = 0.045 + p.stripeWidth * 0.00145;
              const base =
                p.livery === "rally"
                  ? 0.51 - 0.32 * f
                  : p.livery === "spear"
                    ? 0.67 - 0.33 * f
                    : 0.17;
              const extent = w * (p.livery === "spear" ? 1 - 0.94 * f : 1);
              const line = door && articulated ? Math.max(base, hem(z) + 0.33 * extent) : base;
              return h(z, line + w * t * (p.livery === "spear" ? 1 - 0.94 * f : 1), 0.005);
            };
            patch(m, "accent", n, art, a, b, 0, 1);
            if (p.livery !== "spear" && !m.level) patch(m, "accent", n, art, a, b, -0.32, -0.17);
          }
        });
        // Narrow panel gaps belong to the door's trailing edge and the front
        // hinge edge. Only one owner per gap avoids doubled black lines.
        if (door && m.level < 2)
          for (const z of front ? [z0, z1] : [z0]) {
            const gap = (x: number, v: number) => h(x, vAt(z, v), 0.003);
            pairs(heights(m.level), (a, b) => {
              patch(m, "rubber", n, gap, z - 0.0027, z + 0.0027, a, b);
            });
          }
      },
    );
    if (door && p.handles !== "hidden") {
      const z = mix(z0, z1, 0.18),
        v = Math.max(0.823, bottom(car, z) + 0.06);
      const [x, y] = h(z, Math.min(0.963, v));
      const finish = p.handles === "chrome" ? "chrome" : p.handles === "flush" ? "black" : "body";
      car.add(
        id + ".handle",
        "DoorHandle",
        [x, y, z],
        ["black", finish].filter((t, i, a) => a.indexOf(t) === i) as Paint[],
        (m) => {
          m.box("black", [x, y, z], [0.016, 0.036, 0.154]);
          if (p.handles !== "flush") {
            m.box(finish, [x + sign * 0.018, y, z], [0.032, 0.029, 0.166]);
            if (!m.level)
              for (const q of [-1, 1]) m.box(finish, [x, y, z + 0.07 * q], [0.05, 0.028, 0.029]);
          }
        },
        1,
      );
    }
  });
  // The rocker and steps terminate inside the smallest admissible gap
  // between wheel houses. Neither accessory follows the nominal car length.
  const rear = d.rear + d.r + d.gap + 0.025,
    front = d.front - d.r - d.gap - 0.025;
  if (p.sideSkirts !== "standard") {
    const step = p.sideSkirts === "steps";
    const paint = step ? "plastic" : p.sideSkirts === "carbon" ? "carbon" : "body";
    car.add(prefix + "Sill", "RockerPanel", h((front + rear) / 2, 0.06), [paint, "trim"], (m) => {
      const length = front - rear;
      m.box(
        paint,
        [sign * (d.half - (step ? 0.023 : 0.061)), d.floor + 0.023, (front + rear) / 2],
        [step ? 0.242 : 0.152, step ? 0.048 : 0.084, length],
      );
      if (step && m.level < 2)
        m.box(
          "trim",
          [sign * (d.half + 0.095), d.floor + 0.021, (front + rear) / 2],
          [0.016, 0.039, length * 0.97],
        );
    });
  }
  if (p.sideVents) {
    const size = Math.min(0.49, 0.48 * (front - rear));
    const vent = articulated
      ? ventPlacement(car, prefix, rear, front, size)
      : { id: prefix + "Vent", start: rear + 0.046, length: size, center: rear + 0.22 };
    car.add(vent.id, "SideVent", h(vent.center, 0.49), ["void", "gunmetal"], (m) => {
      const air = (u: number, v: number) =>
        h(vent.start + u * vent.length * (0.18 + 0.82 * v), mix(0.28, 0.66, v), 0.012);
      pairs(run(0, 1, m.level === 2 ? 2 : 7), (a, b) => {
        patch(m, "void", n, air, 0, 1, a, b);
      });
      if (m.level === 0)
        for (const t of [0.35, 0.52, 0.69]) {
          const [x, y, a] = air(0.04, t);
          m.box("gunmetal", [x + sign * 0.01, y, a + 0.05], [0.022, 0.012, 0.115]);
        }
    });
  }
}

/** @param car - Stable, worker-local assembly plan in metres.
 * The narrow spine behind the wheel houses keeps the underbody continuous
 * between the axles. A recessed, opaque inner tub prevents glazing rays
 * from seeing the road through the base of the seats. It is deliberately
 * below the belt to leave the seating and instrument panel visible. */
export function body(car: Car, service?: ServiceSettings) {
  const { d } = car;
  const inner = d.inner;
  car.add("body", "CarBody", [0, 0, 0], ["plastic", "void", "dash"], (m) => {
    const zs = sections(car, m, !!service);
    const span = d.frontBase - d.rearBase;
    const y = service ? previewCabinDatums(d).floor : d.belt - 0.17;
    if (!service)
      m.box(
        "dash",
        [0, y - 0.014, (d.frontBase + d.rearBase) / 2],
        [2 * d.glassWidth, 0.028, span],
      );
    else {
      // Form the toe space at the fixed rocker datum, not a solid pedestal
      // up to the old seat display shelf. Pull the floor in at wheel wells
      // so lowered panels cannot intrude into a tyre on cab-forward presets.
      const w = (z: number) =>
        opening(car, z < 0 ? d.rear : d.front, z) > y
          ? Math.min(d.glassWidth, inner)
          : d.glassWidth;
      const rows = [
        d.rearBase,
        ...zs.filter((z) => z > d.rearBase && z < d.frontBase),
        d.frontBase,
      ];
      pairs(rows, (a, b) => {
        const aw = w(a),
          bw = w(b);
        m.face("dash", [0, 1, 0], [-aw, y, a], [aw, y, a], [bw, y, b], [-bw, y, b]);
        for (const sign of [-1, 1])
          m.face(
            "plastic",
            [sign, 0, 0],
            [sign * aw, y, a],
            [sign * aw, y - 0.028, a],
            [sign * bw, y - 0.028, b],
            [sign * bw, y, b],
          );
      });
    }
    for (const s of [-1, 1]) {
      const end = s > 0 ? d.frontBase : d.rearBase;
      // A wagon's luggage floor continues into the cabin. The old fixed
      // transverse wall remains on World v1 and on enclosed sedan boots.
      if (!service || s > 0 || !liftgateBody(car))
        m.box("dash", [0, d.belt - 0.09, end - s * 0.012], [d.glassWidth * 2, 0.18, 0.024]);
      // Only fixed quarter panels and the pillars retain the old tub wall.
      // The remaining liner is part of the door and rotates out of the way.
      const wallStrip = (a: number, b: number) => {
        m.box(
          "dash",
          [s * (d.glassWidth - 0.012), d.belt - 0.09, (a + b) / 2],
          [0.024, 0.18, b - a],
        );
      };
      if (service) {
        const bays = doorBays(car);
        for (const [i, bay] of bays.entries()) {
          if (!i) wallStrip(d.rearBase, bay.from);
          if (i === bays.length - 1) wallStrip(bay.to, d.frontBase);
        }
      } else wallStrip(d.rearBase, d.frontBase);
      const at = (z: number, h: number): V => [s * inner, h, z];
      // Close each well directly at the variable arch height. A high
      // continuous backplate would poke through the falling bonnet or the
      // recessed pickup bed on a car with very little room above the tread.
      const wall = (z: number): V =>
        at(
          z,
          d.survey?.rearPress && z < d.rear
            ? side(car, s, z, bottom(car, z))[1]
            : opening(car, z < 0 ? d.rear : d.front, z),
        );
      pairs(zs, (a, b) => {
        if (bottom(car, (a + b) / 2) > 0.0001) {
          const l = wall(a),
            r = wall(b),
            n: V = [s, 0, 0];
          // The terminal chord is triangular where the arch meets the floor.
          if (l[1] - d.floor > 1e-6) m.face("void", n, at(a, d.floor), l, r);
          if (r[1] - d.floor > 1e-6) m.face("void", n, at(a, d.floor), at(b, d.floor), r);
          return;
        }
        const l = side(car, s, a, 0),
          r = side(car, s, b, 0);
        const wrap = (p: V): V => [s * inner, p[1], p[2]];
        m.face("plastic", [0, -1, 0], wrap(l), wrap(r), r, l);
      });
    }
    // Keep the flat cabin floor. Beyond the wheel wells the undertray
    // rises with the sills, then closes against the rounded end sheet.
    // The central and lateral strips use the same terminal chord so
    // there is no horizontal pan poking through under a raised corner.
    const plate = (a: V, b: V) => {
      m.face(
        "plastic",
        [0, -1, 0],
        [-inner, a[1], a[2]],
        [inner, a[1], a[2]],
        [inner, b[1], b[2]],
        [-inner, b[1], b[2]],
      );
    };
    const rear = side(car, 1, d.tail, 0),
      front = side(car, 1, d.nose, 0);
    const aft: V = d.survey?.rearPress ? [0, d.floor, d.rear - d.r - d.gap - 0.005] : rear;
    const fore: V = d.survey?.frontPress ? [0, d.floor, d.front + d.r + d.gap + 0.005] : front;
    if (d.survey?.rearPress) {
      // The wheelhouse sides already close the raised shelf at ±inner.
      // Across the centre close its vertical riser down to the cabin pan.
      const step: V = [0, rear[1], aft[2]];
      plate(rear, step);
      if (step[1] !== aft[1])
        m.face(
          "plastic",
          [0, 0, -1],
          [-inner, aft[1], aft[2]],
          [inner, aft[1], aft[2]],
          [inner, step[1], step[2]],
          [-inner, step[1], step[2]],
        );
    }
    plate(aft, fore);
    if (d.survey?.frontPress) plate(fore, front);
    // Fan the two curved end strips down to the straight belly. At the
    // outermost corner the two profiles meet so the last cell loses an edge.
    for (const end of [-1, 1]) {
      const hem = end < 0 ? rear : front;
      const underside = (u: number): V => [d.end(end, u, 0)[0], hem[1], hem[2]];
      const n: V = [0, -1, 0];
      pairs(widths(car, m), (u, r) => {
        if (u !== -1) m.face("plastic", n, underside(u), d.end(end, u, 0), underside(r));
        if (r !== 1) m.face("plastic", n, d.end(end, u, 0), d.end(end, r, 0), underside(r));
      });
    }
  });
  for (const s of [-1, 1]) {
    // A surveyed, full-height tailgate supplies BOTH halves of the apron.
    // A second cap here would leave a welded wall across the load opening.
    if (s > 0 || !d.survey?.liftgate) lids(car, s, service);
    const name = car.isLeft(s) ? "left" : "right";
    panels(car, s, name, !!service);
    for (const axle of [d.front, d.rear]) well(car, s, name, axle, !!service);
  }
  tuning(car);
}
