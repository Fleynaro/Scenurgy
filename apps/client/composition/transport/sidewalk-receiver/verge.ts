import { canonicalJson, type Vec3 } from "@scenurgy/contracts";
import { siteRangeBehavior, type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import { literalScale } from "@scenurgy/settlement-pack/transport/literal-exact";
import {
  bandFrame,
  covered,
  earthBearing,
  emptySpace,
  matchingWalkContact,
  outerEdge,
  walkBand,
  type Rectangle,
  type WalkChart,
} from "./indexed";
import type { fixtureProfile } from "./fixture";

/** Extra horizontal space from the *measured* farthest pavement edge.
 * This does not decrease the prescribed clearance or alter the original street. */
export interface ExtraDryVerge {
  readonly widthMm: number;
  readonly gapMm: number;
}
type Band = NonNullable<ReturnType<typeof bandFrame>>;
type Profile = NonNullable<ReturnType<typeof fixtureProfile>>;
const toleranceM = 0.002;

/** @param near - Whole near signed page. @param far - Separate far page.
 * @param ground - Actual native ground contact. @param tag - Precise structural band.
 * @param chart - Signed alignment. @returns One identical two-tier and native pavement cut. */
export function commonWalk(
  near: SiteGeometry,
  far: SiteGeometry,
  ground: RouteMesh,
  tag: string | readonly string[],
  chart: WalkChart,
) {
  const a = walkBand(near, tag),
    b = walkBand(far, tag);
  if (!a || !b || a.keys.size !== b.keys.size || [...a.keys].some((k) => !b.keys.has(k))) return;
  const actual = matchingWalkContact(ground, a.keys);
  const first = bandFrame(a.rows, chart),
    last = bandFrame(b.rows, chart),
    solid = actual && bandFrame(actual, chart);
  if (!first || !last || !solid || first.plane !== last.plane || first.plane !== solid.plane)
    return;
  return { first, last, solid, keys: [...a.keys].sort() };
}
type Walk = NonNullable<ReturnType<typeof commonWalk>>;

/** @param layers - One observed protected sidewalk across three real streams.
 * @param bounds - Full longitudinal extent of the new fixture carrier.
 * @param sign - Direction out of the lane in the exact chart.
 * @param chart - Verified integer metre scale. @param clearWidth - Commissioned hard width.
 * @returns An independent complete interior witness, never a new pavement edge.
 * Include the measured entire pavement as a separate horizontal exclusion. */
function protectedWalk(
  layers: Walk,
  bounds: Pick<Rectangle, "x0" | "x1">,
  sign: number,
  chart: WalkChart,
  clearWidth: number,
) {
  const paths = [layers.first, layers.last, layers.solid];
  const cut = (layer: Band) => {
    const a = outerEdge(layer, bounds.x0, bounds.x1, sign),
      b = outerEdge(layer, bounds.x0, bounds.x1, -sign);
    if (a === undefined || b === undefined) return;
    return [Math.min(a, b), Math.max(a, b)] as const;
  };
  const cuts = paths.map(cut);
  if (cuts.some((c) => !c)) return;
  const present = cuts.flatMap((c) => (c ? [c] : []));
  const z0 = Math.max(...present.map(([a]) => a)) + 1;
  const z1 = Math.min(...present.map(([, b]) => b)) - 1;
  // The unchanged commissioned road is authoritative. Two millimetres is a
  // finite packed-edge observation tolerance, not a clearance reduction.
  // Every actual triangle, including the tolerance, is excluded separately.
  const rect = { ...bounds, z0, z1 };
  if ((z1 - z0) / chart.scale < clearWidth - toleranceM || !paths.every((p) => covered(p, rect)))
    return;
  return { box: rect, plane: layers.first.plane, keys: layers.keys };
}

function finiteMm(n: number, min: number, max: number) {
  return Number.isSafeInteger(n) && n >= min && n <= max;
}

/** @param input - Physically observed edges, actual native soil, and exact admitted extra-band demand.
 * @returns An independent unobstructed pair of walkways plus a separate site-stock foothold.
 * All bounds are in the checked chart; no camera, renderer or nominal height places the fixture. */
export function measureExtraDryVerge(input: {
  readonly near: SiteGeometry;
  readonly far: SiteGeometry;
  readonly ground: RouteMesh;
  readonly volumes: readonly (readonly RouteMesh[])[];
  readonly chart: WalkChart;
  readonly here: Walk;
  readonly opposite: Walk;
  readonly cellCentre: Cell;
  readonly cellSize: number;
  readonly tag: string;
  readonly profile: Profile;
  readonly requested: ExtraDryVerge;
  readonly outward: number;
  readonly headroomMm: number;
  readonly edgeInsetMm: number;
  readonly clearWidthM: number;
  readonly signal: AbortSignal;
}) {
  const {
    near,
    far,
    ground,
    volumes,
    chart,
    here,
    opposite,
    cellCentre,
    cellSize,
    tag,
    profile,
    requested,
    outward,
    headroomMm,
    edgeInsetMm,
    clearWidthM,
    signal,
  } = input;
  if (!finiteMm(requested.widthMm, 100, 2000) || !finiteMm(requested.gapMm, 20, 600)) return;
  // Landing flares, aprons and their access slot own this station independently.
  if (
    [near, far].some((page) =>
      page.batches.some((b) =>
        b.parts.some(
          (p) =>
            p.part.startsWith(tag + ".") &&
            p.owner === null &&
            siteRangeBehavior(b, p).solid &&
            /\.(?:flare|landing|apron)\./u.test(p.part),
        ),
      ),
    )
  )
    return;
  const { full } = profile,
    step = chart.scale;
  const u = (here.first.x0 + here.first.x1) / 2 - (step * (full.min[0] + full.max[0])) / 2;
  const horizontal = {
    x0: Math.floor(u + step * (full.min[0] - toleranceM)),
    x1: Math.ceil(u + step * (full.max[0] + toleranceM)),
  };
  const clear = protectedWalk(here, horizontal, outward, chart, clearWidthM),
    other = protectedWalk(opposite, horizontal, -outward, chart, clearWidthM);
  if (!clear || !other || clear.plane !== other.plane) return;
  const envelope = [
    here.first,
    here.last,
    here.solid,
    opposite.first,
    opposite.last,
    opposite.solid,
  ];
  const edge =
    outward > 0
      ? Math.max(...envelope.map(({ z1 }) => z1))
      : Math.min(...envelope.map(({ z0 }) => z0));
  const gap = Math.ceil((step * requested.gapMm) / 1000),
    width = Math.ceil((step * requested.widthMm) / 1000);
  const z0 = outward > 0 ? edge + gap : edge - gap - width;
  const band = { ...horizontal, z0, z1: z0 + width };
  const {
      tangent: [a, b],
    } = chart,
    k = (a * a + b * b) * literalScale;
  const world = (x: number, z: number): Cell => [(a * x - b * z) / k, (b * x + a * z) / k];
  // The city did not authorize another road station, neighbouring private
  // land, or an unpaged transverse shoulder. Verify the complete pad.
  if (
    [
      world(band.x0, band.z0),
      world(band.x1, band.z0),
      world(band.x0, band.z1),
      world(band.x1, band.z1),
    ].some(
      ([x, z]) =>
        Math.max(Math.abs(x - cellCentre[0]), Math.abs(z - cellCentre[1])) >=
        cellSize / 2 - toleranceM,
    )
  )
    return;
  const v = (band.z0 + band.z1) / 2 - (step * (full.min[2] + full.max[2])) / 2;
  const housing = {
    ...horizontal,
    z0: Math.floor(v + step * (full.min[2] - toleranceM)),
    z1: Math.ceil(v + step * (full.max[2] + toleranceM)),
  };
  const inset = Math.ceil((step * edgeInsetMm) / 1000);
  if (housing.z0 < band.z0 + inset || housing.z1 > band.z1 - inset) return;
  const one = earthBearing(near, chart, band, signal),
    two = earthBearing(far, chart, band, signal);
  if (
    !one ||
    !two ||
    one.plane !== two.plane ||
    canonicalJson([...one.keys].sort()) !== canonicalJson([...two.keys].sort())
  )
    return;
  const native = matchingWalkContact(ground, one.keys);
  const support = native && bandFrame(native, chart);
  if (!support || support.plane !== one.plane || !covered(support, band) || one.plane > clear.plane)
    return;
  const occupiedHeight = Math.ceil(one.plane + literalScale * (full.max[1] + toleranceM));
  const room = (y: number) => Math.ceil(y + (literalScale * headroomMm) / 1000);
  if (
    !volumes.every(
      (mesh) =>
        emptySpace(mesh, chart, band, one.plane, occupiedHeight, signal) &&
        emptySpace(mesh, chart, clear.box, clear.plane, room(clear.plane), signal) &&
        emptySpace(mesh, chart, other.box, other.plane, room(other.plane), signal),
    )
  )
    return;
  const ends = ({ box, plane }: typeof clear): readonly [Vec3, Vec3] => {
    const z = (box.z0 + box.z1) / 2,
      left = world(box.x0, z),
      right = world(box.x1, z),
      y = plane / literalScale;
    return [
      [left[0], y, left[1]],
      [right[0], y, right[1]],
    ];
  };
  return {
    u,
    v,
    posePlane: one.plane,
    housing,
    occupiedHeight,
    passage: ends(clear),
    opposite: ends(other),
    evidence: {
      band,
      plane: one.plane,
      shape: [...one.keys].sort(),
      primary: clear,
      opposite: other,
    },
  };
}
