import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { covers } from "@scenurgy/generation/routes/coverage";
import type { Face, HorizontalPatch, RouteMesh } from "@scenurgy/generation/routes/mesh";
import {
  embeddedSectionAt,
  fitsEmbeddedEnvelope,
  minimumEmbeddedSoleMm,
  observeGroundBand,
  readEmbeddedBearingLimits,
  selectEmbeddedSection,
  verifyEmbeddedSlab,
  type EmbeddedBearingLimits,
} from "@scenurgy/settlement-pack/transport/embedded-bearing";
import {
  literalFaces,
  literalScale,
  literalTick,
} from "@scenurgy/settlement-pack/transport/literal-exact";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import type { Sheet } from "../../rendering/site/transport/streams";

/** Explicit separate terrain-bearing and walking-grade ceilings for one lot.
 * The prior road approval cannot be reused as an approval of a new terrace. */
export interface RaisedLotLimits extends EmbeddedBearingLimits {
  readonly gradePermille: number;
}
export const raisedLotEdition = "site:exact-raised-held-lot/v1";

const solidStreams = ["geometry", "collision"] as const;
const usableHalfM = 0.5; // One full metre of audited walk, no implied wider paving.
const maximumReadFaces = 8192; // Same complete indexed face bound as held road and level lot reads.
const stockLatticeMm = 125;
const metreMm = 1000;
const scanRadius = 48 * literalScale; // Charged lot authority never observes a broader native frame.
const fullLocal = { x0: -scanRadius, x1: scanRadius, z0: -scanRadius, z1: scanRadius };
const horizontal = { normal: 1, u: 0, v: 2 } as const;

/** @param data - The explicit review or cold stored profile.
 * @returns Finite construction limits only, not placement, ground, or permission. */
export function readRaisedLotLimits(data: unknown): RaisedLotLimits | undefined {
  if (
    data === null ||
    typeof data !== "object" ||
    Array.isArray(data) ||
    Object.keys(data).length !== 3 ||
    !("maxExposedMm" in data) ||
    !("maxBuriedMm" in data) ||
    !("gradePermille" in data)
  )
    return;
  const { maxExposedMm, maxBuriedMm, gradePermille } = data;
  const bounds = readEmbeddedBearingLimits({ maxExposedMm, maxBuriedMm });
  // This profile only certifies the short pedestrian access supported by
  // the existing static Site controller; it is not a carriageway grade.
  return bounds &&
    typeof gradePermille === "number" &&
    Number.isSafeInteger(gradePermille) &&
    gradePermille >= 1 &&
    gradePermille <= 150
    ? { ...bounds, gradePermille }
    : undefined;
}

interface Sole {
  /** Bounded real downward support plane and its complete projected rectangle, in ticks. */
  readonly level: number;
  readonly patch: HorizontalPatch;
}

/** @param sources - Raw emitted meshes of one stock tier/stream, not metadata.
 * @param bottomM - Lowest actual indexed vertex, in its small native frame.
 * @returns The complete real rectangular underside, or a refusal. We do
 * not identify the support by a Buildings family name or by arbitrary roof
 * projections. Several isolated posts cannot masquerade as one slab. */
export function measureLotSole(sources: readonly RouteMesh[], bottomM: number): Sole | undefined {
  const level = literalTick(bottomM);
  if (level === undefined) return;
  const down: Face[] = [];
  let left = maximumReadFaces;
  for (const mesh of sources) {
    const decoded = literalFaces(mesh, fullLocal, left);
    if (typeof decoded === "string") return;
    left -= decoded.examined;
    for (const face of decoded.faces) {
      if (face.min[1] < level) return;
      if (face.min[1] === level && face.max[1] === level && face.normal[1] < 0) down.push(face);
    }
  }
  if (!down.length) return;
  const x0 = Math.min(...down.map((f) => f.min[0])),
    x1 = Math.max(...down.map((f) => f.max[0])),
    z0 = Math.min(...down.map((f) => f.min[2])),
    z1 = Math.max(...down.map((f) => f.max[2]));
  if (
    x0 >= x1 ||
    z0 >= z1 ||
    covers(down, { ...horizontal, sign: -1, plane: level, u0: x0, u1: x1, v0: z0, v1: z1 }) !==
      "Covered"
  )
    return;
  return { level, patch: { x0, x1, z0, z1 } };
}

