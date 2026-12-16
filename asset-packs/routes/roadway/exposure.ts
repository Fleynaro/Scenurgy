import type { Point } from "../core";
import type { RouteFinish } from "../core/skin";
import type { Pavement } from "./paving";
import type { RoadSettings } from "./section";

/** Orthogonal surface axes owned by an admitted road interval. The world
 * pose rotates +Z toward +X in radians, not degrees. Nothing here knows a
 * country, page, current weather forecast or visual observer. */
export interface RoadSurfaceLook {
  readonly roadWear: number;
  readonly wetness: number;
  readonly seed: number;
  readonly world: Readonly<{ x: number; z: number; yaw: number }>;
  /** A host that will warp the completed mesh can keep abrasion and
   * depressions, but must not turn a horizontal pool into a sliding plane. */
  readonly pooling?: false;
  /** Minimum exclusion on each side of a lane boundary in metres.
   * Keep existing tyre depressions stable across optical restriping. */
  readonly paintReserve?: number;
  /** Optical value of newer patches relative to the damp course, [0,1].
   * Omit for the original patch pigment. Does not add any repair faces. */
  readonly repairTone?: number;
}
type Authored = RoadSurfaceLook & {
  readonly cos: number;
  readonly sin: number;
  readonly rutLimit: number;
  readonly repairLimit: number;
};
export function roadExposure(edit?: RoadSurfaceLook): Authored | undefined {
  if (!edit) return;
  const {
    roadWear,
    wetness,
    seed,
    world: { x, z, yaw },
  } = edit;
  if (
    ![roadWear, wetness].every((n) => Number.isFinite(n) && n >= 0 && n <= 1) ||
    !Number.isInteger(seed) ||
    (edit.paintReserve !== undefined &&
      !(Number.isFinite(edit.paintReserve) && edit.paintReserve >= 0 && edit.paintReserve <= 0.49)) ||
    (edit.repairTone !== undefined &&
      !(Number.isFinite(edit.repairTone) && edit.repairTone >= 0 && edit.repairTone <= 1)) ||
    !Number.isFinite(x + z + yaw) ||
    Math.abs(x) > 1_048_576 ||
    Math.abs(z) > 1_048_576
  )
    throw RangeError("Invalid world road exposure");
  if (roadWear === 0 && wetness === 0) return;
  return {
    ...edit,
    cos: Math.cos(yaw),
    sin: Math.sin(yaw),
    rutLimit: 48,
    repairLimit: 78,
  };
}
function pigment(rgb: number, factor: number) {
  const channel = (k: number) =>
    Math.max(0, Math.min(255, Math.round(((rgb >>> k) & 255) * factor)));
  return (channel(16) << 16) + (channel(8) << 8) + channel(0);
}
/** @param rgb - Packed dry asphalt pigment. @param wetness - Admitted
 * unit wetness. @returns Same unlit pigment for native and distant roads. */
export function wetAsphalt(rgb: number, wetness: number) {
  return pigment(rgb, 1 - 0.24 * wetness);
}
/** Never change a retained recipe or a non-asphalt paving material.
 * Damp asphalt keeps the original support owner and draw identifier. */
export function exposurePalette(
  base: Readonly<Record<string, RouteFinish>>,
  exposure?: Authored,
): Readonly<Record<string, RouteFinish>> {
  const road = base.road;
  if (!exposure || !road || road.substance !== "asphalt") return base;
  const w = exposure.wetness,
    dark = exposure.repairTone === undefined
      ? 0.91 - 0.15 * w
      : (1 - 0.24 * w) * exposure.repairTone;
  return {
    ...base,
    road: {
      ...road,
      color: wetAsphalt(road.color, w),
      ...(w && { roughness: (road.roughness ?? 0.83) * (1 - 0.52 * w) }),
      ...(exposure.roadWear > 0 && {
        weathering:
          1 - (1 - (road.weathering ?? 0)) * (1 - 0.64 * exposure.roadWear),
      }),
    },
    repair: {
      ...road,
      color: pigment(road.color, dark),
      roughness: 0.96 - 0.41 * w,
      weathering: 0.08,
    },
    fracture: {
      color: pigment(road.color, 0.64 - 0.12 * w),
      substance: "aggregate",
      roughness: 0.97 - 0.21 * w,
    },
    puddle: { color: 0x454441, substance: "water", roughness: 0.11 },
  };
}
function hash(a: number, b: number, c: number) {
  let k =
    a ^ Math.imul(b + 0x7f4a7c15, 0x9e3779b9) ^ Math.imul(c + 1, 0x85ebca6b);
  k = Math.imul(k ^ (k >>> 16), 0x7feb352d);
  return ((k ^ (k >>> 15)) >>> 0) / 4294967296;
}
/** Address a bay by its measured world station. Using both signed axes
 * makes different occurrences vary without clipping/renumbering at a page
 * boundary. Physics/geometry/colour independently consume the same key. */
