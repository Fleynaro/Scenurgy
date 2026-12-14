import { place, rotate } from "../fabrication/frame";
export { place, rotate };
import type { Vec3 } from "@scenurgy/contracts";
import type { Platform } from "./platform";

/** Absolute Y levels in local metres. No glazing crosses a floor plate. */
export interface Deck {
  /** Zero at entrance level. */ readonly index: number;
  /** Top of the walkable surface. */ readonly floor: number;
  /** Clear underside of the next slab or roof. */ readonly ceiling: number;
  /** Bottom of the window aperture. */ readonly sill: number;
  /** Top of the window aperture. */ readonly lintel: number;
}
/** A clear opening including its jambs. The two sides solve independently. */
export interface Door {
  /** Front-to-back index on this side of this section. */ readonly index: number;
  /** Sign of the outboard X normal. */ readonly side: -1 | 1;
  /** Negative longitudinal centre coordinate. */ readonly z: number;
  /** Full module span along Z. */ readonly width: number;
  /** Absolute height of the header. */ readonly top: number;
}
/** A section uses the road below its foremost point as its local origin.
 * The upper shell and both ends share the exact same window lines. */
export interface Unit {
  /** Stable sequence number, zero for the driving section. */ readonly index: number;
  /** Stable prefix for parts and contact evidence. */ readonly id: string;
  /** True only at the free rear end. */ readonly last: boolean;
  /** Section-local origin in unscaled assembly metres. */ readonly origin: Vec3;
  /** Absolute rotation about Y in radians. */ readonly yaw: number;
  /** Full outside width before bolt-ons. */ readonly width: number;
  /** Roof top above road. */ readonly height: number;
  /** Positive distance to the rear face. */ readonly length: number;
  /** Lower body edge, excluding steps. */ readonly clearance: number;
  /** Tyre rolling radius. */ readonly radius: number;
  /** Radius of the clearance aperture around each tyre. */ readonly arch: number;
  /** Width of one carcass. */ readonly tyreWidth: number;
  /** Longitudinal axle centres from front to rear. */ readonly axles: readonly number[];
  /** Projection ahead of the passenger shell. */ readonly hood: number;
  /** Depth of front corner moulding. */ readonly nose: number;
  /** Depth of rear corner moulding. */ readonly tail: number;
  /** First station of parallel side stock. */ readonly front: number;
  /** Last station of parallel side stock. */ readonly back: number;
  /** Walkable levels from the road up. */ readonly decks: readonly Deck[];
  /** Entrances on the ground deck only. */ readonly doors: readonly Door[];
  /** Half the separation along each section axis at its leading joint. */ readonly pin: number;
}
/** @param p - Unscaled design targets.
 * @returns Continuous walking levels shared by every rigid and flexible span. */
function steps(p: Platform) {
  // A bonnet crown clears the tyre by 0.2 m. Leave the driver an
  // unobstructed view 1.05 m above the floor (0.20 - 1.05 = -0.85).
  const base = Math.max(p.floorHeight, p.clearance + 0.12, p.hoodLength ? 2 * p.radius - 0.85 : 0);
  // The near-side wall needs an unbroken ligament over every wheel.
  // Even a tall tyre on a low-floor platform must leave a glazed band.
  const lower = Math.max(base + p.windowSill, 2 * p.radius + 0.145);
  const head = Math.max(1.84, lower - base + 0.62 + 0.14);
  const height = Math.max(p.height, base + head + 0.1 + (p.decks - 1) * (1.84 + 0.11));
  const free = height - 0.1 - base - head - (p.decks - 1) * (1.84 + 0.11);
  const pitch = head + free / p.decks + 0.11;
  const decks = Array.from({ length: p.decks }, (_, index) => {
    const floor = base + index * pitch,
      ceiling = index === p.decks - 1 ? height - 0.1 : base + pitch - 0.11;
    const sill = index ? Math.min(floor + p.windowSill, ceiling - 0.76) : lower;
    return { index, floor, ceiling, sill, lintel: Math.min(ceiling - 0.14, sill + p.windowHeight) };
  });
  return { height, decks };
}

/** @param p - Requested section chain.
 * @returns Legal section lengths, cumulative pivots and axle groups. Using
 * positive distance aft during packing makes inequalities easier to audit.
 * The conversion to negative Z happens only at the section boundary. */