/** @param a - First actual native underside. @param b - Independently read stream/LOD.
 * @returns Exact equal contact planes and footprints, not equal nominal widths. */
export function sameLotSole(a: Sole, b: Sole) {
  return (
    a.level === b.level &&
    a.patch.x0 === b.patch.x0 &&
    a.patch.x1 === b.patch.x1 &&
    a.patch.z0 === b.patch.z0 &&
    a.patch.z1 === b.patch.z1
  );
}

/** @param soil - Retained optical and native stream in the native lot frame.
 * @param rect - Entire requested positive-area footprint in exact ticks.
 * @param signal - Lifetime. @returns Union of independently covered elevation limits.
 * The caller separately proves the exact page is original and the volume is empty. */
function measureGround(soil: Sheet, rect: HorizontalPatch, signal: AbortSignal) {
  let low = Infinity,
    high = -Infinity,
    left = maximumReadFaces;
  for (const stream of solidStreams) {
    signal.throwIfAborted();
    const decoded = literalFaces(soil[stream], rect, left);
    if (typeof decoded === "string") return;
    left -= decoded.examined;
    const band = observeGroundBand(decoded.faces, rect);
    if (typeof band === "string") return;
    low = Math.min(low, band.lower);
    high = Math.max(high, band.upper);
  }
  return { lower: low, upper: high };
}

interface LocalFootprintMm {
  readonly min: readonly [number, number];
  readonly max: readonly [number, number];
}

/** @param rect - Exact measured downward support rectangle.
 * @returns The smallest permitted wider footprint, in integral millimetres.
 * The stock's origin and half-width must both be on the 125 mm lattice,
 * hence transverse sides use its even multiple. The signed ground under
 * the added shoulder is measured; the caller's scope is never adjusted. */
function footprint({ x0, x1, z0, z1 }: HorizontalPatch): LocalFootprintMm {
  const out = (v: number, step: number, edge: "floor" | "ceil") =>
    Math[edge](((v / literalScale) * metreMm) / step) * step;
  return {
    min: [out(x0, 2 * stockLatticeMm, "floor"), out(z0, stockLatticeMm, "floor")],
    max: [out(x1, 2 * stockLatticeMm, "ceil"), out(z1, stockLatticeMm, "ceil")],
  };
}

/** @param boundsMm - Native-frame lattice dimensions, in millimetres. */
function patchTicks(boundsMm: LocalFootprintMm): HorizontalPatch {
  const ticks = (mm: number) => (mm / metreMm) * literalScale;
  const { min, max } = boundsMm;
  return { x0: ticks(min[0]), z0: ticks(min[1]), x1: ticks(max[0]), z1: ticks(max[1]) };
}

const refusal = (
  stage:
    | "separate-aperture"
    | "outside-page"
    | "original-coverage"
    | "base-section"
    | "endpoint-grade"
    | "ramp-bearing"
    | "native-plate",
) => ({ kind: "Unresolved", stage }) as const;

/** @param frame - Actual local building frame. @param base - Native confirmed load-bearing sole.
 * @param apron - Measured level of the visual + physical builder apron before placement.
 * @param from - Actual approved exposed side of the roadway, in the same frame.
 * @param soil - Original signed terrain, not a flattened input.
 * @param page - Actual original native page extent in the same local ticks.
 * @param limits - Exact allowance.
 * @param signal - Operation lifetime. @returns Independently measured support and candidate
 * vertical placement, never a house or road grant. Caller remeasures the shifted recipient. */
