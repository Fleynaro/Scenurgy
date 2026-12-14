import {
  canonicalHash,
  parseDurableId,
  type DurableId,
  type PlanarBounds,
  type Vec3,
} from "@scenurgy/contracts";
import { obstructs, type HorizontalPatch } from "@scenurgy/generation/routes/mesh";
import { type Cell } from "@scenurgy/settlement-pack";
import {
  centeredSiteClaimChart,
  frontierSide,
  roadSection,
  siteChartPointMm,
} from "@scenurgy/settlement-pack/frontier";
import {
  literalFaces,
  literalScale,
  literalTick,
} from "@scenurgy/settlement-pack/transport/literal-exact";
import {
  buildLiteralRoadTransition,
  verifyLiteralRoadTransition,
} from "@scenurgy/settlement-pack/transport/literal-transition";
import { materializeNativeRoadStrip } from "@scenurgy/settlement-pack/transport/native-road-span";
import { measurePavementEnd } from "@scenurgy/settlement-pack/transport/pavement-end";
import { observeRoadObstructions } from "../../rendering/site/transport/clearance";
import {
  localPavementPoint,
  type readPavementPort,
} from "../../rendering/site/transport/pavement-port";
import { sheetHashes, splitRoadSheets } from "../../rendering/site/transport/streams";
import { readSiteSurfaces } from "../../rendering/site/physical-surfaces";
import { supportedNativeDeck } from "./native-connect-geometry";

type Pavement = Extract<Awaited<ReturnType<typeof readPavementPort>>, { kind: "Measured" }>;
type Axis = 0 | 2;
const quantum = 125;
const topMm = 125;
const headroomMm = 2000;
const allY = 257 * literalScale;
const streams = ["geometry", "collision"] as const;
const sideOf = (axis: Axis): Axis => (axis === 0 ? 2 : 0);
const rectangle = (axis: Axis, lo: number, hi: number, a: number, b: number): HorizontalPatch =>
  axis === 0 ? { x0: lo, x1: hi, z0: a, z1: b } : { x0: a, x1: b, z0: lo, z1: hi };

export interface FarAccessProfile {
  readonly side: -1 | 1;
  readonly widthMm: number;
  readonly runMm: number;
  readonly gradePermille: number;
}

export function validFarAccessProfile(p: FarAccessProfile) {
  return (
    [-1, 1].includes(p.side) &&
    Number.isSafeInteger(p.widthMm) &&
    p.widthMm >= 2000 &&
    p.widthMm <= 3000 &&
    p.widthMm % (2 * quantum) === 0 &&
    Number.isSafeInteger(p.runMm) &&
    p.runMm >= 2000 &&
    p.runMm <= 8000 &&
    p.runMm % quantum === 0 &&
    Number.isSafeInteger(p.gradePermille) &&
    p.gradePermille >= 1 &&
    p.gradePermille <= 300
  );
}

/** Choose an actual lateral free rim just inside one authenticated seam page.
 * Never overlay the original road at the seam itself. Only one complete dry
 * bed can receive the native strip and its independent measured wedge. */
