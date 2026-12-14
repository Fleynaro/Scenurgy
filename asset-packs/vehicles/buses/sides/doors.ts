import type { Bus, Paint, V } from "../mesh";
import type { BusParameters } from "../parameters";
import type { Door, Unit } from "../layout";
import { light } from "./glass";
import { stepDepth, riseCount } from "./steps";

/** @param b - Current assembly. @param id - Entrance part address.
 * @param door - Exclusive wall opening. @param floor - Interior landing.
 * @returns Nothing. The interior cuts the same rectangle using stepDepth.
 * The low-floor case still has a 60 mm threshold inside the wall thickness. */
function stairs(b: Bus, id: string, door: Door, floor: number): void {
  const { p, d } = b,
    { side: s, z, width: w } = door,
    half = d.width / 2;
  const n = riseCount(floor, d.clearance),
    depth = stepDepth(d.width, floor, d.clearance) || 0.06;
  const rise = (floor - d.clearance) / n,
    run = depth / n;
  for (let i = 0; i < n; i++) {
    const x = s * (half - run * (i + 0.5)),
      y = d.clearance + rise * (i + 1);
    const tread = id + ".step" + String(i);
    b.box(tread, "StepWell", "floor", [x, (y + d.clearance) / 2, z], [run, y - d.clearance, w]);
    b.box(
      tread + ".lip",
      "StepEdge",
      p.stepEdge,
      [x + s * (run / 2 - 0.008), y, z],
      [0.021, 0.014, w - 0.04],
      1,
    );
    b.proxy(tread, [x, (y + d.clearance) / 2, z], [run, y - d.clearance, w]);
  }
  if (p.stepLamp)
    b.box(
      id + ".lamp",
      "StepLamp",
      "head",
      [s * (half - 0.018), floor + 0.12, z - w / 2 + 0.041],
      [0.027, 0.083, 0.025],
      1,
    );
  if (p.accessRail)
    for (const sign of [-1, 1]) {
      // Fixed rails return to the jamb on two elbows, entirely behind the
      // plane swept by a moving leaf. The opening determines handrail length.
      const station = z + sign * (w / 2 - 0.065),
        x = s * (half - 0.115),
        y0 = floor + 0.33,
        y1 = Math.min(door.top - 0.18, floor + 1.23);
      b.add(
        id + (sign < 0 ? ".aft" : ".fore"),
        "GrabRail",
        [x, (y0 + y1) / 2, station],
        ["rail"],
        (m) => {
          const a: V = [x, y0, station],
            c: V = [x, y1, station],
            n = m.level === 0 ? 9 : 5;
          m.rod("rail", a, c, 0.017, n, false);
          for (const y of [y0, y1])
            m.rod("rail", [x, y, station], [s * (half - 0.025), y, station], 0.016, n, false);
        },
        1,
      );
    }
}

/** @param b - Assembly. @param id - Leaf path. @param s - Left/right sign.
 * @param a - Trailing edge datum at the bottom of the frame. @param width - Leaf chord.
 * @param angle - Outward rotation in the longitudinal plane, radians.
 * @param top - Absolute header elevation. @param finish - Perimeter colour.
 * @param handle - Pull on the free edge, or zero on a folding return.
 * @returns Nothing. A turn in (outward,forward) coordinates uses the basis
 * (sin A,cos A) for stock length and (cos A,-sin A) for relief. */