export function prepareRetainedLotSeat(
  frame: DurableId,
  base: Sole,
  apron: Vec3,
  from: Vec3,
  soil: Sheet,
  page: HorizontalPatch,
  limits: RaisedLotLimits,
  signal: AbortSignal,
) {
  const boundsMm = footprint(base.patch);
  const rect = patchTicks(boundsMm);
  // The separate ramp and foundation can touch at the far end. They may
  // not overlap in horizontal area, including the snapped plate shoulder.
  if (from[0] !== 0 || apron[0] !== 0 || from[2] <= apron[2] || rect.z1 > apron[2] * literalScale)
    return refusal("separate-aperture");
  const splice = {
    x0: -usableHalfM * literalScale,
    x1: usableHalfM * literalScale,
    z0: apron[2] * literalScale,
    z1: from[2] * literalScale,
  };
  const within = (p: HorizontalPatch) =>
    p.x0 >= page.x0 && p.x1 <= page.x1 && p.z0 >= page.z0 && p.z1 <= page.z1;
  // A known outside-page limit can refuse a geometry profile. A hole
  // inside this same original scope is unknown, never inferred vacancy.
  if (!within(rect) || !within(splice))
    return {
      ...refusal("outside-page"),
      footprint: within(rect) ? "ramp" : "foundation",
      boundsMm,
    };
  const shoulders = measureGround(soil, rect, signal);
  const approach = measureGround(soil, splice, signal);
  if (!shoulders || !approach)
    return {
      ...refusal("original-coverage"),
      footprint: shoulders ? "ramp" : "foundation",
      boundsMm,
    };
  const sectionLimits = { maxExposedMm: limits.maxExposedMm, maxBuriedMm: limits.maxBuriedMm };
  const first = selectEmbeddedSection(shoulders, sectionLimits);
  if (!first)
    return {
      ...refusal("base-section"),
      groundM: [shoulders.lower / literalScale, shoulders.upper / literalScale],
    };
  const bedMm = minimumEmbeddedSoleMm(approach);
  let canGrade = false,
    chosen;
  // At most eight 125 mm choices per location. Prefer the lowest usable
  // stock; verify both the upward/descending ramp demand and its literal
  // original support before paying for materialization of any elevated house.
  for (
    let liftMm = first.topMm;
    liftMm <= first.topMm + limits.maxExposedMm;
    liftMm += stockLatticeMm
  ) {
    const section = embeddedSectionAt(shoulders, sectionLimits, liftMm);
    if (!section) break;
    const shift = liftMm / metreMm - base.level / literalScale;
    const targetY = Math.fround(apron[1] + shift);
    // Grade comparison uses exact native endpoint dyadics and its actual run.
    // The existing literal wedge independently repeats this in integer ticks.
    if (Math.abs(targetY - from[1]) * metreMm > limits.gradePermille * (from[2] - apron[2]))
      continue;
    canGrade = true;
    if (
      !fitsEmbeddedEnvelope(
        approach,
        limits,
        bedMm / metreMm,
        Math.min(targetY, from[1]),
        Math.max(targetY, from[1]),
      )
    )
      continue;
    chosen = { section, shift, targetY };
    break;
  }
  if (!chosen)
    return {
      ...refusal(canGrade ? "ramp-bearing" : "endpoint-grade"),
      heights: {
        road: from[1],
        lowestSeat: first.topMm / metreMm,
        base: base.level / literalScale,
        apron: apron[1],
        gap: from[2] - apron[2],
        rampGround: [approach.lower / literalScale, approach.upper / literalScale],
      },
    };
  const { section, shift, targetY } = chosen;
  const [x0, z0] = boundsMm.min,
    [x1, z1] = boundsMm.max;
  const centre = (x0 + x1) / 2;
  let plate: Sheet;
  try {
    plate = buildPlanarRoadDeck({
      frame,
      widthMm: x1 - x0,
      fromMm: [centre, section.topMm, z0],
      toMm: [centre, section.topMm, z1],
      thicknessMm: section.topMm - section.soleMm,
    });
  } catch (e) {
    if (e instanceof RangeError) return refusal("native-plate");
    throw e;
  }
  if (solidStreams.some((stream) => !verifyEmbeddedSlab(plate[stream], rect, section, signal)))
    return refusal("native-plate");
  return { kind: "Seated", section, plate, shift, targetY, bedMm, bearing: base } as const;
}