export async function measureFarAccessStock(
  observed: Pavement,
  owner: DurableId,
  profile: FarAccessProfile,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { field, receipt, pages } = observed;
  const { plan } = field;
  const { side, widthMm, runMm, gradePermille } = profile;
  const cell = receipt.pages[1],
    local = pages[1];
  if (
    !local ||
    local.cell[0] !== cell[0] ||
    local.cell[1] !== cell[1] ||
    !localPavementPoint(receipt, cell, 0, 0) ||
    !validFarAccessProfile(profile)
  )
    return;
  const chart = centeredSiteClaimChart(plan);
  const originMm =
    chart &&
    siteChartPointMm(chart, [(cell[0] * 2 + 1) * frontierSide, (cell[1] * 2 + 1) * frontierSide]);
  if (!chart || !originMm) return;
  const oldAxis: Axis = receipt.axis === 0 ? 0 : 2;
  const branch = sideOf(oldAxis);
  const index = (axis: Axis): 0 | 1 => (axis === 0 ? 0 : 1);
  const anchor = (axis: Axis) => receipt.worldMm[index(axis)] - originMm[index(axis)];
  // Keep the full width on the higher-index pavement page. The seam is
  // already paved, not permission to allocate another owner there.
  // Soil is owned by the lower station of a quad, not by the road's
  // half-arm. Begin past the upper page's first ground station.
  const tangent =
    Math.ceil((anchor(oldAxis) + chart.pitchMm / 2 + widthMm / 2 + 250) / quantum) * quantum;
  if (tangent % quantum !== 0 || widthMm / 2000 >= roadSection(plan.cellSize).pathHalf) return;
  const feet =
    (receipt.worldMm[index(branch)] - chart.originMm[index(branch)]) / chart.pitchMm - 0.5;
  const edgeStation: Cell =
    oldAxis === 0 ? [cell[0] * frontierSide, feet] : [feet, cell[1] * frontierSide];
  if (!edgeStation.every(Number.isSafeInteger)) return;
  const land = field.sample(...edgeStation);
  if (land.water || land.bridge || !land.road || land.port !== receipt.outlet) return;
  const bedM = land.y;
  const bedMm = bedM * 1000;
  if (!Number.isSafeInteger(bedMm) || bedMm % quantum !== 0 || bedMm / 1000 !== bedM) return;
  const localEdge = Math.fround(anchor(branch) / 1000 + side * roadSection(plan.cellSize).pathHalf);
  const fromM: Vec3 =
    oldAxis === 0
      ? [tangent / 1000, receipt.topM, localEdge]
      : [localEdge, receipt.topM, tangent / 1000];
  const start = side * Math.ceil((side * localEdge * 1000 + 500) / quantum) * quantum;
  const stop = start + side * runMm;
  const stockPoint = (along: number): Vec3 =>
    oldAxis === 0 ? [tangent, bedMm, along] : [along, bedMm, tangent];
  const top = (p: Vec3): Vec3 => [p[0], p[1] + topMm, p[2]];
  const whole = rectangle(
    branch,
    Math.min(localEdge, stop / 1000),
    Math.max(localEdge, stop / 1000),
    (tangent - widthMm / 2) / 1000,
    (tangent + widthMm / 2) / 1000,
  );
  const edgeM = (frontierSide / 2) * plan.cellSize;
  if ([whole.x0, whole.x1, whole.z0, whole.z1].some((v) => Math.abs(v) > edgeM - 0.125)) return;
  // The indexed terrain below the slab is required in both streams. A
  // finite visible rectangle alone is not dry or free of surrounding stock.
  const at = (m: number) => Math.floor(m / plan.cellSize + frontierSide / 2);
  for (let z = at(whole.z0); z <= at(whole.z1); z++)
    for (let x = at(whole.x0); x <= at(whole.x1); x++) {
      const station = field.sample(cell[0] * frontierSide + x, cell[1] * frontierSide + z);
      if (
        station.water ||
        station.bridge ||
        station.excluded ||
        (station.road && station.port !== receipt.outlet)
      )
        return;
    }
  const surfaces = await readSiteSurfaces(
    local.geometry,
    { size: frontierSide, cellSize: plan.cellSize, placed: [] },
    signal,
  );
  const contact = surfaces?.contacts[0];
  if (!surfaces || !contact || surfaces.contacts.length !== 1) return;
  const sheets = splitRoadSheets(local.geometry, contact);
  const obstruction = observeRoadObstructions(local.geometry, surfaces.contacts, signal);
  if (
    !sheets ||
    !obstruction ||
    typeof obstruction === "string" ||
    obstruction.some(
      ({ span }) =>
        span.min[0] < whole.x1 &&
        span.max[0] > whole.x0 &&
        span.min[2] < whole.z1 &&
        span.max[2] > whole.z0 &&
        span.min[1] < bedM + (topMm + headroomMm) / 1000 &&
        span.max[1] > bedM,
    )
  )
    return;
  const [x0, x1, z0, z1] = [whole.x0, whole.x1, whole.z0, whole.z1].map(literalTick);
  if (x0 === undefined || x1 === undefined || z0 === undefined || z1 === undefined) return;
  const box = { x0, x1, z0, z1 };
  for (const stream of streams) {
    const old = literalFaces(sheets.path[stream], box, 8192);
    if (
      typeof old === "string" ||
      old.faces.some((face) =>
        obstructs(face, {
          min: [x0, -allY, z0],
          max: [x1, allY, z1],
          alongAxis: oldAxis,
          omitUpperX: false,
        }),
      )
    )
      return;
  }
  const pavement = measurePavementEnd(
    {
      rimM: fromM,
      axis: branch,
      outward: side,
      widthMm,
      headroomMm,
      bedM,
    },
    sheets.path,
    sheets.ground,
    signal,
  );
  if (pavement.kind !== "Measured") return;
  const frame = receipt.frame;
  const native = await materializeNativeRoadStrip(
    {
      frame,
      // Routes coordinates are running surfaces, not the slab's bed.
      fromMm: top(stockPoint(start)),
      toMm: top(stockPoint(stop)),
      widthMm,
      lod: 0,
      section: { thickness: topMm / 1000, lanes: 1 },
    },
    signal,
  );
  if (native.kind !== "Built") return;
  const strip = { id: owner, ...native.layer };
  const substrate = { id: receipt.owner, frame, kind: "soil" as const, ...sheets.ground };
  const lo = literalTick(Math.min(start, stop) / 1000),
    hi = literalTick(Math.max(start, stop) / 1000);
  if (lo === undefined || hi === undefined) return;
  const deckBounds = branch === 0 ? { ...box, x0: lo, x1: hi } : { ...box, z0: lo, z1: hi };
  if (!supportedNativeDeck(strip, substrate, deckBounds, bedM, signal)) return;
  const transition = {
    frame,
    owner: parseDurableId(owner + ":ramp", ""),
    fromM,
    toMm: top(stockPoint(start)),
    widthMm,
    headroomMm,
    gradePermille,
    bedM,
  };
  const view = {
    from: { id: receipt.owner, frame, ...sheets.path },
    to: strip,
    foundation: substrate,
    obstacles: [],
  };
  const built = buildLiteralRoadTransition(transition, view, signal);
  if (
    built.kind !== "Verified" ||
    verifyLiteralRoadTransition(transition, view, built.stock, signal).kind !== "Verified"
  )
    return;
  const parts = { approach: built.stock, pavement: strip };
  const fingerprint = await canonicalHash({
    version: "site:held-far-access/v1",
    port: receipt.digest,
    profile,
    originMm,
    fromM,
    bounds: whole,
    sources: await Promise.all([sheetHashes(pavement.ground), sheetHashes(pavement.pavement)]),
    meshes: await Promise.all(Object.values(parts).map(sheetHashes)),
    native: native.native.recipe.digest,
  });
  const bounds: PlanarBounds = {
    min: [
      (originMm[0] + Math.floor(whole.x0 * 1000)) / 1000,
      (originMm[1] + Math.floor(whole.z0 * 1000)) / 1000,
    ],
    max: [
      (originMm[0] + Math.ceil(whole.x1 * 1000)) / 1000,
      (originMm[1] + Math.ceil(whole.z1 * 1000)) / 1000,
    ],
  };
  signal.throwIfAborted();
  return { parts, fingerprint, bounds, originMm, fromM, bedM, topM: bedM + topMm / 1000, chart };
}