function leaf(
  b: Bus,
  id: string,
  s: number,
  a: V,
  width: number,
  angle: number,
  top: number,
  finish: Paint,
  handle: number,
): void {
  const { p } = b;
  const sn = Math.sin(angle),
    cs = Math.cos(angle),
    base = a[1],
    h = top - base;
  const out: V = [s * cs, 0, -sn];
  /** @param u - Distance from rear edge. @param y - Height. @param w - Outward offset.
   * @returns Local point after hinge/slider motion. */
  const pt = (u: number, y: number, w: number): V => [
    a[0] + s * (u * sn + w * cs),
    y,
    a[2] + u * cs - w * sn,
  ];
  const mid = pt(width / 2, base + h / 2, -0.013);
  // Project rectangular stock back onto the section axes for the conservative
  // static proxy. Projection adds the absolute half-extents of both axes.
  b.proxy(id, mid, [
    width * Math.abs(sn) + 0.032 * Math.abs(cs),
    h,
    width * Math.abs(cs) + 0.032 * Math.abs(sn),
  ]);
  const opaque = p.doorGlazing === "solid",
    bottom = base + h * (p.doorGlazing === "high" ? 0.42 : 0.068),
    upper = top - 0.058;
  b.add(id, "DoorLeaf", mid, [finish], (m) => {
    // The glazing module fills only the intervening opening. Return the
    // exposed long edges so partially open leaves have thickness in profile.
    for (const [lo, hi] of opaque
      ? [[base, top] as const]
      : [[base, bottom] as const, [upper, top] as const])
      m.face(finish, out, pt(0, lo, 0), pt(width, lo, 0), pt(width, hi, 0), pt(0, hi, 0));
    if (m.level < 2)
      for (const u of [0, width]) {
        const k = u === 0 ? -1 : 1;
        m.face(
          finish,
          [k * s * sn, 0, k * cs],
          pt(u, base, 0),
          pt(u, top, 0),
          pt(u, top, -0.026),
          pt(u, base, -0.026),
        );
      }
  });
  if (!opaque) {
    const split = p.doorGlazing === "split",
      y = base + h * 0.43;
    light(
      b,
      id + ".pane",
      "DoorGlass",
      { point: pt, width, base: split ? y : bottom, top: upper, out },
      finish,
      0.042,
    );
    if (split)
      light(
        b,
        id + ".lower",
        "DoorGlass",
        { point: pt, width, base: bottom, top: y, out },
        finish,
        0.042,
      );
  }
  // Handles run up the stiles; the two bent ends meet the frame.
  if (handle && p.doorHandle) {
    const u = handle < 0 ? 0.025 : width - 0.025,
      centre = base + h * 0.53;
    b.add(
      id + ".pull",
      "DoorHandle",
      pt(u, centre, 0.043),
      ["chrome"],
      (m) => {
        m.rod("chrome", pt(u, centre - 0.16, 0.043), pt(u, centre + 0.16, 0.043), 0.012, 7);
        for (const y of [centre - 0.16, centre + 0.16])
          m.rod("chrome", pt(u, y, 0), pt(u, y, 0.043), 0.011, 6, false);
      },
      1,
    );
  }
}

/** Gasket bite in construction metres; the actuator uses the sealed aperture. */
export const frameSeal = (p: BusParameters): number => 0.026 + 0.00022 * p.doorSeal;
/** Nominal 83.7° limit retains a finite separation between folding stock. */
export const swingRadians = Math.PI * 0.465;

/** Physical plug and pocket parameters shared by construction and actuation. */
export const plugFraction = 0.13;
export const plugThrow = 0.091;

export function doorLeaves(p: BusParameters): number {
  const mode = p.doorMechanism;
  return mode === "sliding"
    ? { single: 1, two: 2, four: 4 }[p.doorLeaves]
    : mode === "folding" && p.foldingLeaves === "four"
      ? 4
      : 2;
}

export function sliderTravel(p: BusParameters, d: Unit, door: Door, i: number) {
  const s = door.side,
    seal = frameSeal(p),
    split = p.doorMechanism === "split";
  const count = doorLeaves(p),
    length = (door.width - 2 * seal) / count;
  /** @param module - A doorway on this side. @param direction - Travel sign.
   * @returns Clear stock and its first competing doorway, if any. Measure
   * from the seal line and allow an extra 2 mm gap at the stop. */
  function pocket(module: Door, direction: number) {
    let gap = (direction < 0 ? module.z - d.back : d.front - module.z) - module.width / 2;
    let neighbour: Door | undefined;
    for (const other of d.doors) {
      const run = direction * (other.z - module.z);
      if (other.side !== s || run <= 0) continue;
      const clear = run - (other.width + module.width) / 2;
      if (clear < gap) {
        gap = clear;
        neighbour = other;
      }
    }
    return { gap, neighbour };
  }
  /** @param module - Single leaf. @returns Direction towards the longer
   * parking pocket. Evaluate on the original inventory to avoid ordering
   * dependencies when adjacent doors both prefer the same interval. */
  const travelSign = (module: Door) => (pocket(module, -1).gap > pocket(module, 1).gap ? -1 : 1);
  /** @param direction - Side of the aperture along Z.
   * @returns Travel limit. Only opposing sliders split the pocket equally. */
  function limit(direction: number) {
    const { gap, neighbour } = pocket(door, direction);
    const share = neighbour && (split || travelSign(neighbour) === -direction);
    return (share ? gap / 2 : gap) + seal - 0.002;
  }
  const dir = split ? (i === 0 ? -1 : 1) : travelSign(door);
  const j = split ? 0 : dir < 0 ? i : count - 1 - i;
  return { dir, j, stroke: dir * (Math.min(length, limit(dir)) + j * length) };
}

