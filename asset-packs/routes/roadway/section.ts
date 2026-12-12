import { checkJoin, checkPath, offset, routePort } from "../core/index";
import type { RoutePath, RoutePort, RouteCheck } from "../core/index";
import type { RouteFinish } from "../core/skin";

/** Low-level controls. Every tuple is [minimum,maximum,UI step,default,label,group].
 * A typed director can choose any finite in-range continuous value, not just ticks. */
export const roadFields = {
  lanes: [1, 24, 1, 2, "Lane count", "Section"],
  laneWidth: [1.8, 6, 0.05, 3.4, "Lane width (m)", "Section"],
  shoulder: [0, 5, 0.05, 0.25, "Shoulder per side (m)", "Section"],
  walkLeft: [0, 12, 0.05, 1.8, "Left sidewalk (m)", "Section"],
  walkRight: [0, 12, 0.05, 1.8, "Right sidewalk (m)", "Section"],
  curb: [0, 0.45, 0.01, 0.15, "Kerb rise (m)", "Section"],
  thickness: [0.12, 1.5, 0.01, 0.32, "Pavement depth (m)", "Section"],
  gradeLimit: [0.05, 0.65, 0.01, 0.35, "Maximum rise / run", "Section"],
  stripe: [0, 0.35, 0.01, 0.13, "Stripe width (m)", "Markings"],
  dash: [0.25, 15, 0.25, 3, "Painted run (m)", "Markings"],
  gap: [0, 15, 0.25, 5, "Unpainted run (m)", "Markings"],
  phase: [0, 30, 0.25, 0, "Pattern offset (m)", "Markings"],
  opposing: [0, 1, 0.05, 0.5, "Opposing lane fraction", "Markings"],
  edgeLine: [0, 1, 1, 1, "Edge lines", "Markings"],
  doubleLine: [0, 1, 1, 1, "Paired divider", "Markings"],
  crossing: [0, 3, 1, 0, "Zebra ends · 0 none, 1 start, 2 end, 3 both", "Markings"],
  crossDepth: [0.5, 5, 0.25, 2, "Zebra depth (m)", "Markings"],
  reflectorPitch: [0, 20, 0.5, 4, "Edge stud pitch · 0 off (m)", "Markings"],
  jointPitch: [0, 12, 0.25, 0, "Paving course pitch · 0 off (m)", "Paving"],
  jointColumns: [1, 12, 1, 1, "Pavers across each lane", "Paving"],
  walkPitch: [0.35, 4, 0.05, 1.15, "Footway panel length (m)", "Paving"],
  roughness: [0.05, 1, 0.05, 0.8, "Finish roughness", "Paving"],
  metallic: [0, 1, 0.05, 0, "Metallic fraction", "Paving"],
  emission: [0, 4, 0.05, 0, "Line / stud emission", "Paving"],
  wear: [0, 1, 0.05, 0.15, "Abrasion", "Condition"],
  holes: [0, 1, 0.01, 0, "Fraction of damaged bays", "Condition"],
  holeDepth: [0.01, 0.55, 0.01, 0.09, "Pothole depth (m)", "Condition"],
  holeSize: [0.1, 1, 0.05, 0.8, "Pothole footprint", "Condition"],
  crackDensity: [0, 1, 0.01, 0.08, "Crack probability", "Condition"],
  seed: [0, 65535, 1, 46, "Variation seed", "Condition"],
  pavement: [0, 0xffffff, 1, 0x43454a, "Road course", "Swatches"],
  shoulderColor: [0, 0xffffff, 1, 0x6b6860, "Shoulder", "Swatches"],
  walkColor: [0, 0xffffff, 1, 0xbcb9ad, "Footway", "Swatches"],
  curbColor: [0, 0xffffff, 1, 0xd2d1c9, "Kerb", "Swatches"],
  lineColor: [0, 0xffffff, 1, 0xf2f2e5, "Stripe", "Swatches"],
  medianColor: [0, 0xffffff, 1, 0xeeba50, "Opposing divider", "Swatches"],
  baseColor: [0, 0xffffff, 1, 0x6b655f, "Foundation", "Swatches"],
  damageColor: [0, 0xffffff, 1, 0x302b28, "Exposed aggregate", "Swatches"],
} as const;
/** A physical material, not a style switch. Every one accepts every geometric primitive. */
export const courses = [
  "asphalt",
  "concrete",
  "stone",
  "clay",
  "steel",
  "timber",
  "gravel",
] as const;
export type RoadEdits = Partial<Record<keyof typeof roadFields, number>> & {
  readonly course?: (typeof courses)[number];
};
export type RoadSettings = Required<RoadEdits>;
/** @param edits - Sparse physical overrides. @returns Complete admitted section and finish. */
export function roadSettings(edits: RoadEdits = {}): RoadSettings {
  for (const k of Object.keys(edits))
    if (k !== "course" && !Object.hasOwn(roadFields, k))
      throw new RangeError("Unknown road parameter: " + k);
  const course = edits.course ?? "asphalt";
  if (!courses.includes(course)) throw new RangeError("Unknown road material");
  const p = { course } as RoadSettings;
  for (const key of Object.keys(roadFields) as (keyof typeof roadFields)[]) {
    const [min, max, step, fallback] = roadFields[key];
    const value = edits[key] ?? fallback;
    if (
      !Number.isFinite(value) ||
      value < min ||
      value > max ||
      (step === 1 && !Number.isInteger(value))
    )
      throw new RangeError("Invalid road parameter: " + key);
    p[key] = value;
  }
  if (p.holes > 0 && p.holeDepth >= p.thickness * 0.85)
    throw new RangeError("Potholes must retain a structural base");
  if ([p.walkLeft, p.walkRight].some((w) => w > 0 && w < 0.25))
    throw new RangeError("A sidewalk needs at least 0.25 m, or disable it");
  if (p.jointPitch > 0 && p.jointPitch < 0.15)
    throw new RangeError("Paving pitch below render budget");
  if (p.reflectorPitch > 0 && p.reflectorPitch < 0.5)
    throw new RangeError("Stud pitch below render budget");
  return p;
}
/** @param p - Complete section. @returns Travel, outer and deck dimensions in metres. */
export function roadSection(p: RoadSettings) {
  const running = p.lanes * p.laneWidth * 0.5,
    half = running + p.shoulder;
  return {
    running,
    half,
    left: -half - p.walkLeft,
    right: half + p.walkRight,
    width: 2 * half + p.walkLeft + p.walkRight,
  };
}
/** @param path - Geometry. @param p - Admitted settings.
 * Validate the worst inside grade, not just centre-line average rise. */