function baySample(look: Authored, p: Point) {
  const x = look.world.x + look.cos * p[0] + look.sin * p[2];
  const z = look.world.z - look.sin * p[0] + look.cos * p[2];
  const a = Math.floor(x * 1.21 + 1e-8),
    b = Math.floor(z * 1.21 + 1e-8);
  return (purpose: number) =>
    hash(look.seed ^ Math.imul(a, 0x27d4eb2d), b, purpose);
}
/** Keep the optical and physical footprint behind the widest fitted stock
 * lane paint. The paired divider is +0.9 widths off the lane boundary and
 * its edge another +0.5; a single line can use the edge-line rule of 0.65
 * widths plus its half-width. Add 8 cm clear bed even when paint is off. */
export const wearInset = (p: RoadSettings, look?: RoadSurfaceLook) =>
  0.08 + Math.max(look?.paintReserve ?? 0, p.stripe * (p.doubleLine ? 1.4 : 1.15));

export interface RutTreatment {
  readonly random: (purpose: number) => number;
  readonly depth: number;
  readonly scale: number;
  readonly wetness: number;
}
type BayTreatment =
  | { readonly kind: "rut"; readonly rut: RutTreatment }
  | { readonly kind: "repair"; readonly random: RutTreatment["random"] };
export function treatment(
  road: Pavement,
  look: Authored | undefined,
  i: number,
  left: number,
  repairAllowed: boolean,
): BayTreatment | undefined {
  if (
    !look ||
    look.roadWear <= 0 ||
    road.p.course !== "asphalt" ||
    road.p.jointPitch ||
    road.verticalDepth ||
    road.step < 0.75 ||
    road.p.laneWidth * 0.5 - wearInset(road.p, look) < 0.26
  )
    return;
  const { p, path, step } = road,
    s = i * step,
    end = s + step;
  const margin = Math.max(1.7, p.crossing & 1 ? p.crossDepth + 1.25 : 0),
    exit = Math.max(1.7, p.crossing & 2 ? p.crossDepth + 1.25 : 0);
  if (s < margin || end > path.length - exit) return;
  const mid = left + p.laneWidth * 0.5;
  const sample = (bay: number) =>
    baySample(look, road.point((bay + 0.5) * step, mid));
  const random = sample(i),
    wear = look.roadWear,
    q = random(0);
  const neighbour = q < sample(i - 1)(0) && q < sample(i + 1)(0);
  const grade =
    Math.abs((path.rise ?? 0) / path.length) * (1 + 0.5 * (path.easing ?? 0));
  // A repaired street stays driveable even at maximum visual wear.
  // Never cut a banked/steep ledge or at the end planes of an attachment.
  if (
    neighbour &&
    wear > 0.28 &&
    q < 0.083 * wear * wear &&
    grade < 0.07 &&
    !path.bank &&
    !path.bend
  )
    return {
      kind: "rut",
      rut: {
        random,
        depth: 0.028 + wear * (0.015 + 0.015 * random(1)),
        scale: 0.86 + 0.26 * random(2),
        wetness: look.pooling === false ? 0 : look.wetness,
      },
    };
  // A curved and vertically twisted bay is triangulated, not bilinear.
  // Do not put a patch from its interpolated analytical frame above that skin.
  if (
    repairAllowed &&
    grade < 0.07 &&
    !path.bank &&
    !path.bend &&
    q < (0.055 + 0.135 * wear) * wear
  )
    return { kind: "repair", random };
  return undefined;
}
export function repair(
  road: Pavement,
  left: number,
  i: number,
  random: RutTreatment["random"],
  id: string,
) {
  const { step, p, skin } = road;
  const mid = left + p.laneWidth * (0.42 + 0.16 * random(2));
  const at = step * (i + 0.5);
  // Independent width and diagonal repair run distinguish slot patches
  // from wider fill islands. Both stay within one real triangulated bay.
  const elongated = random(19) < 0.43;
  const edgeDistance =
    Math.min(mid - left, left + p.laneWidth - mid) - wearInset(p, road.exposure);
  const width = Math.min(
      p.laneWidth * (0.15 + 0.16 * random(13)) * (elongated ? 0.63 : 1),
      edgeDistance * 0.92,
    ),
    len =
      step * (elongated ? 0.4 + 0.06 * random(17) : 0.2 + 0.14 * random(17)),
    skew = (random(21) - 0.5) * 0.28;
  const count = skin.lod === 0 ? 9 : 6;
  const centre = road.point(at, mid, 0.0024);
  const ring = Array.from({ length: count }, (_, k) => {
    const angle = (-2 * Math.PI * k) / count,
      edging = 0.82 + 0.17 * random(31 + k);
    return road.point(
      at + len * edging * Math.sin(angle),
      mid + width * edging * (Math.cos(angle) + skew * Math.sin(angle)),
      0.0024,
    );
  });
  for (const [k, a] of ring.entries()) {
    const b = ring[(k + 1) % ring.length];
    if (!b) continue;
    // Facing the same way as the actual plane. Small uneven renewal
    // islands leave dividers and edge paint, not false painted potholes.
    skin.tri(id, "repair", centre, a, b);
  }
}
/** Fill the already eroded skirt: the water's Y plane clips between
 * measured rim and basin, and is always beneath the lowest rim. No decal
 * can jump above a sloping slab or become the tyre surface. */