/** @param b - Section. @param id - Stable entrance address.
 * @param door - Resolved opening. @param floor - Absolute landing height.
 * @param ceiling - End of available wall stock over this entrance.
 * @returns Nothing. All mechanisms are static poses; no action is simulated. */
export function boarding(b: Bus, id: string, door: Door, floor: number, ceiling: number): void {
  const { p, d } = b,
    { side: s, width: w, z, top } = door,
    half = d.width / 2,
    x = s * half;
  const seal = frameSeal(p),
    span = w - 2 * seal;
  const base =
    d.clearance + Math.min(0.18, (floor - d.clearance) / riseCount(floor, d.clearance)) - 0.018;
  const pose: V = [x, (base + top) / 2, z];
  b.add(id, "Door", pose, ["body"], (m) => {
    m.box("body", [x - s * 0.03, (top + ceiling) / 2, z], [0.06, ceiling - top, w]);
  });
  b.port(id, "entry", [x, floor, z]);
  stairs(b, id, door, floor);
  const finish = p.doorFinish === "paint" ? "body" : p.doorFinish;
  b.add(id + ".jamb", "DoorSeal", pose, ["rubber"], (m) => {
    for (const sign of [-1, 1])
      m.box(
        "rubber",
        [x - s * 0.024, (top + d.clearance) / 2, z + (sign * (w - seal)) / 2],
        [0.054, top - d.clearance, seal],
      );
    m.box("rubber", [x - s * 0.024, top - 0.018, z], [0.054, 0.036, span]);
  });
  if (p.doorButton)
    b.box(
      id + ".button",
      "DoorButton",
      "rail",
      [x + s * 0.012, floor + 0.96, z - w / 2 - 0.048],
      [0.03, 0.08, 0.063],
      1,
    );
  const open = p.doorOpen / 100,
    mode = p.doorMechanism;
  const slide = mode === "sliding" || mode === "split",
    fold = mode === "folding";
  const count = doorLeaves(p);
  // Swinging stiles stop at 83.7 degrees so the folded leaves retain
  // finite separation. A plate first ejects 91 mm (13% travel), then
  // translates along the wall without scraping the projecting fenders.
  const length = span / count,
    tilt = open * Math.PI * 0.465;
  const travel = Math.max(0, (open - plugFraction) / (1 - plugFraction)),
    lift = Math.min(1, open / plugFraction) * plugThrow;
  const start = z - span / 2;
  for (let i = 0; i < count; i++) {
    const sign = i < (fold ? 2 : 1) ? -1 : 1;
    let offset = 0,
      station = start + i * length,
      angle = 0;
    let pull = fold && (i === 0 || i === 3) ? 0 : -sign;
    if (slide) {
      // Plate j starts j widths behind the leading plate. Its extra travel
      // and plug throw telescope behind the same parking station.
      const { dir, j, stroke } = sliderTravel(p, d, door, i);
      station += stroke * travel;
      offset = lift * (1 + j);
      if (mode === "sliding" && count > 1) pull = j === count - 1 ? -dir : 0;
    } else {
      // Alternating rotations give a two-link accordion. Both pivots stay
      // fixed; the centre joint advances by L*sin(A), the free end by zero.
      const inner = fold && (i === 1 || i === 2);
      angle = tilt * sign * (inner ? 1 : -1);
      const pivot = z + (sign * span) / 2;
      station = pivot + (station - pivot) * Math.cos(tilt);
      offset = length * Math.sin(tilt) * (fold ? i % 2 : i);
    }
    const point: V = [s * (half + 0.008 + offset), base, station];
    const key = id + ".leaf" + String(i);
    leaf(b, key, s, point, length, angle, top - 0.036, finish, pull);
    if (!slide) {
      // A folding inner panel hinges on the moving join while a swinging
      // leaf pivots about its fixed jamb. Reference the actual axis centre.
      const u = sign > 0 ? length : 0;
      const px = point[0] + u * s * Math.sin(angle),
        pz = station + u * Math.cos(angle);
      b.add(
        key + ".pivot",
        "DoorHinge",
        [px, (base + top) / 2, pz],
        ["steel"],
        (m) => {
          for (const y of [base + 0.29, top - 0.29])
            m.rod("steel", [px, y - 0.068, pz], [px, y + 0.068, pz], 0.016, 7);
        },
        0,
      );
    }
  }
}