export function admitRoad(path: RoutePath, p: RoadSettings) {
  const { left, right } = roadSection(p),
    limit = Math.max(-left, right);
  const result = checkPath(path, limit);
  if (!result.ok) throw new RangeError(result.reason);
  if (path.length < 2 || path.length > 512)
    throw new RangeError("Road length must fit 2–512 m; split long runs into modules");
  const inside = path.length - ((Math.abs(path.bend ?? 0) * Math.PI) / 180) * limit;
  if (Math.abs(path.rise ?? 0) * (1 + 0.5 * (path.easing ?? 0)) > inside * p.gradeLimit)
    throw new RangeError("Inside grade exceeds declared limit");
  if (p.crossing && path.length < (p.crossDepth + 1) * (p.crossing === 3 ? 2 : 1))
    throw new RangeError("Insufficient length for pedestrian crossings");
}
/** @param path - Carriageway datum. @param edits - Admitted section fields.
 * @returns Exact vehicle and optional walkable end strips. An asymmetric
 * width does not shift the vehicle centre-line. Walk ports are at the top
 * of the raised pavement and use the same metre section as standalone paths. */
export function roadPorts(path: RoutePath, edits: RoadEdits = {}): RoutePort[] {
  const p = roadSettings(edits),
    { half } = roadSection(p);
  admitRoad(path, p);
  const ports: RoutePort[] = [];
  for (const end of ["start", "end"] as const) {
    const center = routePort(path, end, 2 * half, "road", end, {
      lanes: p.lanes,
      laneWidth: p.laneWidth,
      shoulder: p.shoulder,
    });
    ports.push(center);
    for (const [side, width] of [
      [-1, p.walkLeft],
      [1, p.walkRight],
    ] as const) {
      if (!width) continue;
      const sign = end === "start" ? -side : side;
      const at = offset(center, sign * (half + width / 2), p.curb);
      const tag = end + (side < 0 ? ".left" : ".right");
      ports.push({ ...center, id: tag, width, surface: "walk", center: at, profile: {} });
    }
  }
  return ports;
}
/** @param a - First end's complete strip set. @param b - Second end's strips.
 * @returns One-to-one section match regardless of travel direction, or a refusal.
 * No freestanding sidewalk is silently dropped to declare a vehicle join. */
export function checkRoadJoin(a: readonly RoutePort[], b: readonly RoutePort[]): RouteCheck {
  if (a.length !== b.length || !a.length) return { ok: false, reason: "Unpaired section strips" };
  const remaining = new Set(b);
  for (const port of a) {
    const mate = Array.from(remaining).find((candidate) => checkJoin(port, candidate).ok);
    if (!mate) return { ok: false, reason: "No physical mate for " + port.id };
    remaining.delete(mate);
  }
  return { ok: true };
}
/** @param p - Low-level surface input. @returns Shared finishes. Appearance
 * changes never change station positions, labels, or structural solidity. */
export function roadPalette(p: RoadSettings): Readonly<Record<string, RouteFinish>> {
  const wear = p.wear;
  return {
    road: {
      color: p.pavement,
      substance: p.course,
      roughness: p.roughness,
      metallic: p.metallic,
      weathering: wear,
    },
    verge: { color: p.shoulderColor, substance: "gravel", weathering: wear },
    walk: { color: p.walkColor, substance: "concrete", weathering: wear },
    kerb: { color: p.curbColor, substance: "stone", weathering: wear },
    base: { color: p.baseColor, substance: "aggregate", weathering: wear },
    paint: {
      color: p.lineColor,
      substance: "resin",
      emission: p.emission,
      roughness: 0.55,
      weathering: wear,
    },
    divider: {
      color: p.medianColor,
      substance: "resin",
      emission: p.emission,
      roughness: 0.55,
      weathering: wear,
    },
    stud: {
      color: p.lineColor,
      substance: "ceramic",
      emission: p.emission + 0.1,
      metallic: 0.22,
      roughness: 0.21,
    },
    chip: { color: p.damageColor, substance: "aggregate", roughness: 1 },
    joint: { color: 0x34332e, substance: "mortar", roughness: 0.9 },
  };
}