export function fillRutWater(
  road: Pavement,
  id: string,
  rim: readonly Point[],
  basin: readonly Point[],
  floor: Point,
  treat: RutTreatment,
) {
  if (treat.wetness < 0.45) return;
  const slope =
    Math.abs((road.path.rise ?? 0) / road.path.length) *
    (1 + 0.5 * (road.path.easing ?? 0));
  const level = Math.min(
    ...rim.map((v) => v[1] - 0.005),
    floor[1] + treat.depth * (0.8 + 0.26 * (treat.wetness - 0.45)),
  );
  if (
    slope > 0.016 ||
    Math.abs(road.path.bank ?? 0) > 0.65 ||
    level <= Math.max(...basin.map((v) => v[1])) + 0.0012
  )
    return;
  const polygon = basin.map((a, i): Point => {
    const b = rim[i];
    if (!b) throw RangeError("Missing rut wall");
    const at = (level - a[1]) / (b[1] - a[1]);
    return [a[0] + (b[0] - a[0]) * at, level, a[2] + (b[2] - a[2]) * at];
  });
  const centre: Point = [floor[0], level, floor[2]];
  // Runoff breaks against a small rough shoulder rather than tracing
  // a regular coin. Work strictly inside each original waterline wedge:
  // neither the pavement mesh nor a point over its rim may be changed.
  const inset = (p: Point, q: number): Point => [
    centre[0] + q * (p[0] - centre[0]),
    level,
    centre[2] + q * (p[2] - centre[2]),
  ];
  const lip = polygon.map((p, i) => inset(p, 0.91 + 0.06 * treat.random(59 + i)));
  const bankPhase = treat.random(73) < 0.5 ? 0 : 1;
  for (const [i, a] of lip.entries()) {
    const b = lip[(i + 1) % lip.length];
    if (!b) continue;
    if (i % 2 === bankPhase) {
      const t = 0.27 + 0.46 * treat.random(79 + i);
      const edge: Point = [a[0] + t * (b[0] - a[0]), level, a[2] + t * (b[2] - a[2])];
      const breakPoint = inset(edge, 0.71 + 0.23 * treat.random(89 + i));
      road.skin.tri(id, "puddle", centre, a, breakPoint);
      road.skin.tri(id, "puddle", centre, breakPoint, b);
    } else {
      road.skin.tri(id, "puddle", centre, a, b);
    }
  }
}