export function layout(p: Platform): readonly Unit[] {
  const { height, decks } = steps(p);
  const { radius, width, clearance } = p,
    arch = radius + 0.08;
  // Reserve the middle 40 percent for a through aisle even on twin tyres.
  const tyreWidth = Math.min(
    p.tyreWidth,
    (0.3 * width - (p.dual ? 0.05 : 0.025)) / (p.dual ? 2 : 1),
  );
  const units: (Unit & { doors: Door[] })[] = [];
  for (let index = 0; index < p.sections; index++) {
    const prev = units.at(-1),
      last = index === p.sections - 1;
    const hood = index || !p.hoodLength ? 0 : Math.max(p.hoodLength, 1.35, 2 * arch + 0.22);
    const nose = index ? 0 : p.noseDepth,
      tail = last ? p.tailDepth : 0,
      front = -hood - nose;
    const target = index === 0 ? p.length : index === 1 ? p.secondLength : p.thirdLength;
    const pitch = Math.max(2 * arch + 0.14, p.axleSpacing);
    const count = index ? p.trailerAxles : p.axles - 1;
    const lead = hood
      ? hood / 2
      : Math.max(p.frontOverhang, nose + (p.driverCab ? 1.36 : 0.22) + arch);
    // Never put a rear bogie under a driver or inside a joint ring. A
    // bonnet carries the front axle itself so the cabin starts farther aft.
    const earliest = index
      ? arch + 0.2
      : Math.max(lead + pitch, -front + (p.driverCab ? 1.36 : 0.22) + arch);
    // The last section keeps a full landing behind the final tyre. The
    // stair flight rises on the left, leaving the opposite side usable.
    const landing = last && p.decks === 2 ? 1.65 : 0;
    const overhang = Math.max(tail + landing + arch + 0.14, p.rearOverhang);
    const stock = (count - 1) * pitch;
    const length = Math.max(
      target,
      -front + tail + (index ? 3.45 : 4.15),
      earliest + stock + tail + landing + arch + 0.14,
    );
    const lastStart = Math.max(earliest, length - stock - overhang);
    const start = earliest + ((lastStart - earliest) * p.wheelbase) / 100;
    const axles = Array.from({ length: count }, (_, i) => -(start + i * pitch));
    if (!index) axles.unshift(-lead);
    const turn = ((index === 0 ? 0 : index === 1 ? p.firstAngle : p.secondAngle) * Math.PI) / 180;
    const yaw = (prev?.yaw ?? 0) + turn;
    // At the inner corner the separation along the bisector is
    // 2*(pin*cos(a/2) - halfWidth*sin(|a|/2)). Leave 28 cm for folded
    // rubber, trim and numerical clearance at the tightest allowed turn.
    const half = Math.abs(turn) / 2;
    const pin = prev
      ? Math.max(p.jointLength / 2, ((width / 2) * Math.sin(half) + 0.14) / Math.cos(half))
      : 0;
    const [x, , z] = prev ? place(prev, [0, 0, -prev.length - pin]) : [0, 0, 0];
    const [dx, , dz] = rotate(yaw, [0, 0, pin]);
    units.push({
      id: "section" + String(index),
      index,
      last,
      origin: [x - dx, 0, z - dz],
      yaw,
      pin,
      width,
      height,
      length,
      front,
      back: -length + tail,
      nose,
      tail,
      hood,
      clearance,
      radius,
      arch,
      tyreWidth,
      axles,
      decks,
      doors: [],
    });
  }
  const curb = p.driveSide === "left" ? 1 : -1;
  for (const side of [1, -1] as const) {
    if (p.doorSide !== "both" && (p.doorSide === "curb") !== (side === curb)) continue;
    allocate(units, p, side);
    if (units.some((u) => u.doors.some((door) => door.side === side))) continue;
    // A very short four-axle chassis can have no usable gap on the
    // driver's side. Preserve the first entrance by adding just enough
    // rear body stock for one module and jambs. Extending the last body
    // leaves every axle, articulation and earlier entrance fixed.
    const rear = units.at(-1);
    if (!rear) throw Error("Missing passenger section");
    const extra = p.doorWidth + 0.25;
    units[units.length - 1] = { ...rear, back: rear.back - extra, length: rear.length + extra };
    allocate(units, p, side);
  }
  return units;
}

/** @param units - Fresh mutable doorway inventories.
 * @param p - Placement preferences. @param side - Outward X sign.
 * Project each target onto all free intervals, then reserve the winning
 * width and its jamb clearance. Width can contract to a single 680 mm
 * module if a short wheelbase leaves no bay of the requested size. */
function allocate(units: readonly (Unit & { doors: Door[] })[], p: Platform, side: 1 | -1) {
  const driver = p.driverCab && side === (p.driveSide === "left" ? -1 : 1);
  const bays: { lo: number; hi: number; unit: Unit & { doors: Door[] }; offset: number }[] = [];
  let total = 0;
  for (const unit of units) {
    let lo = -unit.front + (driver && !unit.index ? 1.31 : 0.1);
    for (const z of unit.axles) {
      const pad = unit.arch + 0.11;
      if (-z - pad > lo) bays.push({ lo, hi: -z - pad, unit, offset: total });
      lo = Math.max(lo, -z + pad);
    }
    bays.push({
      lo,
      hi: -unit.back - 0.1 - (side === -1 && unit.last && p.decks === 2 ? 1.65 : 0),
      unit,
      offset: total,
    });
    total += unit.length;
  }
  for (let i = 0; i < p.doorCount; i++) {
    const f = p.doorCount === 1 ? 0 : i / (p.doorCount - 1);
    const target =
      total * { distributed: 0.065 + 0.87 * f, front: 0, rear: 1, central: 0.5 }[p.doorLayout];
    let best:
      | { bay: (typeof bays)[number]; center: number; span: number; cost: number }
      | undefined;
    for (const bay of bays) {
      const span = Math.min(p.doorWidth, bay.hi - bay.lo);
      if (span < 0.68) continue;
      const center = Math.min(bay.hi - span / 2, Math.max(bay.lo + span / 2, target - bay.offset));
      // Give a full-width accessible module priority over a slightly closer
      // narrow gap. Keep the deterministic leading winner in case of a tie.
      const cost = Math.abs(center + bay.offset - target) + 3 * (p.doorWidth - span);
      if (!best || cost < best.cost) best = { bay, span, center, cost };
    }
    if (!best) break;
    const { bay, span, center } = best,
      deck = bay.unit.decks[0];
    if (!deck) throw Error("Missing entrance deck");
    bay.unit.doors.push({
      side,
      index: 0,
      z: -center,
      width: span,
      top: Math.min(deck.ceiling - 0.065, deck.floor + p.doorHeight),
    });
    bays.push({ ...bay, lo: center + span / 2 + 0.14 });
    bay.hi = center - span / 2 - 0.14;
  }
  for (const unit of units) {
    const order = unit.doors.filter((d) => d.side === side).sort((a, b) => b.z - a.z);
    for (const [index, door] of order.entries())
      unit.doors[unit.doors.indexOf(door)] = { ...door, index };
  }
}
